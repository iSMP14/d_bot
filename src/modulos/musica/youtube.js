import { execFile } from 'node:child_process';

const YTDLP = process.env.YTDLP ?? 'yt-dlp';
const COMUNES = ['--ignore-config', '--no-warnings', '--js-runtimes', 'node'];
export const MAXIMO_MIN = 15;
const POR_LISTA = 50;

const correr = (args, opciones) => new Promise((listo, fallo) => {
  execFile(YTDLP, [...COMUNES, ...args], opciones, (err, salida) => (err ? fallo(Object.assign(err, { salida })) : listo(salida)));
});

const YOUTUBE = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be']);
const SOUNDCLOUD = new Set(['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com']);

/**
 * { id } si es un video de YouTube, { lista } si es una playlist, { url } si es una canción de SoundCloud,
 * { spotify } si es una de Spotify, { texto } si es una búsqueda, o null si es otro link.
 */
export function leerPedido(pedido) {
  const texto = pedido.trim();
  if (!/^https?:\/\//i.test(texto)) return texto ? { texto } : null;
  if (!URL.canParse(texto)) return null;
  const u = new URL(texto);
  if (u.hostname === 'open.spotify.com') {
    const spotify = /^\/(?:intl-[\w-]+\/)?track\/([A-Za-z0-9]{22})\/?$/.exec(u.pathname)?.[1];
    return spotify ? { spotify } : null;
  }
  if (SOUNDCLOUD.has(u.hostname)) {
    const ruta = /^\/([\w-]+)\/([\w-]+)\/?$/.exec(u.pathname);
    return ruta && ruta[2] !== 'sets' ? { url: `https://soundcloud.com/${ruta[1]}/${ruta[2]}` } : null;
  }
  if (!YOUTUBE.has(u.hostname)) return null;
  if (u.pathname === '/playlist') {
    const lista = u.searchParams.get('list');
    return /^[\w-]{10,60}$/.test(lista ?? '') ? { lista } : null;
  }
  const id = u.hostname === 'youtu.be' ? u.pathname.slice(1)
    : u.searchParams.get('v') ?? /^\/(?:shorts|live)\/([^/]+)/.exec(u.pathname)?.[1];
  return /^[\w-]{11}$/.test(id ?? '') ? { id } : null;
}

export const enlace = (id) => `https://www.youtube.com/watch?v=${id}`;

/** Spotify no entrega audio: se saca el nombre de su página pública y se busca en YouTube, como hace Rythm. */
async function nombreSpotify(id) {
  const r = await fetch(`https://open.spotify.com/embed/track/${id}`, { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`Spotify respondió ${r.status}`);
  const datos = /<script id="__NEXT_DATA__"[^>]*>(.+?)<\/script>/s.exec(await r.text())?.[1];
  const cancion = datos && JSON.parse(datos).props?.pageProps?.state?.data?.entity;
  return cancion?.name ? `${(cancion.artists ?? []).map((a) => a.name).join(' ')} ${cancion.name}` : null;
}

async function listar(opciones, destinos) {
  let salida;
  try {
    salida = await correr([
      '--flat-playlist', '--skip-download', '--ignore-no-formats-error', '-i', '--extractor-args', 'youtube:player_skip=js',
      ...opciones, '--print', '%(.{id,title,duration,live_status,webpage_url,uploader,extractor_key,ie_key})j',
      // Después de "--" nada de lo que escriban se lee como opción.
      '--', ...destinos,
    ], { encoding: 'utf8', timeout: 45_000, maxBuffer: 5e6, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  } catch (err) {
    // Si solo falló una de varias, sirven las demás.
    if (!err.salida?.trim()) throw err;
    salida = err.salida;
  }
  return salida.trim().split('\n').filter(Boolean).map((l) => {
    const v = JSON.parse(l);
    const deYoutube = /^https:\/\/www\.youtube\.com\//.test(v.webpage_url);
    return {
      url: v.webpage_url, id: deYoutube ? v.id : null, titulo: v.title ?? 'Sin título', autor: v.uploader ?? null,
      // null en los directos y en los videos que no están disponibles.
      segundos: v.live_status === 'is_live' ? null : v.duration ?? null,
    };
  });
}

// ponytail: yt-dlp no es oficial y YouTube cambia seguido; si deja de bajar, actualizarlo (redesplegar sin caché).
// Objeto y no funciones sueltas para poder reemplazarlas en los tests.
export const youtube = {
  /** Lista de { url, id, titulo, autor, segundos }. `cuantas` solo cuenta para las búsquedas por texto. */
  async buscar(pedido, cuantas = 1) {
    if (pedido.lista) return listar(['-I', `1:${POR_LISTA}`], [`https://www.youtube.com/playlist?list=${pedido.lista}`]);
    const urls = pedido.urls ?? (pedido.id ? [enlace(pedido.id)] : pedido.url && [pedido.url]);
    if (urls) return listar(['--no-playlist'], urls);
    const texto = pedido.spotify ? await nombreSpotify(pedido.spotify) : pedido.texto;
    return texto ? listar([], [`ytsearch${cuantas}:${texto}`]) : [];
  },
  /** Las que YouTube pondría después de ese video. */
  parecidas: (id) => listar(['-I', '2:25', '--yes-playlist'], [`${enlace(id)}&list=RD${id}`]),
  /** El audio completo en memoria: con el tope de minutos son unos 15 MB. */
  bajar: (url, signal) => correr(
    ['--no-playlist', '-q', '-f', 'bestaudio[acodec=opus]/bestaudio', '-o', '-', '--', url],
    { encoding: 'buffer', timeout: 120_000, maxBuffer: 40e6, signal },
  ),
};
