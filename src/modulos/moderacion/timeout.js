import { SlashCommandBuilder } from 'discord.js';
import {
  abrirRespuesta, anotar, avisar, duracion, leerMotivo, motivoAuditoria, opcionMotivo, opcionPersona,
} from './comun.js';
import { impedimento } from './reglas.js';
import { sancionesDe } from './sanciones.js';

// El tope de Discord es 28 días. Se usa 27 para no fallar si el reloj del servidor va adelantado.
const MINUTOS = [5, 10, 30, 60, 360, 1440, 4320, 10080, 38880];

export default {
  nivel: 'staff',
  datos: new SlashCommandBuilder()
    .setName('timeout').setDescription('Silencia a una persona por un tiempo')
    .addUserOption(opcionPersona)
    .addIntegerOption((o) => o
      .setName('duracion').setDescription('Por cuánto tiempo').setRequired(true)
      .addChoices(...MINUTOS.map((m) => ({ name: duracion(m), value: m })), { name: 'Quitar timeout', value: 0 }))
    .addStringOption(opcionMotivo(false)),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const usuario = i.options.getUser('persona', true);
    const miembro = i.options.getMember('persona');
    if (!miembro) return responder('Esa persona no está en el servidor.');
    const no = impedimento({ guild: i.guild, moderador: i.member, usuario, miembro, accion: 'timeout' });
    if (no) return responder(no);

    const minutos = i.options.getInteger('duracion', true);
    const motivo = leerMotivo(i);
    if (!minutos && !miembro.isCommunicationDisabled()) return responder(`${usuario} no tiene un timeout activo.`);

    await miembro.timeout(minutos ? minutos * 60_000 : null, motivoAuditoria(i, motivo));
    const datos = {
      usuario: usuario.id, moderador: i.user.id, motivo,
      tipo: minutos ? 'timeout' : 'fin_timeout', minutos: minutos || null,
    };
    const id = sancionesDe(ctx).registrar(datos);
    const avisado = minutos
      ? await avisar(usuario, `Tienes un timeout de ${duracion(minutos)} en **${i.guild.name}**.\nMotivo: ${motivo}`)
      : true;
    await responder(`${minutos ? `Timeout de ${duracion(minutos)} para ${usuario}` : `Timeout quitado a ${usuario}`} (caso ${id}).${avisado ? '' : ' No pude avisarle por mensaje directo.'}`);
    await anotar(ctx, { id, ...datos });
  },
};
