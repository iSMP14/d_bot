import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, escapeMarkdown, LabelBuilder, ModalBuilder,
  PermissionFlagsBits as P, SlashCommandBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import { enviarACanal, permisosFaltantes } from '../../nucleo/mensajeria.js';
import { tieneNivel } from '../../nucleo/permisos.js';
import { abrirRespuesta, avisoPrivado } from '../../nucleo/respuestas.js';
import { marca, unico } from '../../nucleo/util.js';

const NECESARIOS = [
  [P.CreatePrivateThreads, 'Crear hilos privados'], [P.SendMessagesInThreads, 'Enviar mensajes en hilos'],
  [P.ManageThreads, 'Gestionar hilos'],
];

export function almacen(db) {
  const abrir = db.prepare('INSERT OR IGNORE INTO tickets (usuario, asunto, abierto) VALUES (?, ?, ?)');
  const abierto = db.prepare('SELECT * FROM tickets WHERE usuario = ? AND cerrado IS NULL');
  const ver = db.prepare('SELECT * FROM tickets WHERE id = ?');
  const hilo = db.prepare('UPDATE tickets SET hilo = ? WHERE id = ?');
  const borrar = db.prepare('DELETE FROM tickets WHERE id = ?');
  const cerrar = db.prepare('UPDATE tickets SET cerrado = ?, cerrado_por = ? WHERE id = ? AND cerrado IS NULL');
  return {
    /** Devuelve null si la persona ya tiene uno abierto: lo asegura un índice único. */
    abrir(usuario, asunto) {
      const r = abrir.run(usuario, asunto, Date.now());
      return r.changes ? Number(r.lastInsertRowid) : null;
    },
    abierto: (usuario) => abierto.get(usuario) ?? null,
    ver: (id) => ver.get(id) ?? null,
    asociar: (id, idHilo) => hilo.run(idHilo, id),
    borrar: (id) => borrar.run(id),
    cerrar: (id, por) => cerrar.run(Date.now(), por, id).changes === 1,
  };
}

const faltantes = (canal, bot) => {
  const permisos = canal.permissionsFor(bot);
  return [...permisosFaltantes(canal, bot, { embed: true }), ...NECESARIOS.filter(([b]) => !permisos?.has(b)).map(([, n]) => n)];
};

const panel = {
  nivel: 'admin',
  datos: new SlashCommandBuilder().setName('panel-tickets')
    .setDescription('Publica aquí el botón para pedir ayuda al staff en privado'),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    if (i.channel?.type !== ChannelType.GuildText) return responder('Úsalo en un canal de texto normal.');
    if (!ctx.ajustes.rol('staff')) return responder('Primero elige el rol de staff con `/config rol`: es quien va a responder.');
    const faltan = faltantes(i.channel, i.guild.members.me);
    if (faltan.length) return responder(`Me faltan permisos aquí: ${faltan.join(', ')}.`);
    await enviarACanal(i.channel, {
      titulo: '¿Necesitas ayuda?', embed: true,
      texto: 'Aprieta el botón y cuéntanos. Se abre un hilo privado que ven solo tú y el staff.',
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder()
        .setCustomId('tickets:abrir').setLabel('Abrir ticket').setStyle(ButtonStyle.Primary))],
    });
    return responder('Panel publicado.');
  },
};

const abrir = {
  nivel: 'todos',
  async ejecutar(i, ctx) {
    const previo = unico(ctx.db, almacen).abierto(i.user.id);
    if (previo) return avisoPrivado(i, `Ya tienes un ticket abierto${previo.hilo ? `: <#${previo.hilo}>` : '.'}`);
    return i.showModal(new ModalBuilder().setCustomId('tickets:crear').setTitle('Abrir ticket')
      .addLabelComponents(new LabelBuilder().setLabel('¿Qué necesitas?').setTextInputComponent(new TextInputBuilder()
        .setCustomId('asunto').setStyle(TextInputStyle.Paragraph).setMaxLength(1000).setRequired(true))));
  },
};

const crear = {
  nivel: 'todos',
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const faltan = i.channel ? faltantes(i.channel, i.guild.members.me) : ['Ver canal'];
    if (faltan.length) {
      await ctx.bitacora('Ticket fallido', `Me faltan permisos en <#${i.channelId}>: ${faltan.join(', ')}.`);
      return responder('No pude abrir el ticket. Ya le avisé al staff.');
    }
    const bd = unico(ctx.db, almacen);
    const asunto = i.fields.getTextInputValue('asunto').trim() || 'Sin detalle';
    const id = bd.abrir(i.user.id, asunto);
    if (!id) return responder('Ya tienes un ticket abierto.');

    let hilo;
    try {
      hilo = await i.channel.threads.create({
        name: `ticket-${id}-${i.user.username}`.slice(0, 100), type: ChannelType.PrivateThread,
        invitable: false, reason: `Ticket ${id}`,
      });
      const staff = ctx.ajustes.rol('staff');
      // Mencionar al rol suma a sus miembros al hilo privado.
      await hilo.send({
        content: `${i.user}${staff ? ` <@&${staff}>` : ''}\n**Asunto:** ${escapeMarkdown(asunto)}`,
        allowedMentions: { users: [i.user.id], roles: staff ? [staff] : [] },
        components: [new ActionRowBuilder().addComponents(new ButtonBuilder()
          .setCustomId(`tickets:cerrar:${id}`).setLabel('Cerrar ticket').setStyle(ButtonStyle.Danger))],
      });
      bd.asociar(id, hilo.id);
    } catch (error) {
      bd.borrar(id);
      await hilo?.delete().catch(() => {});
      throw error;
    }
    await responder(`Listo, sigue por aquí: ${hilo}`);
    await ctx.bitacora(`Ticket ${id} abierto`, `**Persona:** ${i.user}\n**Hilo:** ${hilo}`);
  },
};

const cerrar = {
  nivel: 'todos',
  async ejecutar(i, ctx, [id]) {
    const bd = unico(ctx.db, almacen);
    const t = bd.ver(Number(id));
    if (!t || t.hilo !== i.channelId) return avisoPrivado(i, 'Ese ticket no corresponde a este hilo.');
    if (t.usuario !== i.user.id && !tieneNivel(i, 'staff', ctx.ajustes)) return avisoPrivado(i, 'Solo lo cierra quien lo abrió o el staff.');
    if (!bd.cerrar(t.id, i.user.id)) return avisoPrivado(i, 'Ya estaba cerrado.');
    await i.update({ components: [] });
    await i.channel.send({ content: `Ticket cerrado por ${i.user}.`, allowedMentions: { parse: [] } });
    await i.channel.edit({ locked: true, archived: true, reason: `Ticket ${t.id} cerrado` });
    await ctx.bitacora(`Ticket ${t.id} cerrado`, `**Persona:** <@${t.usuario}>\n**Lo cerró:** ${i.user}\n**Abierto:** ${marca(t.abierto, 'f')}`);
  },
};

export default {
  id: 'tickets',
  nombre: 'Tickets',
  descripcion: 'Pedir ayuda al staff en un hilo privado',
  comandos: [panel],
  componentes: { abrir, crear, cerrar },
};
