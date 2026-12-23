import { barajar } from '../../nucleo/util.js';

// Las reglas de la versión web: línea de tiempo por equipo y gana el primero que junta META cartas.
export const META = 10;
const FRESCAS = 60;

/**
 * Lugares que se ofrecen, como rangos de años con los bordes incluidos. Igual que en la web:
 * hay hueco entre años distintos, aunque sean seguidos, y solo se juntan las cartas del mismo año.
 */
export function lugares(linea) {
  const anios = [...new Set(linea.map((c) => c.year))];
  return [
    { desde: -Infinity, hasta: anios[0], texto: `${anios[0]} o antes` },
    ...anios.slice(1).map((hasta, n) => ({ desde: anios[n], hasta, texto: `Entre ${anios[n]} y ${hasta}` })),
    { desde: anios.at(-1), hasta: Infinity, texto: `${anios.at(-1)} o después` },
  ];
}

export const cabe = (lugar, anio) => lugar.desde <= anio && anio <= lugar.hasta;

export function agregar(linea, carta) {
  const n = linea.findIndex((c) => c.year > carta.year);
  linea.splice(n < 0 ? linea.length : n, 0, carta);
}

/** Baraja con las no jugadas arriba (al final, de donde se saca). Si quedan pocas, parte de cero. */
export function armarMazo(canciones, jugadas) {
  const nuevas = canciones.filter((c) => !jugadas.has(c.id));
  if (nuevas.length < Math.min(FRESCAS, canciones.length)) {
    for (const c of canciones) jugadas.delete(c.id);
    return barajar(canciones);
  }
  return [...barajar(canciones.filter((c) => jugadas.has(c.id))), ...barajar(nuevas)];
}
