import { Events, GatewayIntentBits, PermissionFlagsBits as P, SlashCommandBuilder } from 'discord.js';
import { abrirRespuesta } from '../../nucleo/respuestas.js';
import { marca } from '../../nucleo/util.js';
import automod from './automod.js';

const VENTANA_MS = 60_000;
const LIMITE = 8;
const CUENTA_NUEVA_MS = 7 * 864e5;
let entradas = [];
let ultimaAlerta = 0;

/** Avisa una vez por oleada: después de alertar espera a que pase un minuto. */
export function contarEntrada(ahora = Date.now()) {
  entradas = [...entradas.filter((t) => ahora - t < VENTANA_MS), ahora];
  if (entradas.length < LIMITE || ahora - ultimaAlerta < VENTANA_MS) return false;
  ultimaAlerta = ahora;
  return true;
}

export async function alEntrar(ctx, miembro) {
  const { user } = miembro;
  const nueva = Date.now() - user.createdTimestamp < CUENTA_NUEVA_MS;
  await ctx.bitacora(user.bot ? 'Entró un bot' : 'Entró alguien', [
    `${miembro} (${user.id})`, `**Cuenta creada:** ${marca(user.createdTimestamp)}${nueva ? ' ⚠️ muy nueva' : ''}`,
  ].join('\n'));
  if (contarEntrada()) {
    await ctx.bitacora('⚠️ Posible raid', `Entraron ${LIMITE} personas o más en un minuto.\nPara frenar las invitaciones: \`/invitaciones pausar\`.`);
  }
}

export async function alSalir(ctx, miembro) {
  await ctx.bitacora('Salió alguien', [
    `${miembro.user?.username ?? 'Sin nombre'} (${miembro.id})`,
    ...(miembro.joinedTimestamp ? [`**Había entrado:** ${marca(miembro.joinedTimestamp)}`] : []),
  ].join('\n'));
}

const invitaciones = {
  nivel: 'admin',
  datos: new SlashCommandBuilder().setName('invitaciones').setDescription('Pausa o reanuda las invitaciones del servidor')
    .addSubcommand((s) => s.setName('pausar').setDescription('Nadie nuevo puede entrar'))
    .addSubcommand((s) => s.setName('reanudar').setDescription('Vuelven a funcionar')),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    if (!i.guild.members.me.permissions.has(P.ManageGuild)) return responder('Me falta el permiso **Gestionar servidor**.');
    const pausar = i.options.getSubcommand() === 'pausar';
    await i.guild.disableInvites(pausar);
    await ctx.bitacora('Invitaciones', `${i.user} ${pausar ? 'pausó' : 'reanudó'} las invitaciones.`);
    return responder(pausar ? 'Invitaciones en pausa. Reanúdalas con `/invitaciones reanudar`.' : 'Invitaciones activas de nuevo.');
  },
};

export default {
  id: 'proteccion',
  nombre: 'Protección',
  descripcion: 'AutoMod, registro de entradas y salidas, y aviso de raid',
  intents: [GatewayIntentBits.GuildMembers],
  comandos: [automod, invitaciones],
  eventos: [
    { nombre: Events.GuildMemberAdd, ejecutar: alEntrar },
    { nombre: Events.GuildMemberRemove, ejecutar: alSalir },
  ],
};
