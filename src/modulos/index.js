import base from './base/index.js';
import comunidad from './comunidad/index.js';
import cumples from './cumples/index.js';
import destacados from './destacados/index.js';
import economia from './economia/index.js';
import gaming from './gaming/index.js';
import hitster from './hitster/index.js';
import juegos from './juegos/index.js';
import mensajes from './mensajes/index.js';
import moderacion from './moderacion/index.js';
import niveles from './niveles/index.js';
import musica from './musica/index.js';
import nsfw from './nsfw/index.js';
import participacion from './participacion/index.js';
import proteccion from './proteccion/index.js';
import tickets from './tickets/index.js';
import tts from './tts/index.js';
import utilidades from './utilidades/index.js';
import voz from './voz/index.js';

// Para sumar un módulo: crea su carpeta y agrégalo acá. El orden es el de /ayuda.
export const modulos = [
  base, mensajes, moderacion, comunidad, participacion, tickets, cumples, destacados,
  gaming, voz, tts, musica, proteccion, niveles, economia, utilidades, juegos, nsfw, hitster,
];
