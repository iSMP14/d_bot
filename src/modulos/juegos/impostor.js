import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder, StringSelectMenuBuilder,
} from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { alternarJugador, conPartida, crearPartidas, manda } from '../../nucleo/partidas.js';
import { actualizar, avisoPrivado } from '../../nucleo/respuestas.js';
import { barajar, elegir, plural } from '../../nucleo/util.js';
import PALABRAS from './palabras.js';

const MINIMO = 3;
const MAXIMO = 15;
const partidas = crearPartidas();

/** Quien recibió más votos, o null si hay empate o nadie votó. */
export function masVotado(votos) {
  const cuenta = new Map();
  for (const v of votos.values()) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
  const orden = [...cuenta].sort((a, b) => b[1] - a[1]);
  return !orden.length || orden[0][1] === orden[1]?.[1] ? null : orden[0][0];
}

const boton = (p, accion, label, style) => new ButtonBuilder().setCustomId(`juegos:${accion}:${p.id}`).setLabel(label).setStyle(style);

function mensaje(p) {
  const embed = new EmbedBuilder().setColor(COLOR).setTitle('Impostor');
  const base = { embeds: [embed], allowedMentions: { parse: [] } };
  const gente = [...p.jugadores.keys()].map((j) => `<@${j}>`);
  if (p.fase === 'sala') {
    embed.setDescription(`Todos reciben la misma palabra, menos el impostor. Por turnos, cada persona dice una pista y al final votan.\n\n**Juegan (${gente.length}, mínimo ${MINIMO}):**\n${gente.join('\n') || 'nadie'}`);
    return { ...base, components: [new ActionRowBuilder().addComponents(
      boton(p, 'impunir', 'Unirme o salir', ButtonStyle.Success), boton(p, 'impempezar', 'Empezar', ButtonStyle.Primary),
    )] };
  }
  if (p.fase === 'fin') {
    const acusado = masVotado(p.votos);
    const cuenta = [...p.votos.values()].reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map());
    embed.setTitle(acusado === p.impostor ? '¡Lo pillaron!' : 'Ganó el impostor').setDescription([
      `El impostor era <@${p.impostor}>.`, `La palabra era **${p.palabra}**.`, '',
      ...[...cuenta].sort((a, b) => b[1] - a[1]).map(([j, n]) => `<@${j}>: ${plural(n, 'voto', 'votos')}`),
    ].join('\n'));
    return { ...base, components: [] };
  }
  embed.setDescription([
    `**Categoría:** ${p.categoria}`, `**Orden:** ${p.orden.map((j) => `<@${j}>`).join(', ')}`, '',
    'Mira tu palabra, da una pista en tu turno y vota cuando terminen.', `**Votaron:** ${p.votos.size} de ${p.jugadores.size}`,
  ].join('\n'));
  return { ...base, components: [
    new ActionRowBuilder().addComponents(boton(p, 'imppalabra', 'Ver mi palabra', ButtonStyle.Primary), boton(p, 'impcerrar', 'Cerrar votación', ButtonStyle.Danger)),
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`juegos:impvotar:${p.id}`).setPlaceholder('¿Quién es el impostor?')
      .addOptions([...p.jugadores].map(([value, nombre]) => ({ label: nombre.slice(0, 100), value })))),
  ] };
}

export const impostor = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('impostor').setDescription('Descubran quién no sabe la palabra'),
  async ejecutar(i) {
    const p = partidas.crear({ creador: i.user.id, fase: 'sala', jugadores: new Map([[i.user.id, i.member.displayName]]), votos: new Map() });
    return i.reply(mensaje(p));
  },
};

const enFase = (fase, fn) => conPartida(partidas, (i, p, datos, ctx) => (
  p.fase === fase ? fn(i, p, ctx) : avisoPrivado(i, 'Eso ya pasó en esta partida.')));

function terminar(i, p) {
  p.fase = 'fin';
  partidas.borrar(p.id);
  return actualizar(i, mensaje(p));
}

export const botonesImpostor = {
  impunir: enFase('sala', (i, p) => {
    const no = alternarJugador(i, p, MAXIMO);
    return no ? avisoPrivado(i, no) : actualizar(i, mensaje(p));
  }),
  impempezar: enFase('sala', (i, p, ctx) => {
    if (!manda(i, p, ctx)) return avisoPrivado(i, 'Empieza quien creó la partida o el staff.');
    if (p.jugadores.size < MINIMO) return avisoPrivado(i, `Se necesitan al menos ${MINIMO} personas.`);
    const categoria = elegir(Object.keys(PALABRAS));
    const personas = [...p.jugadores.keys()];
    Object.assign(p, { fase: 'juego', categoria, palabra: elegir(PALABRAS[categoria]), impostor: elegir(personas), orden: barajar(personas) });
    return actualizar(i, mensaje(p));
  }),
  imppalabra: enFase('juego', (i, p) => {
    if (!p.jugadores.has(i.user.id)) return avisoPrivado(i, 'No estás en esta partida.');
    return avisoPrivado(i, p.impostor === i.user.id ? '**Eres el impostor.** Disimula y no te hagas notar.' : `Tu palabra es **${p.palabra}**.`);
  }),
  impvotar: enFase('juego', (i, p) => {
    if (!p.jugadores.has(i.user.id)) return avisoPrivado(i, 'No estás en esta partida.');
    if (i.values[0] === i.user.id) return avisoPrivado(i, 'No puedes votar por ti.');
    p.votos.set(i.user.id, i.values[0]);
    return p.votos.size === p.jugadores.size ? terminar(i, p) : actualizar(i, mensaje(p));
  }),
  impcerrar: enFase('juego', (i, p, ctx) => {
    if (!manda(i, p, ctx)) return avisoPrivado(i, 'La cierra quien creó la partida o el staff.');
    return terminar(i, p);
  }),
};

export const partidasImpostor = partidas;
