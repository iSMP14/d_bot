import { PermissionFlagsBits } from 'discord.js';

export const NIVELES = { todos: 'Todos', staff: 'Staff', admin: 'Administración' };

const esAdmin = (i) => i.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ?? false;

/** admin = "Gestionar servidor". staff = el rol elegido en /config rol, o admin. */
export function tieneNivel(interaccion, nivel, ajustes) {
  if (nivel === 'todos') return true;
  if (esAdmin(interaccion)) return true;
  if (nivel !== 'staff') return false;
  const rolStaff = ajustes.rol('staff');
  return Boolean(rolStaff && interaccion.member?.roles?.cache?.has(rolStaff));
}
