import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, escapeMarkdown, GatewayIntentBits,
  SlashCommandBuilder, StringSelectMenuBuilder,
} from 'discord.js';
import { COLOR, enviarACanal, permisosFaltantes } from '../../nucleo/mensajeria.js';
import { tieneNivel } from '../../nucleo/permisos.js';
import { abrirRespuesta, actualizar, avisoPrivado } from '../../nucleo/respuestas.js';
import { barajar, plural, unico } from '../../nucleo/util.js';
import { faltantesVoz, voz } from '../../nucleo/voz.js';
import { almacen } from './almacen.js';
import { EFECTOS, ffmpeg, NORMAL } from './audio.js';
import { enlace, leerPedido, MAXIMO_MIN, youtube } from './youtube.js';

const EN_COLA = 100;
const BUSQUEDAS = 3;
const SIN_MUSICA_MS = 3 * 60_000;
const POR_PAGINA = 5;
const REPETIR = { no: 'desactivado', cancion: 'esta canción', cola: 'toda la cola' };

// Un solo canal de voz por servidor: hay una sesión a la vez.
let sesion = null;
let buscando = 0;

const reloj = (s) => {
  const [h, m, r] = [Math.floor(s / 3600), Math.floor(s / 60) % 60, String(Math.floor(s % 60)).padStart(2, '0')];
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
};
const nombre = (c) => `**${escapeMarkdown(c.titulo.slice(0, 100))}** (${reloj(c.segundos)})`;
const personas = (guild, canal) => guild.channels.cache.get(canal)?.members.filter((x) => !x.user.bot) ?? new Map();

/** "1:30", "2m45s", "3 minutos 10 segundos" o "90", en segundos. Devuelve null si no se entiende. */
export function leerTiempo(texto) {
  const t = texto.trim().toLowerCase();
  if (/^\d{1,5}$/.test(t)) return Number(t);
  if (/^(\d{1,2}:)?\d{1,3}:[0-5]\d$/.test(t)) return t.split(':').reduce((a, n) => a * 60 + Number(n), 0);
  if (!/^(\d{1,5}\s*(h|m|s)[a-z]*\s*)+$/.test(t)) return null;
  return [...t.matchAll(/(\d+)\s*(h|m|s)/g)].reduce((a, [, n, u]) => a + n * { h: 3600, m: 60, s: 1 }[u], 0);
}

// ---------- Reproducción ----------

/** Olvida la descarga de una canción que sigue en la cola. */
function soltar(c) {
  c.control.abort();
  c.control = new AbortController();
  c.datos = null;
}

function preparar(c) {
  if (!c || c.datos) return;
  c.datos = youtube.bajar(c.url, c.control.signal);
  // Quien la espera maneja el error; esto evita que se pierda si nadie alcanza a esperarla.
  c.datos.catch(() => {});
}

/** Mientras suena una canción baja solo la siguiente: cada una ocupa varios MB de memoria. */
function adelantar(s) {
  s.cola.slice(1).filter((c) => c.datos).forEach(soltar);
  if (s.sonando) preparar(s.cola[0]);
}

/** Segundo de la canción por el que va, contando saltos y velocidad. */
const posicion = (s) => (s.sonando
  ? Math.min(s.pendiente ?? s.desde + (s.audio.transcurrido() / 1000) * (s.velocidad / 100), s.actual.segundos) : 0);

/** Vuelve a sonar desde ese segundo con el volumen y los efectos actuales. En pausa, queda para cuando siga. */
function sonarDesde(s, segundo) {
  if (!s.sonando) return;
  s.pendiente = segundo;
  if (!s.pausada) s.audio.parar();
}

function saltarActual(s) {
  s.actual.control.abort();
  if (s.sonando) s.audio.parar();
}

/** Devuelve false si el audio todavía está cargando y no se puede pausar. */
function pausar(s, pausada) {
  if (pausada && !s.audio.pausar()) return false;
  s.pausada = pausada;
  if (!pausada) {
    if (s.pendiente !== null) s.audio.parar();
    else s.audio.seguir();
  }
  return true;
}

function terminar(motivo) {
  const s = sesion;
  if (!s) return;
  sesion = null;
  for (const c of [s.actual, ...s.cola]) c?.control.abort();
  s.audio?.salir();
  quitarPanel(s);
  if (motivo) s.avisar(motivo);
}

async function sonar(s, c, datos) {
  Object.assign(s, { sonando: true, pausada: false, pendiente: 0 });
  while (s.pendiente !== null && !c.control.signal.aborted && sesion === s) {
    s.desde = s.pendiente;
    s.pendiente = null;
    s.velocidad = s.efecto.velocidad;
    await s.audio.sonar(ffmpeg.convertir(datos, { ...s.efecto, desde: s.desde, volumen: s.volumen }));
  }
}

