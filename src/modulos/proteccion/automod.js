import {
  AutoModerationActionType as Accion, AutoModerationRuleEventType as Evento, AutoModerationRuleTriggerType as Tipo,
  EmbedBuilder, PermissionFlagsBits as P, SlashCommandBuilder,
} from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { abrirRespuesta } from '../../nucleo/respuestas.js';

/**
 * Usa el AutoMod de Discord: bloquea antes de que el mensaje se publique, funciona aunque el bot
 * esté apagado y no obliga a leer los mensajes del servidor.
 */
const PREFIJO = 'Kuromi: ';
const FILTROS = {
  invitaciones: {
    nombre: 'Invitaciones a otros servidores', triggerType: Tipo.Keyword,
    triggerMetadata: { regexPatterns: ['(?i)(discord\\.gg|discord(app)?\\.com/invite|dsc\\.gg)/\\S+'] },
  },
  links: { nombre: 'Links', triggerType: Tipo.Keyword, triggerMetadata: { regexPatterns: ['(?i)https?://\\S+'] } },
  spam: { nombre: 'Spam', triggerType: Tipo.Spam },
  menciones: { nombre: 'Más de 6 menciones', triggerType: Tipo.MentionSpam, triggerMetadata: { mentionTotalLimit: 6 } },
};

/** Lista de palabras, sin repetir. Discord admite 1000 de hasta 60 caracteres. */
export function leerPalabras(texto) {
  return [...new Set(texto.split(',').map((p) => p.trim().toLowerCase()).filter((p) => p && p.length <= 60))].slice(0, 1000);
}

function acciones(ajustes, mensaje) {
  const alerta = ajustes.canal('registros');
  return [
    { type: Accion.BlockMessage, metadata: { customMessage: mensaje } },
    ...(alerta ? [{ type: Accion.SendAlertMessage, metadata: { channel: alerta } }] : []),
  ];
}

export default {
  nivel: 'admin',
  datos: new SlashCommandBuilder().setName('automod').setDescription('Bloquea mensajes automáticamente')
    .addSubcommand((s) => s.setName('ver').setDescription('Muestra qué está activo'))
    .addSubcommand((s) => s.setName('filtro').setDescription('Activa o desactiva un filtro')
      .addStringOption((o) => o.setName('tipo').setDescription('Qué bloquear').setRequired(true)
        .addChoices(...Object.entries(FILTROS).map(([value, f]) => ({ name: f.nombre, value }))))
      .addBooleanOption((o) => o.setName('activo').setDescription('Sí para bloquear').setRequired(true)))
    .addSubcommand((s) => s.setName('palabras').setDescription('Cambia la lista de palabras prohibidas')
      .addStringOption((o) => o.setName('lista').setDescription('Separadas por comas. Déjalo vacío para quitarlas').setMaxLength(4000))),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    if (!i.guild.members.me.permissions.has(P.ManageGuild)) return responder('Me falta el permiso **Gestionar servidor**, que Discord exige para el AutoMod.');
    const reglas = await i.guild.autoModerationRules.fetch();
    const nuestra = (nombre) => reglas.find((r) => r.name === PREFIJO + nombre);
    const sub = i.options.getSubcommand();
    if (sub === 'ver') {
      return responder({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle('AutoMod')
        .setDescription(reglas.map((r) => `**${r.name}:** ${r.enabled ? 'activa' : 'apagada'}`).join('\n').slice(0, 4000) || 'No hay reglas.')
        .setFooter({ text: 'No se aplica a administradores ni a quien puede gestionar el servidor.' })] });
    }

    const palabras = sub === 'palabras';
    const filtro = palabras
      ? { nombre: 'Palabras prohibidas', triggerType: Tipo.Keyword, triggerMetadata: { keywordFilter: leerPalabras(i.options.getString('lista') ?? '') } }
      : FILTROS[i.options.getString('tipo', true)];
    const activar = palabras ? filtro.triggerMetadata.keywordFilter.length > 0 : i.options.getBoolean('activo', true);
    const previa = nuestra(filtro.nombre);
    if (!activar) {
      if (!previa) return responder('No estaba activo.');
      await previa.delete(`AutoMod: ${i.user.username}`);
      await ctx.bitacora('AutoMod', `${i.user} quitó **${filtro.nombre}**.`);
      return responder(`Quité **${filtro.nombre}**.`);
    }
    const datos = {
      name: PREFIJO + filtro.nombre, eventType: Evento.MessageSend, triggerMetadata: filtro.triggerMetadata,
      actions: acciones(ctx.ajustes, `Bloqueado: ${filtro.nombre.toLowerCase()}.`), enabled: true, reason: `AutoMod: ${i.user.username}`,
    };
    if (previa) await previa.edit(datos);
    else {
      // Discord permite un solo filtro de spam y uno de menciones: puede que ya lo hayan creado a mano.
      const ocupado = [Tipo.Spam, Tipo.MentionSpam].includes(filtro.triggerType) && reglas.find((r) => r.triggerType === filtro.triggerType);
      if (ocupado) return responder(`Ya existe una regla de ese tipo: **${ocupado.name}**. Edítala en Ajustes del servidor > AutoMod.`);
      await i.guild.autoModerationRules.create({ ...datos, triggerType: filtro.triggerType });
    }
    await ctx.bitacora('AutoMod', `${i.user} activó **${filtro.nombre}**.`);
    return responder(`Activé **${filtro.nombre}**.${palabras ? ` Son ${filtro.triggerMetadata.keywordFilter.length} palabras.` : ''}`);
  },
};
