import {
  ActionRowBuilder, ChannelType, EmbedBuilder, MessageFlags, SlashCommandBuilder, StringSelectMenuBuilder,
} from 'discord.js';
import { COLOR, permisosFaltantes } from '../../nucleo/mensajeria.js';
import { rolNoAsignable } from '../../nucleo/permisos.js';
import { publicarComandos } from '../../nucleo/publicar.js';

const datos = new SlashCommandBuilder()
  .setName('config')
  .setDescription('Configura el bot')
  .addSubcommand((s) => s.setName('ver').setDescription('Muestra la configuración y los módulos'))
  .addSubcommand((s) => s
    .setName('canal')
    .setDescription('Elige el canal para una función')
    .addStringOption((o) => o.setName('funcion').setDescription('Para qué se usará').setRequired(true).setAutocomplete(true))
    .addChannelOption((o) => o
      .setName('canal')
      .setDescription('Déjalo vacío para quitarlo')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice)))
  .addSubcommand((s) => s
    .setName('rol')
    .setDescription('Elige el rol para una función')
    .addStringOption((o) => o.setName('funcion').setDescription('Para qué se usará').setRequired(true).setAutocomplete(true))
    .addRoleOption((o) => o.setName('rol').setDescription('Déjalo vacío para quitarlo')));

function panel({ registro, ajustes }) {
  const listar = (items, leer, prefijo) => items
    .map(({ clave, nombre }) => `**${nombre}:** ${leer(clave) ? `<${prefijo}${leer(clave)}>` : 'sin definir'}`)
    .join('\n') || 'Nada que configurar';

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('Configuración')
    .addFields(
      { name: 'Canales', value: listar(registro.canales(), ajustes.canal, '#') },
      { name: 'Roles', value: listar(registro.roles(), ajustes.rol, '@&') },
      {
        name: 'Módulos',
        value: registro.modulos
          .map((m) => `**${m.nombre}:** ${ajustes.moduloActivo(m) ? 'activo' : 'desactivado'}`)
          .join('\n'),
      },
    );

  const opcionales = registro.modulos.filter((m) => !m.siempreActivo);
  const components = opcionales.length
    ? [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
      .setCustomId('base:modulos')
      .setPlaceholder('Todos los módulos opcionales desactivados')
      .setMinValues(0)
      .setMaxValues(opcionales.length)
      .addOptions(opcionales.map((m) => ({
        label: m.nombre,
        description: m.descripcion.slice(0, 100),
        value: m.id,
        default: ajustes.moduloActivo(m),
      }))))]
    : [];
  return { embeds: [embed], components, allowedMentions: { parse: [] } };
}

export const alternarModulos = {
  nivel: 'admin',
  async ejecutar(i, ctx) {
    await i.deferUpdate();
    for (const modulo of ctx.registro.modulos) {
      if (!modulo.siempreActivo) ctx.ajustes.activarModulo(modulo.id, i.values.includes(modulo.id));
    }
    await i.editReply(panel(ctx));
    await publicarComandos(ctx);
  },
};

export default {
  nivel: 'admin',
  datos,

  async autocompletar(i, { registro }) {
    const opciones = i.options.getSubcommand() === 'canal' ? registro.canales() : registro.roles();
    const texto = i.options.getFocused().toLowerCase();
    await i.respond(opciones
      .filter((o) => o.nombre.toLowerCase().includes(texto))
      .slice(0, 25)
      .map((o) => ({ name: o.nombre, value: o.clave })));
  },

  async ejecutar(i, ctx) {
    const { registro, ajustes } = ctx;
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const responder = (content) => i.editReply({ content, allowedMentions: { parse: [] } });
    const sub = i.options.getSubcommand();
    if (sub === 'ver') return i.editReply(panel(ctx));

    const esCanal = sub === 'canal';
    const clave = i.options.getString('funcion', true);
    const funcion = (esCanal ? registro.canales() : registro.roles()).find((f) => f.clave === clave);
    if (!funcion) return responder('Elige una función de la lista.');

    const elegido = esCanal ? i.options.getChannel('canal') : i.options.getRole('rol');
    if (esCanal && elegido) {
      const esVoz = elegido.type === ChannelType.GuildVoice;
      if (esVoz !== Boolean(funcion.voz)) return responder(`Para **${funcion.nombre}** elige un canal de ${funcion.voz ? 'voz' : 'texto'}.`);
      const bot = i.guild.members.me;
      const faltan = funcion.voz ? funcion.voz(elegido, bot) : permisosFaltantes(elegido, bot, { embed: true });
      if (faltan.length) return responder(`Me faltan permisos en ${elegido}: ${faltan.join(', ')}.`);
    }
    if (!esCanal && elegido?.id === i.guildId) return responder('No se puede usar @everyone.');
    // Los roles que el bot reparte solo no pueden dar poderes.
    if (!esCanal && elegido && funcion.asignable) {
      const no = rolNoAsignable(elegido, i.guild.members.me);
      if (no) return responder(no);
    }

    if (esCanal) ajustes.guardarCanal(clave, elegido?.id);
    else ajustes.guardarRol(clave, elegido?.id);
    return responder(elegido ? `**${funcion.nombre}** ahora es ${elegido}.` : `**${funcion.nombre}** quedó sin definir.`);
  },
};