/** Con la cola vacía y el automático puesto, suma una parecida a la última. */
async function sugerir(s, ctx) {
  if (!s.automatico || !s.ultima?.id) return;
  try {
    const nueva = (await youtube.parecidas(s.ultima.id))
      .find((v) => v.segundos && v.segundos <= MAXIMO_MIN * 60 && !s.tocadas.has(v.url));
    if (nueva && !s.cola.length) s.cola.push({ ...nueva, quien: null, control: new AbortController() });
  } catch (err) {
    ctx.log.warn({ err }, 'No pude buscar canciones parecidas');
  }
}

async function tocar(s, ctx) {
  if (s.tocando || !s.audio) return;
  s.tocando = true;
  try {
    while (sesion === s) {
      if (!s.cola.length) await sugerir(s, ctx);
      if (!s.cola.length || sesion !== s) break;
      const c = s.cola.shift();
      s.actual = c;
      s.votos = new Set();
      let sono = false;
      try {
        preparar(c);
        const datos = await c.datos;
        if (!c.control.signal.aborted) {
          s.ultima = c;
          s.tocadas.add(c.url);
          if (c.quien) unico(ctx.db, almacen).sono(c);
          const fin = sonar(s, c, datos);
          adelantar(s);
          mostrarPanel(s);
          await fin;
          // Si el audio venía malo termina al tiro: repetirlo sería un ciclo sin fin.
          if (!c.control.signal.aborted && sesion === s && posicion(s) <= 1) throw new Error('El audio terminó apenas empezó');
        }
        sono = true;
      } catch (err) {
        if (!c.control.signal.aborted) {
          ctx.log.warn({ err, cancion: c.url }, 'No pude poner una canción');
          s.avisar(`No pude poner ${nombre(c)}, la salto.`);
        }
      }
      Object.assign(s, { sonando: false, pausada: false, pendiente: null, actual: null });
      quitarPanel(s);
      if (!sono || sesion !== s) continue;
      if (s.repetir === 'cancion' && !c.control.signal.aborted) s.cola.unshift(c);
      else if (s.repetir === 'cola') s.cola.push({ ...c, control: new AbortController(), datos: null });
    }
  } finally {
    s.tocando = false;
    s.libreDesde = Date.now();
  }
}

// ---------- Panel ----------

const boton = (accion, emoji, style = ButtonStyle.Secondary, apagado = false) => new ButtonBuilder()
  .setCustomId(`musica:${accion}`).setEmoji(emoji).setStyle(style).setDisabled(apagado);

function vista(s) {
  const c = s.actual;
  const va = posicion(s);
  const punto = Math.min(17, Math.floor((va / c.segundos) * 18));
  return {
    titulo: escapeMarkdown(c.titulo.slice(0, 200)),
    miniatura: c.id ? `https://i.ytimg.com/vi/${c.id}/hqdefault.jpg` : undefined,
    texto: [
      c.autor && escapeMarkdown(c.autor),
      `${s.pausada ? '⏸️' : '▶️'} ${'▬'.repeat(punto)}🔘${'▬'.repeat(17 - punto)} ${reloj(va)} / ${reloj(c.segundos)}`,
      `${c.quien ? `La pidió <@${c.quien}>` : 'Reproducción automática'} · <#${s.voz}> · [Abrir](${c.url})`,
      `Volumen ${s.volumen} % · Repetir: ${REPETIR[s.repetir]} · ${s.cola.length} en cola`,
    ].filter(Boolean).join('\n'),
    components: [
      new ActionRowBuilder().addComponents(
        boton('pausa', s.pausada ? '▶️' : '⏸️', ButtonStyle.Primary), boton('saltar', '⏭️'),
        boton('repetir', s.repetir === 'cancion' ? '🔂' : '🔁', s.repetir === 'no' ? ButtonStyle.Secondary : ButtonStyle.Success),
        boton('mezclar', '🔀'), boton('parar', '⏹️', ButtonStyle.Danger),
      ),
      new ActionRowBuilder().addComponents(boton('gusta', '❤️'), boton('menos', '🔉'), boton('mas', '🔊'), boton('cola', '📜')),
    ],
  };
}

function mensajePanel(s) {
  const { titulo, texto, miniatura, components } = vista(s);
  const tarjeta = new EmbedBuilder().setColor(COLOR).setTitle(titulo).setDescription(texto).setThumbnail(miniatura ?? null);
  return { content: '', embeds: [tarjeta], components };
}

function mostrarPanel(s) {
  quitarPanel(s);
  s.panel = s.enviar(vista(s));
}

