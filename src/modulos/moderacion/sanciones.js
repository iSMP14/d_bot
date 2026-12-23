export const TIPOS = {
  advertencia: 'Advertencia',
  timeout: 'Timeout',
  fin_timeout: 'Fin del timeout',
  kick: 'Expulsión',
  ban: 'Ban',
  desban: 'Fin del ban',
};

/** Historial de sanciones. Nada se borra: una sanción equivocada se anula y queda a la vista. */
export function crearSanciones(db) {
  const insertar = db.prepare(
    'INSERT INTO sanciones (usuario, moderador, tipo, motivo, minutos, creada) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const buscar = db.prepare('SELECT * FROM sanciones WHERE id = ?');
  const ultimas = db.prepare('SELECT * FROM sanciones WHERE usuario = ? ORDER BY id DESC LIMIT ?');
  const contar = db.prepare(
    'SELECT tipo, COUNT(*) AS total FROM sanciones WHERE usuario = ? AND anulada IS NULL GROUP BY tipo',
  );
  const anular = db.prepare('UPDATE sanciones SET anulada = ?, anulada_por = ? WHERE id = ? AND anulada IS NULL');

  return {
    registrar({ usuario, moderador, tipo, motivo, minutos = null }) {
      return Number(insertar.run(usuario, moderador, tipo, motivo, minutos, Date.now()).lastInsertRowid);
    },
    buscar: (id) => buscar.get(id) ?? null,
    ultimas: (usuario, limite = 10) => ultimas.all(usuario, limite),
    totales: (usuario) => Object.fromEntries(contar.all(usuario).map((f) => [f.tipo, f.total])),
    anular: (id, por) => anular.run(Date.now(), por, id).changes === 1,
  };
}

const cache = new WeakMap();
/** Una sola instancia por base de datos. */
export function sancionesDe(ctx) {
  if (!cache.has(ctx.db)) cache.set(ctx.db, crearSanciones(ctx.db));
  return cache.get(ctx.db);
}
