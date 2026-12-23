import { GatewayIntentBits } from 'discord.js';
import armar, { botones, cerrarViejos } from './armar.js';
import equipos from './equipos.js';
import torneo, { botonesTorneo } from './torneos.js';

export default {
  id: 'gaming',
  nombre: 'Gaming',
  descripcion: 'Buscar gente, equipos al azar y torneos',
  intents: [GatewayIntentBits.GuildVoiceStates],
  comandos: [armar, equipos, torneo],
  componentes: { ...botones, ...botonesTorneo },
  tareas: [{ nombre: 'grupos viejos', cada: 600_000, ejecutar: cerrarViejos }],
};