/** Deja un solo panel en el chat: el de la canción que suena. */
function quitarPanel(s) {
  const panel = s.panel;
  s.panel = null;
  panel?.then((m) => m?.delete()).catch(() => {});
}

const refrescar = (s) => s.sonando && s.panel?.then((m) => m?.edit(mensajePanel(s))).catch(() => {});

// ---------- Quién puede ---------

/** Sin rol DJ elegido, todos lo son. Con rol: quien lo tenga, el staff y quien esté escuchando sin nadie más. */
function esDj(i, ctx) {
  const rol = ctx.ajustes.rol('dj');
  if (!rol || tieneNivel(i, 'staff', ctx.ajustes) || i.member.roles.cache.has(rol)) return true;
  return Boolean(sesion) && i.member.voice?.channel?.id === sesion.voz && personas(i.guild, sesion.voz).size <= 1;
}
const SOLO_DJ = 'Eso solo lo puede hacer quien tenga el rol DJ.';

/** Por qué esa persona no puede poner música ahora, o null. */
function impedimento(i) {
  const canal = i.member.voice?.channel;
  if (canal?.type !== ChannelType.GuildVoice) return 'Primero entra a un canal de voz.';
  if (sesion) return sesion.voz === canal.id ? null : `Ya estoy poniendo música en <#${sesion.voz}>.`;
  const ocupada = voz.ocupado();
  if (ocupada) return `Estoy en <#${ocupada.canal}> con ${ocupada.quien}.${ocupada.quien === 'el TTS' ? ' Para cambiar a música, usa `/tts salir`.' : ''}`;
  const faltan = faltantesVoz(canal, i.guild.members.me);
  return faltan.length ? `Me faltan permisos en ${canal}: ${faltan.join(', ')}.` : null;
}

// ---------- Poner música ----------

/** Entra al canal de quien lo pidió. Devuelve null si resultó, o el problema. */
async function entrar(i, ctx) {
  const canal = i.member.voice.channel;
  const enviar = async (contenido) => {
    if (!i.channel || permisosFaltantes(i.channel, i.guild.members.me, { embed: true }).length) return null;
    // Siempre como tarjeta: así nada de lo que diga un título avisa a nadie.
    return enviarACanal(i.channel, { embed: true, ...contenido }).catch(() => null);
  };
  const s = {
    voz: canal.id, cola: [], actual: null, sonando: false, tocando: false, pausada: false, pendiente: null, desde: 0,
    volumen: 100, efecto: NORMAL, velocidad: 100, repetir: 'no', automatico: false, ultima: null, tocadas: new Set(),
    votos: new Set(), panel: null, libreDesde: Date.now(), enviar, avisar: (texto) => enviar({ texto }),
  };
  sesion = s;
  try {
    s.audio = await voz.conectar(canal, {
      log: ctx.log, quien: 'la música', alCortarse: () => sesion === s && terminar('Me desconectaron del canal de voz.'),
    });
  } catch (err) {
    if (sesion === s) sesion = null;
    ctx.log.warn({ err }, 'No pude entrar al canal de voz para la música');
    return 'No pude entrar al canal de voz. Prueba de nuevo en un rato.';
  }
  if (sesion === s) return null;
  s.audio.salir();
  return 'Me sacaron antes de terminar de entrar.';
}

async function buscar(pedido, ctx, cuantas) {
  if (buscando >= BUSQUEDAS) return { problema: 'Estoy buscando varias canciones. Prueba en unos segundos.' };
  buscando++;
  try {
    const todas = await youtube.buscar(pedido, cuantas);
    const canciones = todas.filter((v) => v.segundos && v.segundos <= MAXIMO_MIN * 60);
    if (canciones.length) return { canciones };
    if (!todas.length) return { problema: 'No encontré esa canción.' };
    if (!todas[0].segundos) return { problema: 'Está en vivo o no está disponible, no la puedo poner.' };
    return { problema: `Dura ${reloj(todas[0].segundos)} y el máximo es ${MAXIMO_MIN} minutos.` };
  } catch (err) {
    ctx.log.warn({ err }, 'Falló la búsqueda de música');
    return { problema: 'No pude buscar la canción. Prueba de nuevo en un rato.' };
  } finally {
    buscando--;
  }
}

