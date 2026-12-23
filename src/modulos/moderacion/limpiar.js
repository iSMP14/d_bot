import { PermissionFlagsBits as P, SlashCommandBuilder } from 'discord.js';
import { abrirRespuesta } from './comun.js';

const CATORCE_DIAS = 14 * 24 * 60 * 60 * 1000;

export default {
  nivel: 'staff',
  datos: new SlashCommandBuilder()
    .setName('limpiar').setDescription('Borra los últimos mensajes de este canal. No toca los fijados')
    .addIntegerOption((o) => o
      .setName('cantidad').setDescription('De 1 a 100').setMinValue(1).setMaxValue(100).setRequired(true))
    .addUserOption((o) => o.setName('persona').setDescription('Solo los de esta persona')),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const permisos = i.channel?.permissionsFor(i.guild.members.me);
    const faltan = [
      [P.ViewChannel, 'Ver canal'], [P.ReadMessageHistory, 'Leer el historial de mensajes'],
      [P.ManageMessages, 'Gestionar mensajes'],
    ].filter(([bit]) => !permisos?.has(bit)).map(([, nombre]) => nombre);
    if (faltan.length) return responder(`Me faltan permisos en este canal: ${faltan.join(', ')}.`);

    const cantidad = i.options.getInteger('cantidad', true);
    const persona = i.options.getUser('persona');
    const recientes = await i.channel.messages.fetch({ limit: 100, cache: false });
    const elegidos = [...recientes.values()]
      .filter((m) => !m.pinned && (!persona || m.author.id === persona.id))
      // Discord no deja borrar en grupo lo que tiene más de 14 días.
      .filter((m) => Date.now() - m.createdTimestamp < CATORCE_DIAS - 60_000)
      .slice(0, cantidad);
    if (!elegidos.length) return responder('No encontré mensajes para borrar entre los últimos 100 del canal.');

    const borrados = await i.channel.bulkDelete(elegidos.map((m) => m.id));
    const total = borrados.size;
    await responder(`${total === 1 ? 'Borré 1 mensaje' : `Borré ${total} mensajes`}${persona ? ` de ${persona}` : ''}.`);
    await ctx.bitacora('Limpieza de canal', [
      `**Canal:** <#${i.channelId}>`, `**Moderador:** <@${i.user.id}>`, `**Mensajes:** ${total}`,
      ...(persona ? [`**De:** <@${persona.id}>`] : []),
    ].join('\n'));
  },
};
