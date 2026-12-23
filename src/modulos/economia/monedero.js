import { ahoraEnChile, transaccion } from '../../nucleo/util.js';

const texto = ({ anio, mes, dia }) => new Date(Date.UTC(anio, mes - 1, dia)).toISOString().slice(0, 10);
const ayer = ({ anio, mes, dia }) => texto({ anio, mes, dia: dia - 1 });

/** Monedas de juego: no se compran ni se cambian por dinero. El saldo nunca queda negativo. */
export function almacen(db) {
  const ver = db.prepare('SELECT * FROM monederos WHERE usuario = ?');
  const sumar = db.prepare(`INSERT INTO monederos (usuario, saldo) VALUES (?, ?)
    ON CONFLICT (usuario) DO UPDATE SET saldo = saldo + excluded.saldo`);
  const cobrar = db.prepare('UPDATE monederos SET saldo = saldo - ? WHERE usuario = ? AND saldo >= ?');
  const diario = db.prepare('UPDATE monederos SET diario = ?, racha = ? WHERE usuario = ?');
  const mejores = db.prepare('SELECT usuario, saldo FROM monederos WHERE saldo > 0 ORDER BY saldo DESC, usuario LIMIT 10');
  const articulos = db.prepare('SELECT * FROM tienda ORDER BY precio');
  const articulo = db.prepare('SELECT * FROM tienda WHERE id = ?');
  const agregar = db.prepare('INSERT INTO tienda (rol, precio) VALUES (?, ?) ON CONFLICT (rol) DO UPDATE SET precio = excluded.precio');
  const quitar = db.prepare('DELETE FROM tienda WHERE id = ?');

  const pagar = (u, n) => cobrar.run(n, u, n).changes === 1;
  return {
    saldo: (u) => ver.get(u)?.saldo ?? 0,
    sumar: (u, n) => sumar.run(u, n),
    /** Descuenta solo si alcanza. */
    cobrar: pagar,
    transferir: (de, a, n) => transaccion(db, () => {
      if (!pagar(de, n)) return false;
      sumar.run(a, n);
      return true;
    }),
    /** Recompensa del día, con racha. Devuelve null si ya se cobró hoy. */
    diario: (u, hoy = ahoraEnChile()) => transaccion(db, () => {
      const f = ver.get(u);
      if (f?.diario === texto(hoy)) return null;
      const racha = f?.diario === ayer(hoy) ? f.racha + 1 : 1;
      const premio = 100 + Math.min(racha - 1, 10) * 10;
      sumar.run(u, premio);
      diario.run(texto(hoy), racha, u);
      return { premio, racha };
    }),
    mejores: () => mejores.all(),
    articulos: () => articulos.all(),
    articulo: (id) => articulo.get(id) ?? null,
    agregar: (rol, precio) => agregar.run(rol, precio),
    quitar: (id) => quitar.run(id).changes === 1,
  };
}
