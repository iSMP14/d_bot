import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { Collection } from 'discord.js';
import { crearEscena, ids, tarjeta } from './escena.js';
import { alEscribir, almacen as niveles, nivelDe, sumarVoz, xpPara } from '../src/modulos/niveles/index.js';
import { almacen as monedero } from '../src/modulos/economia/monedero.js';
import { enviarRecordatorios } from '../src/modulos/utilidades/recordatorios.js';
import { enviarProgramados } from '../src/modulos/utilidades/programados.js';
import { cielo } from '../src/modulos/utilidades/consultas.js';
import { consultar, leerServidores } from '../src/modulos/utilidades/minecraft.js';
import { chileAMs, leerMomento } from '../src/nucleo/util.js';

const texto = (r) => r[0].content ?? tarjeta(r[0]).description;

test('la curva de niveles es exacta en los bordes', () => {
  assert.equal(nivelDe(0), 0);
  for (let n = 1; n < 300; n++) {
    assert.equal(nivelDe(xpPara(n)), n);
    assert.equal(nivelDe(xpPara(n) - 1), n - 1);
  }
});

test('XP por chat con espera, rol por nivel y aviso', async () => {
  const e = crearEscena();
  const a = e.miembro('1');
  e.rol('activo', 5); e.canal('subidas'); e.ajustes.guardarCanal('niveles', 'subidas');
  await e.comando(a, 'rol-nivel', { nivel: 1, rol: e.guild.roles.cache.get('activo') }, { admin: true });
  const m = { author: a.user, member: a, guild: e.guild };
  await alEscribir(e.ctx, m);
  const xp = niveles(e.db).xp('1');
  assert.ok(xp >= 15 && xp <= 25);
  await alEscribir(e.ctx, m);
  assert.equal(niveles(e.db).xp('1'), xp);
  await alEscribir(e.ctx, { ...m, author: { id: 'b', bot: true } });
  assert.equal(niveles(e.db).xp('b'), 0);
  e.db.exec('UPDATE niveles SET xp = 95, ultimo = 0');
  await alEscribir(e.ctx, m);
  assert.ok(a.roles.cache.has('activo'));
  assert.match(e.guild.channels.cache.get('subidas').enviados[0].content, /nivel 1/);
  assert.match(texto(await e.comando(a, 'nivel')), /Nivel 1/);
  assert.match(texto(await e.comando(a, 'ranking')), /<@1>/);
});

test('XP por voz solo acompañado', async () => {
  const e = crearEscena();
  const v = (id, channelId, x = {}) => [id, { channelId, deaf: false, member: e.miembro(id, x.bot ? { bot: true } : {}), ...x }];
  e.guild.voiceStates.cache = new Collection([v('1', 'a'), v('2', 'a'), v('3', 'solo'), v('4', 'conbot'), v('5', 'conbot', { bot: true }), v('6', 'a', { deaf: true })]);
  await sumarVoz(e.ctx, e.guild);
  assert.deepEqual(['1', '2', '3', '4', '5', '6'].map((x) => niveles(e.db).xp(x)), [10, 10, 0, 0, 0, 0]);
});

test('diario: una vez por día, racha y cambio de año', () => {
  const m = monedero(crearEscena().db);
  assert.deepEqual(m.diario('1', { anio: 2026, mes: 12, dia: 31 }), { premio: 100, racha: 1 });
  assert.equal(m.diario('1', { anio: 2026, mes: 12, dia: 31 }), null);
  assert.deepEqual(m.diario('1', { anio: 2027, mes: 1, dia: 1 }), { premio: 110, racha: 2 });
  assert.deepEqual(m.diario('1', { anio: 2027, mes: 1, dia: 3 }), { premio: 100, racha: 1 });
  assert.equal(m.saldo('1'), 310);
});

test('las monedas no se crean ni se pierden', async () => {
  const e = crearEscena();
  const m = monedero(e.db);
  const [a, b, c] = ['1', '2', '3'].map((x) => e.miembro(x));
  m.sumar('1', 100); m.sumar('2', 100);
  assert.match(texto(await e.comando(a, 'pagar', { persona: b, monto: 101 })), /No te alcanza/);
  assert.match(texto(await e.comando(a, 'pagar', { persona: a, monto: 1 })), /otra persona/);
  await e.comando(a, 'pagar', { persona: b, monto: 50 });
  assert.deepEqual([m.saldo('1'), m.saldo('2')], [50, 150]);
  assert.match(texto(await e.comando(a, 'apostar', { monto: 51, lado: 'cara' })), /No te alcanza/);
  await e.comando(a, 'apostar', { monto: 50, lado: 'cara' });
  assert.ok([0, 100].includes(m.saldo('1')));
  e.db.exec('UPDATE monederos SET saldo = 100');

  await e.comando(a, 'duelo', { persona: b, monto: 40 });
  const message = Object.assign(e.general.enviados.at(-1), { createdTimestamp: Date.now() });
  const [si, no] = ids(message);
  assert.match(texto(await e.boton(c, si, { message })), /no es contigo/);
  assert.match(texto(await e.boton(a, si, { message })), /no es contigo/);
  await e.boton(b, si, { message });
  assert.equal(m.saldo('1') + m.saldo('2'), 200);
  assert.equal(Math.abs(m.saldo('1') - m.saldo('2')), 80);
  assert.match(texto(await e.boton(b, si, { message })), /ya se resolvió/);
  assert.match(texto(await e.boton(a, no, { message })), /ya se resolvió/);
  assert.throws(() => e.db.exec("UPDATE monederos SET saldo = -1 WHERE usuario = '1'"));
});