async function agregar(i, ctx, pedido, cuando = 'final') {
  const problema = impedimento(i) ?? (cuando === 'ahora' && !esDj(i, ctx) ? SOLO_DJ : null);
  if (problema) return avisoPrivado(i, problema);
  const responder = await abrirRespuesta(i, { publica: true });
  const r = await buscar(pedido, ctx);
  // La búsqueda demora: en ese rato la persona o el bot pudieron cambiar de canal.
  const ahora = r.problema ?? impedimento(i);
  if (ahora) return responder(ahora);

  const recien = !sesion;
  const falla = recien ? await entrar(i, ctx) : null;
  if (falla) return responder(falla);
  const s = sesion;
  const nuevas = r.canciones.slice(0, EN_COLA - s.cola.length).map((c) => ({ ...c, quien: i.user.id, control: new AbortController() }));
  if (!nuevas.length) return responder(`La cola está llena (${EN_COLA} canciones).`);
  if (cuando === 'final') s.cola.push(...nuevas);
  else s.cola.unshift(...nuevas);
  const puesto = cuando === 'final' ? s.cola.length : 1;
  adelantar(s);
  if (cuando === 'ahora' && s.actual) saltarActual(s);
  else refrescar(s);
  tocar(s, ctx);
  if (nuevas.length > 1) return responder(`Agregué ${nuevas.length} canciones a la cola.`);
  if (recien) return responder(`Preparando ${nombre(nuevas[0])} en ${i.member.voice.channel}. La primera demora un poco.`);
  return responder(cuando === 'ahora' ? `Pongo ${nombre(nuevas[0])} al tiro.` : `Agregué ${nombre(nuevas[0])} a la cola, en el puesto ${puesto}.`);
}

const poner = (cuando) => (i, ctx) => {
  const texto = i.options.getString('cancion');
  // Como en Rythm: /play sin canción sigue la que estaba en pausa.
  if (!texto) return sesion?.pausada ? controlar('pausa')(i, ctx) : avisoPrivado(i, 'Escribe el nombre de la canción o pega un link.');
  const pedido = leerPedido(texto);
  if (!pedido) return avisoPrivado(i, 'Escribe el nombre de la canción o pega un link de YouTube, SoundCloud o Spotify. De Spotify y SoundCloud solo sirven canciones, no listas.');
  return agregar(i, ctx, pedido, cuando);
};

/** Menú para sumar canciones a la cola. Las direcciones de más de 100 letras no caben en un menú de Discord. */
function menu(canciones) {
  const unicas = [...new Map(canciones.map((c) => [c.url, c])).values()].filter((c) => c.url.length <= 100);
  return unicas.length ? [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId('musica:elegir').setPlaceholder('Elige qué sumar a la cola').setMinValues(1).setMaxValues(unicas.length)
    .addOptions(unicas.map((c) => ({ label: c.titulo.slice(0, 100) || 'Sin título', description: reloj(c.segundos), value: c.url }))))] : [];
}

async function buscarVarias(i, ctx) {
  const problema = impedimento(i);
  if (problema) return avisoPrivado(i, problema);
  const responder = await abrirRespuesta(i);
  const r = await buscar({ texto: i.options.getString('cancion') }, ctx, 5);
  if (r.problema) return responder(r.problema);
  const todas = new ButtonBuilder().setCustomId(`musica:todas:${r.canciones.map((c) => c.id).join(',')}`)
    .setLabel('Agregar todas').setStyle(ButtonStyle.Secondary);
  return responder(r.canciones.map((c, n) => `${n + 1}. ${nombre(c)}`).join('\n'), [...menu(r.canciones), new ActionRowBuilder().addComponents(todas)]);
}

const agregarVarias = (i, ctx, urls) => {
  const validas = urls.filter((u) => { const p = leerPedido(u); return p?.id || p?.url; });
  return validas.length ? agregar(i, ctx, { urls: validas }) : avisoPrivado(i, 'Esa opción ya no existe.');
};

// ---------- Listas ----------

const flechas = (ruta, pagina, hayMas) => (pagina || hayMas ? [new ActionRowBuilder().addComponents(
  boton(`${ruta}:${pagina - 1}`, '◀️', ButtonStyle.Secondary, !pagina), boton(`${ruta}:${pagina + 1}`, '▶️', ButtonStyle.Secondary, !hayMas),
)] : []);

function verCola(pedida = 0) {
  const s = sesion;
  if (!s?.actual && !s?.cola.length) return { content: 'No hay música puesta.', components: [] };
  const paginas = Math.max(1, Math.ceil(s.cola.length / POR_PAGINA));
  const pagina = Math.min(Math.max(0, pedida), paginas - 1);
  const desde = pagina * POR_PAGINA;
  const total = s.cola.reduce((t, c) => t + c.segundos, s.actual ? s.actual.segundos - posicion(s) : 0);
  const lineas = [
    s.actual && `${s.pausada ? 'En pausa' : s.sonando ? 'Suena' : 'Preparando'} ${nombre(s.actual)}`,
    ...s.cola.slice(desde, desde + POR_PAGINA).map((c, n) => `${desde + n + 1}. ${nombre(c)}`),
    `Página ${pagina + 1} de ${paginas} · ${s.cola.length} en cola · quedan ${reloj(total)} · Repetir: ${REPETIR[s.repetir]}`,
  ];
  return { content: lineas.filter(Boolean).join('\n'), components: flechas('cola', pagina, pagina < paginas - 1) };
}

