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

/** Convierte una fecha y hora de Chile a milisegundos, con el horario de verano que corresponda. */
export function chileAMs({ anio, mes, dia, hora, minuto }) {
  const buscado = Date.UTC(anio, mes - 1, dia, hora, minuto);
  let ms = buscado;
  // Dos pasadas bastan: la segunda corrige cuando el primer intento cae al otro lado de un cambio de hora.
  for (let n = 0; n < 2; n++) {
    const c = ahoraEnChile(new Date(ms));
    ms += buscado - Date.UTC(c.anio, c.mes - 1, c.dia, c.hora, new Date(ms).getUTCMinutes());
  }
  return ms;
}

/** "2h", "25/12 21:00" o "21:00" (hoy, o mañana si ya pasó). Devuelve milisegundos o null. */
export function leerMomento(texto, ahora = Date.now()) {
  const minutos = leerDuracion(texto);
  if (minutos) return ahora + minutos * 60_000;
  const m = /^(?:(\d{1,2})[/-](\d{1,2})\s+)?(\d{1,2}):(\d{2})$/.exec(texto.trim());
  if (!m) return null;
  const hoy = ahoraEnChile(new Date(ahora));
  const [dia, mes, hora, minuto] = [m[1] ?? hoy.dia, m[2] ?? hoy.mes, m[3], m[4]].map(Number);
  if (mes < 1 || mes > 12 || hora > 23 || minuto > 59 || dia < 1) return null;
  const armar = (anio) => (dia <= new Date(Date.UTC(anio, mes, 0)).getUTCDate() ? chileAMs({ anio, mes, dia, hora, minuto }) : null);
  const ms = armar(hoy.anio);
  if (ms && ms > ahora) return ms;
  if (m[1]) return armar(hoy.anio + 1);
  const manana = new Date(Date.UTC(hoy.anio, hoy.mes - 1, hoy.dia + 1));
  return chileAMs({ anio: manana.getUTCFullYear(), mes: manana.getUTCMonth() + 1, dia: manana.getUTCDate(), hora, minuto });
}

/** Próxima vez de algo que se repite cada tantos minutos, saltando las que ya pasaron. Los días respetan el horario de verano. */
export function siguiente(cuando, minutos, ahora = Date.now()) {
  if (minutos % 1440) return cuando + Math.max(1, Math.ceil((ahora - cuando + 1) / (minutos * 60_000))) * minutos * 60_000;
  const c = ahoraEnChile(new Date(cuando));
  const minuto = new Date(cuando).getUTCMinutes();
  const paso = minutos / 1440;
  // Salta casi hasta hoy de una vez; el ciclo solo ajusta la última vuelta.
  let dia = c.dia + Math.max(0, Math.floor((ahora - cuando) / (minutos * 60_000)) - 1) * paso;
  let ms = cuando;
  while (ms <= ahora) {
    dia += paso;
    ms = chileAMs({ anio: c.anio, mes: c.mes, dia, hora: c.hora, minuto });
  }
  return ms;
}

/** "1d", "7d", "12h"… en minutos, entre 30 minutos y un año. Vacío es null; algo que no se entiende, NaN. */
export function leerRepeticion(texto) {
  if (!texto?.trim()) return null;
  const minutos = leerDuracion(texto);
  return minutos >= 30 && minutos <= 366 * 1440 ? minutos : NaN;
}

/** 1440 → "cada 1 día", 90 → "cada 90 min". */
export function cadaCuanto(minutos) {
  if (minutos % 1440 === 0) return `cada ${plural(minutos / 1440, 'día', 'días')}`;
  if (minutos % 60 === 0) return `cada ${minutos / 60} h`;
  return `cada ${minutos} min`;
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