test('tienda: cobra una vez y devuelve si Discord falla', async () => {
  const e = crearEscena();
  const m = monedero(e.db);
  const a = e.miembro('1');
  const vip = e.rol('vip', 5);
  assert.notEqual(texto(await e.comando(a, 'tienda-admin agregar', { rol: e.rol('jefe', 99), precio: 1 }, { admin: true })), '<@&jefe> está a la venta.');
  await e.comando(a, 'tienda-admin agregar', { rol: vip, precio: 80 }, { admin: true });
  m.sumar('1', 100);
  const { add } = a.roles;
  a.roles.add = async () => { throw new Error('50013'); };
  await e.comando(a, 'tienda comprar', { numero: 1 }).catch(() => {});
  assert.equal(m.saldo('1'), 100);
  e.errores.length = 0;
  a.roles.add = add;
  assert.match(texto(await e.comando(a, 'tienda comprar', { numero: 1 })), /Te quedan 20/);
  assert.match(texto(await e.comando(a, 'tienda comprar', { numero: 1 })), /Ya tienes/);
  assert.equal(m.saldo('1'), 20);
});

test('horas de Chile, con cambio de horario', () => {
  const t = (d) => new Date(d).toISOString();
  assert.equal(t(chileAMs({ anio: 2026, mes: 12, dia: 25, hora: 21, minuto: 5 })), '2026-12-26T00:05:00.000Z');
  assert.equal(t(chileAMs({ anio: 2026, mes: 7, dia: 1, hora: 21, minuto: 0 })), '2026-07-02T01:00:00.000Z');
  const ahora = Date.parse('2026-12-31T22:00:00Z'); // 19:00 en Chile
  assert.equal(leerMomento('2h', ahora), ahora + 7_200_000);
  assert.equal(t(leerMomento('21:00', ahora)), '2027-01-01T00:00:00.000Z');
  assert.equal(t(leerMomento('18:00', ahora)), '2027-01-01T21:00:00.000Z');
  assert.equal(t(leerMomento('01/01 10:00', ahora)), '2027-01-01T13:00:00.000Z');
  for (const malo of ['', '25:00', '31/02 10:00', '10:60', 'mañana', '0/1 10:00', '1/13 10:00']) assert.equal(leerMomento(malo, ahora), null, malo);
});

test('/recordar llega por privado y no filtra el texto en el canal', async () => {
  const e = crearEscena();
  const a = e.miembro('1');
  const b = e.miembro('2');
  assert.match(texto(await e.comando(a, 'recordar crear', { cuando: 'ayer', texto: 'x' })), /No entendí/);
  await e.comando(a, 'recordar crear', { cuando: '10m', texto: 'secreto' });
  assert.match(texto(await e.comando(b, 'recordar borrar', { numero: 1 })), /No tienes/);
  await enviarRecordatorios(e.ctx, e.guild);
  assert.equal(a.user.dms.length, 0);
  e.db.exec('UPDATE recordatorios SET cuando = 1');
  await enviarRecordatorios(e.ctx, e.guild); await enviarRecordatorios(e.ctx, e.guild);
  assert.equal(a.user.dms.length, 1);
  await e.comando(a, 'recordar crear', { cuando: '10m', texto: 'secreto' });
  a.user.send = async () => { throw new Error('50007'); };
  e.db.exec('UPDATE recordatorios SET cuando = 1');
  await enviarRecordatorios(e.ctx, e.guild);
  assert.match(e.general.enviados.at(-1).content, /<@1>/);
  assert.doesNotMatch(e.general.enviados.at(-1).content, /secreto/);
});

