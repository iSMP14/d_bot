import { RISA } from './diccionario.js';

// Cómo suena cada ánimo: velocidad y altura de la voz. Se afinan acá, a oído.
export const TONOS = {
  risa: ['--rate=+15%', '--pitch=+25Hz'],
  pena: ['--rate=-20%', '--pitch=-15Hz'],
  grito: ['--rate=+10%', '--pitch=+15Hz', '--volume=+30%'],
};

// ponytail: reglas fijas sobre el mensaje, sin entender la conversación ni el sarcasmo; para eso haría falta una IA.
/** El ánimo de un mensaje tal como se escribió (antes de limpiarlo), o null si va con la voz normal. */
export function tonoDe(mensaje) {
  const texto = mensaje.replace(/https?:\/\/\S+|<a?:\w+:\d+>/g, ' ');
  const palabras = texto.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (/[😂🤣😆😹💀]/u.test(texto) || palabras.some((p) => /^xd+$/i.test(p) || (p.length >= 4 && RISA.test(p)))) return 'risa';
  if (/[😢😭😞😔🥺💔]|:['’]?\(|(?<![\p{L}\p{N}])(?:t[._]?t|snif)(?![\p{L}\p{N}])/iu.test(texto)) return 'pena';
  const letras = palabras.join('').replace(/\P{L}/gu, '');
  if (/!{2,}|[😡🤬]/u.test(texto) || (letras.length >= 5 && letras === letras.toUpperCase())) return 'grito';
  return null;
}
