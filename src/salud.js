// Lo ejecuta Docker: falla si el bot lleva más de 90 s sin conexión con Discord.
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR } from './entorno.js';

try {
  const antiguedad = Date.now() - statSync(join(DATA_DIR, 'latido')).mtimeMs;
  process.exit(antiguedad < 90_000 ? 0 : 1);
} catch {
  process.exit(1);
}
