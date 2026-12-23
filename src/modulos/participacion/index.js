import encuesta from './encuesta.js';
import sorteo, { participar, revisarSorteos } from './sorteos.js';
import sugerir, { botones } from './sugerencias.js';

export default {
  id: 'participacion',
  nombre: 'Participación',
  descripcion: 'Encuestas, sorteos y sugerencias',
  canales: [{ clave: 'sugerencias', nombre: 'Sugerencias' }],
  comandos: [encuesta, sorteo, sugerir],
  componentes: { sorteo: participar, ...botones },
  tareas: [{ nombre: 'sorteos', cada: 30_000, ejecutar: revisarSorteos }],
};
