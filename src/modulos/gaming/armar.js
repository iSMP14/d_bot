import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder,
} from 'discord.js';
import { COLOR, permisosFaltantes } from '../../nucleo/mensajeria.js';
import { tieneNivel } from '../../nucleo/permisos.js';
import { abrirRespuesta, actualizar, avisoPrivado } from '../../nucleo/respuestas.js';
import { transaccion, unico } from '../../nucleo/util.js';

const VENCE_MS = 6 * 60 * 60 * 1000;

export function almacen(db) {
  const crear = db.prepare('INSERT INTO grupos (canal, creador, juego, cupos, detalle, creado) VALUES (?, ?, ?, ?, ?, ?)');
  const publicar = db.prepare('UPDATE grupos SET mensaje = ? WHERE id = ?');
  const borrar = db.prepare('DELETE FROM grupos WHERE id = ?');
  const ver = db.prepare('SELECT * FROM grupos WHERE id = ?');
  const personas = db.prepare('SELECT usuario FROM grupo_personas WHERE grupo = ? ORDER BY orden');
  const sumar = db.prepare('INSERT OR IGNORE INTO grupo_personas VALUES (?, ?, ?)');
  const sacar = db.prepare('DELETE FROM grupo_personas WHERE grupo = ? AND usuario = ?');
  const cerrar = db.prepare('UPDATE grupos SET cerrado = ? WHERE id = ? AND cerrado IS NULL');
  const viejos = db.prepare('SELECT * FROM grupos WHERE cerrado IS NULL AND creado < ?');
  const lista = (id) => personas.all(id).map((f) => f.usuario);
  return {
    crear(g) {
      return transaccion(db, () => {
        const id = Number(crear.run(g.canal, g.creador, g.juego, g.cupos, g.detalle, Date.now()).lastInsertRowid);
        sumar.run(id, g.creador, 0);
        return id;
      });
    },
    publicar: (id, m) => publicar.run(m, id),
    borrar: (id) => borrar.run(id),
    ver: (id) => ver.get(id) ?? null,
    lista,
    /** 'ok', 'lleno' o 'estaba'. */
    unir(g, usuario) {
      const dentro = lista(g.id);
      if (dentro.includes(usuario)) return 'estaba';
      if (dentro.length >= g.cupos) return 'lleno';
      sumar.run(g.id, usuario, Date.now());
      return 'ok';
    },
    sacar: (id, usuario) => sacar.run(id, usuario).changes === 1,
    cerrar: (id) => cerrar.run(Date.now(), id).changes === 1,
    viejos: () => viejos.all(Date.now() - VENCE_MS),
  };
}

function mensaje(g, personas, cerrado = Boolean(g.cerrado)) {
  const lleno = personas.length >= g.cupos;
  const embed = new EmbedBuilder().setColor(COLOR).setTitle(`${g.juego}${cerrado ? ' (cerrado)' : lleno ? ' (completo)' : ''}`)
    .setDescription([
      ...(g.detalle ? [g.detalle, ''] : []),
      ...Array.from({ length: g.cupos }, (_, n) => `**${n + 1}.** ${personas[n] ? `<@${personas[n]}>` : 'libre'}`),
    ].join('\n'))
    .setFooter({ text: `Grupo ${g.id}` });
  const boton = (accion, label, style, apagado) => new ButtonBuilder()
    .setCustomId(`gaming:${accion}:${g.id}`).setLabel(label).setStyle(style).setDisabled(cerrado || apagado);
  return {
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(
      boton('unir', 'Me uno', ButtonStyle.Success, lleno), boton('bajar', 'Me bajo', ButtonStyle.Secondary, false),
      boton('cerrar', 'Cerrar', ButtonStyle.Danger, false),
    )],
    allowedMentions: { parse: [] },
  };
}

export default {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('armar').setDescription('Busca gente para jugar')
    .addStringOption((o) => o.setName('juego').setDescription('A qué van a jugar').setMaxLength(100).setRequired(true))
    .addIntegerOption((o) => o.setName('cupos').setDescription('Cuántos en total, contándote').setMinValue(2).setMaxValue(20).setRequired(true))
    .addStringOption((o) => o.setName('detalle').setDescription('Hora, modo, rango...').setMaxLength(300)),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    if (!i.channel || permisosFaltantes(i.channel, i.member).length) return responder('No puedes escribir en este canal.');
    const faltan = permisosFaltantes(i.channel, i.guild.members.me, { embed: true });
    if (faltan.length) return responder(`Me faltan permisos aquí: ${faltan.join(', ')}.`);
    const bd = unico(ctx.db, almacen);
    const id = bd.crear({
      canal: i.channelId, creador: i.user.id, juego: i.options.getString('juego', true),
      cupos: i.options.getInteger('cupos', true), detalle: i.options.getString('detalle'),
    });
    try {
      const m = await i.channel.send(mensaje(bd.ver(id), [i.user.id]));
      bd.publicar(id, m.id);
    } catch (error) {
      bd.borrar(id);
      throw error;
    }
    return responder('Grupo publicado. Se cierra solo en 6 horas.');
  },
};

const conGrupo = (fn) => ({
  nivel: 'todos',
  async ejecutar(i, ctx, [id]) {
    const bd = unico(ctx.db, almacen);
    const g = bd.ver(Number(id));
    if (!g || g.cerrado) return avisoPrivado(i, 'Este grupo ya se cerró.');
    return fn(i, ctx, bd, g);
  },
});

export const botones = {
  unir: conGrupo(async (i, ctx, bd, g) => {
    const r = bd.unir(g, i.user.id);
    if (r !== 'ok') return avisoPrivado(i, r === 'lleno' ? 'Ya está completo.' : 'Ya estás en el grupo.');
    const personas = bd.lista(g.id);
    await actualizar(i, mensaje(g, personas));
    if (personas.length === g.cupos) {
      await i.followUp({
        content: `¡Grupo completo para **${g.juego}**! ${personas.map((p) => `<@${p}>`).join(' ')}`,
        allowedMentions: { users: personas },
      });
    }
  }),
  bajar: conGrupo(async (i, ctx, bd, g) => {
    if (!bd.sacar(g.id, i.user.id)) return avisoPrivado(i, 'No estabas en el grupo.');
    return actualizar(i, mensaje(g, bd.lista(g.id)));
  }),
  cerrar: conGrupo(async (i, ctx, bd, g) => {
    if (g.creador !== i.user.id && !tieneNivel(i, 'staff', ctx.ajustes)) return avisoPrivado(i, 'Solo lo cierra quien lo armó o el staff.');
    bd.cerrar(g.id);
    return actualizar(i, mensaje(g, bd.lista(g.id), true));
  }),
};

export async function cerrarViejos(ctx, guild) {
  const bd = unico(ctx.db, almacen);
  for (const g of bd.viejos()) {
    bd.cerrar(g.id);
    const canal = await guild.channels.fetch(g.canal).catch(() => null);
    const m = g.mensaje && await canal?.messages.fetch(g.mensaje).catch(() => null);
    await m?.edit(mensaje(g, bd.lista(g.id), true)).catch(() => {});
  }
}
