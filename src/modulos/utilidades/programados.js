import {
  ChannelSelectMenuBuilder, ChannelType, EmbedBuilder, LabelBuilder, ModalBuilder, SlashCommandBuilder,
  TextInputBuilder, TextInputStyle,
} from 'discord.js';
import { COLOR, enviarACanal, LIMITE_TEXTO, permisosFaltantes } from '../../nucleo/mensajeria.js';
import { abrirRespuesta, avisoPrivado } from '../../nucleo/respuestas.js';
import {
  cadaCuanto, leerMomento, leerRepeticion, marca, siguiente, unico,
} from '../../nucleo/util.js';

export function almacen(db) {
  const crear = db.prepare('INSERT INTO programados (canal, autor, texto, cuando, cada) VALUES (?, ?, ?, ?, ?)');
  const todos = db.prepare('SELECT * FROM programados ORDER BY cuando LIMIT 25');
  const borrar = db.prepare('DELETE FROM programados WHERE id = ?');
  const mover = db.prepare('UPDATE programados SET cuando = ? WHERE id = ?');
  const listos = db.prepare('SELECT * FROM programados WHERE cuando <= ? ORDER BY cuando');
  return {
    crear: (p) => Number(crear.run(p.canal, p.autor, p.texto, p.cuando, p.cada ?? null).lastInsertRowid),
    mover: (id, cuando) => mover.run(cuando, id),
    todos: () => todos.all(),
    borrar: (id) => borrar.run(id).changes === 1,
    listos: () => listos.all(Date.now()),
  };
}

const texto = (id, estilo, max) => new TextInputBuilder().setCustomId(id).setStyle(estilo).setMaxLength(max).setRequired(true);

export const programar = {
  nivel: 'staff',
  datos: new SlashCommandBuilder().setName('programar').setDescription('Mensajes que el bot manda más tarde')
    .addSubcommand((s) => s.setName('nuevo').setDescription('Programa un mensaje'))
    .addSubcommand((s) => s.setName('lista').setDescription('Muestra los pendientes'))
    .addSubcommand((s) => s.setName('cancelar').setDescription('Cancela uno')
      .addIntegerOption((o) => o.setName('numero').setDescription('Sale en la lista').setMinValue(1).setRequired(true))),
  async ejecutar(i, ctx) {
    const sub = i.options.getSubcommand();
    if (sub === 'nuevo') {
      return i.showModal(new ModalBuilder().setCustomId('utilidades:programar').setTitle('Programar mensaje').addLabelComponents(
        new LabelBuilder().setLabel('Canal').setChannelSelectMenuComponent(new ChannelSelectMenuBuilder()
          .setCustomId('canal').setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),
        new LabelBuilder().setLabel('Cuándo').setDescription('Ejemplos: 2h, 21:00, 25/12 21:00 (hora de Chile)')
          .setTextInputComponent(texto('cuando', TextInputStyle.Short, 30)),
        new LabelBuilder().setLabel('Mensaje').setTextInputComponent(texto('texto', TextInputStyle.Paragraph, LIMITE_TEXTO)),
        new LabelBuilder().setLabel('Repetir cada').setDescription('Opcional. Ejemplos: 1d (diario), 7d (semanal), 12h')
          .setTextInputComponent(texto('repetir', TextInputStyle.Short, 20).setRequired(false)),
      ));
    }
    const responder = await abrirRespuesta(i);
    const bd = unico(ctx.db, almacen);
    if (sub === 'cancelar') return responder(bd.borrar(i.options.getInteger('numero', true)) ? 'Mensaje cancelado.' : 'No existe ese mensaje.');
    const lista = bd.todos();
    if (!lista.length) return responder('No hay mensajes programados.');
    return responder({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle('Mensajes programados')
      .setDescription(lista.map((p) => `**${p.id}.** <#${p.canal}> ${marca(p.cuando, 'f')}${p.cada ? ` 🔁 ${cadaCuanto(p.cada)}` : ''} · ${p.texto.slice(0, 80)}`).join('\n').slice(0, 4096))] });
  },
};

