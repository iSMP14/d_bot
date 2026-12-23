import { randomBytes } from 'node:crypto';
import { tieneNivel } from './permisos.js';
import { avisoPrivado } from './respuestas.js';

const INACTIVA_MS = 60 * 60_000;

/** Partidas en memoria: si el bot se reinicia, se pierden, y sus botones avisan que terminaron. */
export function crearPartidas() {
  const mapa = new Map();
  return {
    crear(datos) {
      const p = { id: randomBytes(4).toString('hex'), usada: Date.now(), ...datos };
      mapa.set(p.id, p);
      return p;
    },
    ver(id) {
      const p = mapa.get(id);
      if (p) p.usada = Date.now();
      return p ?? null;
    },
    enCanal: (canal) => [...mapa.values()].find((p) => p.canal === canal) ?? null,
    borrar: (id) => mapa.delete(id),
    limpiar(ahora = Date.now()) {
      for (const p of mapa.values()) if (ahora - p.usada > INACTIVA_MS) mapa.delete(p.id);
    },
  };
}

/** Componente que busca su partida por el primer dato del customId. */
export const conPartida = (partidas, fn) => ({
  nivel: 'todos',
  ejecutar(i, ctx, [id, ...datos]) {
    const p = partidas.ver(id);
    if (!p) return avisoPrivado(i, 'Esta partida ya terminó.');
    return fn(i, p, datos, ctx);
  },
});

export const manda = (i, p, ctx) => p.creador === i.user.id || tieneNivel(i, 'staff', ctx.ajustes);

/** Une o saca a quien presiona. Devuelve un texto si no se pudo. */
export function alternarJugador(i, p, maximo) {
  if (p.jugadores.has(i.user.id)) p.jugadores.delete(i.user.id);
  else if (p.jugadores.size >= maximo) return 'La partida está completa.';
  else p.jugadores.set(i.user.id, i.member.displayName);
  return null;
}
