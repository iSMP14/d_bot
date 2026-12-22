import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Cada posición es una versión del esquema. Nunca se edita una ya publicada: se agrega otra al final.
const MIGRACIONES = [
  `CREATE TABLE ajustes (
     clave TEXT PRIMARY KEY,
     valor TEXT NOT NULL
   ) STRICT;`,
];

export function abrirDb(dir) {
  let ruta = ':memory:';
  if (dir) {
    mkdirSync(dir, { recursive: true });
    ruta = join(dir, 'bot.db');
  }
  const db = new DatabaseSync(ruta);
  // synchronous FULL: lo confirmado sobrevive a un corte de luz.
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;');

  const { user_version: actual } = db.prepare('PRAGMA user_version').get();
  for (let v = actual; v < MIGRACIONES.length; v++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRACIONES[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  return db;
}
