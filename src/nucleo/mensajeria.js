import { EmbedBuilder, PermissionFlagsBits as P } from 'discord.js';

export const COLOR = 0x5865f2;
export const LIMITE_TEXTO = 2000;

/** Permisos que faltan para escribir en un canal (o hilo). */
export function permisosFaltantes(canal, quien, { embed = false, archivos = false } = {}) {
  const requeridos = [
    [P.ViewChannel, 'Ver canal'],
    canal.isThread?.()
      ? [P.SendMessagesInThreads, 'Enviar mensajes en hilos']
      : [P.SendMessages, 'Enviar mensajes'],
    ...(embed ? [[P.EmbedLinks, 'Insertar enlaces']] : []),
    ...(archivos ? [[P.AttachFiles, 'Adjuntar archivos']] : []),
  ];
  const permisos = canal.permissionsFor(quien);
  return requeridos.filter(([bit]) => !permisos?.has(bit)).map(([, nombre]) => nombre);
}

/**
 * Punto único para que cualquier módulo envíe mensajes a un canal.
 * Por defecto solo se avisa a usuarios mencionados: @everyone y roles requieren `mencionesMasivas`.
 */
export async function enviarACanal(canal, {
  texto, titulo, embed = false, mencionesMasivas = false, miniatura, aviso, components, archivos = [],
}) {
  const allowedMentions = { parse: mencionesMasivas ? ['users', 'roles', 'everyone'] : ['users'] };
  // Discord los descarga de nuevo en cada envío; el nombre se limpia para poder usarlo en attachment://.
  const files = archivos.map((a, n) => ({ attachment: a.url, name: `${n + 1}-${a.name.replace(/[^\w.-]/g, '_')}` }));
  if (!embed) return canal.send({ content: texto || undefined, allowedMentions, components, files });
  const tarjeta = new EmbedBuilder().setColor(COLOR);
  if (texto) tarjeta.setDescription(texto);
  if (titulo) tarjeta.setTitle(titulo);
  if (miniatura) tarjeta.setThumbnail(miniatura);
  const imagen = archivos.findIndex((a) => a.contentType?.startsWith('image/'));
  if (imagen >= 0) tarjeta.setImage(`attachment://${files[imagen].name}`);
  // Las menciones dentro de una tarjeta no notifican: `aviso` va fuera de ella.
  return canal.send({ content: aviso, embeds: [tarjeta], allowedMentions, components, files });
}

/** Deja constancia en el canal de registros, si está configurado. Nunca lanza. */
export function crearBitacora({ client, guildId, ajustes, log }) {
  return async function bitacora(titulo, texto) {
    const id = ajustes.canal('registros');
    if (!id) return;
    try {
      const guild = client.guilds.cache.get(guildId);
      const canal = await guild?.channels.fetch(id);
      if (!canal) return;
      const tarjeta = new EmbedBuilder()
        .setColor(COLOR).setTitle(titulo).setDescription(texto.slice(0, 4000)).setTimestamp();
      await canal.send({ embeds: [tarjeta], allowedMentions: { parse: [] } });
    } catch (error) {
      log.warn({ err: error }, 'No se pudo escribir en el canal de registros');
    }
  };
}
