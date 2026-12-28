import {
  ChannelSelectMenuBuilder, ChannelType, FileUploadBuilder, LabelBuilder, MessageFlags, ModalBuilder,
  PermissionFlagsBits, SlashCommandBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import { enviarACanal, LIMITE_TEXTO, permisosFaltantes } from '../../nucleo/mensajeria.js';

const MAX_CANALES = 10;
const MAX_ARCHIVOS = 10;
const TIPOS = [
  ChannelType.GuildText, ChannelType.GuildAnnouncement,
  ChannelType.PublicThread, ChannelType.PrivateThread, ChannelType.AnnouncementThread,
];

export function formulario(formato, canalActual) {
  const selector = new ChannelSelectMenuBuilder()
    .setCustomId('canales').setChannelTypes(...TIPOS).setMinValues(1).setMaxValues(MAX_CANALES);
  if (canalActual && TIPOS.includes(canalActual.type)) selector.setDefaultChannels(canalActual.id);

  const modal = new ModalBuilder()
    .setCustomId(`mensajes:enviar:${formato}`)
    .setTitle('Enviar mensaje')
    .addLabelComponents(new LabelBuilder()
      .setLabel('Canales').setDescription(`Hasta ${MAX_CANALES}`).setChannelSelectMenuComponent(selector));
  if (formato === 'tarjeta') {
    modal.addLabelComponents(new LabelBuilder().setLabel('Título').setTextInputComponent(
      new TextInputBuilder().setCustomId('titulo').setStyle(TextInputStyle.Short).setMaxLength(256).setRequired(false),
    ));
  }
  return modal.addLabelComponents(
    new LabelBuilder().setLabel('Mensaje').setDescription('Opcional si adjuntas algo').setTextInputComponent(
      new TextInputBuilder().setCustomId('texto').setStyle(TextInputStyle.Paragraph)
        .setMaxLength(formato === 'tarjeta' ? 4000 : LIMITE_TEXTO).setRequired(false),
    ),
    new LabelBuilder().setLabel('Imágenes o archivos')
      .setDescription(formato === 'tarjeta' ? 'Opcional. La primera imagen va dentro de la tarjeta' : 'Opcional')
      .setFileUploadComponent(new FileUploadBuilder().setCustomId('archivos').setMaxValues(MAX_ARCHIVOS).setRequired(false)),
  );
}

export default {
  nivel: 'staff',
  datos: new SlashCommandBuilder()
    .setName('enviar')
    .setDescription('Envía un mensaje como el bot a uno o varios canales')
    .addStringOption((o) => o
      .setName('formato')
      .setDescription('Texto simple si no eliges')
      .addChoices({ name: 'Texto', value: 'texto' }, { name: 'Tarjeta con título', value: 'tarjeta' })),
  async ejecutar(i) {
    await i.showModal(formulario(i.options.getString('formato') ?? 'texto', i.channel));
  },
};

export const recibirEnvio = {
  nivel: 'staff',
  async ejecutar(i, ctx, [formato]) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const embed = formato === 'tarjeta';
    const texto = i.fields.getTextInputValue('texto').trim();
    const titulo = embed ? i.fields.getTextInputValue('titulo').trim() : '';
    const archivos = [...(i.fields.getUploadedFiles('archivos')?.values() ?? [])];
    if (!texto && !archivos.length) return i.editReply({ content: 'El mensaje está vacío.' });
    const conArchivos = archivos.length > 0;
    if (embed && !texto && !titulo && !archivos.some((a) => a.contentType?.startsWith('image/'))) {
      return i.editReply({ content: 'Una tarjeta necesita texto, título o una imagen.' });
    }

    const lineas = [];
    const enviados = [];
    for (const id of i.fields.getSelectedChannels('canales', true).keys()) {
      try {
        const canal = await i.guild.channels.fetch(id);
        // Nadie puede usar el bot para escribir donde no podría escribir por su cuenta.
        const tuyos = permisosFaltantes(canal, i.member, { archivos: conArchivos });
        const mios = permisosFaltantes(canal, i.guild.members.me, { embed, archivos: conArchivos });
        if (tuyos.length) lineas.push(`<#${id}>: no puedes escribir ahí.`);
        else if (mios.length) lineas.push(`<#${id}>: me falta ${mios.join(', ')}.`);
        else {
          const mencionesMasivas = canal.permissionsFor(i.member).has(PermissionFlagsBits.MentionEveryone);
          const mensaje = await enviarACanal(canal, { texto, titulo, embed, mencionesMasivas, archivos });
          enviados.push(`<#${id}>`);
          lineas.push(`<#${id}>: [enviado](${mensaje.url})`);
        }
      } catch (error) {
        ctx.log.warn({ err: error, canal: id }, 'No se pudo enviar el mensaje');
        lineas.push(`<#${id}>: Discord rechazó el envío.`);
      }
    }
    await i.editReply({ content: lineas.join('\n') });
    if (enviados.length) {
      await ctx.bitacora('Mensaje enviado', `<@${i.user.id}> escribió en ${enviados.join(', ')}:\n${texto}${conArchivos ? `\n📎 ${archivos.map((a) => a.name).join(', ')}` : ''}`);
    }
  },
};
