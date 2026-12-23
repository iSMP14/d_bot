import { EmbedBuilder, escapeMarkdown, SlashCommandBuilder } from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import {
  abrirRespuesta, anotar, avisar, duracion, leerMotivo, opcionMotivo, opcionPersona,
} from './comun.js';
import { impedimento } from './reglas.js';
import { sancionesDe, TIPOS } from './sanciones.js';

export const advertir = {
  nivel: 'staff',
  datos: new SlashCommandBuilder()
    .setName('advertir').setDescription('Deja una advertencia a una persona')
    .addUserOption(opcionPersona).addStringOption(opcionMotivo(true)),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const usuario = i.options.getUser('persona', true);
    const miembro = i.options.getMember('persona');
    if (!miembro) return responder('Esa persona no está en el servidor.');
    const no = impedimento({ guild: i.guild, moderador: i.member, usuario, miembro, accion: 'advertencia' });
    if (no) return responder(no);

    const motivo = leerMotivo(i);
    const sanciones = sancionesDe(ctx);
    const datos = { usuario: usuario.id, moderador: i.user.id, tipo: 'advertencia', motivo };
    const id = sanciones.registrar(datos);
    const total = sanciones.totales(usuario.id).advertencia;
    const avisado = await avisar(usuario, `Recibiste una advertencia en **${i.guild.name}**.\nMotivo: ${motivo}`);
    await responder(`Advertencia para ${usuario} (caso ${id}). Lleva ${total}.${avisado ? '' : ' No pude avisarle por mensaje directo.'}`);
    await anotar(ctx, { id, ...datos });
  },
};

export const historial = {
  nivel: 'staff',
  datos: new SlashCommandBuilder()
    .setName('historial').setDescription('Muestra las sanciones de una persona')
    .addUserOption(opcionPersona),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const usuario = i.options.getUser('persona', true);
    const sanciones = sancionesDe(ctx);
    const ultimas = sanciones.ultimas(usuario.id);
    if (!ultimas.length) return responder(`${usuario} no tiene sanciones registradas por el bot.`);

    const totales = Object.entries(sanciones.totales(usuario.id))
      .map(([tipo, total]) => `${TIPOS[tipo]}: ${total}`).join(' · ') || 'Todas anuladas';
    const lineas = ultimas.map((s) => {
      const tiempo = s.minutos ? ` de ${duracion(s.minutos)}` : '';
      const motivo = escapeMarkdown(s.motivo.length > 150 ? `${s.motivo.slice(0, 150)}…` : s.motivo);
      const texto = `**Caso ${s.id}** · ${TIPOS[s.tipo]}${tiempo} · <t:${Math.floor(s.creada / 1000)}:d> · <@${s.moderador}>\n${motivo}`;
      return s.anulada ? `${texto}\n*Anulada por <@${s.anulada_por}>*` : texto;
    });
    const embed = new EmbedBuilder().setColor(COLOR)
      .setTitle(`Historial de ${usuario.username}`.slice(0, 256))
      .setDescription(`${totales}\n\n${lineas.join('\n\n')}`.slice(0, 4096))
      .setFooter({ text: 'Últimas 10. No incluye lo que se hizo a mano en Discord.' });
    return i.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
  },
};

export const anular = {
  nivel: 'admin',
  datos: new SlashCommandBuilder()
    .setName('anular').setDescription('Anula un caso del historial. No quita un ban ni un timeout activo')
    .addIntegerOption((o) => o.setName('caso').setDescription('Número del caso').setMinValue(1).setRequired(true)),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const id = i.options.getInteger('caso', true);
    const sanciones = sancionesDe(ctx);
    const caso = sanciones.buscar(id);
    if (!caso) return responder(`No existe el caso ${id}.`);
    if (caso.usuario === i.user.id && i.user.id !== i.guild.ownerId) return responder('No puedes anular tus propias sanciones.');
    if (!sanciones.anular(id, i.user.id)) return responder(`El caso ${id} ya estaba anulado.`);
    await responder(`Caso ${id} anulado (${TIPOS[caso.tipo].toLowerCase()} de <@${caso.usuario}>).`);
    await ctx.bitacora(`Caso ${id} anulado`, `**Persona:** <@${caso.usuario}>\n**Anulado por:** <@${i.user.id}>`);
  },
};
