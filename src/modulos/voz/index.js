import {
  ChannelType, Events, GatewayIntentBits, PermissionFlagsBits as P, SlashCommandBuilder,
} from 'discord.js';
import { abrirRespuesta } from '../../nucleo/respuestas.js';
import { unico } from '../../nucleo/util.js';

const NECESARIOS = [
  [P.ViewChannel, 'Ver canal'], [P.Connect, 'Conectar'], [P.ManageChannels, 'Gestionar canales'], [P.MoveMembers, 'Mover miembros'],
];
const faltantes = (canal, bot) => {
  const permisos = canal.permissionsFor(bot);
  return NECESARIOS.filter(([b]) => !permisos?.has(b)).map(([, n]) => n);
};

export function almacen(db) {
  const crear = db.prepare('INSERT INTO voces VALUES (?, ?)');
  const ver = db.prepare('SELECT * FROM voces WHERE canal = ?');
  const borrar = db.prepare('DELETE FROM voces WHERE canal = ?');
  const todas = db.prepare('SELECT * FROM voces');
  const traspasar = db.prepare('UPDATE voces SET dueno = ? WHERE canal = ?');
  return {
    crear: (canal, dueno) => crear.run(canal, dueno),
    ver: (canal) => ver.get(canal) ?? null,
    borrar: (canal) => borrar.run(canal),
    todas: () => todas.all(),
    traspasar: (canal, dueno) => traspasar.run(dueno, canal),
  };
}

async function crearSala(ctx, estado) {
  const { member, guild, channel: origen } = estado;
  if (member.user.bot) return;
  const faltan = faltantes(origen, guild.members.me);
  if (faltan.length) return ctx.bitacora('No pude crear un canal de voz', `Me faltan permisos: ${faltan.join(', ')}.`);
  const canal = await guild.channels.create({
    name: `Sala de ${member.displayName}`.slice(0, 100), type: ChannelType.GuildVoice, parent: origen.parentId ?? undefined,
    bitrate: origen.bitrate, userLimit: 0, reason: 'Canal de voz temporal',
  });
  unico(ctx.db, almacen).crear(canal.id, member.id);
  try {
    await member.voice.setChannel(canal);
  } catch {
    // Se desconectó antes de alcanzar a moverla.
    await borrarSiVacia(ctx, guild, canal.id);
  }
}

async function borrarSiVacia(ctx, guild, id) {
  const bd = unico(ctx.db, almacen);
  if (!bd.ver(id)) return;
  const canal = guild.channels.cache.get(id);
  if (canal?.members.size) return;
  try {
    await canal?.delete('Canal de voz temporal vacío');
  } catch (error) {
    if (error.code !== 10003) throw error;
  }
  bd.borrar(id);
}

export async function alMoverse(ctx, antes, ahora) {
  if (antes.channelId === ahora.channelId) return;
  if (antes.channelId) await borrarSiVacia(ctx, ahora.guild, antes.channelId);
  if (ahora.channelId && ahora.channelId === ctx.ajustes.canal('crearvoz')) await crearSala(ctx, ahora);
}

/** Borra las que quedaron vacías mientras el bot estaba apagado. */
export async function limpiarSalas(ctx, guild) {
  for (const { canal } of unico(ctx.db, almacen).todas()) await borrarSiVacia(ctx, guild, canal);
}

const comando = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('sala').setDescription('Maneja tu canal de voz temporal')
    .addSubcommand((s) => s.setName('nombre').setDescription('Cámbiale el nombre')
      .addStringOption((o) => o.setName('nombre').setDescription('Nombre nuevo').setMaxLength(100).setRequired(true)))
    .addSubcommand((s) => s.setName('limite').setDescription('Cuánta gente puede entrar')
      .addIntegerOption((o) => o.setName('personas').setDescription('0 es sin límite').setMinValue(0).setMaxValue(99).setRequired(true)))
    .addSubcommand((s) => s.setName('cerrar').setDescription('Nadie más puede entrar'))
    .addSubcommand((s) => s.setName('abrir').setDescription('Vuelve a dejar entrar'))
    .addSubcommand((s) => s.setName('reclamar').setDescription('Quédate con la sala si su dueño se fue')),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const bd = unico(ctx.db, almacen);
    const canal = i.member.voice?.channel;
    const sala = canal && bd.ver(canal.id);
    if (!sala) return responder('Tienes que estar dentro de una sala temporal.');
    const sub = i.options.getSubcommand();
    if (sub === 'reclamar') {
      if (canal.members.has(sala.dueno)) return responder('El dueño sigue en la sala.');
      bd.traspasar(canal.id, i.user.id);
      return responder('Ahora la sala es tuya.');
    }
    if (sala.dueno !== i.user.id) return responder('Esta sala no es tuya. Si el dueño se fue, usa `/sala reclamar`.');
    if (sub === 'nombre') {
      await canal.setName(i.options.getString('nombre', true));
      return responder('Nombre cambiado. Discord permite hacerlo 2 veces cada 10 minutos.');
    }
    if (sub === 'limite') {
      await canal.setUserLimit(i.options.getInteger('personas', true));
      return responder('Límite cambiado.');
    }
    // El límite igual al número de personas cierra la sala sin tocar permisos.
    await canal.setUserLimit(sub === 'cerrar' ? Math.max(1, canal.members.size) : 0);
    return responder(sub === 'cerrar' ? 'Sala cerrada: nadie más puede entrar.' : 'Sala abierta.');
  },
};

export default {
  id: 'voz',
  nombre: 'Salas de voz',
  descripcion: 'Entras a un canal y se crea el tuyo; se borra al vaciarse',
  intents: [GatewayIntentBits.GuildVoiceStates],
  canales: [{ clave: 'crearvoz', nombre: 'Crear sala de voz', voz: faltantes }],
  comandos: [comando],
  eventos: [{ nombre: Events.VoiceStateUpdate, ejecutar: alMoverse }],
  tareas: [{ nombre: 'salas vacías', cada: 60_000, ejecutar: limpiarSalas }],
};
