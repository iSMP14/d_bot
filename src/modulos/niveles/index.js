import { randomInt } from 'node:crypto';
import { EmbedBuilder, Events, GatewayIntentBits, SlashCommandBuilder } from 'discord.js';
import { COLOR, permisosFaltantes } from '../../nucleo/mensajeria.js';
import { rolNoAsignable } from '../../nucleo/permisos.js';
import { abrirRespuesta } from '../../nucleo/respuestas.js';
import { unico } from '../../nucleo/util.js';

const ESPERA_MS = 60_000;
const XP_VOZ = 10;

/** XP total para llegar a un nivel: 100, 300, 600, 1000... */
export const xpPara = (nivel) => 50 * nivel * (nivel + 1);
export function nivelDe(xp) {
  let n = Math.floor((Math.sqrt(1 + 0.08 * xp) - 1) / 2);
  while (xpPara(n + 1) <= xp) n++;
  while (n > 0 && xpPara(n) > xp) n--;
  return n;
}

export function almacen(db) {
  const sumar = db.prepare(`INSERT INTO niveles (usuario, xp, ultimo) VALUES (?, ?, ?)
    ON CONFLICT (usuario) DO UPDATE SET xp = xp + excluded.xp, ultimo = MAX(ultimo, excluded.ultimo)`);
  const ver = db.prepare('SELECT xp, ultimo FROM niveles WHERE usuario = ?');
  const puesto = db.prepare('SELECT COUNT(*) + 1 AS n FROM niveles WHERE xp > ?');
  const mejores = db.prepare('SELECT usuario, xp FROM niveles ORDER BY xp DESC, usuario LIMIT ?');
  const roles = db.prepare('SELECT * FROM nivel_roles ORDER BY nivel');
  const guardarRol = db.prepare('INSERT INTO nivel_roles VALUES (?, ?) ON CONFLICT (nivel) DO UPDATE SET rol = excluded.rol');
  const quitarRol = db.prepare('DELETE FROM nivel_roles WHERE nivel = ?');
  const xp = (u) => ver.get(u)?.xp ?? 0;
  return {
    xp,
    ultimo: (u) => ver.get(u)?.ultimo ?? 0,
    /** Suma y devuelve el nivel nuevo si subió, o null. */
    sumar(u, cantidad, momento = 0) {
      const antes = nivelDe(xp(u));
      sumar.run(u, cantidad, momento);
      const ahora = nivelDe(xp(u));
      return ahora > antes ? ahora : null;
    },
    puesto: (u) => puesto.get(xp(u)).n,
    mejores: (n) => mejores.all(n),
    roles: () => roles.all(),
    guardarRol: (nivel, rol) => guardarRol.run(nivel, rol),
    quitarRol: (nivel) => quitarRol.run(nivel).changes === 1,
  };
}

async function alSubir(ctx, miembro, nivel) {
  const { guild } = miembro;
  for (const r of unico(ctx.db, almacen).roles().filter((x) => x.nivel <= nivel && !miembro.roles.cache.has(x.rol))) {
    const rol = guild.roles.cache.get(r.rol);
    const no = rol ? rolNoAsignable(rol, guild.members.me) : `El rol del nivel ${r.nivel} ya no existe.`;
    if (no) await ctx.bitacora('No di un rol por nivel', no);
    else await miembro.roles.add(rol, `Nivel ${r.nivel}`);
  }
  const id = ctx.ajustes.canal('niveles');
  const canal = id && await guild.channels.fetch(id).catch(() => null);
  if (canal && !permisosFaltantes(canal, guild.members.me).length) {
    await canal.send({ content: `${miembro} subió al **nivel ${nivel}**.`, allowedMentions: { users: [miembro.id] } });
  }
}

export async function alEscribir(ctx, mensaje) {
  if (mensaje.author.bot || mensaje.system || !mensaje.member) return;
  const bd = unico(ctx.db, almacen);
  const ahora = Date.now();
  if (ahora - bd.ultimo(mensaje.author.id) < ESPERA_MS) return;
  const nivel = bd.sumar(mensaje.author.id, randomInt(15, 26), ahora);
  if (nivel) await alSubir(ctx, mensaje.member, nivel);
}