test('/programar envía una vez y /editar solo toca mensajes propios', async () => {
  const e = crearEscena();
  const s = e.miembro('1', { suyos: ['staff'] });
  const campos = (cuando) => ({ fields: { getTextInputValue: (k) => ({ cuando, texto: 'hola @everyone' })[k], getSelectedChannels: () => new Collection([['general', e.general]]) } });
  assert.match(texto(await e.modal(s, 'utilidades:programar', {}, campos('nunca'))), /No entendí/);
  await e.modal(s, 'utilidades:programar', {}, campos('10m'));
  await enviarProgramados(e.ctx, e.guild);
  assert.equal(e.general.enviados.length, 0);
  e.db.exec('UPDATE programados SET cuando = 1');
  await enviarProgramados(e.ctx, e.guild); await enviarProgramados(e.ctx, e.guild);
  assert.equal(e.general.enviados.length, 1);
  const m = Object.assign(e.general.enviados[0], { author: e.bot.user, id: '777', embeds: [], components: [] });
  assert.ok(!m.allowedMentions?.parse?.includes('everyone'));
  e.guild.channels.cache.set('123', e.general);
  const enlace = `https://discord.com/channels/${e.guild.id}/123/777`;
  assert.ok((await e.comando(s, 'editar', { enlace }))[0].custom_id);
  assert.match(texto(await e.comando(s, 'editar', { enlace: enlace.replace(e.guild.id, '9') })), /no es de un mensaje/);
  await e.modal(s, 'utilidades:editar:123:777', { texto: 'chao' });
  assert.equal(m.content, 'chao');
  m.author = s.user;
  assert.match(texto(await e.comando(s, 'editar', { enlace })), /Solo puedo editar/);
});

test('Minecraft: lee la respuesta aunque llegue en pedazos y no se queda pegado', async () => {
  const v = (n) => { const b = []; do { b.push((n & 127) | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return Buffer.from(b); };
  const cuerpo = Buffer.from(JSON.stringify({ version: { name: '1.21.1' }, players: { online: 1, max: 20, sample: [{ name: 'Juaco' }] }, favicon: 'x'.repeat(5000) }));
  const interno = Buffer.concat([v(0), v(cuerpo.length), cuerpo]);
  const todo = Buffer.concat([v(interno.length), interno]);
  let modo = 'bien';
  const s = createServer((c) => {
    c.on('error', () => {});
    c.once('data', async () => {
      if (modo === 'mudo') return;
      if (modo === 'basura') { c.write(Buffer.alloc(20, 255)); return; }
      c.write(todo.subarray(0, 1)); await new Promise((r) => { setTimeout(r, 20); });
      c.write(todo.subarray(1, 3000)); await new Promise((r) => { setTimeout(r, 20); });
      c.write(todo.subarray(3000));
    });
  });
  await new Promise((r) => { s.listen(0, '127.0.0.1', r); });
  const { port } = s.address();
  assert.equal((await consultar('127.0.0.1', port)).players.sample[0].name, 'Juaco');

  assert.deepEqual(leerServidores(' Create = a.cl:1 , b.cl ,, =c.cl'), [
    { nombre: 'Create', lugar: 'a.cl:1' }, { nombre: 'b.cl', lugar: 'b.cl' }, { nombre: 'c.cl', lugar: 'c.cl' }]);
  assert.deepEqual(leerServidores(''), []);
  const e = crearEscena();
  const libre = createServer(); await new Promise((r) => { libre.listen(0, '127.0.0.1', r); });
  const { port: cerrado } = libre.address(); await new Promise((r) => { libre.close(r); });
  process.env.MINECRAFT_HOST = `Vivo=127.0.0.1:${port}, Muerto=127.0.0.1:${cerrado}`;
  const [vivo, muerto] = tarjeta((await e.comando(e.miembro('1'), 'minecraft'))[0]).fields;
  assert.match(vivo.name + vivo.value, /🟢 Vivo.*1 de 20.*Juaco/s);
  assert.match(muerto.name + muerto.value, /🔴 Muerto.*no responde/s);
  delete process.env.MINECRAFT_HOST;
  modo = 'mudo'; await assert.rejects(consultar('127.0.0.1', port, 100), /Sin respuesta/);
  modo = 'basura'; await assert.rejects(consultar('127.0.0.1', port, 500));
  s.close();
  await assert.rejects(consultar('127.0.0.1', port, 500));
});

test('/indicadores y /clima, con el servicio arriba y caído', async (t) => {
  const e = crearEscena();
  const a = e.miembro('1');
  const ok = (x) => ({ ok: true, json: async () => x });
  const f = t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 503 }));
  assert.match(texto(await e.comando(a, 'indicadores')), /no está respondiendo/);
  f.mock.mockImplementation(async () => ok({ uf: { valor: 39000.5 }, dolar: { valor: 900 } }));
  assert.equal(tarjeta((await e.comando(a, 'indicadores'))[0]).fields.length, 2);
  f.mock.mockImplementation(async (u) => ok(u.includes('geocoding') ? {} : null));
  assert.match(texto(await e.comando(a, 'clima', { ciudad: 'zzz' })), /No encontré/);
  f.mock.mockImplementation(async (u) => ok(u.includes('geocoding') ? { results: [{ name: 'Santiago', country: 'Chile', latitude: -33, longitude: -70 }] } : {
    current: { temperature_2m: 20.4, apparent_temperature: 19, weather_code: 61, wind_speed_10m: 5 },
    daily: { temperature_2m_min: [10], temperature_2m_max: [30], precipitation_probability_max: [null] },
  }));
  assert.match(texto(await e.comando(a, 'clima')), /20 °C.*lluvia/);
  assert.deepEqual([0, 1, 3, 45, 95].map(cielo), ['Despejado', 'Algo nublado', 'Nublado', 'Neblina', 'Tormenta eléctrica']);
});
