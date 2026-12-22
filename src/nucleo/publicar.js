import { createHash } from 'node:crypto';

/** Publica los comandos en el servidor solo si cambiaron desde la última vez. */
export async function publicarComandos({ client, guildId, registro, ajustes, log }) {
  const datos = registro.comandosActivos().map((c) => c.datos.toJSON());
  const huella = createHash('sha256')
    .update(`${client.application.id}:${guildId}:${JSON.stringify(datos)}`)
    .digest('hex');
  if (ajustes.obtener('comandos:huella') === huella) return false;
  await client.application.commands.set(datos, guildId);
  ajustes.guardar('comandos:huella', huella);
  log.info({ total: datos.length }, 'Comandos publicados');
  return true;
}
