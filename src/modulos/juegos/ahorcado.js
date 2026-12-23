import { ActionRowBuilder, EmbedBuilder, SlashCommandBuilder, StringSelectMenuBuilder } from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { conPartida, crearPartidas } from '../../nucleo/partidas.js';
import { actualizar, avisoPrivado } from '../../nucleo/respuestas.js';
import { elegir } from '../../nucleo/util.js';
import PALABRAS from './palabras.js';

const ERRORES = 6;
const LETRAS = 'abcdefghijklmnñopqrstuvwxyz';
const partidas = crearPartidas();

/** Sin tildes, pero la ñ sigue siendo ñ. */
export const simple = (t) => t.toLowerCase().replace(/[áéíóúü]/g, (l) => 'aeiouu'['áéíóúü'.indexOf(l)]);

export function estado(p) {
  const letras = [...simple(p.palabra)];
  const malas = [...p.usadas].filter((l) => !letras.includes(l));
  return { malas, gana: letras.every((l) => p.usadas.has(l)), pierde: malas.length >= ERRORES };
}

function mensaje(p) {
  const { malas, gana, pierde } = estado(p);
  const fin = gana || pierde;
  const letras = [...simple(p.palabra)];
  const visible = [...p.palabra].map((l, n) => (fin || p.usadas.has(letras[n]) ? l.toUpperCase() : '_')).join(' ');
  const embed = new EmbedBuilder().setColor(COLOR).setTitle(gana ? '¡La sacaron!' : pierde ? 'Ahorcado' : `Ahorcado: ${p.categoria.toLowerCase()}`)
    .setDescription([
      `\`${visible}\``, '', `${'❤️'.repeat(ERRORES - malas.length)}${'🖤'.repeat(malas.length)}`,
      ...(malas.length ? [`No van: ${malas.join(', ').toUpperCase()}`] : []),
    ].join('\n'));
  const menu = (grupo, n) => {
    const libres = [...grupo].filter((l) => !p.usadas.has(l));
    if (!libres.length) return [];
    return [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
      .setCustomId(`juegos:letra:${p.id}:${n}`).setPlaceholder(`Letras ${grupo[0].toUpperCase()} a ${grupo.at(-1).toUpperCase()}`)
      .addOptions(libres.map((l) => ({ label: l.toUpperCase(), value: l }))))];
  };
  return {
    embeds: [embed], allowedMentions: { parse: [] },
    components: fin ? [] : [...menu(LETRAS.slice(0, 14), 1), ...menu(LETRAS.slice(14), 2)],
  };
}

export const ahorcado = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('ahorcado').setDescription('Adivinen la palabra entre todos'),
  async ejecutar(i) {
    const categoria = elegir(Object.keys(PALABRAS));
    const p = partidas.crear({ categoria, palabra: elegir(PALABRAS[categoria]), usadas: new Set() });
    return i.reply(mensaje(p));
  },
};

export const elegirLetra = conPartida(partidas, (i, p) => {
  const [letra] = i.values;
  if (p.usadas.has(letra)) return avisoPrivado(i, 'Esa letra ya salió.');
  p.usadas.add(letra);
  const { gana, pierde } = estado(p);
  if (gana || pierde) partidas.borrar(p.id);
  return actualizar(i, mensaje(p));
});

export const partidasAhorcado = partidas;
