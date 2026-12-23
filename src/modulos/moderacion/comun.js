import { escapeMarkdown, MessageFlags } from 'discord.js';
import { TIPOS } from './sanciones.js';

export const MAX_MOTIVO = 300;

export const opcionPersona = (o) => o.setName('persona').setDescription('A quién').setRequired(true);
export const opcionMotivo = (requerido, descripcion = 'Por qué. La persona lo va a ver') => (o) => o
  .setName('motivo').setDescription(descripcion).setMaxLength(MAX_MOTIVO).setRequired(requerido);

export const leerMotivo = (i) => i.options.getString('motivo')?.trim() || 'Sin motivo';

export function duracion(minutos) {
  if (minutos % 1440 === 0) return minutos === 1440 ? '1 día' : `${minutos / 1440} días`;
  if (minutos % 60 === 0) return minutos === 60 ? '1 hora' : `${minutos / 60} horas`;
  return `${minutos} minutos`;
}

/** Respuesta privada. Se difiere de inmediato porque Discord da solo 3 segundos. */
export async function abrirRespuesta(i) {
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  return (content, components = []) => i.editReply({ content, components, allowedMentions: { parse: [] } });
}

/** Avisa por mensaje directo. Devuelve false si la persona los tiene cerrados. */
export async function avisar(usuario, texto) {
  if (usuario.bot) return false;
  try {
    await usuario.send({ content: texto.slice(0, 2000), allowedMentions: { parse: [] } });
    return true;
  } catch {
    return false;
  }
}

export async function anotar(ctx, { id, usuario, moderador, tipo, motivo, minutos }) {
  await ctx.bitacora(`${TIPOS[tipo]} (caso ${id})`, [
    `**Persona:** <@${usuario}> (${usuario})`,
    `**Moderador:** <@${moderador}>`,
    ...(minutos ? [`**Duración:** ${duracion(minutos)}`] : []),
    `**Motivo:** ${escapeMarkdown(motivo)}`,
  ].join('\n'));
}

/** Motivo para el registro de auditoría de Discord (máximo 512 caracteres). */
export const motivoAuditoria = (i, motivo) => `${i.user.username}: ${motivo}`.slice(0, 512);
