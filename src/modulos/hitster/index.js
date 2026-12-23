import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, escapeMarkdown, GatewayIntentBits,
  MessageFlags, PermissionFlagsBits as P, SlashCommandBuilder, StringSelectMenuBuilder,
} from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { conPartida, crearPartidas, manda } from '../../nucleo/partidas.js';
import { abrirRespuesta, actualizar, avisoPrivado } from '../../nucleo/respuestas.js';
import { plural, unico } from '../../nucleo/util.js';
import { almacen as monedero } from '../economia/monedero.js';
import * as catalogo from './catalogo.js';
import {
  agregar, armarMazo, cabe, lugares, META,
} from './reglas.js';
import { almacen as ranking, comando as comandoRanking } from './ranking.js';
import { voz } from './voz.js';

const PREMIO = 50;
// Canciones que hay que estar en un equipo para que cuente la partida: evita entrar justo a ganar.
const MINIMO_CANCIONES = 3;
const POR_EQUIPO = 10;
const INACTIVA_MS = 20 * 60_000;
const NECESARIOS = [[P.ViewChannel, 'Ver canal'], [P.Connect, 'Conectar'], [P.Speak, 'Hablar']];

const partidas = crearPartidas();
const jugadas = new Set();
// Un bot solo puede estar en un canal de voz por servidor: hay una partida a la vez.
let actual = null;

const m = (id) => `<@${id}>`;
const fila = (...c) => new ActionRowBuilder().addComponents(...c);
const nombre = (n) => `Equipo ${n + 1}`;
const equipoDe = (p, id) => p.equipos.findIndex((e) => e.has(id));
const boton = (p, accion, label, style = ButtonStyle.Secondary, apagado = false) => new ButtonBuilder()
  .setCustomId(`hitster:${accion}:${p.id}:${p.numero}`).setLabel(label).setStyle(style).setDisabled(apagado);
const cancion = (c) => `**${escapeMarkdown(c.title.slice(0, 100))}**, ${escapeMarkdown(c.artist.slice(0, 80))} (${c.year})`;

function campos(p) {
  return p.equipos.map((e, n) => ({
    name: `${nombre(n)}${p.lineas ? `: ${p.lineas[n].length} de ${META}` : ''}`,
    value: [
      [...e].map(m).join(' ') || 'nadie',
      ...(p.lineas?.[n] ?? []).map((c) => `**${c.year}** ${escapeMarkdown(c.title.slice(0, 40))}`),
    ].join('\n').slice(0, 1024),
    inline: true,
  }));
}

const botonesEquipo = (p) => p.equipos.map((_, n) => boton(p, `equipo${n + 1}`, nombre(n), n ? ButtonStyle.Danger : ButtonStyle.Success));

