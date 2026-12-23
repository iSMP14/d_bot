const MAX_CLIP = 2 * 1024 * 1024;

const base = () => (process.env.HITSTER_URL?.trim() || 'https://hitster.juakoo.xyz').replace(/\/+$/, '');

async function pedir(ruta) {
  const r = await fetch(base() + ruta, { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`Hitster respondió ${r.status} en ${ruta}`);
  return r;
}

/** Mazos con al menos una canción. Discord admite 25 opciones por menú. */
export async function mazos() {
  const lista = await (await pedir('/api/decks')).json();
  return lista.filter((m) => Number.isInteger(m.id) && m.songs > 0).slice(0, 20);
}

export async function canciones(ids) {
  const lista = await (await pedir(`/api/decks/${ids.join(',')}`)).json();
  return lista.filter((c) => Number.isInteger(c.id) && Number.isInteger(c.year));
}

export async function clip(cancion) {
  const datos = Buffer.from(await (await pedir(`/clips/${cancion.id}.opus?v=${Number(cancion.v) || 0}`)).arrayBuffer());
  if (datos.length > MAX_CLIP || datos.subarray(0, 4).toString('latin1') !== 'OggS') throw new Error(`Clip ${cancion.id} inválido`);
  return datos;
}
