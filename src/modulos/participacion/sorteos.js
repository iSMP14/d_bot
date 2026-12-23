import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, escapeMarkdown, SlashCommandBuilder,
} from 'discord.js';
import { COLOR, permisosFaltantes } from '../../nucleo/mensajeria.js';
import { abrirRespuesta } from '../../nucleo/respuestas.js';
import { barajar, leerDuracion, marca, plural, transaccion, unico } from '../../nucleo/util.js';

const MAX_MINUTOS = 60 * 1440;

export function almacen(db) {
  const q = (sql) => db.prepare(sql);
  const crear = q('INSERT INTO sorteos (canal, premio, ganadores, termina, creador) VALUES (?, ?, ?, ?, ?)');
  const publicar = q('UPDATE sorteos SET mensaje = ? WHERE id = ?');
  const borrar = q('DELETE FROM sorteos WHERE id = ?');
  const ver = q('SELECT * FROM sorteos WHERE id = ?');
  const vencidos = q('SELECT * FROM sorteos WHERE terminado IS NULL AND mensaje IS NOT NULL AND termina <= ?');
  const entrar = q('INSERT OR IGNORE INTO sorteo_participantes (sorteo, usuario) VALUES (?, ?)');
  const salir = q('DELETE FROM sorteo_participantes WHERE sorteo = ? AND usuario = ?');
  const contar = q('SELECT COUNT(*) AS n FROM sorteo_participantes WHERE sorteo = ?');
  const libres = q('SELECT usuario FROM sorteo_participantes WHERE sorteo = ? AND gano = 0');
  const terminar = q('UPDATE sorteos SET terminado = ? WHERE id = ? AND terminado IS NULL');
  const ganar = q('UPDATE sorteo_participantes SET gano = 1 WHERE sorteo = ? AND usuario = ?');
  return {
    crear: (s) => Number(crear.run(s.canal, s.premio, s.ganadores, s.termina, s.creador).lastInsertRowid),
    publicar: (id, mensaje) => publicar.run(mensaje, id),
    borrar: (id) => borrar.run(id),
    ver: (id) => ver.get(id) ?? null,
    vencidos: () => vencidos.all(Date.now()),
    /** Entra o sale. Devuelve true si quedó participando. */
    alternar(id, usuario) {
      if (entrar.run(id, usuario).changes) return true;
      salir.run(id, usuario);
      return false;
    },
    total: (id) => contar.get(id).n,
    libres: (id) => libres.all(id).map((f) => f.usuario),
    /** Marca el término una sola vez, aunque lo pidan dos a la vez. */
    terminar: (id) => terminar.run(Date.now(), id).changes === 1,
    ganar: (id, usuarios) => transaccion(db, () => usuarios.forEach((u) => ganar.run(id, u))),
  };
}

function mensaje(s, total, ganadores) {
  const listo = Boolean(ganadores);
  const embed = new EmbedBuilder().setColor(COLOR).setTitle(`Sorteo: ${s.premio}`.slice(0, 256)).setDescription([
    listo
      ? `**${ganadores.length === 1 ? 'Ganó' : 'Ganaron'}:** ${ganadores.map((g) => `<@${g}>`).join(', ') || 'nadie, no hubo participantes'}`
      : `Termina ${marca(s.termina)} (${marca(s.termina, 'f')})`,
    `**Ganadores:** ${s.ganadores}`, `**Participantes:** ${total}`, `**Lo organiza:** <@${s.creador}>`,
  ].join('\n')).setFooter({ text: `Sorteo ${s.id}` });
  return {
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder()
      .setCustomId(`participacion:sorteo:${s.id}`).setLabel(listo ? 'Terminado' : 'Participar')
      .setStyle(ButtonStyle.Primary).setDisabled(listo))],
    allowedMentions: { parse: [] },
  };
}

/** Elige entre quienes siguen en el servidor y todavía no han ganado. */
export async function sortear(guild, candidatos, cantidad) {
  const elegidos = [];
  for (const id of barajar(candidatos)) {
    if (elegidos.length === cantidad) break;
    const sigue = await guild.members.fetch(id).then(() => true, (e) => {
      if (e.code === 10007 || e.code === 10013) return false;
      throw e;
    });
    if (sigue) elegidos.push(id);
  }
  return elegidos;
}

async function terminar(ctx, guild, s) {
  const bd = unico(ctx.db, almacen);
  // Primero se eligen: si Discord falla aquí, el sorteo sigue abierto y se reintenta.
  const ganadores = await sortear(guild, bd.libres(s.id), s.ganadores);
  if (!bd.terminar(s.id)) return null;
  bd.ganar(s.id, ganadores);
  const canal = await guild.channels.fetch(s.canal).catch(() => null);
  if (!canal) return ganadores;
  const original = await canal.messages.fetch(s.mensaje).catch(() => null);
  await original?.edit(mensaje(s, bd.total(s.id), ganadores)).catch((err) => ctx.log.warn({ err }, 'No se actualizó el sorteo'));
  await anunciar(canal, s, ganadores);
  return ganadores;
}

