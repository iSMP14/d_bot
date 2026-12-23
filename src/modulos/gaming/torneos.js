import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder,
} from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { tieneNivel } from '../../nucleo/permisos.js';
import { actualizar, avisoPrivado } from '../../nucleo/respuestas.js';
import { unico } from '../../nucleo/util.js';
import { campeon, crearLlaves, nombreRonda, pendiente, registrar } from './llaves.js';

const MAXIMO = 32;

export function almacen(db) {
  const crear = db.prepare("INSERT INTO torneos (nombre, creador, estado, datos) VALUES (?, ?, 'inscripcion', ?)");
  const ver = db.prepare('SELECT * FROM torneos WHERE id = ?');
  const guardar = db.prepare('UPDATE torneos SET estado = ?, datos = ? WHERE id = ?');
  return {
    crear: (nombre, creador) => Number(crear.run(nombre, creador, JSON.stringify({ personas: [creador] })).lastInsertRowid),
    ver(id) { const t = ver.get(id); return t ? { ...t, datos: JSON.parse(t.datos) } : null; },
    guardar: (t) => guardar.run(t.estado, JSON.stringify(t.datos), t.id),
  };
}

const m = (id) => `<@${id}>`;

function mensaje(t) {
  const embed = new EmbedBuilder().setColor(COLOR).setTitle(`Torneo: ${t.nombre}`).setFooter({ text: `Torneo ${t.id}` });
  const boton = (accion, label, style) => new ButtonBuilder().setCustomId(`gaming:${accion}:${t.id}`).setLabel(label).setStyle(style);
  const base = { embeds: [embed], allowedMentions: { parse: [] } };
  if (t.estado === 'inscripcion') {
    embed.setDescription(`**Inscritos (${t.datos.personas.length} de ${MAXIMO}):**\n${t.datos.personas.map(m).join('\n') || 'nadie'}\n\nLo organiza ${m(t.creador)}.`);
    return { ...base, components: [new ActionRowBuilder().addComponents(
      boton('inscribir', 'Inscribirme o salir', ButtonStyle.Success), boton('empezar', 'Empezar', ButtonStyle.Primary),
    )] };
  }
  for (const ronda of t.datos.rondas) {
    embed.addFields({
      name: nombreRonda(ronda.length),
      value: ronda.map((p) => (p.b === null ? `${m(p.a)} pasa libre`
        : `${p.gana === p.a ? '**' : ''}${m(p.a)}${p.gana === p.a ? '**' : ''} vs ${p.gana === p.b ? '**' : ''}${m(p.b)}${p.gana === p.b ? '**' : ''}`)).join('\n').slice(0, 1024),
    });
  }
  const p = pendiente(t.datos.rondas);
  if (!p) {
    embed.setDescription(`🏆 **Campeón:** ${m(campeon(t.datos.rondas))}`);
    return { ...base, components: [] };
  }
  embed.setDescription(`**Juegan ahora:** ${m(p.a)} vs ${m(p.b)}\nQuien organiza marca al ganador.`);
  const gana = (lado, n) => new ButtonBuilder()
    .setCustomId(`gaming:gana:${t.id}:${p.ronda}:${p.partido}:${lado}`)
    .setLabel(`Ganó ${t.datos.nombres?.[p[lado]] ?? `el ${n}`}`.slice(0, 80)).setStyle(ButtonStyle.Primary);
  return { ...base, components: [new ActionRowBuilder().addComponents(gana('a', 'primero'), gana('b', 'segundo'))] };
}

export default {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('torneo').setDescription('Crea un torneo de eliminación directa')
    .addStringOption((o) => o.setName('nombre').setDescription('Nombre o juego').setMaxLength(100).setRequired(true)),
  async ejecutar(i, ctx) {
    const bd = unico(ctx.db, almacen);
    return i.reply(mensaje(bd.ver(bd.crear(i.options.getString('nombre', true), i.user.id))));
  },
};

const conTorneo = (estado, fn) => ({
  nivel: 'todos',
  async ejecutar(i, ctx, [id, ...datos]) {
    const bd = unico(ctx.db, almacen);
    const t = bd.ver(Number(id));
    if (t?.estado !== estado) return avisoPrivado(i, 'Eso ya no está disponible en este torneo.');
    return fn(i, t, bd, datos, ctx);
  },
});
const organiza = (i, t, ctx) => t.creador === i.user.id || tieneNivel(i, 'staff', ctx.ajustes);

export const botonesTorneo = {
  inscribir: conTorneo('inscripcion', (i, t, bd) => {
    const { personas } = t.datos;
    if (personas.includes(i.user.id)) t.datos.personas = personas.filter((p) => p !== i.user.id);
    else if (personas.length >= MAXIMO) return avisoPrivado(i, 'El torneo está completo.');
    else personas.push(i.user.id);
    bd.guardar(t);
    return actualizar(i, mensaje(t));
  }),
  empezar: conTorneo('inscripcion', async (i, t, bd, _, ctx) => {
    if (!organiza(i, t, ctx)) return avisoPrivado(i, 'Lo empieza quien lo organiza o el staff.');
    if (t.datos.personas.length < 2) return avisoPrivado(i, 'Se necesitan al menos 2 personas.');
    t.estado = 'jugando';
    t.datos.rondas = crearLlaves(t.datos.personas);
    // Nombres solo para los botones, donde las menciones no funcionan.
    t.datos.nombres = Object.fromEntries(t.datos.personas.map((p) => [p, i.guild.members.cache.get(p)?.displayName ?? 'participante']));
    bd.guardar(t);
    return actualizar(i, mensaje(t));
  }),
  gana: conTorneo('jugando', (i, t, bd, [ronda, partido, lado], ctx) => {
    if (!organiza(i, t, ctx)) return avisoPrivado(i, 'El resultado lo marca quien organiza o el staff.');
    const r = Number(ronda); const n = Number(partido);
    if (!registrar(t.datos.rondas, r, n, t.datos.rondas[r]?.[n]?.[lado])) return avisoPrivado(i, 'Ese partido ya tiene resultado.');
    if (campeon(t.datos.rondas)) t.estado = 'terminado';
    bd.guardar(t);
    return actualizar(i, mensaje(t));
  }),
};
