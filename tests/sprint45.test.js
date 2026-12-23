import test from 'node:test';
import assert from 'node:assert/strict';
import { Collection } from 'discord.js';
import { crearEscena, ids, tarjeta } from './escena.js';
import { cerrarViejos } from '../src/modulos/gaming/armar.js';
import { repartir } from '../src/modulos/gaming/equipos.js';
import { campeon, crearLlaves, pendiente, registrar } from '../src/modulos/gaming/llaves.js';
import { alMoverse, limpiarSalas } from '../src/modulos/voz/index.js';
import { contarEntrada } from '../src/modulos/proteccion/index.js';
import { leerPalabras } from '../src/modulos/proteccion/automod.js';

test('/armar respeta cupos, avisa al completar y vence', async () => {
  const e = crearEscena();
  const [a, b, c] = ['1', '2', '3'].map((x) => e.miembro(x));
  await e.comando(a, 'armar', { juego: 'LoL', cupos: 2 });
  const message = e.general.enviados[0];
  const p = (q, accion) => e.boton(q, `gaming:${accion}:1`, { message });
  assert.match((await p(a, 'unir'))[0].content, /Ya estás/);
  const r = await p(b, 'unir');
  assert.deepEqual(r[1].allowedMentions.users, ['1', '2']);
  assert.match((await p(c, 'unir'))[0].content, /completo/);
  await p(b, 'bajar');
  assert.match(tarjeta(message).description, /2\.\*\* libre/);
  assert.match((await p(c, 'cerrar'))[0].content, /Solo lo cierra/);
  await cerrarViejos(e.ctx, e.guild);
  assert.doesNotMatch(tarjeta(message).title, /cerrado/);
  e.db.exec('UPDATE grupos SET creado = 1');
  await cerrarViejos(e.ctx, e.guild);
  assert.match(tarjeta(message).title, /cerrado/);
  assert.match((await p(c, 'unir'))[0].content, /ya se cerró/);
});

test('/equipos reparte parejo y sin perder a nadie', async () => {
  for (let n = 2; n <= 23; n++) {
    const gente = Array.from({ length: n }, (_, x) => `p${x}`);
    const eq = repartir(gente, 2 + (n % 4 && n > 5 ? n % 4 : 0));
    assert.deepEqual(eq.flat().sort(), [...gente].sort());
    const t = eq.map((x) => x.length);
    assert.ok(Math.max(...t) - Math.min(...t) <= 1);
  }
  const e = crearEscena();
  const a = e.miembro('1');
  assert.match((await e.comando(a, 'equipos'))[0].content, /canal de voz/);
  assert.match((await e.comando(a, 'equipos', { personas: 'a, b', cantidad: 3 }))[0].content, /Hay 2/);
  a.voice.channel = { members: new Collection([['1', a], ['2', e.miembro('2')], ['b', e.miembro('b', { bot: true })]]) };
  assert.equal(tarjeta((await e.comando(a, 'equipos'))[0]).fields.length, 2);
});

test('las llaves terminan en un campeón con cualquier cantidad', () => {
  for (let n = 2; n <= 32; n++) {
    const gente = Array.from({ length: n }, (_, x) => `p${x}`);
    const r = crearLlaves(gente);
    assert.deepEqual(r[0].flatMap((p) => [p.a, p.b]).filter(Boolean).sort(), [...gente].sort());
    let jugados = 0;
    for (let p = pendiente(r); p; p = pendiente(r)) {
      assert.ok(p.a && p.b && p.a !== p.b);
      assert.equal(registrar(r, p.ronda, p.partido, 'intruso'), false);
      assert.ok(registrar(r, p.ronda, p.partido, jugados % 2 ? p.a : p.b));
      assert.equal(registrar(r, p.ronda, p.partido, p.a), false);
      jugados++;
    }
    assert.equal(jugados, n - 1);
    assert.ok(gente.includes(campeon(r)));
  }
});

test('/torneo de punta a punta', async () => {
  const e = crearEscena();
  const g = ['1', '2', '3'].map((x) => e.miembro(x));
  await e.comando(g[0], 'torneo', { nombre: 'Copa' });
  const message = e.general.enviados[0];
  const p = (q, id) => e.boton(q, id, { message });
  assert.match((await p(g[0], 'gaming:empezar:1'))[0].content, /al menos 2/);
  await p(g[1], 'gaming:inscribir:1'); await p(g[2], 'gaming:inscribir:1');
  assert.match((await p(g[1], 'gaming:empezar:1'))[0].content, /organiza/);
  await p(g[0], 'gaming:empezar:1');
  assert.match((await p(g[2], 'gaming:inscribir:1'))[0].content, /ya no está/);
  const [primero] = ids(message);
  assert.match((await p(g[1], primero))[0].content, /organiza/);
  await p(g[0], primero);
  assert.match((await p(g[0], primero))[0].content, /ya tiene/);
  await p(g[0], ids(message)[1]);
  assert.match(tarjeta(message).description, /Campeón/);
  assert.equal(message.components.length, 0);
});