const anunciar = (canal, s, ganadores) => canal.send({
  content: ganadores.length
    ? `¡Felicitaciones ${ganadores.map((g) => `<@${g}>`).join(', ')}! ${ganadores.length === 1 ? 'Ganaste' : 'Ganaron'} **${escapeMarkdown(s.premio)}**.`
    : `El sorteo de **${escapeMarkdown(s.premio)}** terminó sin participantes.`,
  allowedMentions: { users: ganadores },
});

export async function revisarSorteos(ctx, guild) {
  for (const s of unico(ctx.db, almacen).vencidos()) {
    await terminar(ctx, guild, s).catch((err) => ctx.log.error({ err, sorteo: s.id }, 'No se pudo terminar un sorteo'));
  }
}

const opcionId = (o) => o.setName('numero').setDescription('Sale al pie del sorteo').setMinValue(1).setRequired(true);

export default {
  nivel: 'staff',
  datos: new SlashCommandBuilder().setName('sorteo').setDescription('Organiza sorteos')
    .addSubcommand((s) => s.setName('crear').setDescription('Publica un sorteo en este canal')
      .addStringOption((o) => o.setName('premio').setDescription('Qué se sortea').setMaxLength(200).setRequired(true))
      .addStringOption((o) => o.setName('duracion').setDescription('Ejemplos: 30m, 2h, 3d').setMaxLength(20).setRequired(true))
      .addIntegerOption((o) => o.setName('ganadores').setDescription('1 si no eliges').setMinValue(1).setMaxValue(20)))
    .addSubcommand((s) => s.setName('terminar').setDescription('Termina un sorteo ahora').addIntegerOption(opcionId))
    .addSubcommand((s) => s.setName('repetir').setDescription('Elige otro ganador de un sorteo terminado').addIntegerOption(opcionId)),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const bd = unico(ctx.db, almacen);
    const sub = i.options.getSubcommand();
    if (sub === 'crear') {
      const minutos = leerDuracion(i.options.getString('duracion', true));
      if (!minutos || minutos > MAX_MINUTOS) return responder('No entendí la duración. Usa algo como 30m, 2h o 3d (máximo 60 días).');
      const faltan = i.channel ? permisosFaltantes(i.channel, i.guild.members.me, { embed: true }) : ['Ver canal'];
      if (faltan.length) return responder(`Me faltan permisos aquí: ${faltan.join(', ')}.`);
      const datos = {
        canal: i.channelId, premio: i.options.getString('premio', true), ganadores: i.options.getInteger('ganadores') ?? 1,
        termina: Date.now() + minutos * 60_000, creador: i.user.id,
      };
      const id = bd.crear(datos);
      try {
        const m = await i.channel.send(mensaje({ id, ...datos }, 0));
        bd.publicar(id, m.id);
      } catch (error) {
        bd.borrar(id);
        throw error;
      }
      return responder(`Sorteo ${id} publicado. Termina ${marca(datos.termina)}.`);
    }

    const s = bd.ver(i.options.getInteger('numero', true));
    if (!s) return responder('No existe ese sorteo.');
    if (sub === 'terminar') {
      if (s.terminado) return responder('Ese sorteo ya terminó.');
      const g = await terminar(ctx, i.guild, s);
      return responder(g ? `Terminado, con ${plural(g.length, 'ganador', 'ganadores')}.` : 'Ese sorteo ya terminó.');
    }
    if (!s.terminado) return responder('Ese sorteo sigue abierto.');
    const nuevos = await sortear(i.guild, bd.libres(s.id), 1);
    if (!nuevos.length) return responder('No quedan participantes que no hayan ganado.');
    const canal = await i.guild.channels.fetch(s.canal).catch(() => null);
    if (!canal) return responder('El canal del sorteo ya no existe.');
    bd.ganar(s.id, nuevos);
    await anunciar(canal, s, nuevos);
    return responder('Nuevo ganador anunciado.');
  },
};

export const participar = {
  nivel: 'todos',
  async ejecutar(i, ctx, [id]) {
    const responder = await abrirRespuesta(i);
    const bd = unico(ctx.db, almacen);
    const s = bd.ver(Number(id));
    if (!s || s.terminado || s.termina <= Date.now()) return responder('Este sorteo ya terminó.');
    const dentro = bd.alternar(s.id, i.user.id);
    await responder(dentro ? 'Estás participando. Aprieta de nuevo para salirte.' : 'Te saliste del sorteo.');
    await i.message.edit(mensaje(s, bd.total(s.id)));
  },
};
