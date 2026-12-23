import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { abrirRespuesta } from '../../nucleo/respuestas.js';
import { leerMomento, marca, unico } from '../../nucleo/util.js';

const MAXIMO = 20;
const UN_ANIO = 366 * 864e5;

export function almacen(db) {
  const crear = db.prepare('INSERT INTO recordatorios (usuario, canal, texto, cuando) VALUES (?, ?, ?, ?)');
  const suyos = db.prepare('SELECT * FROM recordatorios WHERE usuario = ? ORDER BY cuando');
  const borrar = db.prepare('DELETE FROM recordatorios WHERE id = ? AND usuario = ?');
  const listos = db.prepare('SELECT * FROM recordatorios WHERE cuando <= ? ORDER BY cuando LIMIT 50');
  return {
    crear: (u, canal, texto, cuando) => Number(crear.run(u, canal, texto, cuando).lastInsertRowid),
    suyos: (u) => suyos.all(u),
    borrar: (id, u) => borrar.run(id, u).changes === 1,
    listos: () => listos.all(Date.now()),
  };
}

export async function enviarRecordatorios(ctx, guild) {
  const bd = unico(ctx.db, almacen);
  for (const r of bd.listos()) {
    bd.borrar(r.id, r.usuario);
    const miembro = await guild.members.fetch(r.usuario).catch(() => null);
    if (!miembro) continue;
    try {
      await miembro.user.send({ content: `⏰ **Recordatorio:** ${r.texto}`, allowedMentions: { parse: [] } });
    } catch {
      // El texto es privado: en el canal solo se avisa que había uno.
      const canal = await guild.channels.fetch(r.canal).catch(() => null);
      await canal?.send({
        content: `<@${r.usuario}>, tenías un recordatorio para ahora, pero no pude escribirte porque tienes cerrados los mensajes directos.`,
        allowedMentions: { users: [r.usuario] },
      }).catch(() => {});
    }
  }
}

export default {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('recordar').setDescription('Te escribo por mensaje directo cuando llegue la hora')
    .addSubcommand((s) => s.setName('crear').setDescription('Crea un recordatorio')
      .addStringOption((o) => o.setName('cuando').setDescription('Ejemplos: 30m, 2h, 21:00, 25/12 21:00').setMaxLength(30).setRequired(true))
      .addStringOption((o) => o.setName('texto').setDescription('Qué te recuerdo').setMaxLength(1000).setRequired(true)))
    .addSubcommand((s) => s.setName('lista').setDescription('Muestra los tuyos'))
    .addSubcommand((s) => s.setName('borrar').setDescription('Borra uno')
      .addIntegerOption((o) => o.setName('numero').setDescription('Sale en la lista').setMinValue(1).setRequired(true))),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const bd = unico(ctx.db, almacen);
    const sub = i.options.getSubcommand();
    if (sub === 'borrar') return responder(bd.borrar(i.options.getInteger('numero', true), i.user.id) ? 'Recordatorio borrado.' : 'No tienes ese recordatorio.');
    const suyos = bd.suyos(i.user.id);
    if (sub === 'lista') {
      if (!suyos.length) return responder('No tienes recordatorios.');
      return responder({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle('Tus recordatorios')
        .setDescription(suyos.map((r) => `**${r.id}.** ${marca(r.cuando, 'f')} · ${r.texto.slice(0, 120)}`).join('\n').slice(0, 4096))] });
    }
    if (suyos.length >= MAXIMO) return responder(`Tienes ${MAXIMO} recordatorios, que es el máximo. Borra alguno.`);
    const cuando = leerMomento(i.options.getString('cuando', true));
    if (!cuando || cuando - Date.now() > UN_ANIO) return responder('No entendí la hora. Usa algo como 30m, 2h, 21:00 o 25/12 21:00 (hora de Chile, máximo un año).');
    const id = bd.crear(i.user.id, i.channelId, i.options.getString('texto', true), cuando);
    return responder(`Te aviso ${marca(cuando)} (${marca(cuando, 'f')}). Es el recordatorio ${id}.`);
  },
};
