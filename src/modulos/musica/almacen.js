const GUARDADAS = 2000;

/** Canciones favoritas de cada persona e historial de lo que ha sonado. */
export function almacen(db) {
  const gusta = db.prepare('INSERT OR IGNORE INTO musica_favoritas VALUES (?, ?, ?, ?, ?)');
  const noGusta = db.prepare('DELETE FROM musica_favoritas WHERE usuario = ? AND url = ?');
  const sono = db.prepare('INSERT INTO musica_historial (usuario, url, titulo, segundos, creada) VALUES (?, ?, ?, ?, ?)');
  const podar = db.prepare('DELETE FROM musica_historial WHERE id <= ?');
  const consultas = {
    favoritas: db.prepare('SELECT * FROM musica_favoritas WHERE usuario = ? ORDER BY creada DESC, url LIMIT ? OFFSET ?'),
    historial: db.prepare('SELECT * FROM musica_historial WHERE usuario = ? ORDER BY id DESC LIMIT ? OFFSET ?'),
    servidor: db.prepare('SELECT * FROM musica_historial WHERE ? IS NOT NULL ORDER BY id DESC LIMIT ? OFFSET ?'),
  };
  return {
    /** Marca o desmarca. Devuelve si quedó como favorita. */
    alternar(usuario, c) {
      if (noGusta.run(usuario, c.url).changes) return false;
      gusta.run(usuario, c.url, c.titulo, Math.round(c.segundos), Date.now());
      return true;
    },
    sono(c) {
      const { lastInsertRowid } = sono.run(c.quien, c.url, c.titulo, Math.round(c.segundos), Date.now());
      podar.run(Number(lastInsertRowid) - GUARDADAS);
    },
    lista: (tipo, usuario, cuantas, desde) => consultas[tipo].all(usuario, cuantas, desde),
  };
}