test('salas de voz: se crean, se borran vacías y las maneja su dueño', async () => {
  const e = crearEscena();
  const a = e.miembro('1'); const b = e.miembro('2');
  e.canal('crear', { type: 2, parentId: 'cat' });
  e.ajustes.guardarCanal('crearvoz', 'crear');
  const estado = (m, id) => ({ member: m, guild: e.guild, channelId: id, channel: e.guild.channels.cache.get(id) });
  await alMoverse(e.ctx, estado(a, null), estado(a, 'crear'));
  const sala = a.voice.channel;
  assert.equal(sala.parent, 'cat');
  sala.members.set('1', a);
  sala.setUserLimit = async (n) => { sala.userLimit = n; };
  sala.setName = async (n) => { sala.name = n; };
  b.voice.channel = sala; sala.members.set('2', b);
  assert.match((await e.comando(b, 'sala limite', { personas: 1 }))[0].content, /no es tuya/);
  assert.match((await e.comando(b, 'sala reclamar'))[0].content, /sigue en la sala/);
  await e.comando(a, 'sala cerrar');
  assert.equal(sala.userLimit, 2);
  await limpiarSalas(e.ctx, e.guild);
  assert.ok(e.guild.channels.cache.has(sala.id));
  sala.members.delete('1');
  assert.match((await e.comando(b, 'sala reclamar'))[0].content, /es tuya/);
  sala.members.clear();
  await alMoverse(e.ctx, estado(b, sala.id), estado(b, null));
  assert.ok(!e.guild.channels.cache.has(sala.id));
  // Un canal normal nunca se borra.
  await alMoverse(e.ctx, estado(b, 'general'), estado(b, null));
  assert.ok(e.guild.channels.cache.has('general'));
});

test('/config canal distingue voz y texto', async () => {
  const e = crearEscena();
  const a = e.miembro('1');
  const conf = (funcion, canal) => e.comando(a, 'config canal', { funcion, canal }, { admin: true }).then((r) => r[0].content);
  assert.match(await conf('crearvoz', e.general), /canal de voz/);
  assert.match(await conf('registros', e.canal('v', { type: 2 })), /canal de texto/);
  assert.match(await conf('crearvoz', e.guild.channels.cache.get('v')), /ahora es/);
});

test('automod crea, edita y quita solo sus reglas', async () => {
  const e = crearEscena();
  const a = e.miembro('1');
  const reglas = new Collection([['x', { name: 'Hecha a mano', triggerType: 3, enabled: true }]]);
  e.guild.autoModerationRules = {
    fetch: async () => reglas,
    create: async (d) => { reglas.set(d.name, { ...d, edit: async (n) => Object.assign(reglas.get(d.name), n), delete: async () => reglas.delete(d.name) }); },
  };
  const am = (t, o) => e.comando(a, t, o, { admin: true }).then((r) => r[0].content);
  assert.match(await am('automod filtro', { tipo: 'invitaciones', activo: true }), /Activé/);
  assert.match(await am('automod filtro', { tipo: 'spam', activo: true }), /Ya existe/);
  await am('automod palabras', { lista: 'uno, DOS, uno' });
  assert.deepEqual(reglas.get('Kuromi: Palabras prohibidas').triggerMetadata.keywordFilter, ['uno', 'dos']);
  await am('automod palabras', { lista: 'tres' });
  assert.deepEqual(reglas.get('Kuromi: Palabras prohibidas').triggerMetadata.keywordFilter, ['tres']);
  assert.match(await am('automod palabras', {}), /Quité/);
  assert.match(await am('automod filtro', { tipo: 'links', activo: false }), /No estaba/);
  assert.deepEqual([...reglas.keys()], ['x', 'Kuromi: Invitaciones a otros servidores']);
  assert.deepEqual(leerPalabras(` , a,${'x'.repeat(61)}`), ['a']);
});

test('el aviso de raid sale una vez por oleada', () => {
  const t = 1e12;
  const r = Array.from({ length: 20 }, (_, n) => contarEntrada(t + n * 100));
  assert.equal(r.filter(Boolean).length, 1);
  assert.equal(contarEntrada(t + 200_000), false);
});