function vista(p) {
  const embed = new EmbedBuilder().setColor(COLOR).setTitle('Hitster').addFields(campos(p));
  const base = { embeds: [embed], allowedMentions: { parse: [] } };
  if (p.fase === 'fin') {
    embed.setDescription(p.final);
    return { ...base, components: [] };
  }
  if (p.fase === 'preparando') {
    embed.setDescription('Preparando la música...');
    return { ...base, components: [] };
  }
  if (p.fase === 'sala') {
    embed.setDescription([
      `Suena un pedazo de canción en <#${p.voz}> y cada equipo la ubica por año en su línea de tiempo. Gana el primero que junta ${META} cartas.`,
      '', `**Mazos:** ${p.elegidos.map((id) => p.mazos.find((x) => x.id === id).name).join(', ')}`,
    ].join('\n').slice(0, 4096));
    return { ...base, components: [
      fila(new StringSelectMenuBuilder().setCustomId(`hitster:mazos:${p.id}:${p.numero}`).setPlaceholder('Elige los mazos')
        .setMinValues(1).setMaxValues(p.mazos.length)
        .addOptions(p.mazos.map((x) => ({
          label: x.name.slice(0, 100), description: plural(x.songs, 'canción', 'canciones'), value: String(x.id), default: p.elegidos.includes(x.id),
        })))),
      fila(...botonesEquipo(p), boton(p, 'empezar', 'Empezar', ButtonStyle.Primary), boton(p, 'fin', 'Cancelar')),
    ] };
  }

  const linea = p.lineas[p.turno];
  if (p.resultado) {
    embed.setDescription(`Era ${cancion(p.carta)}.\n${p.resultado.bien
      ? `✅ El ${nombre(p.turno)} acertó y se queda con la carta.` : `❌ El ${nombre(p.turno)} dijo "${p.resultado.texto}". Se descarta.`}`);
    return { ...base, components: [
      fila(boton(p, 'siguiente', 'Siguiente canción', ButtonStyle.Primary), boton(p, 'repetir', 'Repetir'), boton(p, 'fin', 'Terminar')),
      fila(...botonesEquipo(p)),
    ] };
  }
  const opciones = lugares(linea);
  const elegida = p.propuesta && opciones[p.propuesta.pos];
  const solo = p.equipos[p.turno].size === 1;
  embed.setDescription([
    `**Canción ${p.numero}.** Le toca al **${nombre(p.turno)}**: ¿dónde va?`,
    elegida ? `${m(p.propuesta.quien)} propone **${elegida.texto}**. ${solo ? 'Confirma para revelar.' : 'Falta que confirme otra persona del equipo.'}`
      : 'Elijan un lugar en su línea de tiempo.',
  ].join('\n'));
  return { ...base, components: [
    fila(new StringSelectMenuBuilder().setCustomId(`hitster:ubicar:${p.id}:${p.numero}`).setPlaceholder('¿De qué año es?')
      .addOptions(opciones.map((o, n) => ({ label: o.texto, value: String(n), default: o === elegida })))),
    fila(boton(p, 'confirmar', 'Confirmar', ButtonStyle.Primary, !elegida), boton(p, 'repetir', 'Repetir'), boton(p, 'fin', 'Terminar')),
    fila(...botonesEquipo(p)),
  ] };
}