const TITULOS = { favoritas: 'Tus favoritas', historial: 'Lo que has puesto', servidor: 'Lo que ha sonado en el servidor' };
function verLista(i, ctx, tipo, pagina = 0) {
  const filas = unico(ctx.db, almacen).lista(tipo, i.user.id, POR_PAGINA + 1, pagina * POR_PAGINA);
  const canciones = filas.slice(0, POR_PAGINA);
  if (!canciones.length) return { content: tipo === 'favoritas' ? 'No tienes favoritas. Marca una con ❤️ mientras suena.' : 'Todavía no hay canciones.', components: [] };
  return {
    content: [`**${TITULOS[tipo]}**`, ...canciones.map((c, n) => `${pagina * POR_PAGINA + n + 1}. ${nombre(c)}`)].join('\n'),
    components: [...menu(canciones), ...flechas(`lista:${tipo}`, pagina, filas.length > POR_PAGINA)],
  };
}

// ---------- Controles ----------

const decir = (i, content) => i.reply({ content, allowedMentions: { parse: [] } });

function cambiarVolumen(s, volumen) {
  const va = posicion(s);
  s.volumen = Math.min(200, Math.max(1, volumen));
  sonarDesde(s, va);
}

/** Mueve la canción actual. Pasado el final, queda en el último segundo y sigue la próxima. */
function irA(i, s, segundo) {
  const destino = Math.min(Math.max(0, segundo), s.actual.segundos - 1);
  sonarDesde(s, destino);
  return `Va en ${reloj(destino)} de ${nombre(s.actual)}.`;
}

/** Saca de la cola las que cumplen la condición y dice cuántas eran. */
function sacar(s, condicion) {
  const fuera = s.cola.filter(condicion);
  fuera.forEach((c) => c.control.abort());
  s.cola = s.cola.filter((c) => !fuera.includes(c));
  return `Saqué ${plural(fuera.length, 'canción', 'canciones')} de la cola.`;
}

function alternarRepetir(s, modo) {
  s.repetir = s.repetir === modo ? 'no' : modo;
  return `Repetir: ${REPETIR[s.repetir]}.`;
}

const tiempo = (i) => leerTiempo(i.options.getString('tiempo'));
const MAL_TIEMPO = { error: 'No entendí el tiempo. Escribe `1:30`, `45s` o `2m45s`.' };
const FUERA = { error: 'No hay ninguna canción en ese puesto. Revisa `/queue`.' };

