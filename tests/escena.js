// Discord simulado para los tests. Solo tiene lo que usan los módulos.
import { Collection, PermissionFlagsBits as P, PermissionsBitField } from 'discord.js';
import { abrirDb } from '../src/nucleo/db.js';
import { crearAjustes } from '../src/nucleo/ajustes.js';
import { crearRegistro } from '../src/nucleo/registro.js';
import { crearDespachador } from '../src/nucleo/interacciones.js';
import { modulos } from '../src/modulos/index.js';

export const GUILD = '1426633595375714306';
const TODO = new PermissionsBitField(PermissionsBitField.All & ~P.Administrator);

export function crearEscena() {
  const db = abrirDb();
  const ajustes = crearAjustes(db);
  ajustes.guardarRol('staff', 'staff');
  const bitacora = [];
  const errores = [];
  const canales = new Collection();
  const miembros = new Collection();
  const roles = new Collection();
  let n = 0;

  const guild = {
    id: GUILD, name: 'Slay', ownerId: 'dueno', memberCount: 28,
    channels: {
      cache: canales,
      async fetch(id) { const c = canales.get(id); if (!c) throw Object.assign(new Error('Unknown Channel'), { code: 10003 }); return c; },
      async create(o) { return canal(`nuevo${++n}`, o); },
    },
    members: {
      cache: miembros,
      async fetch(id) { const m = miembros.get(id?.user ?? id); if (!m) throw Object.assign(new Error('Unknown Member'), { code: 10007 }); return m; },
    },
    roles: { cache: roles, everyone: { id: GUILD } },
    voiceStates: { cache: new Collection() },
  };

  function rol(id, posicion, permisos = []) {
    const r = {
      id, name: id, position: posicion, guild, managed: false, permissions: new PermissionsBitField(permisos),
      toString: () => `<@&${id}>`, comparePositionTo: (o) => posicion - o.position,
    };
    roles.set(id, r);
    return r;
  }

  function miembro(id, { posicion = 1, suyos = [], bot = false } = {}) {
    const cache = new Collection(suyos.map((r) => [r, roles.get(r) ?? { id: r }]));
    const m = {
      id, guild, displayName: `n${id}`, user: { id, bot, username: `u${id}`, toString: () => `<@${id}>`, dms: [], async send(x) { this.dms.push(x); } },
      toString: () => `<@${id}>`, permissions: TODO, voice: { channel: null, async setChannel(c) { this.channel = c; } },
      displayAvatarURL: () => 'https://cdn.discordapp.com/a.png',
      roles: {
        cache, highest: rol(`alto-${id}`, posicion),
        async add(r) { cache.set(r.id, r); }, async remove(r) { cache.delete(r.id); },
      },
    };
    miembros.set(id, m);
    return m;
  }

  function mensaje(c, contenido) {
    const m = {
      id: `m${++n}`, channel: c, channelId: c.id, guild, url: `https://discord.com/${c.id}`, ...contenido,
      async edit(x) { Object.assign(this, x); return this; }, async delete() { c.enviados.splice(c.enviados.indexOf(this), 1); },
    };
    c.enviados.push(m);
    return m;
  }

  function canal(id, extra = {}) {
    const c = {
      id, guild, type: 0, nsfw: false, enviados: [], permisos: TODO, name: id, toString: () => `<#${id}>`,
      isThread: () => false, permissionsFor() { return this.permisos; },
      async send(x) { return mensaje(this, x); },
      messages: { async fetch(mid) { const m = c.enviados.find((e) => e.id === mid); if (!m) throw new Error('Unknown Message'); return m; } },
      threads: { async create(o) { return canal(`hilo${++n}`, { ...o, isThread: () => true, parent: c }); } },
      async edit(x) { Object.assign(this, x); return this; },
      async delete() { canales.delete(id); },
      members: new Collection(),
      ...extra,
    };
    canales.set(id, c);
    return c;
  }

  const bot = miembro('bot', { posicion: 50, bot: true });
  guild.members.me = bot;
  const client = { user: bot.user, isReady: () => true, guilds: { cache: new Collection([[GUILD, guild]]) }, uptime: 1, ws: { ping: 1 } };
  const registro = crearRegistro(modulos, ajustes);
  const ctx = {
    db, ajustes, registro, client, guildId: GUILD, log: { info() {}, warn() {}, error: (e) => errores.push(e) },
    bitacora: async (...a) => { bitacora.push(a); },
  };
  const despachar = crearDespachador(ctx);
  const general = canal('general');

  /** Manda una interacción por el mismo camino que usa Discord y devuelve todo lo que respondió. */
  async function usar(quien, tipo, { admin = false, canal: c = general, ...extra } = {}) {
    const r = [];
    const i = {
      client, guild, guildId: GUILD, user: quien.user, member: quien, channel: c, channelId: c.id, respuestas: r,
      memberPermissions: new PermissionsBitField(admin ? [P.ManageGuild] : []),
      createdTimestamp: Date.now(), isRepliable: () => true, isAutocomplete: () => false,
      isChatInputCommand: () => tipo === 'comando', isMessageComponent: () => tipo === 'componente', isModalSubmit: () => tipo === 'modal',
      async reply(x) { this.replied = true; const m = x.flags ? x : mensaje(c, x); this.message ??= m; r.push(x); return { resource: { message: m } }; },
      async deferReply(x) { this.deferred = true; this.privada = Boolean(x?.flags); }, async deferUpdate() { this.deferred = true; },
      async editReply(x) { this.replied = true; r.push(x); if (this.privada) return { ...x, id: 'privado' }; if (this.message) return Object.assign(this.message, x); this.message = mensaje(c, x); return this.message; },
      async fetchReply() { return this.message ?? c.enviados.at(-1); },
      async followUp(x) { r.push(x); return x.flags ? x : mensaje(c, x); }, async showModal(x) { this.replied = true; r.push(x.toJSON()); },
      async update(x) { this.replied = true; if (this.message) Object.assign(this.message, x); r.push(x); },
      ...extra,
    };
    await despachar(i);
    if (errores.length) throw errores[0].err ?? errores[0];
    return r;
  }

  const comando = (quien, texto, opciones = {}, extra = {}) => {
    const [commandName, sub] = texto.split(' ');
    const dar = (k) => opciones[k] ?? null;
    return usar(quien, 'comando', {
      commandName,
      options: {
        getSubcommand: () => sub, getString: dar, getInteger: dar, getBoolean: dar, getChannel: dar, getRole: dar,
        getUser: (k) => opciones[k]?.user ?? null, getMember: dar,
      },
      ...extra,
    });
  };
  const boton = (quien, customId, extra) => usar(quien, 'componente', { customId, ...extra });
  const modal = (quien, customId, campos, extra) => usar(quien, 'modal', {
    customId, fields: { getTextInputValue: (k) => campos[k] ?? '' }, ...extra,
  });
  return { db, ctx, ajustes, guild, bot, general, canal, rol, miembro, comando, boton, modal, usar, bitacora, errores };
}

export const json = (x) => x?.toJSON?.() ?? x;
export const ids = (m) => (m.components ?? []).flatMap((f) => json(f).components).map((c) => c.custom_id);
export const tarjeta = (m) => json(m.embeds[0]);
