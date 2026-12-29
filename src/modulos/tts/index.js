import { execFile } from 'node:child_process';
import { ChannelType, Events, GatewayIntentBits, SlashCommandBuilder } from 'discord.js';
import { StreamType } from '@discordjs/voice';
import { tieneNivel } from '../../nucleo/permisos.js';
import { abrirRespuesta, avisoPrivado } from '../../nucleo/respuestas.js';
import { faltantesVoz, voz } from '../../nucleo/voz.js';
import { decirComo } from './diccionario.js';
import { TONOS, tonoDe } from './tono.js';

// Google acepta hasta 200 caracteres por audio; más largo se corta en trozos.
const TROZO = 200;
const MAXIMO = 400;
const EN_COLA = 10;
const AVISO_MS = 10 * 60_000;

const VOZ = 'es-CO-SalomeNeural';
const PYTHON = process.env.TTS_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');

// ponytail: las dos voces son gratis y no oficiales. Salomé (colombiana) es la de Microsoft Edge, vía la librería
// edge-tts, que mantiene al día el token que exige Microsoft; si se rompe, actualizarla (o pasar a Azure con clave).
export const voces = {
  edge: (texto, tono) => new Promise((listo, fallo) => {
    // --text= evita que un mensaje que parte con "-" se lea como opción.
    execFile(PYTHON, ['-m', 'edge_tts', '--voice', VOZ, ...(TONOS[tono] ?? []), `--text=${texto}`], { encoding: 'buffer', timeout: 20_000, maxBuffer: 5e6 }, (err, audio) => {
      if (err || !audio.length) return fallo(err ?? new Error('edge-tts no devolvió audio'));
      return listo(audio);
    });
  }),
  // La voz de Google Translate, la misma de TTS Bot. Queda de respaldo.
  async google(texto) {
    const url = `https://translate.google.com.mx/translate_tts?ie=UTF-8&client=tw-ob&tl=es&q=${encodeURIComponent(texto)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`Google TTS respondió ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  },
  /** Los audios (MP3) de un texto: Salomé con su tono, o Google en trozos (y sin tono) si ella falla. */
  async decir({ texto, tono }, log) {
    try {
      return [await voces.edge(texto, tono)];
    } catch (err) {
      log.warn({ err }, 'Falló la voz de Salomé; uso la de Google');
    }
    const audios = [];
    for (const parte of trozos(texto)) audios.push(await voces.google(parte));
    return audios;
  },
};

