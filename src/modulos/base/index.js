import { GatewayIntentBits } from 'discord.js';
import config, { alternarModulos } from './config.js';
import ayuda from './ayuda.js';
import ping from './ping.js';

export default {
  id: 'base',
  nombre: 'Base',
  descripcion: 'Configuración, ayuda y estado del bot',
  siempreActivo: true,
  intents: [GatewayIntentBits.Guilds],
  canales: [{ clave: 'registros', nombre: 'Registros' }],
  roles: [{ clave: 'staff', nombre: 'Staff' }],
  comandos: [config, ayuda, ping],
  componentes: { modulos: alternarModulos },
};
