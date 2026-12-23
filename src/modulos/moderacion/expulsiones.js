import { randomBytes } from 'node:crypto';
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, escapeMarkdown, PermissionFlagsBits, SlashCommandBuilder,
} from 'discord.js';
import {
  abrirRespuesta, anotar, avisar, leerMotivo, motivoAuditoria, opcionMotivo, opcionPersona,
} from './comun.js';
import { impedimento } from './reglas.js';
import { sancionesDe } from './sanciones.js';

const VENCE_MS = 60_000;
const NO_BANEADO = 10026;
// Confirmaciones a la espera. Si el bot se reinicia se pierden, y hay que repetir el comando.
const pendientes = new Map();

function limpiarVencidas() {
  for (const [clave, p] of pendientes) if (p.vence < Date.now()) pendientes.delete(clave);
}

async function pedirConfirmacion(i, accion) {
  const responder = await abrirRespuesta(i);
  const usuario = i.options.getUser('persona', true);
  const miembro = i.options.getMember('persona');
  if (accion === 'kick' && !miembro) return responder('Esa persona no está en el servidor.');
  const no = impedimento({ guild: i.guild, moderador: i.member, usuario, miembro, accion });
  if (no) return responder(no);

  limpiarVencidas();
  const clave = randomBytes(8).toString('hex');
  const motivo = leerMotivo(i);
  const horas = accion === 'ban' ? i.options.getInteger('borrar') ?? 0 : 0;
  pendientes.set(clave, { accion, usuario, motivo, horas, moderador: i.user.id, vence: Date.now() + VENCE_MS });

  const botones = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`moderacion:confirmar:${clave}`)
      .setLabel(accion === 'ban' ? 'Banear' : 'Expulsar').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`moderacion:cancelar:${clave}`)
      .setLabel('Cancelar').setStyle(ButtonStyle.Secondary),
  );
  return responder(
    `¿${accion === 'ban' ? 'Banear' : 'Expulsar'} a ${usuario} (${escapeMarkdown(usuario.username)})?\n**Motivo:** ${escapeMarkdown(motivo)}${horas ? `\nTambién se borran sus mensajes de las últimas ${horas} horas.` : ''}`,
    [botones],
  );
}

export const kick = {
  nivel: 'admin',
  datos: new SlashCommandBuilder()
    .setName('kick').setDescription('Expulsa a una persona. Puede volver con una invitación')
    .addUserOption(opcionPersona).addStringOption(opcionMotivo(false)),
  ejecutar: (i) => pedirConfirmacion(i, 'kick'),
};

export const ban = {
  nivel: 'admin',
  datos: new SlashCommandBuilder()
    .setName('ban').setDescription('Banea a una persona, aunque ya no esté en el servidor')
    .addUserOption(opcionPersona).addStringOption(opcionMotivo(false))
    .addIntegerOption((o) => o
      .setName('borrar').setDescription('Borrar también sus mensajes recientes')
      .addChoices({ name: 'Última hora', value: 1 }, { name: 'Últimas 24 horas', value: 24 }, { name: 'Últimos 7 días', value: 168 })),
  ejecutar: (i) => pedirConfirmacion(i, 'ban'),
};

export const cancelar = {
  nivel: 'admin',
  async ejecutar(i, ctx, [clave]) {
    if (pendientes.get(clave)?.moderador === i.user.id) pendientes.delete(clave);
    await i.update({ content: 'Cancelado. No se hizo nada.', components: [] });
  },
};

export const confirmar = {
  nivel: 'admin',
  async ejecutar(i, ctx, [clave]) {
    const p = pendientes.get(clave);
    // Se saca antes de cualquier espera para que un doble clic no sancione dos veces.
    if (p?.moderador === i.user.id) pendientes.delete(clave);
    await i.deferUpdate();
    const responder = (content) => i.editReply({ content, components: [], allowedMentions: { parse: [] } });
    if (!p || p.moderador !== i.user.id || p.vence < Date.now()) return responder('Esta confirmación venció. Repite el comando.');

    // Los roles pudieron cambiar mientras se confirmaba.
    const { usuario, accion, motivo } = p;
    const miembro = await i.guild.members.fetch({ user: usuario.id, force: true }).catch((error) => {
      if (error.code === 10007) return null;
      throw error;
    });
    if (accion === 'kick' && !miembro) return responder('Esa persona ya no está en el servidor.');
    const no = impedimento({ guild: i.guild, moderador: i.member, usuario, miembro, accion });
    if (no) return responder(no);

    // Después de salir del servidor ya no se le puede escribir, por eso el aviso va primero.
    const hecho = accion === 'ban' ? 'Te banearon de' : 'Te expulsaron de';
    const avisado = miembro ? await avisar(usuario, `${hecho} **${i.guild.name}**.\nMotivo: ${motivo}`) : false;
    if (accion === 'ban') {
      await i.guild.members.ban(usuario.id, {
        reason: motivoAuditoria(i, motivo), deleteMessageSeconds: p.horas * 3600,
      });
    } else {
      await miembro.kick(motivoAuditoria(i, motivo));
    }
    const datos = { usuario: usuario.id, moderador: i.user.id, tipo: accion, motivo };
    const id = sancionesDe(ctx).registrar(datos);
    await responder(`${accion === 'ban' ? 'Baneé' : 'Expulsé'} a ${usuario} (caso ${id}).${avisado ? '' : ' No pude avisarle por mensaje directo.'}`);
    await anotar(ctx, { id, ...datos });
  },
};

export const desbanear = {
  nivel: 'admin',
  datos: new SlashCommandBuilder()
    .setName('desbanear').setDescription('Quita el ban a una persona')
    .addUserOption((o) => o.setName('persona').setDescription('Pega su ID de usuario').setRequired(true))
    .addStringOption(opcionMotivo(false, 'Queda en el historial')),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    if (!i.guild.members.me.permissions.has(PermissionFlagsBits.BanMembers)) {
      return responder('Me falta el permiso **Banear miembros**.');
    }
    const usuario = i.options.getUser('persona', true);
    const motivo = leerMotivo(i);
    try {
      await i.guild.members.unban(usuario.id, motivoAuditoria(i, motivo));
    } catch (error) {
      if (error.code === NO_BANEADO) return responder(`${usuario} no está baneado.`);
      throw error;
    }
    const datos = { usuario: usuario.id, moderador: i.user.id, tipo: 'desban', motivo };
    const id = sancionesDe(ctx).registrar(datos);
    await responder(`Le quité el ban a ${usuario} (caso ${id}). Necesita una invitación para volver.`);
    await anotar(ctx, { id, ...datos });
  },
};
