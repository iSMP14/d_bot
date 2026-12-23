import { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } from 'discord.js';
import { conPartida, crearPartidas } from '../../nucleo/partidas.js';
import { actualizar, avisoPrivado } from '../../nucleo/respuestas.js';
import { barajar } from '../../nucleo/util.js';

const LINEAS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const FICHA = ['❌', '⭕'];
const partidas = crearPartidas();

/** 0 o 1 si ganó ese jugador, 'empate' o null si sigue. */
export function resultado(t) {
  const l = LINEAS.find(([a, b, c]) => t[a] !== null && t[a] === t[b] && t[b] === t[c]);
  if (l) return t[l[0]];
  return t.every((x) => x !== null) ? 'empate' : null;
}

function mensaje(p) {
  const r = resultado(p.tablero);
  const quien = (n) => `<@${p.personas[n]}> ${FICHA[n]}`;
  const estado = r === null ? `Le toca a ${quien(p.turno)}` : r === 'empate' ? 'Empate.' : `Ganó ${quien(r)}`;
  return {
    content: `**Gato:** ${quien(0)} contra ${quien(1)}\n${estado}`,
    allowedMentions: { users: [] },
    components: [0, 3, 6].map((f) => new ActionRowBuilder().addComponents([0, 1, 2].map((c) => {
      const casilla = p.tablero[f + c];
      const b = new ButtonBuilder().setCustomId(`juegos:gato:${p.id}:${f + c}`)
        .setStyle(ButtonStyle.Secondary).setDisabled(casilla !== null || r !== null);
      return casilla === null ? b.setLabel('\u200b') : b.setEmoji(FICHA[casilla]);
    }))),
  };
}

export const gato = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('gato').setDescription('Juega al gato con alguien')
    .addUserOption((o) => o.setName('persona').setDescription('Contra quién').setRequired(true)),
  async ejecutar(i) {
    const rival = i.options.getUser('persona', true);
    if (rival.bot || rival.id === i.user.id) return avisoPrivado(i, 'Elige a otra persona.');
    const p = partidas.crear({ personas: barajar([i.user.id, rival.id]), turno: 0, tablero: Array(9).fill(null) });
    return i.reply({ ...mensaje(p), allowedMentions: { users: [rival.id] } });
  },
};

export const jugarGato = conPartida(partidas, (i, p, [n]) => {
  if (!p.personas.includes(i.user.id)) return avisoPrivado(i, 'No estás en esta partida.');
  if (p.personas[p.turno] !== i.user.id) return avisoPrivado(i, 'No es tu turno.');
  if (p.tablero[n] !== null) return avisoPrivado(i, 'Esa casilla está ocupada.');
  p.tablero[n] = p.turno;
  p.turno = 1 - p.turno;
  if (resultado(p.tablero) !== null) partidas.borrar(p.id);
  return actualizar(i, mensaje(p));
});

export const partidasGato = partidas;
