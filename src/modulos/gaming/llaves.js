import { barajar } from '../../nucleo/util.js';

/**
 * Eliminación directa. Cada ronda es una lista de partidos { a, b, gana }.
 * Si no hay una potencia de 2, los pases libres se reparten en la primera ronda (b: null).
 */
export function crearLlaves(personas) {
  const orden = barajar(personas);
  const tamano = 2 ** Math.ceil(Math.log2(orden.length));
  const libres = tamano - orden.length;
  const primera = [];
  for (let n = 0; n < tamano / 2; n++) {
    const a = orden.shift();
    primera.push(n < libres ? { a, b: null, gana: a } : { a, b: orden.shift(), gana: null });
  }
  const rondas = [primera];
  avanzar(rondas);
  return rondas;
}

function avanzar(rondas) {
  const ultima = rondas.at(-1);
  if (ultima.length === 1 || ultima.some((p) => !p.gana)) return;
  const siguiente = [];
  for (let n = 0; n < ultima.length; n += 2) siguiente.push({ a: ultima[n].gana, b: ultima[n + 1].gana, gana: null });
  rondas.push(siguiente);
}

/** El primer partido sin resultado, o null si terminó. */
export function pendiente(rondas) {
  const n = rondas.at(-1).findIndex((p) => !p.gana);
  return n === -1 ? null : { ronda: rondas.length - 1, partido: n, ...rondas.at(-1)[n] };
}

export function registrar(rondas, ronda, partido, gana) {
  const p = rondas[ronda]?.[partido];
  if (!p || p.gana || ronda !== rondas.length - 1 || ![p.a, p.b].includes(gana)) return false;
  p.gana = gana;
  avanzar(rondas);
  return true;
}

export const campeon = (rondas) => (rondas.at(-1).length === 1 ? rondas.at(-1)[0].gana : null);

export function nombreRonda(partidos) {
  return { 1: 'Final', 2: 'Semifinal', 4: 'Cuartos de final', 8: 'Octavos de final' }[partidos] ?? `Ronda de ${partidos * 2}`;
}
