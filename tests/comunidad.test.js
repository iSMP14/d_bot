import test from 'node:test';
import assert from 'node:assert/strict';
import { Collection, PermissionFlagsBits as P, PermissionsBitField } from 'discord.js';
import { abrirDb } from '../src/nucleo/db.js';
import { crearAjustes } from '../src/nucleo/ajustes.js';
import { rolNoAsignable } from '../src/nucleo/permisos.js';
import bienvenida, { alEntrar, guardarTexto, redactar } from '../src/modulos/comunidad/bienvenida.js';
import { alternarRol, botones, formularioRoles, publicarPanel } from '../src/modulos/comunidad/roles.js';

function escena() {
  const ajustes = crearAjustes(abrirDb());
  const bitacora = [];
  const guild = { id: 'g', name: 'Slay', memberCount: 28, ownerId: 'dueno', roles: { cache: new Map() } };
  const rol = (id, posicion, permisos = [], extra = {}) => {
    const r = {
      id, name: id, position: posicion, guild, managed: false,
      permissions: new PermissionsBitField(permisos), toString: () => `<@&${id}>`, ...extra,
    };
    r.comparePositionTo = (o) => r.position - o.position;
    guild.roles.cache.set(id, r);
    return r;
  };
  rol('lol', 5); rol('jefe', 5, [P.BanMembers]); rol('alto', 90); rol('integrado', 5, [], { managed: true });
  const bot = {
    id: 'bot', permissions: new PermissionsBitField([P.ManageRoles]), roles: { highest: rol('rolbot', 50) },
  };
  guild.members = { me: bot };
  const enviados = [];
  const canal = {
    id: 'c', toString: () => '<#c>', isThread: () => false, permisos: [P.ViewChannel, P.SendMessages, P.EmbedLinks],
    permissionsFor() { return new PermissionsBitField(this.permisos); },
    async send(m) { enviados.push(m); return { url: 'u' }; },
  };
  guild.channels = { fetch: async () => canal };
  const miembro = (id, posicion = 1) => {
    const cambios = [];
    const cache = new Map();
    return {
      id, guild, user: { id, bot: false }, cambios, displayAvatarURL: () => 'https://cdn.discordapp.com/a.png',
      roles: {
        cache, highest: rol(`h${id}`, posicion),
        async add(r) { cambios.push(['+', r.id]); cache.set(r.id, r); },
        async remove(r) { cambios.push(['-', r.id]); cache.delete(r.id); },
      },
    };
  };
  const ctx = { ajustes, bitacora: async (...a) => bitacora.push(a), log: { warn() {} } };
  const inter = (quien, extra) => {
    const r = [];
    return {
      r, guild, guildId: 'g', user: quien.user, member: quien,
      async deferReply() {}, async editReply(m) { r.push(m); }, async showModal(m) { r.push(m.toJSON()); }, ...extra,
    };
  };
  return { ctx, ajustes, bitacora, guild, rol, bot, canal, enviados, miembro, inter };
}

test('solo se reparten roles sin poderes y bajo el del bot', () => {
  const { guild, bot } = escena();
  const r = (id) => rolNoAsignable(guild.roles.cache.get(id), bot);
  assert.equal(r('lol'), null);
  assert.match(r('jefe'), /a mano/);
  assert.match(r('alto'), /más arriba/);
  assert.match(r('integrado'), /integración/);
  bot.permissions = new PermissionsBitField([]);
  assert.match(r('lol'), /Gestionar roles/);
});

test('la bienvenida saluda, avisa y da el rol', async () => {
  const { ctx, ajustes, enviados, miembro } = escena();
  const m = miembro('5');
  await alEntrar(ctx, m);
  assert.equal(enviados.length, 0);
  ajustes.guardarCanal('bienvenida', 'c');
  ajustes.guardarRol('nuevos', 'lol');
  await alEntrar(ctx, m);
  assert.deepEqual(m.cambios, [['+', 'lol']]);
  assert.equal(enviados[0].content, '<@5>');
  assert.deepEqual(enviados[0].allowedMentions.parse, ['users']);
  assert.match(enviados[0].embeds[0].toJSON().description, /Slay.*<@5>.*28/);
  m.user.bot = true;
  await alEntrar(ctx, m);
  assert.equal(enviados.length, 1);
});

