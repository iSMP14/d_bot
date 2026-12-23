import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelSelectMenuBuilder, ChannelType, LabelBuilder, MessageFlags,
  ModalBuilder, RoleSelectMenuBuilder, SlashCommandBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import { enviarACanal, permisosFaltantes } from '../../nucleo/mensajeria.js';
import { rolNoAsignable } from '../../nucleo/permisos.js';

const MAX_ROLES = 20;
const CANALES = [ChannelType.GuildText, ChannelType.GuildAnnouncement];

export function formularioRoles(canalActual) {
  const canales = new ChannelSelectMenuBuilder().setCustomId('canal').setChannelTypes(...CANALES);
  if (canalActual && CANALES.includes(canalActual.type)) canales.setDefaultChannels(canalActual.id);
  const texto = (id, estilo, max) => new TextInputBuilder().setCustomId(id).setStyle(estilo).setMaxLength(max);
  return new ModalBuilder().setCustomId('comunidad:panel').setTitle('Panel de roles').addLabelComponents(
    new LabelBuilder().setLabel('Título')
      .setTextInputComponent(texto('titulo', TextInputStyle.Short, 256).setValue('Elige tus roles')),
    new LabelBuilder().setLabel('Descripción')
      .setTextInputComponent(texto('texto', TextInputStyle.Paragraph, 2000).setValue('Aprieta un botón para ponerte o sacarte el rol.')),
    new LabelBuilder().setLabel('Roles').setDescription(`Hasta ${MAX_ROLES}. Sin permisos de moderación`)
      .setRoleSelectMenuComponent(new RoleSelectMenuBuilder().setCustomId('roles').setMinValues(1).setMaxValues(MAX_ROLES)),
    new LabelBuilder().setLabel('Canal').setChannelSelectMenuComponent(canales),
  );
}

export default {
  nivel: 'admin',
  datos: new SlashCommandBuilder()
    .setName('panel-roles').setDescription('Publica un mensaje con botones para elegir roles'),
  ejecutar: (i) => i.showModal(formularioRoles(i.channel)),
};

export function botones(roles) {
  const filas = [];
  for (let n = 0; n < roles.length; n += 5) {
    filas.push(new ActionRowBuilder().addComponents(roles.slice(n, n + 5).map((rol) => new ButtonBuilder()
      .setCustomId(`comunidad:rol:${rol.id}`).setLabel(rol.name.slice(0, 80)).setStyle(ButtonStyle.Secondary))));
  }
  return filas;
}

export const publicarPanel = {
  nivel: 'admin',
  async ejecutar(i, ctx) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const responder = (content) => i.editReply({ content, allowedMentions: { parse: [] } });
    const bot = i.guild.members.me;
    const elegidos = [...i.fields.getSelectedRoles('roles', true).keys()]
      .map((id) => i.guild.roles.cache.get(id)).filter(Boolean);
    const problemas = elegidos.map((rol) => {
      const no = rolNoAsignable(rol, bot);
      if (no) return no;
      const puede = i.user.id === i.guild.ownerId || i.member.roles.highest.comparePositionTo(rol) > 0;
      return puede ? null : `${rol} está igual o más arriba que tu rol.`;
    }).filter(Boolean);
    if (!elegidos.length) return responder('Esos roles ya no existen.');
    if (problemas.length) return responder(`No publiqué el panel:\n${[...new Set(problemas)].join('\n')}`.slice(0, 2000));

    const canal = await i.guild.channels.fetch(i.fields.getSelectedChannels('canal', true).firstKey());
    if (permisosFaltantes(canal, i.member).length) return responder(`No puedes escribir en ${canal}.`);
    const faltan = permisosFaltantes(canal, bot, { embed: true });
    if (faltan.length) return responder(`Me faltan permisos en ${canal}: ${faltan.join(', ')}.`);

    const mensaje = await enviarACanal(canal, {
      titulo: i.fields.getTextInputValue('titulo').trim() || undefined,
      texto: i.fields.getTextInputValue('texto').trim() || 'Aprieta un botón para ponerte o sacarte el rol.',
      embed: true,
      components: botones(elegidos),
    });
    await responder(`Panel publicado en ${canal}: ${mensaje.url}\nPara cambiarlo, bórralo y crea otro.`);
    await ctx.bitacora('Panel de roles', `<@${i.user.id}> publicó un panel en ${canal} con ${elegidos.join(', ')}.`);
  },
};

export const alternarRol = {
  nivel: 'todos',
  async ejecutar(i, ctx, [idRol]) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const responder = (content) => i.editReply({ content, allowedMentions: { parse: [] } });
    const rol = i.guild.roles.cache.get(idRol);
    if (!rol) return responder('Ese rol ya no existe. Avísale al staff.');
    // Los permisos del rol pudieron cambiar desde que se publicó el panel.
    const no = rolNoAsignable(rol, i.guild.members.me);
    if (no) {
      await ctx.bitacora('Rol del panel bloqueado', no);
      return responder('Ese rol no está disponible ahora. Ya le avisé al staff.');
    }
    if (i.member.roles.cache.has(idRol)) {
      await i.member.roles.remove(rol, 'Panel de roles');
      return responder(`Te saqué ${rol}.`);
    }
    await i.member.roles.add(rol, 'Panel de roles');
    return responder(`Ahora tienes ${rol}.`);
  },
};