// `sonando`: necesita una canción sonando. `dj`: solo para el rol DJ. Devuelven el texto público o { error } privado.
const CONTROLES = {
  saltar: {
    correr(i, s) {
      if (!s.actual) return { error: 'No hay nada que saltar.' };
      const gente = personas(i.guild, s.voz);
      if (gente.has(i.user.id)) s.votos.add(i.user.id);
      const votos = [...s.votos].filter((id) => gente.has(id)).length;
      const hacenFalta = Math.max(1, Math.ceil(gente.size / 2));
      if (votos < hacenFalta) return `Voto para saltar ${nombre(s.actual)}: ${votos} de ${hacenFalta}.`;
      const texto = `Salté ${nombre(s.actual)}.`;
      saltarActual(s);
      return texto;
    },
  },
  forzar: {
    dj: true,
    correr(i, s) {
      if (!s.actual) return { error: 'No hay nada que saltar.' };
      const texto = `Salté ${nombre(s.actual)}.`;
      saltarActual(s);
      return texto;
    },
  },
  saltara: {
    dj: true,
    correr(i, s) {
      const n = i.options.getInteger('puesto');
      if (n > s.cola.length) return FUERA;
      const saltadas = s.cola.splice(0, n - 1);
      saltadas.forEach(soltar);
      if (s.repetir === 'cola') s.cola.push(...saltadas);
      const texto = `Salté hasta ${nombre(s.cola[0])}.`;
      if (s.actual) saltarActual(s);
      return texto;
    },
  },
  pausa: {
    dj: true, sonando: true,
    correr(i, s) {
      if (!pausar(s, !s.pausada)) return { error: 'La canción está cargando. Prueba en un segundo.' };
      return s.pausada ? 'Música en pausa.' : 'Sigue la música.';
    },
  },
  ir: {
    dj: true, sonando: true,
    correr(i, s) {
      const t = tiempo(i);
      if (t === null) return MAL_TIEMPO;
      return t < s.actual.segundos ? irA(i, s, t) : { error: `La canción dura ${reloj(s.actual.segundos)}.` };
    },
  },
  adelantar: { dj: true, sonando: true, correr: (i, s) => { const t = tiempo(i); return t === null ? MAL_TIEMPO : irA(i, s, posicion(s) + t); } },
  retroceder: { dj: true, sonando: true, correr: (i, s) => { const t = tiempo(i); return t === null ? MAL_TIEMPO : irA(i, s, posicion(s) - t); } },
  reiniciar: { dj: true, sonando: true, correr: (i, s) => irA(i, s, 0) },
  seguir: {
    dj: true, sonando: true,
    correr(i, s) {
      if (!s.pausada) return { error: 'La música no está en pausa.' };
      pausar(s, false);
      return 'Sigue la música.';
    },
  },
  // El botón del panel va pasando por los tres modos; los comandos prenden y apagan uno.
  repetir: { dj: true, correr: (i, s) => { const m = Object.keys(REPETIR); s.repetir = m[(m.indexOf(s.repetir) + 1) % m.length]; } },
  repetircancion: { dj: true, correr: (i, s) => alternarRepetir(s, 'cancion') },
  repetircola: { dj: true, correr: (i, s) => alternarRepetir(s, 'cola') },
  automatico: {
    dj: true,
    correr(i, s) {
      s.automatico = !s.automatico;
      return s.automatico ? 'Cuando se acabe la cola, sigo con canciones parecidas.' : 'Cuando se acabe la cola, paro.';
    },
  },
  volumen: {
    correr(i, s, ctx) {
      const n = i.options.getInteger('nivel');
      if (n === null) return { error: `El volumen está en ${s.volumen} %.` };
      if (!esDj(i, ctx)) return { error: SOLO_DJ };
      cambiarVolumen(s, n);
      return `Volumen en ${s.volumen} %.`;
    },
  },
  menos: { dj: true, correr: (i, s) => cambiarVolumen(s, s.volumen - 10) },
  mas: { dj: true, correr: (i, s) => cambiarVolumen(s, s.volumen + 10) },
  efectos: {
    dj: true,
    correr(i, s) {
      const base = EFECTOS[i.options.getString('efecto')] ?? s.efecto;
      const va = posicion(s);
      const dar = (k) => i.options.getInteger(k) ?? base[k];
      s.efecto = { graves: dar('graves'), tono: dar('tono'), velocidad: dar('velocidad') };
      sonarDesde(s, va);
      return `Efectos: graves +${s.efecto.graves} dB, tono ${s.efecto.tono} %, velocidad ${s.efecto.velocidad} %.`;
    },
  },
  mover: {
    dj: true,
    correr(i, s) {
      const [de, a] = [i.options.getInteger('puesto'), i.options.getInteger('destino') ?? 1];
      if (de > s.cola.length || a > s.cola.length) return FUERA;
      const [c] = s.cola.splice(de - 1, 1);
      s.cola.splice(a - 1, 0, c);
      return `Moví ${nombre(c)} al puesto ${a}.`;
    },
  },
  quitar: {
    dj: true,
    correr(i, s) {
      const c = s.cola[i.options.getInteger('puesto') - 1];
      if (!c) return FUERA;
      sacar(s, (x) => x === c);
      return `Saqué ${nombre(c)} de la cola.`;
    },
  },
  limpiar: { dj: true, correr: (i, s) => sacar(s, () => true) },
  ausentes: {
    dj: true,
    correr(i, s) {
      const gente = personas(i.guild, s.voz);
      return sacar(s, (c) => c.quien && !gente.has(c.quien));
    },
  },
  repetidas: {
    dj: true,
    correr(i, s) {
      const vistas = new Set();
      return sacar(s, (c) => vistas.size === vistas.add(c.url).size);
    },
  },
  mezclar: {
    dj: true,
    correr(i, s) {
      if (s.cola.length < 2) return { error: 'No hay suficientes canciones en la cola para mezclar.' };
      s.cola = barajar(s.cola);
      return 'Mezclé la cola.';
    },
  },
  parar: { dj: true, correr() { terminar(); return 'Listo, paré la música.'; } },
};