/** Cada 5 minutos: suma quien está acompañado en voz, sin ensordecerse y fuera del canal AFK. */
export async function sumarVoz(ctx, guild) {
  const porCanal = new Map();
  for (const v of guild.voiceStates.cache.values()) {
    if (!v.channelId || v.channelId === guild.afkChannelId || v.deaf || !v.member || v.member.user.bot) continue;
    porCanal.set(v.channelId, [...(porCanal.get(v.channelId) ?? []), v.member]);
  }
  for (const gente of porCanal.values()) {
    if (gente.length < 2) continue;
    for (const m of gente) {
      const nivel = unico(ctx.db, almacen).sumar(m.id, XP_VOZ);
      if (nivel) await alSubir(ctx, m, nivel);
    }
  }
}

const nivel = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('nivel').setDescription('Muestra tu nivel o el de otra persona')
    .addUserOption((o) => o.setName('persona').setDescription('Tú, si no eliges')),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i, { publica: true });
    const u = i.options.getUser('persona') ?? i.user;
    const bd = unico(ctx.db, almacen);
    const xp = bd.xp(u.id);
    if (!xp) return responder(`${u} todavía no tiene experiencia.`);
    const n = nivelDe(xp);
    const avance = xp - xpPara(n);
    const total = xpPara(n + 1) - xpPara(n);
    const llenos = Math.floor((avance / total) * 10);
    return responder({ embeds: [new EmbedBuilder().setColor(COLOR).setDescription(
      `${u}\n**Nivel ${n}** · puesto ${bd.puesto(u.id)}\n${'▰'.repeat(llenos)}${'▱'.repeat(10 - llenos)} ${avance} de ${total} XP`,
    )] });
  },
};

const ranking = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('ranking').setDescription('Los 10 con más nivel'),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i, { publica: true });
    const lista = unico(ctx.db, almacen).mejores(10);
    if (!lista.length) return responder('Todavía nadie tiene experiencia.');
    return responder({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle('Ranking')
      .setDescription(lista.map((f, n) => `**${n + 1}.** <@${f.usuario}> · nivel ${nivelDe(f.xp)} · ${f.xp} XP`).join('\n'))] });
  },
};

const rolNivel = {
  nivel: 'admin',
  datos: new SlashCommandBuilder().setName('rol-nivel').setDescription('Entrega un rol al llegar a un nivel')
    .addIntegerOption((o) => o.setName('nivel').setDescription('Nivel').setMinValue(1).setMaxValue(200).setRequired(true))
    .addRoleOption((o) => o.setName('rol').setDescription('Déjalo vacío para quitarlo')),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const bd = unico(ctx.db, almacen);
    const n = i.options.getInteger('nivel', true);
    const rol = i.options.getRole('rol');
    if (!rol) return responder(bd.quitarRol(n) ? `El nivel ${n} ya no da rol.` : `El nivel ${n} no daba ningún rol.`);
    const no = rolNoAsignable(rol, i.guild.members.me);
    if (no) return responder(no);
    bd.guardarRol(n, rol.id);
    return responder(`Al llegar al nivel ${n} se entrega ${rol}. Quienes ya lo pasaron lo reciben la próxima vez que suban.`);
  },
};

export default {
  id: 'niveles',
  nombre: 'Niveles',
  descripcion: 'Experiencia por chat y voz, ranking y roles por nivel',
  intents: [GatewayIntentBits.GuildMessages, GatewayIntentBits.GuildVoiceStates],
  canales: [{ clave: 'niveles', nombre: 'Subidas de nivel' }],
  comandos: [nivel, ranking, rolNivel],
  eventos: [{ nombre: Events.MessageCreate, ejecutar: alEscribir }],
  tareas: [{ nombre: 'experiencia por voz', cada: 300_000, ejecutar: sumarVoz }],
};
