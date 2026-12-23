import { PermissionFlagsBits as P } from 'discord.js';

const PERMISO_BOT = {
  timeout: [P.ModerateMembers, 'Aislar temporalmente a miembros'],
  kick: [P.KickMembers, 'Expulsar miembros'],
  ban: [P.BanMembers, 'Banear miembros'],
};

const supera = (a, b) => a.roles.highest.comparePositionTo(b.roles.highest) > 0;

/**
 * Devuelve por qué no se puede sancionar, o null si se puede.
 * `miembro` es null cuando la persona ya no está en el servidor.
 */
export function impedimento({ guild, moderador, usuario, miembro, accion }) {
  const bot = guild.members.me;
  if (usuario.id === moderador.id) return 'No puedes sancionarte a ti mismo.';
  if (usuario.id === bot.id) return 'No me puedo sancionar a mí mismo.';
  if (usuario.id === guild.ownerId) return 'No se puede sancionar al dueño del servidor.';
  if (usuario.bot && ['advertencia', 'timeout'].includes(accion)) return 'Eso no se puede usar con bots.';

  if (miembro && moderador.id !== guild.ownerId && !supera(moderador, miembro)) {
    return 'Esa persona tiene un rol igual o superior al tuyo.';
  }

  const [permiso, nombre] = PERMISO_BOT[accion] ?? [];
  if (!permiso) return null;
  if (!bot.permissions.has(permiso)) return `Me falta el permiso **${nombre}**.`;
  if (miembro && !supera(bot, miembro)) {
    return 'Mi rol está igual o más abajo que el de esa persona. Súbelo en Ajustes del servidor > Roles.';
  }
  if (accion === 'timeout' && miembro?.permissions.has(P.Administrator)) {
    return 'Discord no permite el timeout a administradores.';
  }
  return null;
}
