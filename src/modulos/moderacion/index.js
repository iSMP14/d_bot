import { advertir, anular, historial } from './advertencias.js';
import { ban, cancelar, confirmar, desbanear, kick } from './expulsiones.js';
import limpiar from './limpiar.js';
import timeout from './timeout.js';

export default {
  id: 'moderacion',
  nombre: 'Moderación',
  descripcion: 'Advertencias, historial, timeout, limpieza, kick y ban',
  comandos: [advertir, historial, timeout, limpiar, kick, ban, desbanear, anular],
  componentes: { confirmar, cancelar },
};
