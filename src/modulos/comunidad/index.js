import { Events, GatewayIntentBits } from 'discord.js';
import bienvenida, { alEntrar, guardarTexto } from './bienvenida.js';
import panelRoles, { alternarRol, publicarPanel } from './roles.js';

export default {
  id: 'comunidad',
  nombre: 'Comunidad',
  descripcion: 'Bienvenida, rol de entrada y roles por botones',
  intents: [GatewayIntentBits.GuildMembers],
  canales: [{ clave: 'bienvenida', nombre: 'Bienvenida' }],
  roles: [{ clave: 'nuevos', nombre: 'Rol de entrada', asignable: true }],
  comandos: [bienvenida, panelRoles],
  componentes: { bienvenida: guardarTexto, panel: publicarPanel, rol: alternarRol },
  eventos: [{ nombre: Events.GuildMemberAdd, ejecutar: alEntrar }],
};
