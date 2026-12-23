import { randomBytes } from 'node:crypto';
import { MessageFlags } from 'discord.js';
import { tieneNivel } from './permisos.js';

const LENTO_MS = 2000;

const privado = (content) => ({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

async function responder(i, content) {
  if (i.deferred && !i.replied) return i.editReply({ content });
  if (i.deferred || i.replied) return i.followUp(privado(content));
  return i.reply(privado(content));
}

/**
 * Atiende todas las interacciones: valida servidor, módulo activo y permisos, y captura errores.
 * Botones, menús y formularios usan customId "modulo:accion:dato".
 */
export function crearDespachador(ctx) {
  const { guildId, registro, ajustes, log } = ctx;

  function resolver(i) {
    if (i.isChatInputCommand() || i.isAutocomplete()) {
      const comando = registro.comando(i.commandName);
      if (!comando) return null;
      return {
        nombre: `/${i.commandName}`,
        modulo: comando.modulo,
        nivel: comando.nivel,
        correr: i.isAutocomplete() ? comando.autocompletar : comando.ejecutar,
      };
    }
    if (i.isMessageComponent() || i.isModalSubmit()) {
      const [idModulo, accion, ...datos] = i.customId.split(':');
      const modulo = registro.modulo(idModulo);
      const componente = modulo?.componentes?.[accion];
      if (!componente) return null;
      return {
        nombre: i.customId,
        modulo,
        nivel: componente.nivel,
        correr: (inter, c) => componente.ejecutar(inter, c, datos),
      };
    }
    return null;
  }

  async function atender(i) {
    if (i.guildId !== guildId) {
      if (i.isRepliable()) await i.reply(privado('Este bot solo funciona en su servidor.')).catch(() => {});
      return;
    }
    let accion;
    try {
      accion = resolver(i);
      const permitido = accion?.correr
        && ajustes.moduloActivo(accion.modulo)
        && tieneNivel(i, accion.nivel, ajustes);

      if (i.isAutocomplete()) {
        if (permitido) await accion.correr(i, ctx);
        else await i.respond([]);
        return;
      }
      if (!accion?.correr) return void (await responder(i, 'Esa opción ya no existe.'));
      if (!ajustes.moduloActivo(accion.modulo)) {
        return void (await responder(i, `El módulo **${accion.modulo.nombre}** está desactivado.`));
      }
      if (!permitido) return void (await responder(i, 'No tienes permiso para usar esto.'));
      await accion.correr(i, ctx);
    } catch (error) {
      const codigo = randomBytes(3).toString('hex').toUpperCase();
      const nombre = accion?.nombre ?? 'interacción';
      log.error({ err: error, codigo, nombre, usuario: i.user?.id }, 'Falló una interacción');
      if (i.isRepliable()) {
        await responder(i, `Algo falló. Avísale al staff con el código \`${codigo}\`.`).catch(() => {});
      }
      await ctx.bitacora(`Error ${codigo}`, `**${nombre}** usado por <@${i.user?.id}>\n\`${error.message}\``);
    }
  }

  // Discord descarta la respuesta si pasan más de 3 s. Esto separa la demora de llegada de la propia.
  return async function despachar(i) {
    const inicio = Date.now();
    const llegada = inicio - i.createdTimestamp;
    await atender(i);
    const proceso = Date.now() - inicio;
    // `ping` es la última medición de la conexión por la que Discord avisa: ayuda a ubicar la demora.
    const tiempos = { nombre: i.commandName ?? i.customId.split(':', 2).join(':'), llegada, proceso, ping: i.client?.ws?.ping };
    if (llegada + proceso > LENTO_MS) log.warn(tiempos, 'Interacción lenta');
    else log.info(tiempos, 'Interacción');
  };
}