test('si el rol de entrada ganó poderes no se entrega, pero igual saluda', async () => {
  const { ctx, ajustes, enviados, miembro, bitacora, canal } = escena();
  ajustes.guardarCanal('bienvenida', 'c');
  ajustes.guardarRol('nuevos', 'jefe');
  const m = miembro('5');
  await alEntrar(ctx, m);
  assert.deepEqual(m.cambios, []);
  assert.match(bitacora[0][1], /a mano/);
  assert.equal(enviados.length, 1);
  canal.permisos = [];
  await alEntrar(ctx, m);
  assert.equal(enviados.length, 1);
  assert.match(bitacora.at(-1)[0], /bienvenida/);
});

test('el texto se personaliza y se restablece', async () => {
  const { ctx, ajustes, miembro, inter } = escena();
  const m = miembro('5');
  const guardar = (texto) => guardarTexto.ejecutar(inter(m, { fields: { getTextInputValue: () => texto } }), ctx);
  await guardar('Hola {persona} {otra}');
  assert.equal(redactar(ajustes.obtener('bienvenida:texto'), m), 'Hola <@5> {otra}');
  await guardar('  ');
  assert.equal(ajustes.obtener('bienvenida:texto'), null);
  m.guild.name = '{numero}';
  assert.equal(redactar('{servidor}', m), '{numero}');

  const texto = inter(m, { options: { getSubcommand: () => 'texto' } });
  await bienvenida.ejecutar(texto, ctx);
  assert.equal(texto.r[0].custom_id, 'comunidad:bienvenida');
  const probar = inter(m, { options: { getSubcommand: () => 'probar' } });
  await bienvenida.ejecutar(probar, ctx);
  assert.match(probar.r[0].content, /Falta elegir el canal/);
});

test('el panel valida los roles y publica botones', async () => {
  const { ctx, guild, canal, enviados, miembro, inter, rol } = escena();
  assert.equal(formularioRoles(null).toJSON().components.length, 4);
  const admin = miembro('admin', 40);
  const publicar = async (ids, quien = admin) => {
    const i = inter(quien, {
      fields: {
        getSelectedRoles: () => new Collection(ids.map((x) => [x, guild.roles.cache.get(x)])),
        getSelectedChannels: () => new Collection([['c', canal]]),
        getTextInputValue: () => 'x',
      },
    });
    await publicarPanel.ejecutar(i, ctx);
    return i.r[0].content;
  };
  assert.match(await publicar(['lol', 'jefe']), /No publiqué[\s\S]*a mano/);
  rol('sobre', 45);
  assert.match(await publicar(['sobre']), /tu rol/);
  assert.equal(enviados.length, 0);
  assert.match(await publicar(['lol']), /Panel publicado/);
  assert.equal(enviados[0].components[0].toJSON().components[0].custom_id, 'comunidad:rol:lol');
  const muchos = Array.from({ length: 20 }, (_, n) => ({ id: String(n), name: 'n'.repeat(100) }));
  assert.deepEqual(botones(muchos).map((f) => f.toJSON().components.length), [5, 5, 5, 5]);
});

test('el botón pone y saca el rol, y se protege si cambió', async () => {
  const { ctx, guild, miembro, inter, bitacora } = escena();
  const m = miembro('5');
  const apretar = async (id) => { const i = inter(m); await alternarRol.ejecutar(i, ctx, [id]); return i.r[0].content; };
  assert.match(await apretar('lol'), /Ahora tienes/);
  assert.match(await apretar('lol'), /Te saqué/);
  guild.roles.cache.get('lol').permissions = new PermissionsBitField([P.Administrator]);
  assert.match(await apretar('lol'), /no está disponible/);
  assert.equal(m.cambios.length, 2);
  assert.equal(bitacora.length, 1);
  assert.match(await apretar('nada'), /ya no existe/);
});
