/** Configuración guardada en la base: canales, roles y módulos activos. */
export function crearAjustes(db) {
  const leer = db.prepare('SELECT valor FROM ajustes WHERE clave = ?');
  const escribir = db.prepare(
    'INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor',
  );
  const borrar = db.prepare('DELETE FROM ajustes WHERE clave = ?');

  const obtener = (clave) => leer.get(clave)?.valor ?? null;
  const guardar = (clave, valor) => {
    if (valor === null || valor === undefined) borrar.run(clave);
    else escribir.run(clave, String(valor));
  };

  return {
    obtener,
    guardar,
    canal: (clave) => obtener(`canal:${clave}`),
    guardarCanal: (clave, id) => guardar(`canal:${clave}`, id),
    rol: (clave) => obtener(`rol:${clave}`),
    guardarRol: (clave, id) => guardar(`rol:${clave}`, id),
    moduloActivo: (modulo) => modulo.siempreActivo || obtener(`modulo:${modulo.id}`) !== '0',
    activarModulo: (id, activo) => guardar(`modulo:${id}`, activo ? '1' : '0'),
  };
}
