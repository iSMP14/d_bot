import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder,
} from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { conPartida, crearPartidas } from '../../nucleo/partidas.js';
import { avisoPrivado } from '../../nucleo/respuestas.js';
import { barajar } from '../../nucleo/util.js';
import PREGUNTAS from './preguntas.js';

const SEGUNDOS = 20;
const partidas = crearPartidas();
let mazo = [];

function mensaje(p, fin = false) {
  const bien = [...p.respuestas].filter(([, n]) => p.opciones[n] === p.correcta).map(([u]) => `<@${u}>`);
  const embed = new EmbedBuilder().setColor(COLOR).setTitle(p.pregunta).setDescription(fin
    ? `**Era ${p.correcta}.**\n${bien.length ? `Acertaron: ${bien.slice(0, 40).join(', ')}` : 'Nadie acertó.'}`
    : `Responde hasta <t:${Math.floor(p.termina / 1000)}:T>. Vale tu primera respuesta.`);
  return {
    embeds: [embed], allowedMentions: { parse: [] },
    components: [new ActionRowBuilder().addComponents(p.opciones.map((o, n) => new ButtonBuilder()
      .setCustomId(`juegos:trivia:${p.id}:${n}`).setLabel(o).setDisabled(fin)
      .setStyle(fin && o === p.correcta ? ButtonStyle.Success : ButtonStyle.Secondary)))],
  };
}

export const trivia = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('trivia').setDescription('Una pregunta para todo el canal'),
  async ejecutar(i, ctx) {
    if (partidas.enCanal(i.channelId)) return avisoPrivado(i, 'Ya hay una pregunta en curso en este canal.');
    if (!mazo.length) mazo = barajar(PREGUNTAS);
    const [pregunta, correcta, ...otras] = mazo.pop();
    const p = partidas.crear({
      canal: i.channelId, pregunta, correcta, opciones: barajar([correcta, ...otras]), respuestas: new Map(),
      termina: Date.now() + SEGUNDOS * 1000,
    });
    p.cerrar = async () => {
      if (partidas.borrar(p.id)) await i.editReply(mensaje(p, true)).catch((err) => ctx.log.warn({ err }, 'No se pudo cerrar la trivia'));
    };
    setTimeout(p.cerrar, SEGUNDOS * 1000).unref();
    try {
      return await i.reply(mensaje(p));
    } catch (error) {
      partidas.borrar(p.id);
      throw error;
    }
  },
};

export const responderTrivia = conPartida(partidas, (i, p, [n]) => {
  if (p.respuestas.has(i.user.id)) return avisoPrivado(i, 'Ya respondiste.');
  p.respuestas.set(i.user.id, Number(n));
  return avisoPrivado(i, `Tu respuesta: **${p.opciones[Number(n)]}**.`);
});

export const partidasTrivia = partidas;
