import { PermissionFlagsBits as P } from 'discord.js';

export const NIVELES = { todos: 'Todos', staff: 'Staff', admin: 'Administración' };

const esAdmin = (i) => i.memberPermissions?.has(P.ManageGuild) ?? false;

/** admin = "Gestionar servidor". staff = el rol elegido en /config rol, o admin. */
export function tieneNivel(interaccion, nivel, ajustes) {
  if (nivel === 'todos') return true;
  if (esAdmin(interaccion)) return true;
  if (nivel !== 'staff') return false;
  const rolStaff = ajustes.rol('staff');
  return Boolean(rolStaff && interaccion.member?.roles?.cache?.has(rolStaff));
}

const PODERES = [
  P.Administrator, P.ManageGuild, P.ManageRoles, P.ManageChannels, P.ManageMessages, P.ManageThreads,
  P.ManageWebhooks, P.ManageNicknames, P.ManageEvents, P.ManageGuildExpressions, P.ViewAuditLog,
  P.KickMembers, P.BanMembers, P.ModerateMembers, P.MuteMembers, P.DeafenMembers, P.MoveMembers,
  P.MentionEveryone,
];

/** Por qué el bot no debe repartir un rol por su cuenta, o null si puede. */
export function rolNoAsignable(rol, bot) {
  if (rol.id === rol.guild.id) return '@everyone no se puede asignar.';
  if (rol.managed) return `${rol} pertenece a un bot o a una integración.`;
  if (PODERES.some((p) => rol.permissions.has(p))) {
    return `${rol} tiene permisos de moderación o administración: hay que darlo a mano.`;
  }
  if (!bot.permissions.has(P.ManageRoles)) return 'Me falta el permiso **Gestionar roles**.';
  if (bot.roles.highest.comparePositionTo(rol) <= 0) return `${rol} está igual o más arriba que mi rol.`;
  return null;
}
