import { Events, GatewayIntentBits, Partials } from 'discord.js';
import { permisosFaltantes } from '../../nucleo/mensajeria.js';
import { unico } from '../../nucleo/util.js';

const EMOJI = '⭐';
const MINIMO = 3;

export function almacen(db) {
  const marcar = db.prepare('INSERT OR IGNORE INTO destacados VALUES (?, ?)');
  const borrar = db.prepare('DELETE FROM destacados WHERE mensaje = ?');
  return { marcar: (id) => marcar.run(id, Date.now()).changes === 1, borrar: (id) => borrar.run(id) };
}

export async function alReaccionar(ctx, reaccion) {
  if (reaccion.emoji.name !== EMOJI) return;
  const id = ctx.ajustes.canal('destacados');
  if (!id || reaccion.message.channelId === id) return;
  if (reaccion.partial) await reaccion.fetch();
  if (reaccion.count < MINIMO) return;
  const mensaje = reaccion.message.partial ? await reaccion.message.fetch() : reaccion.message;
  // La propia estrella del autor no cuenta.
  const usuarios = await reaccion.users.fetch();
  if (usuarios.filter((u) => !u.bot && u.id !== mensaje.author.id).size < MINIMO) return;

  // Lo de un canal privado o +18 no puede terminar en uno que ve más gente.
  const origen = mensaje.channel;
  const { guild } = mensaje;
  const base = origen.isThread() ? origen.parent : origen;
  if (!base?.permissionsFor(guild.roles.everyone)?.has('ViewChannel') || base.nsfw || origen.type === 12) return;

  const destino = await guild.channels.fetch(id).catch(() => null);
  if (!destino || permisosFaltantes(destino, guild.members.me).length) return;
  const bd = unico(ctx.db, almacen);
  if (!bd.marcar(mensaje.id)) return;
  try {
    // Se reenvía en vez de copiar: así no hace falta leer el contenido de los mensajes.
    await mensaje.forward(destino);
  } catch (error) {
    bd.borrar(mensaje.id);
    throw error;
  }
}

export default {
  id: 'destacados',
  nombre: 'Destacados',
  descripcion: `Reenvía los mensajes que juntan ${MINIMO} ${EMOJI}`,
  intents: [GatewayIntentBits.GuildMessages, GatewayIntentBits.GuildMessageReactions],
  partials: [Partials.Message, Partials.Reaction, Partials.User],
  canales: [{ clave: 'destacados', nombre: 'Destacados' }],
  eventos: [{ nombre: Events.MessageReactionAdd, ejecutar: alReaccionar }],
};