/** Avisa sin tocar el mensaje de la partida, sirve aunque ya se haya diferido. */
const avisar = (i, content) => i.followUp({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

/** Suelta el canal de voz y la partida. Se puede llamar más de una vez. */
function cerrar(p, final) {
  if (p.fase === 'fin') return;
  p.fase = 'fin';
  p.final = final;
  partidas.borrar(p.id);
  if (actual === p) actual = null;
  p.audio?.salir();
}

async function cerrarSolo(p, motivo) {
  if (p.fase === 'fin') return;
  cerrar(p, motivo);
  // El permiso para editar dura 15 minutos desde el último botón: si ya venció, el mensaje queda como estaba.
  await p.editar(vista(p)).catch(() => {});
}

/** Baja la próxima canción. Si un clip falla, prueba con otra. */
async function sacarCarta(p, ctx) {
  for (let intento = 0; intento < 5 && p.mazo.length; intento++) {
    const carta = p.mazo.pop();
    try {
      const datos = await (p.adelanto?.id === carta.id ? p.adelanto.datos : catalogo.clip(carta));
      jugadas.add(carta.id);
      const proxima = p.mazo.at(-1);
      if (proxima) {
        p.adelanto = { id: proxima.id, datos: catalogo.clip(proxima) };
        p.adelanto.datos.catch(() => {});
      }
      return { carta, datos };
    } catch (err) {
      ctx.log.warn({ err, cancion: carta.id }, 'No se pudo bajar un clip de Hitster');
    }
  }
  return null;
}

function poner(p, { carta, datos }) {
  Object.assign(p, { carta, datos, propuesta: null, resultado: null, numero: p.numero + 1, fase: 'juego' });
  p.audio.sonar(datos);
}

const faltantes = (canal, bot) => {
  const permisos = canal.permissionsFor(bot);
  return NECESARIOS.filter(([b]) => !permisos?.has(b)).map(([, n]) => n);
};

const comando = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('hitster').setDescription('Adivinen el año de la canción, por equipos y en un canal de voz'),
  async ejecutar(i, ctx) {
    const canal = i.member.voice?.channel;
    if (actual) {
      if (equipoDe(actual, i.user.id) < 0 && !manda(i, actual, ctx)) return avisoPrivado(i, `Ya hay una partida en <#${actual.voz}>.`);
      if (actual.fase === 'preparando') return avisoPrivado(i, 'La partida está por empezar.');
      // Vuelve a publicar el tablero, por si quedó muy arriba en el chat.
      actual.editar({ components: [] }).catch(() => {});
      actual.editar = (x) => i.editReply(x);
      return i.reply(vista(actual));
    }
    if (canal?.type !== ChannelType.GuildVoice) return avisoPrivado(i, 'Primero entra a un canal de voz.');
    const faltan = faltantes(canal, i.guild.members.me);
    if (faltan.length) return avisoPrivado(i, `Me faltan permisos en ${canal}: ${faltan.join(', ')}.`);

    const p = partidas.crear({
      creador: i.user.id, voz: canal.id, canal: i.channelId, fase: 'preparando', numero: 0, turno: 0,
      equipos: [new Set([i.user.id]), new Set()], puntos: new Map(), fijos: new Map(), presentes: new Map(), editar: (x) => i.editReply(x),
    });
    actual = p;
    try {
      const responder = await abrirRespuesta(i, { publica: true });
      try {
        p.mazos = await catalogo.mazos();
      } catch (err) {
        ctx.log.warn({ err }, 'Hitster no respondió');
        p.mazos = [];
      }
      if (!p.mazos.length) {
        cerrar(p, '');
        return await responder('No pude cargar las canciones de Hitster. Prueba en un rato.');
      }
      p.elegidos = p.mazos.map((x) => x.id);
      p.fase = 'sala';
      return await responder(vista(p));
    } catch (error) {
      cerrar(p, '');
      throw error;
    }
  },
};

/** Descarta los botones de una canción anterior y renueva el permiso para editar el mensaje. */
const vigente = (fases, fn) => conPartida(partidas, (i, p, [numero], ctx) => {
  if (Number(numero) !== p.numero || !fases.includes(p.fase)) return avisoPrivado(i, 'Eso ya pasó en esta partida.');
  p.editar = (x) => i.editReply(x);
  return fn(i, p, ctx);
});
const jugando = (fn) => vigente(['juego'], (i, p, ctx) => (
  equipoDe(p, i.user.id) < 0 ? avisoPrivado(i, 'No estás en ningún equipo. Elige uno con los botones.') : fn(i, p, ctx)));
const enTurno = (fn) => jugando((i, p, ctx) => {
  if (p.resultado) return avisoPrivado(i, 'Esta canción ya se reveló.');
  return equipoDe(p, i.user.id) === p.turno ? fn(i, p, ctx) : avisoPrivado(i, `Es el turno del ${nombre(p.turno)}.`);
});

const elegirEquipo = (n) => vigente(['sala', 'juego'], (i, p) => {
  if (p.equipos[n].has(i.user.id)) p.equipos[n].delete(i.user.id);
  else {
    if (i.member.voice?.channelId !== p.voz) return avisoPrivado(i, `Entra a <#${p.voz}> para jugar.`);
    // Con la partida andando cada quien queda en su equipo, aunque salga y vuelva a entrar.
    if (p.fase === 'juego' && (p.fijos.get(i.user.id) ?? n) !== n) return avisoPrivado(i, `Ya jugaste por el ${nombre(1 - n)}: no puedes cambiarte hasta la próxima partida.`);
    if (p.equipos[n].size >= POR_EQUIPO) return avisoPrivado(i, 'Ese equipo está completo.');
    p.equipos[1 - n].delete(i.user.id);
    p.equipos[n].add(i.user.id);
    if (p.fase === 'juego') p.fijos.set(i.user.id, n);
  }
  // Si se fue quien propuso, su equipo elige de nuevo.
  if (p.propuesta && !p.equipos[p.turno].has(p.propuesta.quien)) p.propuesta = null;
  return actualizar(i, vista(p));
});

/** Integrantes de cada equipo que jugaron lo suficiente para sumar la partida. */
const validos = (p) => p.equipos.map((e) => [...e].filter((u) => p.presentes.get(u) >= MINIMO_CANCIONES));

function premiar(p, ganador, ctx) {
  const economia = ctx.registro.modulo('economia');
  if (!economia || !ctx.ajustes.moduloActivo(economia)) return '';
  for (const u of validos(p)[ganador]) unico(ctx.db, monedero).sumar(u, PREMIO);
  return ` Quienes jugaron al menos ${MINIMO_CANCIONES} canciones reciben ${plural(PREMIO, 'moneda', 'monedas')}.`;
}

const componentes = {
  equipo1: elegirEquipo(0),
  equipo2: elegirEquipo(1),
  mazos: vigente(['sala'], (i, p, ctx) => {
    if (!manda(i, p, ctx)) return avisoPrivado(i, 'Los mazos los elige quien creó la partida o el staff.');
    p.elegidos = p.mazos.map((x) => x.id).filter((id) => i.values.includes(String(id)));
    return actualizar(i, vista(p));
  }),
  empezar: vigente(['sala'], async (i, p, ctx) => {
    if (!manda(i, p, ctx)) return avisoPrivado(i, 'Empieza quien creó la partida o el staff.');
    if (p.equipos.some((e) => !e.size)) return avisoPrivado(i, 'Falta gente: cada equipo necesita al menos una persona.');
    const canal = i.guild.channels.cache.get(p.voz);
    const faltan = canal ? faltantes(canal, i.guild.members.me) : ['el canal ya no existe'];
    if (faltan.length) return avisoPrivado(i, `No puedo entrar al canal de voz: ${faltan.join(', ')}.`);

    p.fase = 'preparando';
    try {
      await actualizar(i, vista(p));
      const [canciones, audio] = await Promise.allSettled([
        catalogo.canciones(p.elegidos), voz.conectar(canal, { log: ctx.log, alCortarse: () => cerrarSolo(p, 'Me desconectaron del canal de voz.') }),
      ]);
      if (audio.status === 'fulfilled') p.audio = audio.value;
      if (p.fase === 'fin') return void p.audio?.salir();
      if (audio.status === 'rejected') throw audio.reason;
      if (canciones.status === 'rejected') throw canciones.reason;
      p.mazo = armarMazo(canciones.value, jugadas);
      if (p.mazo.length < 3) throw new Error('El mazo tiene muy pocas canciones');
      p.lineas = [[p.mazo.pop()], [p.mazo.pop()]];
      const primera = await sacarCarta(p, ctx);
      if (!primera) throw new Error('Ningún clip disponible');
      if (p.fase === 'fin') return undefined;
      p.equipos.forEach((e, n) => e.forEach((u) => p.fijos.set(u, n)));
      poner(p, primera);
      return await i.editReply(vista(p));
    } catch (err) {
      if (p.fase === 'fin') return undefined;
      ctx.log.warn({ err }, 'No se pudo empezar Hitster');
      p.audio?.salir();
      Object.assign(p, { audio: null, lineas: null, fase: 'sala' });
      await i.editReply(vista(p));
      return avisar(i, 'No pude entrar al canal de voz o cargar las canciones. Prueba de nuevo en un rato.');
    }
  }),
  ubicar: enTurno((i, p) => {
    const pos = Number(i.values[0]);
    if (!lugares(p.lineas[p.turno])[pos]) return avisoPrivado(i, 'Ese lugar no existe.');
    p.propuesta = { pos, quien: i.user.id };
    return actualizar(i, vista(p));
  }),
  confirmar: enTurno((i, p, ctx) => {
    if (!p.propuesta) return avisoPrivado(i, 'Primero elijan un lugar.');
    if (p.propuesta.quien === i.user.id && p.equipos[p.turno].size > 1) return avisoPrivado(i, 'Tiene que confirmar otra persona de tu equipo.');
    const linea = p.lineas[p.turno];
    const lugar = lugares(linea)[p.propuesta.pos];
    p.resultado = { bien: cabe(lugar, p.carta.year), texto: lugar.texto };
    const puntos = p.puntos.get(p.propuesta.quien) ?? { aciertos: 0, intentos: 0 };
    p.puntos.set(p.propuesta.quien, { aciertos: puntos.aciertos + Number(p.resultado.bien), intentos: puntos.intentos + 1 });
    for (const u of p.equipos.flatMap((e) => [...e])) p.presentes.set(u, (p.presentes.get(u) ?? 0) + 1);
    if (p.resultado.bien) agregar(linea, p.carta);
    if (linea.length >= META) {
      unico(ctx.db, ranking).guardar(validos(p), p.puntos, p.turno);
      cerrar(p, `Era ${cancion(p.carta)}.\n🏆 **Ganó el ${nombre(p.turno)}.**${premiar(p, p.turno, ctx)}`);
    }
    return actualizar(i, vista(p));
  }),
  repetir: jugando(async (i, p) => {
    p.audio.sonar(p.datos);
    return i.deferUpdate();
  }),
  siguiente: jugando(async (i, p, ctx) => {
    if (!p.resultado) return avisoPrivado(i, 'Falta revelar esta canción.');
    // La fase evita que dos personas avancen a la vez.
    p.fase = 'preparando';
    await i.deferUpdate();
    const carta = await sacarCarta(p, ctx);
    if (p.fase === 'fin') return undefined;
    if (carta) {
      p.turno = 1 - p.turno;
      poner(p, carta);
    } else {
      const [a, b] = p.lineas.map((l) => l.length);
      unico(ctx.db, ranking).guardar(validos(p), p.puntos, a === b ? null : Number(b > a));
      cerrar(p, `Se acabaron las canciones. ${a === b ? 'Empate.' : `Ganó el ${nombre(a > b ? 0 : 1)}.`}`);
    }
    return i.editReply(vista(p));
  }),
  fin: vigente(['sala', 'juego'], (i, p, ctx) => {
    if (!manda(i, p, ctx)) return avisoPrivado(i, 'La termina quien la creó o el staff.');
    cerrar(p, 'Partida terminada.');
    return actualizar(i, vista(p));
  }),
};

/** Termina si el canal quedó sin personas en dos revisiones seguidas, o si nadie tocó nada en un rato. */
export async function vigilar(ctx, guild, ahora = Date.now()) {
  const p = actual;
  if (!p || p.fase === 'preparando') return;
  const gente = guild.channels.cache.get(p.voz)?.members.filter((x) => !x.user.bot).size ?? 0;
  if (ahora - p.usada > INACTIVA_MS) return cerrarSolo(p, 'La partida se cerró por inactividad.');
  if (!gente && p.vacia) return cerrarSolo(p, 'El canal de voz quedó vacío.');
  p.vacia = !gente;
}

export default {
  id: 'hitster',
  nombre: 'Hitster',
  descripcion: 'Adivinar el año de las canciones, por equipos y con música en el canal de voz',
  intents: [GatewayIntentBits.GuildVoiceStates],
  comandos: [comando, comandoRanking],
  componentes,
  tareas: [{ nombre: 'canal de Hitster', cada: 30_000, ejecutar: vigilar }],
  cerrar: () => actual && cerrar(actual, 'El bot se reinició.'),
};
