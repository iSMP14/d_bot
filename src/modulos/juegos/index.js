import { ahorcado, elegirLetra, partidasAhorcado } from './ahorcado.js';
import { cita } from './citas.js';
import { gato, jugarGato, partidasGato } from './gato.js';
import { botonesImpostor, impostor, partidasImpostor } from './impostor.js';
import { partidasTrivia, responderTrivia, trivia } from './trivia.js';

export default {
  id: 'juegos',
  nombre: 'Juegos',
  descripcion: 'Trivia, ahorcado, gato, impostor y citas del servidor',
  comandos: [trivia, ahorcado, gato, impostor, cita],
  componentes: { trivia: responderTrivia, letra: elegirLetra, gato: jugarGato, ...botonesImpostor },
  tareas: [{
    nombre: 'partidas abandonadas',
    cada: 600_000,
    ejecutar: () => [partidasTrivia, partidasAhorcado, partidasGato, partidasImpostor].forEach((p) => p.limpiar()),
  }],
};
