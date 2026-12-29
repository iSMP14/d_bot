import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Cada posición es una versión del esquema. Nunca se edita una ya publicada: se agrega otra al final.
const MIGRACIONES = [
  `CREATE TABLE ajustes (
     clave TEXT PRIMARY KEY,
     valor TEXT NOT NULL
   ) STRICT;`,
  `CREATE TABLE sanciones (
     id INTEGER PRIMARY KEY,
     usuario TEXT NOT NULL,
     moderador TEXT NOT NULL,
     tipo TEXT NOT NULL,
     motivo TEXT NOT NULL,
     minutos INTEGER,
     creada INTEGER NOT NULL,
     anulada INTEGER,
     anulada_por TEXT
   ) STRICT;
   CREATE INDEX sanciones_usuario ON sanciones (usuario, id);`,
  `CREATE TABLE sorteos (
     id INTEGER PRIMARY KEY, canal TEXT NOT NULL, mensaje TEXT, premio TEXT NOT NULL,
     ganadores INTEGER NOT NULL, termina INTEGER NOT NULL, creador TEXT NOT NULL, terminado INTEGER
   ) STRICT;
   CREATE TABLE sorteo_participantes (
     sorteo INTEGER NOT NULL REFERENCES sorteos (id) ON DELETE CASCADE, usuario TEXT NOT NULL,
     gano INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (sorteo, usuario)
   ) STRICT, WITHOUT ROWID;
   CREATE TABLE sugerencias (
     id INTEGER PRIMARY KEY, autor TEXT NOT NULL, texto TEXT NOT NULL, creada INTEGER NOT NULL,
     estado TEXT NOT NULL DEFAULT 'abierta', resuelta_por TEXT
   ) STRICT;
   CREATE TABLE sugerencia_votos (
     sugerencia INTEGER NOT NULL REFERENCES sugerencias (id) ON DELETE CASCADE, usuario TEXT NOT NULL,
     valor INTEGER NOT NULL, PRIMARY KEY (sugerencia, usuario)
   ) STRICT, WITHOUT ROWID;
   CREATE TABLE tickets (
     id INTEGER PRIMARY KEY, usuario TEXT NOT NULL, hilo TEXT, asunto TEXT NOT NULL,
     abierto INTEGER NOT NULL, cerrado INTEGER, cerrado_por TEXT
   ) STRICT;
   CREATE UNIQUE INDEX ticket_abierto ON tickets (usuario) WHERE cerrado IS NULL;
   CREATE TABLE cumples (
     usuario TEXT PRIMARY KEY, dia INTEGER NOT NULL, mes INTEGER NOT NULL, saludado INTEGER
   ) STRICT;
   CREATE TABLE destacados (mensaje TEXT PRIMARY KEY, creado INTEGER NOT NULL) STRICT;`,
  `CREATE TABLE grupos (
     id INTEGER PRIMARY KEY, canal TEXT NOT NULL, mensaje TEXT, creador TEXT NOT NULL, juego TEXT NOT NULL,
     cupos INTEGER NOT NULL, detalle TEXT, creado INTEGER NOT NULL, cerrado INTEGER
   ) STRICT;
   CREATE TABLE grupo_personas (
     grupo INTEGER NOT NULL REFERENCES grupos (id) ON DELETE CASCADE, usuario TEXT NOT NULL, orden INTEGER NOT NULL,
     PRIMARY KEY (grupo, usuario)
   ) STRICT, WITHOUT ROWID;
   CREATE TABLE torneos (
     id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, creador TEXT NOT NULL, estado TEXT NOT NULL, datos TEXT NOT NULL
   ) STRICT;
   CREATE TABLE voces (canal TEXT PRIMARY KEY, dueno TEXT NOT NULL) STRICT;`,
  `CREATE TABLE niveles (
     usuario TEXT PRIMARY KEY, xp INTEGER NOT NULL DEFAULT 0, ultimo INTEGER NOT NULL DEFAULT 0
   ) STRICT;
   CREATE INDEX niveles_xp ON niveles (xp DESC);
   CREATE TABLE nivel_roles (nivel INTEGER PRIMARY KEY, rol TEXT NOT NULL) STRICT;
   CREATE TABLE monederos (
     usuario TEXT PRIMARY KEY, saldo INTEGER NOT NULL DEFAULT 0 CHECK (saldo >= 0), diario TEXT, racha INTEGER NOT NULL DEFAULT 0
   ) STRICT;
   CREATE TABLE tienda (id INTEGER PRIMARY KEY, rol TEXT NOT NULL UNIQUE, precio INTEGER NOT NULL) STRICT;`,
  `CREATE TABLE recordatorios (
     id INTEGER PRIMARY KEY, usuario TEXT NOT NULL, canal TEXT NOT NULL, texto TEXT NOT NULL, cuando INTEGER NOT NULL
   ) STRICT;
   CREATE TABLE programados (
     id INTEGER PRIMARY KEY, canal TEXT NOT NULL, autor TEXT NOT NULL, texto TEXT NOT NULL, cuando INTEGER NOT NULL
   ) STRICT;
   CREATE TABLE citas (
     id INTEGER PRIMARY KEY, persona TEXT NOT NULL, texto TEXT NOT NULL, autor TEXT NOT NULL, creada INTEGER NOT NULL
   ) STRICT;
   CREATE TABLE cartas (
     id INTEGER PRIMARY KEY, tipo TEXT NOT NULL, nivel TEXT NOT NULL, texto TEXT NOT NULL, autor TEXT NOT NULL
   ) STRICT;`,
  `CREATE TABLE hitster (
     usuario TEXT PRIMARY KEY, partidas INTEGER NOT NULL DEFAULT 0, ganadas INTEGER NOT NULL DEFAULT 0,
     aciertos INTEGER NOT NULL DEFAULT 0, intentos INTEGER NOT NULL DEFAULT 0
   ) STRICT;`,
  // cada: minutos entre repeticiones; NULL es una sola vez.
  `ALTER TABLE recordatorios ADD COLUMN cada INTEGER;
   ALTER TABLE programados ADD COLUMN cada INTEGER;`,
  `CREATE TABLE musica_favoritas (
     usuario TEXT NOT NULL, url TEXT NOT NULL, titulo TEXT NOT NULL, segundos INTEGER NOT NULL, creada INTEGER NOT NULL,
     PRIMARY KEY (usuario, url)
   ) STRICT, WITHOUT ROWID;
   CREATE TABLE musica_historial (
     id INTEGER PRIMARY KEY, usuario TEXT NOT NULL, url TEXT NOT NULL, titulo TEXT NOT NULL,
     segundos INTEGER NOT NULL, creada INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX musica_historial_usuario ON musica_historial (usuario, id);`,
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