/** `enPanel`: en vez de responder un mensaje, actualiza el panel donde está el botón. */
const controlar = (clave, enPanel = false) => (i, ctx) => {
  const s = sesion;
  const { dj, sonando, correr } = CONTROLES[clave];
  if (!s?.audio) return avisoPrivado(i, 'No hay música puesta.');
  if (i.member.voice?.channel?.id !== s.voz && !tieneNivel(i, 'staff', ctx.ajustes)) {
    return avisoPrivado(i, `Entra a <#${s.voz}> para controlar la música.`);
  }
  if (dj && !esDj(i, ctx)) return avisoPrivado(i, SOLO_DJ);
  if (sonando && !s.sonando) return avisoPrivado(i, 'No hay ninguna canción sonando.');
  const r = correr(i, s, ctx);
  if (r?.error) return avisoPrivado(i, r.error);
  if (sesion === s) {
    adelantar(s);
    if (enPanel && s.sonando) return actualizar(i, mensajePanel(s));
    refrescar(s);
  }
  return decir(i, r ?? 'Listo.');
};

function gusta(i, ctx) {
  const c = sesion?.actual;
  if (!c) return avisoPrivado(i, 'No hay ninguna canción sonando.');
  return avisoPrivado(i, unico(ctx.db, almacen).alternar(i.user.id, c) ? `${nombre(c)} quedó en tus favoritas.` : `Saqué ${nombre(c)} de tus favoritas.`);
}

async function soloEntrar(i, ctx) {
  const problema = impedimento(i) ?? (sesion ? 'Ya estoy en tu canal.' : null);
  if (problema) return avisoPrivado(i, problema);
  const responder = await abrirRespuesta(i, { publica: true });
  const ahora = impedimento(i) ?? (sesion ? 'Ya estoy en tu canal.' : null) ?? await entrar(i, ctx);
  return responder(ahora ?? `Entré a ${i.member.voice.channel}. Pide una canción con \`/play\`.`);
}

/** El panel se manda de nuevo para que quede al final del chat. */
function verPanel(i) {
  const s = sesion;
  if (!s?.sonando) return avisoPrivado(i, 'No hay ninguna canción sonando.');
  quitarPanel(s);
  s.panel = i.reply({ ...mensajePanel(s), content: undefined, allowedMentions: { parse: [] } }).then(() => i.fetchReply());
  return s.panel;
}

const verActual = (i) => avisoPrivado(i, sesion?.sonando
  ? { ...mensajePanel(sesion), content: undefined, components: [] } : 'No hay ninguna canción sonando.');

// ---------- Comandos ----------

// Los nombres son los de Rythm (https://docs.rythm.fm/commands) para que nadie tenga que aprenderlos de nuevo.
const comandos = [];
const comando = (n, descripcion, ejecutar, ...opciones) => {
  const datos = new SlashCommandBuilder().setName(n).setDescription(descripcion);
  opciones.forEach((f) => f(datos));
  comandos.push({ nivel: 'todos', datos, ejecutar });
};
const conTexto = (n, descripcion, requerido = true) => (x) => x.addStringOption((o) => o.setName(n).setDescription(descripcion).setMaxLength(200).setRequired(requerido));
const numero = (n, descripcion, min, max, requerido = false) => (x) => x.addIntegerOption((o) => o.setName(n).setDescription(descripcion).setMinValue(min).setMaxValue(max).setRequired(requerido));
const puesto = numero('puesto', 'Número en la cola', 1, EN_COLA, true);
const cancion = conTexto('cancion', 'Nombre o link de YouTube, SoundCloud o Spotify');

