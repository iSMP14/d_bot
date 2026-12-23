import { barajar } from '../../nucleo/util.js';

// Las reglas de la versión web: línea de tiempo por equipo y gana el primero que junta META cartas.
export const META = 10;
const FRESCAS = 60;

/**
 * Lugares que se ofrecen, como rangos de años con los bordes incluidos.
 * Las cartas de años iguales o seguidos forman un grupo sin huecos; si el grupo abarca 3 años o más,
 * se ofrece también su interior, o un año del medio no tendría dónde ir.
 */
export function lugares(linea) {
  const grupos = [];
  for (const { year } of linea) {
    const g = grupos.at(-1);
    if (g && year - g.hasta <= 1) g.hasta = year;
    else grupos.push({ desde: year, hasta: year });
  }
  const r = [{ desde: -Infinity, hasta: grupos[0].desde, texto: `${grupos[0].desde} o antes` }];
  const entre = (desde, hasta) => r.push({ desde, hasta, texto: `Entre ${desde} y ${hasta}` });
  grupos.forEach((g, n) => {
    if (g.hasta - g.desde >= 2) entre(g.desde, g.hasta);
    if (grupos[n + 1]) entre(g.hasta, grupos[n + 1].desde);
  });
  return [...r, { desde: grupos.at(-1).hasta, hasta: Infinity, texto: `${grupos.at(-1).hasta} o después` }];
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
