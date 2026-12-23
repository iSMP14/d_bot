import {
  LabelBuilder, MessageFlags, ModalBuilder, SlashCommandBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import { enviarACanal, permisosFaltantes } from '../../nucleo/mensajeria.js';
import { rolNoAsignable } from '../../nucleo/permisos.js';

const POR_DEFECTO = '¡Bienvenido/a a **{servidor}**, {persona}! Ya somos {numero}.';
const MAX_TEXTO = 1000;

const textoGuardado = (ajustes) => ajustes.obtener('bienvenida:texto') ?? POR_DEFECTO;

/** Reemplazo en una sola pasada: un nombre que contenga "{numero}" no se vuelve a procesar. */
export function redactar(plantilla, miembro) {
  const datos = {
    persona: `<@${miembro.id}>`, servidor: miembro.guild.name, numero: String(miembro.guild.memberCount),
  };
  return plantilla.replace(/\{(persona|servidor|numero)\}/g, (_, clave) => datos[clave]);
}

const mensaje = (ajustes, miembro) => ({
  texto: redactar(textoGuardado(ajustes), miembro),
  embed: true,
  miniatura: miembro.displayAvatarURL({ size: 256 }),
});

export async function alEntrar(ctx, miembro) {
  if (miembro.user.bot) return;
  const { ajustes, log } = ctx;
  const { guild } = miembro;

  const idRol = ajustes.rol('nuevos');
  if (idRol) {
    try {
      const rol = guild.roles.cache.get(idRol);
      // Se revisa cada vez: al rol le pudieron dar permisos después de configurarlo.
      const no = rol ? rolNoAsignable(rol, guild.members.me) : 'El rol configurado ya no existe.';
      if (no) await ctx.bitacora('No di el rol de entrada', `<@${miembro.id}>: ${no}`);
      else await miembro.roles.add(rol, 'Rol de entrada');
    } catch (error) {
      log.warn({ err: error }, 'No se pudo dar el rol de entrada');
      await ctx.bitacora('No di el rol de entrada', `<@${miembro.id}>: Discord rechazó el cambio.`);
    }
  }

  const idCanal = ajustes.canal('bienvenida');
  if (!idCanal) return;
  const canal = await guild.channels.fetch(idCanal).catch(() => null);
  if (!canal || permisosFaltantes(canal, guild.members.me, { embed: true }).length) {
    await ctx.bitacora('No pude dar la bienvenida', `No puedo escribir en <#${idCanal}>.`);
    return;
  }
  await enviarACanal(canal, { ...mensaje(ajustes, miembro), aviso: `<@${miembro.id}>` });
}

export default {
  nivel: 'admin',
  datos: new SlashCommandBuilder()
    .setName('bienvenida').setDescription('Configura el saludo a quienes entran')
    .addSubcommand((s) => s.setName('texto').setDescription('Cambia el mensaje'))
    .addSubcommand((s) => s.setName('probar').setDescription('Te muestra cómo se ve, solo a ti')),
  async ejecutar(i, ctx) {
    const { ajustes } = ctx;
    if (i.options.getSubcommand() === 'texto') {
      return i.showModal(new ModalBuilder()
        .setCustomId('comunidad:bienvenida').setTitle('Mensaje de bienvenida')
        .addLabelComponents(new LabelBuilder()
          .setLabel('Mensaje').setDescription('Puedes usar {persona}, {servidor} y {numero}. Vacío vuelve al original.')
          .setTextInputComponent(new TextInputBuilder()
            .setCustomId('texto').setStyle(TextInputStyle.Paragraph).setMaxLength(MAX_TEXTO)
            .setRequired(false).setValue(textoGuardado(ajustes)))));
    }
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const canal = ajustes.canal('bienvenida');
    // Se reutiliza el envío real, pero la respuesta es privada.
    return enviarACanal({ send: (m) => i.editReply(m) }, {
      ...mensaje(ajustes, i.member),
      aviso: canal ? `Así se verá en <#${canal}>:` : 'Así se verá. Falta elegir el canal con `/config canal`, función Bienvenida:',
    });
  },
};

export const guardarTexto = {
  nivel: 'admin',
  async ejecutar(i, { ajustes }) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const texto = i.fields.getTextInputValue('texto').trim();
    ajustes.guardar('bienvenida:texto', texto && texto !== POR_DEFECTO ? texto : null);
    await i.editReply({ content: 'Mensaje guardado. Míralo con `/bienvenida probar`.' });
  },
};
