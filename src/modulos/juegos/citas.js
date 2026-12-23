import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { tieneNivel } from '../../nucleo/permisos.js';
import { avisoPrivado } from '../../nucleo/respuestas.js';
import { unico } from '../../nucleo/util.js';

export function almacen(db) {
  const crear = db.prepare('INSERT INTO citas (persona, texto, autor, creada) VALUES (?, ?, ?, ?)');
  const azar = db.prepare('SELECT * FROM citas WHERE (?1 IS NULL OR persona = ?1) ORDER BY RANDOM() LIMIT 1');
  const ver = db.prepare('SELECT * FROM citas WHERE id = ?');
  const borrar = db.prepare('DELETE FROM citas WHERE id = ?');
  return {
    crear: (c) => Number(crear.run(c.persona, c.texto, c.autor, Date.now()).lastInsertRowid),
    azar: (persona = null) => azar.get(persona) ?? null,
    ver: (id) => ver.get(id) ?? null,
    borrar: (id) => borrar.run(id),
  };
}

const tarjeta = (c) => ({
  embeds: [new EmbedBuilder().setColor(COLOR).setDescription(`“${c.texto}”\n— <@${c.persona}>, <t:${Math.floor(c.creada / 1000)}:D>`)
    .setFooter({ text: `Cita ${c.id}` })],
  allowedMentions: { parse: [] },
});

export const cita = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('cita').setDescription('Frases célebres del servidor')
    .addSubcommand((s) => s.setName('guardar').setDescription('Guarda una frase')
      .addUserOption((o) => o.setName('persona').setDescription('Quién la dijo').setRequired(true))
      .addStringOption((o) => o.setName('texto').setDescription('Qué dijo').setMaxLength(500).setRequired(true)))
    .addSubcommand((s) => s.setName('azar').setDescription('Muestra una al azar')
      .addUserOption((o) => o.setName('persona').setDescription('Solo de esta persona')))
    .addSubcommand((s) => s.setName('borrar').setDescription('Borra una frase')
      .addIntegerOption((o) => o.setName('numero').setDescription('Sale al pie de la cita').setMinValue(1).setRequired(true))),
  async ejecutar(i, ctx) {
    const bd = unico(ctx.db, almacen);
    const sub = i.options.getSubcommand();
    if (sub === 'guardar') {
      const id = bd.crear({ persona: i.options.getUser('persona', true).id, texto: i.options.getString('texto', true), autor: i.user.id });
      return i.reply(tarjeta(bd.ver(id)));
    }
    if (sub === 'azar') {
      const c = bd.azar(i.options.getUser('persona')?.id);
      return c ? i.reply(tarjeta(c)) : avisoPrivado(i, 'No hay citas guardadas.');
    }
    const c = bd.ver(i.options.getInteger('numero', true));
    if (!c) return avisoPrivado(i, 'Esa cita no existe.');
    if (![c.persona, c.autor].includes(i.user.id) && !tieneNivel(i, 'staff', ctx.ajustes)) {
      return avisoPrivado(i, 'La puede borrar quien la dijo, quien la guardó o el staff.');
    }
    bd.borrar(c.id);
    return avisoPrivado(i, 'Cita borrada.');
  },
};