/** Lo que se lee de un mensaje: sin enlaces, emojis con nombre ni formato. */
export function limpiar(m) {
  const texto = m.cleanContent
    .replace(/https?:\/\/\S+/g, ' un enlace ')
    .replace(/<a?:(\w+):\d+>/g, ' $1 ')
    .replace(/\|\|.*?\|\|/gs, ' spoiler ')
    .replace(/[*_~`>|#]/g, '')
    // Letras estiradas ("papiii", "holaaa") a una sola: si no, la voz lee "iii" como número romano.
    .replace(/(\p{L})\1{2,}/gu, '$1')
    .replace(/ii/gi, 'i')
    .replace(/\s+/g, ' ')
    .trim();
  if (texto) return decirComo(texto.length > MAXIMO ? `${texto.slice(0, MAXIMO)}, etcétera` : texto);
  return m.attachments?.size || m.stickers?.size ? 'mandó un archivo' : '';
}

export function trozos(texto) {
  const partes = [];
  let resto = texto;
  while (resto.length > TROZO) {
    const corte = resto.lastIndexOf(' ', TROZO);
    const n = corte > 0 ? corte : TROZO;
    partes.push(resto.slice(0, n));
    resto = resto.slice(n).trim();
  }
  return resto ? [...partes, resto] : partes;
}

// Un solo canal de voz por servidor: hay una sesión a la vez.
let sesion = null;

function terminar(motivo) {
  const s = sesion;
  if (!s) return;
  sesion = null;
  s.audio?.salir();
  if (motivo) s.avisar(motivo);
}

async function hablar(s, ctx) {
  if (s.hablando || !s.audio) return;
  s.hablando = true;
  try {
    while (s.cola.length && sesion === s) {
      try {
        for (const audio of await voces.decir(s.cola.shift(), ctx.log)) await s.audio.sonar(audio, StreamType.Arbitrary);
      } catch (err) {
        ctx.log.warn({ err }, 'No pude leer un mensaje en voz');
      }
    }
  } finally {
    s.hablando = false;
  }
}

/** Crea la sesión y entra al canal. Lo que llegue mientras se conecta queda en la cola. */
async function abrir(canal, textos, avisar, ctx) {
  const s = { voz: canal.id, textos: new Set(textos), cola: [], hablando: false, ultimo: null, avisar };
  sesion = s;
  try {
    s.audio = await voz.conectar(canal, { log: ctx.log, quien: 'el TTS', alCortarse: () => sesion === s && terminar('Me desconectaron del canal de voz.') });
  } catch (err) {
    if (sesion === s) sesion = null;
    throw err;
  }
  if (sesion !== s) {
    s.audio.salir();
    return null;
  }
  hablar(s, ctx);
  return s;
}

const avisarEn = (canal) => (texto) => canal?.send({ content: texto, allowedMentions: { parse: [] } }).catch(() => {});

// Último aviso de "estoy en otra llamada" por canal, para no repetirlo a cada mensaje.
const avisados = new Map();

function avisarOcupada(m, canal) {
  const ahora = Date.now();
  if (ahora - (avisados.get(m.channelId) ?? 0) < AVISO_MS) return;
  avisados.set(m.channelId, ahora);
  return avisarEn(m.channel)(`Estoy en otra llamada (<#${canal}>), así que no puedo leer este chat. Cuando me desocupe, escribe de nuevo.`);
}

export async function alEscribir(ctx, m) {
  if (m.author.bot || !m.member) return;
  // Solo se lee a quien está en la llamada, como TTS Bot.
  const enLlamada = m.member.voice?.channelId;
  const ocupada = voz.ocupado();
  if (enLlamada === m.channelId && ocupada && ocupada.canal !== m.channelId) return avisarOcupada(m, ocupada.canal);
  if (!sesion && enLlamada === m.channelId && !voz.ocupado()) {
    // Escribir en el chat del canal de voz donde estás conectado basta para que entre.
    if (m.channel?.type !== ChannelType.GuildVoice || faltantesVoz(m.channel, m.guild.members.me).length) return;
    abrir(m.channel, [m.channelId], avisarEn(m.channel), ctx).catch((err) => ctx.log.warn({ err }, 'No pude entrar al canal de voz para el TTS'));
  }
  const s = sesion;
  if (!s || !s.textos.has(m.channelId) || enLlamada !== s.voz) return;
  const texto = limpiar(m);
  if (!texto || s.cola.length >= EN_COLA) return;
  s.cola.push({ texto: s.ultimo === m.author.id ? texto : `${m.member.displayName} dice: ${texto}`, tono: tonoDe(m.cleanContent) });
  s.ultimo = m.author.id;
  return hablar(s, ctx);
}

const comando = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('tts').setDescription('Leo en voz alta lo que escriben en el chat')
    .addSubcommand((x) => x.setName('entrar').setDescription('Entro a tu canal de voz y leo este chat (en el chat de la llamada entro sola)'))
    .addSubcommand((x) => x.setName('salir').setDescription('Dejo de leer y salgo del canal de voz')),
  async ejecutar(i, ctx) {
    const canal = i.member.voice?.channel;
    if (i.options.getSubcommand() === 'salir') {
      if (!sesion) return avisoPrivado(i, 'No estoy leyendo ningún chat.');
      if (canal?.id !== sesion.voz && !tieneNivel(i, 'staff', ctx.ajustes)) return avisoPrivado(i, `Entra a <#${sesion.voz}> para sacarme.`);
      terminar();
      return i.reply({ content: 'Listo, dejé de leer el chat.', allowedMentions: { parse: [] } });
    }
    if (canal?.type !== ChannelType.GuildVoice) return avisoPrivado(i, 'Primero entra a un canal de voz.');
    if (sesion) {
      if (sesion.voz !== canal.id) return avisoPrivado(i, `Ya estoy leyendo en <#${sesion.voz}>.`);
      sesion.textos.add(i.channelId);
      return i.reply({ content: `También leo lo que escriban en <#${i.channelId}>.`, allowedMentions: { parse: [] } });
    }
    const ocupada = voz.ocupado();
    if (ocupada) return avisoPrivado(i, `Estoy en <#${ocupada.canal}> con ${ocupada.quien}.`);
    const faltan = faltantesVoz(canal, i.guild.members.me);
    if (faltan.length) return avisoPrivado(i, `Me faltan permisos en ${canal}: ${faltan.join(', ')}.`);

    const responder = await abrirRespuesta(i, { publica: true });
    try {
      if (!await abrir(canal, [i.channelId, canal.id], avisarEn(i.channel), ctx)) return responder('Me sacaron antes de terminar de entrar.');
    } catch (err) {
      ctx.log.warn({ err }, 'No pude entrar al canal de voz para el TTS');
      return responder('No pude entrar al canal de voz. Prueba de nuevo en un rato.');
    }
    const otro = i.channelId === canal.id ? '' : ` y en <#${i.channelId}>`;
    return responder(`🎙️ Leo lo que escriban en el chat de ${canal}${otro}, solo de quienes están en la llamada. Para que pare: \`/tts salir\`.`);
  },
};

/** Sale si el canal quedó sin personas en dos revisiones seguidas. */
export function vigilar(ctx, guild) {
  const s = sesion;
  if (!s?.audio) return;
  const gente = guild.channels.cache.get(s.voz)?.members.filter((x) => !x.user.bot).size ?? 0;
  if (!gente && s.vacia) return terminar('Salí del canal de voz porque quedó vacío.');
  s.vacia = !gente;
}

export default {
  id: 'tts',
  nombre: 'TTS',
  descripcion: 'Lee en voz alta el chat a quienes están en la llamada',
  intents: [GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildVoiceStates],
  comandos: [comando],
  eventos: [{ nombre: Events.MessageCreate, ejecutar: alEscribir }],
  tareas: [{ nombre: 'canal del TTS', cada: 30_000, ejecutar: vigilar }],
  cerrar: () => terminar(),
};