export const recibirProgramado = {
  nivel: 'staff',
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const cuando = leerMomento(i.fields.getTextInputValue('cuando'));
    const contenido = i.fields.getTextInputValue('texto').trim();
    if (!cuando) return responder('No entendí la hora. Usa algo como 2h, 21:00 o 25/12 21:00.');
    if (!contenido) return responder('El mensaje está vacío.');
    const cada = leerRepeticion(i.fields.getTextInputValue('repetir'));
    if (Number.isNaN(cada)) return responder('No entendí cada cuánto repetirlo. Usa algo como 1d, 7d o 12h (mínimo 30m).');
    const canal = await i.guild.channels.fetch(i.fields.getSelectedChannels('canal', true).firstKey());
    if (permisosFaltantes(canal, i.member).length) return responder(`No puedes escribir en ${canal}.`);
    const faltan = permisosFaltantes(canal, i.guild.members.me);
    if (faltan.length) return responder(`Me faltan permisos en ${canal}: ${faltan.join(', ')}.`);
    const id = unico(ctx.db, almacen).crear({ canal: canal.id, autor: i.user.id, texto: contenido, cuando, cada });
    const repite = cada ? ` y después ${cadaCuanto(cada)}` : '';
    await responder(`Mensaje ${id} programado para ${canal}, ${marca(cuando)} (${marca(cuando, 'f')})${repite}.`);
    await ctx.bitacora('Mensaje programado', `${i.user} para ${canal}, ${marca(cuando, 'f')}${repite}:\n${contenido}`);
  },
};

export async function enviarProgramados(ctx, guild) {
  const bd = unico(ctx.db, almacen);
  for (const p of bd.listos()) {
    // Se mueve o borra antes de enviar: es peor repetir un anuncio que avisar que falló.
    if (p.cada) bd.mover(p.id, siguiente(p.cuando, p.cada));
    else bd.borrar(p.id);
    try {
      await enviarACanal(await guild.channels.fetch(p.canal), { texto: p.texto });
    } catch (err) {
      ctx.log.warn({ err }, 'No se envió un mensaje programado');
      const sigue = p.cada ? ` Lo intento de nuevo ${cadaCuanto(p.cada)}; cancélalo con \`/programar cancelar numero:${p.id}\` si ya no va.` : '';
      await ctx.bitacora('No envié un mensaje programado', `Era de <@${p.autor}> para <#${p.canal}>.${sigue}\n${p.texto}`);
    }
  }
}

const ENLACE = /^https:\/\/(?:\w+\.)?discord\.com\/channels\/(\d+)\/(\d+)\/(\d+)$/;

/** Solo mensajes de texto o tarjetas que mandó el bot con /enviar o /programar, nunca paneles ni registros. */
async function buscarEditable(i, ctx, idCanal, idMensaje) {
  if (idCanal === ctx.ajustes.canal('registros')) return { error: 'Los registros no se editan.' };
  const canal = await i.guild.channels.fetch(idCanal).catch(() => null);
  if (!canal?.messages || permisosFaltantes(canal, i.member).length) return { error: 'No tienes acceso a ese canal.' };
  const mensaje = await canal.messages.fetch(idMensaje).catch(() => null);
  if (!mensaje) return { error: 'No encontré ese mensaje.' };
  if (mensaje.author.id !== i.client.user.id || mensaje.components.length || mensaje.poll || mensaje.interactionMetadata) {
    return { error: 'Solo puedo editar mensajes que mandé con `/enviar` o `/programar`.' };
  }
  return { mensaje };
}

export const editar = {
  nivel: 'staff',
  datos: new SlashCommandBuilder().setName('editar').setDescription('Edita un mensaje que mandó el bot')
    .addStringOption((o) => o.setName('enlace').setDescription('Clic derecho en el mensaje > Copiar enlace').setMaxLength(200).setRequired(true)),
  async ejecutar(i, ctx) {
    const [, servidor, canal, id] = ENLACE.exec(i.options.getString('enlace', true).trim()) ?? [];
    if (servidor !== i.guildId) return avisoPrivado(i, 'Ese enlace no es de un mensaje de este servidor.');
    const { mensaje, error } = await buscarEditable(i, ctx, canal, id);
    if (error) return avisoPrivado(i, error);
    const actual = mensaje.embeds[0]?.description ?? mensaje.content;
    return i.showModal(new ModalBuilder().setCustomId(`utilidades:editar:${canal}:${id}`).setTitle('Editar mensaje')
      .addLabelComponents(new LabelBuilder().setLabel('Mensaje').setTextInputComponent(
        texto('texto', TextInputStyle.Paragraph, mensaje.embeds.length ? 4000 : LIMITE_TEXTO).setValue(actual.slice(0, 4000)),
      )));
  },
};

export const recibirEdicion = {
  nivel: 'staff',
  async ejecutar(i, ctx, [canal, id]) {
    const responder = await abrirRespuesta(i);
    const contenido = i.fields.getTextInputValue('texto').trim();
    if (!contenido) return responder('El mensaje está vacío.');
    const { mensaje, error } = await buscarEditable(i, ctx, canal, id);
    if (error) return responder(error);
    await mensaje.edit(mensaje.embeds.length
      ? { embeds: [EmbedBuilder.from(mensaje.embeds[0]).setDescription(contenido)] }
      : { content: contenido, allowedMentions: { parse: [] } });
    await responder(`Mensaje editado: ${mensaje.url}`);
    await ctx.bitacora('Mensaje editado', `${i.user} editó ${mensaje.url}:\n${contenido}`);
  },
};
