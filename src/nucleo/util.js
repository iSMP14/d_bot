import { randomInt } from 'node:crypto';

export const ZONA = 'America/Santiago';

export const elegir = (lista) => lista[randomInt(lista.length)];

/** Copia desordenada (Fisher-Yates). */
export function barajar(lista) {
  const copia = [...lista];
  for (let n = copia.length - 1; n > 0; n--) {
    const m = randomInt(n + 1);
    [copia[n], copia[m]] = [copia[m], copia[n]];
  }
  return copia;
}

const UNIDADES = { m: 1, min: 1, h: 60, d: 1440 };

/** "10m", "2h", "1d" o "1h30m" en minutos. Devuelve null si no se entiende. */
export function leerDuracion(texto) {
  const limpio = texto.toLowerCase().replace(/\s+/g, '');
  if (!/^(\d{1,5}(min|m|h|d))+$/.test(limpio)) return null;
  return [...limpio.matchAll(/(\d+)(min|m|h|d)/g)].reduce((t, [, n, u]) => t + Number(n) * UNIDADES[u], 0) || null;
}

/** Fecha y hora en Chile, sin depender de la zona del servidor. */
export function ahoraEnChile(fecha = new Date()) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23',
  }).formatToParts(fecha).map((p) => [p.type, Number(p.value)]));
  return { anio: partes.year, mes: partes.month, dia: partes.day, hora: partes.hour };
}

export const marca = (ms, estilo = 'R') => `<t:${Math.floor(ms / 1000)}:${estilo}>`;
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

const instancias = new WeakMap();
/** Una sola instancia de cada almacén por base de datos. */
export function unico(db, crear) {
  if (!instancias.has(db)) instancias.set(db, new Map());
  const mapa = instancias.get(db);
  if (!mapa.has(crear)) mapa.set(crear, crear(db));
  return mapa.get(crear);
}

/** Corre varias escrituras como una sola: o quedan todas o ninguna. */
export function transaccion(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