comando('play', 'Pone una canción o la suma a la cola', poner('final'), conTexto('cancion', 'Nombre o link de YouTube, SoundCloud o Spotify. Vacío, sigue la que está en pausa', false));
comando('playtop', 'Suma una canción al principio de la cola', poner('primero'), cancion);
comando('playskip', 'Corta la que suena y pone esta', poner('ahora'), cancion);
comando('search', 'Muestra 5 resultados para elegir', buscarVarias, conTexto('cancion', 'Qué buscar'));
comando('control', 'Muestra el panel de la música con botones', verPanel);
comando('nowplaying', 'Muestra la canción que suena', verActual);
comando('queue', 'Muestra la cola', (i) => avisoPrivado(i, verCola((i.options.getInteger('pagina') ?? 1) - 1)), numero('pagina', 'Página de la cola', 1, EN_COLA));
comando('pause', 'Pausa la música, o la sigue si ya estaba en pausa', controlar('pausa'));
comando('resume', 'Sigue la música', controlar('seguir'));
comando('skip', 'Vota para pasar a la siguiente. Hace falta la mitad del canal', controlar('saltar'));
comando('forceskip', 'Pasa a la siguiente sin votación', controlar('forzar'));
comando('skipto', 'Salta hasta una canción de la cola', controlar('saltara'), puesto);
comando('seek', 'Va a un momento de la canción', controlar('ir'), conTexto('tiempo', 'Ejemplo: 1:30 o 2m45s'));
comando('forward', 'Adelanta la canción', controlar('adelantar'), conTexto('tiempo', 'Ejemplo: 30s'));
comando('rewind', 'Retrocede la canción', controlar('retroceder'), conTexto('tiempo', 'Ejemplo: 30s'));
comando('replay', 'Vuelve al principio de la canción', controlar('reiniciar'));
comando('loop', 'Repite la canción que suena, o deja de repetirla', controlar('repetircancion'));
comando('queueloop', 'Repite toda la cola, o deja de repetirla', controlar('repetircola'));
comando('autoplay', 'Al acabarse la cola, sigue con canciones parecidas', controlar('automatico'));
comando('volume', 'Muestra o cambia el volumen', controlar('volumen'), numero('nivel', 'De 1 a 200', 1, 200));
comando(
  'effects', 'Cambia cómo suena la música', controlar('efectos'),
  (x) => x.addStringOption((o) => o.setName('efecto').setDescription('Efecto listo para usar')
    .addChoices(Object.entries(EFECTOS).map(([value, e]) => ({ name: e.nombre, value })))),
  numero('graves', 'Decibeles extra, de 0 a 20', 0, 20),
  numero('tono', 'Porcentaje, 100 es normal', 75, 150),
  numero('velocidad', 'Porcentaje, 100 es normal', 75, 150),
);
comando('move', 'Mueve una canción de la cola', controlar('mover'), puesto, numero('destino', 'Puesto nuevo. Por defecto, el primero', 1, EN_COLA));
comando('remove', 'Saca una canción de la cola', controlar('quitar'), puesto);
comando('clear', 'Vacía la cola y deja la que suena', controlar('limpiar'));
comando('removedupes', 'Saca las repetidas de la cola', controlar('repetidas'));
comando('leavecleanup', 'Saca de la cola las de quienes ya se fueron', controlar('ausentes'));
comando('shuffle', 'Desordena la cola', controlar('mezclar'));
comando('like', 'Suma o saca de tus favoritas la canción que suena', gusta);
comando('liked', 'Muestra tus canciones favoritas', (i, ctx) => avisoPrivado(i, verLista(i, ctx, 'favoritas')));
comando(
  'history', 'Muestra las canciones que has puesto',
  (i, ctx) => avisoPrivado(i, verLista(i, ctx, i.options.getBoolean('servidor') ? 'servidor' : 'historial')),
  (x) => x.addBooleanOption((o) => o.setName('servidor').setDescription('Ver lo de todo el servidor')),
);
comando('join', 'Entro a tu canal de voz', soloEntrar);
comando('disconnect', 'Borra la cola y salgo del canal de voz', controlar('parar'));

/** Sale si el canal quedó sin personas en dos revisiones seguidas, o si lleva un rato sin canciones. */
export function vigilar(ctx, guild) {
  const s = sesion;
  if (!s?.audio) return;
  const gente = personas(guild, s.voz).size;
  if (!gente && s.vacia) return terminar('Salí del canal de voz porque quedó vacío.');
  s.vacia = !gente;
  if (!s.tocando && Date.now() - s.libreDesde > SIN_MUSICA_MS) terminar('Salí del canal de voz porque se acabó la música.');
}

const todos = (ejecutar) => ({ nivel: 'todos', ejecutar });
export default {
  id: 'musica',
  nombre: 'Música',
  descripcion: 'Pone música en el canal de voz, con cola, panel y efectos',
  intents: [GatewayIntentBits.GuildVoiceStates],
  roles: [{ clave: 'dj', nombre: 'DJ' }],
  comandos,
  componentes: {
    ...Object.fromEntries(['pausa', 'repetir', 'menos', 'mas', 'mezclar'].map((k) => [k, todos(controlar(k, true))])),
    saltar: todos(controlar('saltar')),
    parar: todos(controlar('parar')),
    gusta: todos(gusta),
    // El botón del panel abre la cola aparte; las flechas, que traen página, cambian la que ya está abierta.
    cola: todos((i, ctx, [pagina]) => (pagina === undefined ? avisoPrivado(i, verCola()) : actualizar(i, verCola(Number(pagina) || 0)))),
    lista: todos((i, ctx, [tipo, pagina]) => (TITULOS[tipo]
      ? actualizar(i, verLista(i, ctx, tipo, Math.max(0, Number(pagina) || 0))) : avisoPrivado(i, 'Esa opción ya no existe.'))),
    elegir: todos((i, ctx) => agregarVarias(i, ctx, i.values)),
    todas: todos((i, ctx, [ids]) => agregarVarias(i, ctx, ids.split(',').map(enlace))),
  },
  tareas: [{ nombre: 'canal de la música', cada: 30_000, ejecutar: vigilar }],
  cerrar: () => terminar(),
};
