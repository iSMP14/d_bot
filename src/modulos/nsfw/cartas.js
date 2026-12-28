import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { tieneNivel } from '../../nucleo/permisos.js';
import { avisoPrivado } from '../../nucleo/respuestas.js';
import { unico } from '../../nucleo/util.js';
import MAZO, { NIVELES, TIPOS } from './mazo.js';

const POR_PERSONA = 30;

export function almacen(db) {
  const crear = db.prepare('INSERT INTO cartas (tipo, nivel, texto, autor) VALUES (?, ?, ?, ?)');
  const textos = db.prepare('SELECT texto FROM cartas WHERE tipo = ? AND nivel = ?');
  const todas = db.prepare('SELECT * FROM cartas ORDER BY id DESC LIMIT 200');
  const ver = db.prepare('SELECT * FROM cartas WHERE id = ?');
  const borrar = db.prepare('DELETE FROM cartas WHERE id = ?');
  const cuantas = db.prepare('SELECT COUNT(*) AS n FROM cartas WHERE autor = ?');
  return {
    crear: (c) => Number(crear.run(c.tipo, c.nivel, c.texto, c.autor).lastInsertRowid),
    mazo: (tipo, nivel) => [...MAZO[tipo][nivel], ...textos.all(tipo, nivel).map((c) => c.texto)],
    todas: () => todas.all(),
    ver: (id) => ver.get(id) ?? null,
    borrar: (id) => borrar.run(id),
    cuantas: (u) => cuantas.get(u).n,
  };
}

/** Los hilos heredan la restricción de edad de su canal. */
export const esMas18 = (canal) => Boolean(canal?.isThread?.() ? canal.parent?.nsfw : canal?.nsfw);

const opciones = (mapa) => Object.entries(mapa).map(([value, name]) => ({ name, value }));

export const carta = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('carta').setDescription('Cartas propias del grupo para /nsfw')
    .addSubcommand((s) => s.setName('agregar').setDescription('Agrega una carta')
      .addStringOption((o) => o.setName('tipo').setDescription('Dónde sale').setRequired(true).addChoices(...opciones(TIPOS)))
      .addStringOption((o) => o.setName('nivel').setDescription('Nivel').setRequired(true).addChoices(...opciones(NIVELES)))
      .addStringOption((o) => o.setName('texto').setDescription('Sin fotos, sin nombres y nada peligroso. ¿Qué prefieres?: opción A | opción B').setMaxLength(200).setRequired(true)))
    .addSubcommand((s) => s.setName('lista').setDescription('Muestra las cartas del grupo'))
    .addSubcommand((s) => s.setName('borrar').setDescription('Borra una carta')
      .addIntegerOption((o) => o.setName('numero').setDescription('Sale en la lista').setMinValue(1).setRequired(true))),
  async ejecutar(i, ctx) {
    const bd = unico(ctx.db, almacen);
    const sub = i.options.getSubcommand();
    const adulto = esMas18(i.channel);
    if (sub === 'lista') {
      const lista = bd.todas().filter((c) => adulto || c.nivel !== 'mas18');
      if (!lista.length) return avisoPrivado(i, 'No hay cartas propias. Agrega una con `/carta agregar`.');
      return avisoPrivado(i, { embeds: [new EmbedBuilder().setColor(COLOR).setTitle('Cartas del grupo')
        .setDescription(lista.map((c) => `**${c.id}.** ${TIPOS[c.tipo]}, ${NIVELES[c.nivel]}: ${c.texto} (<@${c.autor}>)`).join('\n').slice(0, 4096))
        .setFooter(adulto ? null : { text: 'Las +18 se ven solo en canales con restricción de edad.' })] });
    }
    if (sub === 'agregar') {
      const c = { tipo: i.options.getString('tipo', true), nivel: i.options.getString('nivel', true), texto: i.options.getString('texto', true).trim(), autor: i.user.id };
      if (c.nivel === 'mas18' && !adulto) return avisoPrivado(i, 'Las cartas +18 se agregan en un canal con restricción de edad.');
      if (!c.texto) return avisoPrivado(i, 'La carta está vacía.');
      if (c.tipo === 'prefiere' && c.texto.split('|').filter((x) => x.trim()).length !== 2) {
        return avisoPrivado(i, 'Escribe las dos opciones separadas por |, por ejemplo: `volar | ser invisible`.');
      }
      if (bd.cuantas(i.user.id) >= POR_PERSONA) return avisoPrivado(i, `Tienes ${POR_PERSONA} cartas, que es el máximo. Borra alguna.`);
      const id = bd.crear(c);
      await avisoPrivado(i, `Carta ${id} agregada.`);
      return ctx.bitacora('Carta nueva', `${i.user} agregó la carta ${id} (${TIPOS[c.tipo]}, ${NIVELES[c.nivel]}).`);
    }
    const c = bd.ver(i.options.getInteger('numero', true));
    if (!c) return avisoPrivado(i, 'Esa carta no existe.');
    if (c.autor !== i.user.id && !tieneNivel(i, 'staff', ctx.ajustes)) return avisoPrivado(i, 'La borra quien la creó o el staff.');
    bd.borrar(c.id);
    return avisoPrivado(i, 'Carta borrada.');
  },
};
