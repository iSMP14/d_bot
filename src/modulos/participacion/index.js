import confesar, { recibirConfesion } from './confesiones.js';
import encuesta from './encuesta.js';
import sorteo, { participar, revisarSorteos } from './sorteos.js';
import sugerir, { botones } from './sugerencias.js';

export default {
  id: 'participacion',
  nombre: 'Participación',
  descripcion: 'Encuestas, sorteos, sugerencias y confesiones anónimas',
  canales: [{ clave: 'sugerencias', nombre: 'Sugerencias' }, { clave: 'confesiones', nombre: 'Confesiones' }],
  comandos: [encuesta, sorteo, sugerir, confesar],
  componentes: { sorteo: participar, confesion: recibirConfesion, ...botones },
  tareas: [{ nombre: 'sorteos', cada: 30_000, ejecutar: revisarSorteos }],
};
