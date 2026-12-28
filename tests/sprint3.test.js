import test from 'node:test';
import assert from 'node:assert/strict';
import { Collection, PermissionsBitField } from 'discord.js';
import { crearEscena, ids, tarjeta } from './escena.js';
import { leerDuracion, unico } from '../src/nucleo/util.js';
import { leerOpciones } from '../src/modulos/participacion/encuesta.js';
import { almacen as sorteos, revisarSorteos, sortear } from '../src/modulos/participacion/sorteos.js';
import { almacen as cumples, saludarCumples } from '../src/modulos/cumples/index.js';
import { alReaccionar } from '../src/modulos/destacados/index.js';

test('las duraciones se leen y lo raro se rechaza', () => {
  assert.deepEqual(['10m', '2h', '1d', '1h 30m', '5min'].map(leerDuracion), [10, 120, 1440, 90, 5]);
  assert.deepEqual(['', '10', 'h', '-5m', '0m', '1x', '5m abc'].map(leerDuracion), Array(7).fill(null));
});

test('encuesta valida opciones y publica', async () => {
  assert.deepEqual(leerOpciones('a, b | c').opciones, ['a, b', 'c']);
  for (const mala of ['una', 'a,A', `a,${'x'.repeat(56)}`, 'a,b,c,d,e,f,g,h,i,j,k']) assert.ok(leerOpciones(mala).error);
  const e = crearEscena();
  await e.comando(e.miembro('1'), 'encuesta', { pregunta: '¿Qué jugamos?', opciones: 'LoL, Tarkov' });
  assert.equal(e.general.enviados[0].poll.answers.length, 2);
  e.general.permisos = new PermissionsBitField([]);
  const [r] = await e.comando(e.miembro('1'), 'encuesta', { pregunta: 'x', opciones: 'a,b' });
  assert.match(r.content, /No puedes escribir/);
});

test('sorteo completo: entrar, salir, terminar y repetir', async () => {
  const e = crearEscena();
  const [ana, beto, caro, staff] = ['1', '2', '3', '4'].map((id) => e.miembro(id));
  staff.roles.cache.set('staff', {});
  const [no] = await e.comando(ana, 'sorteo crear', { premio: 'RP', duracion: '1h' });
  assert.match(no.content, /No tienes permiso/);
  await e.comando(staff, 'sorteo crear', { premio: 'RP', duracion: '1h' });
  const m = e.general.enviados[0];
  const entrar = (q) => e.boton(q, 'participacion:sorteo:1', { message: m });
  await entrar(ana); await entrar(beto); await entrar(caro); await entrar(caro);
  assert.match(tarjeta(m).description, /Participantes:\*\* 2/);
  await revisarSorteos(e.ctx, e.guild);
  assert.equal(e.general.enviados.length, 1);
  e.db.exec('UPDATE sorteos SET termina = 1');
  assert.match((await entrar(caro))[0].content, /ya terminó/);
  await revisarSorteos(e.ctx, e.guild);
  await revisarSorteos(e.ctx, e.guild);
  assert.equal(e.general.enviados.length, 2);
  assert.match(e.general.enviados[1].content, /Felicitaciones/);
  const [primero] = e.general.enviados[1].allowedMentions.users;
  await e.comando(staff, 'sorteo repetir', { numero: 1 });
  assert.notEqual(e.general.enviados[2].allowedMentions.users[0], primero);
  assert.match((await e.comando(staff, 'sorteo repetir', { numero: 1 }))[0].content, /No quedan/);
});

test('el sorteo salta a quien se fue y no se cierra si Discord falla', async () => {
  const e = crearEscena();
  e.miembro('1');
  assert.deepEqual(await sortear(e.guild, ['1', 'ido'], 2), ['1']);
  const bd = unico(e.db, sorteos);
  const id = bd.crear({ canal: 'general', premio: 'x', ganadores: 1, termina: 1, creador: '1' });
  bd.publicar(id, 'm'); bd.alternar(id, '1');
  const { fetch } = e.guild.members;
  e.guild.members.fetch = async () => { throw new Error('500'); };
  await revisarSorteos(e.ctx, e.guild);
  assert.equal(bd.ver(id).terminado, null);
  e.guild.members.fetch = fetch;
  await revisarSorteos(e.ctx, e.guild);
  assert.ok(bd.ver(id).terminado);
});

test('sugerencias: un voto por persona y responde solo el staff', async () => {
  const e = crearEscena();
  const ana = e.miembro('1');
  const staff = e.miembro('2'); staff.roles.cache.set('staff', {});
  assert.match((await e.comando(ana, 'sugerir', { idea: 'torneo' }))[0].content, /no están disponibles/);
  const c = e.canal('sug');
  e.ajustes.guardarCanal('sugerencias', 'sug');
  await e.comando(ana, 'sugerir', { idea: 'torneo' });
  const message = c.enviados[0];
  const b = (q, accion) => e.boton(q, `participacion:${accion}:1`, { message });
  const etiquetas = () => message.components[0].toJSON().components.map((x) => x.label);
  await b(ana, 'favor'); await b(staff, 'favor'); await b(ana, 'contra');
  assert.deepEqual(etiquetas().slice(0, 2), ['A favor (1)', 'En contra (1)']);
  await b(ana, 'contra');
  assert.equal(etiquetas()[1], 'En contra (0)');
  assert.match((await b(ana, 'aprobar'))[0].content, /staff/);
  await b(staff, 'aprobar');
  assert.match(tarjeta(message).title, /aprobada/);
  assert.match((await b(ana, 'favor'))[0].content, /ya se respondió/);
});

test('confesiones: anónimas en su canal, con autor en registros y una cada 10 minutos', async () => {
  const e = crearEscena();
  const ana = e.miembro('ana');
  assert.match(JSON.stringify(await e.comando(ana, 'confesar')), /staff puede ver/);
  assert.match((await e.modal(ana, 'participacion:confesion', { texto: 'hola' }))[0].content, /no están disponibles/);
  const c = e.canal('conf');
  e.ajustes.guardarCanal('confesiones', 'conf');
  assert.match((await e.modal(ana, 'participacion:confesion', { texto: 'rompí la tele' }))[0].content, /enviada/);
  assert.equal(tarjeta(c.enviados[0]).description, 'rompí la tele');
  assert.doesNotMatch(JSON.stringify([tarjeta(c.enviados[0]), c.enviados[0].content ?? '']), /ana/);
  assert.match(e.bitacora.at(-1)[1], /<@ana>/);
  assert.match((await e.modal(ana, 'participacion:confesion', { texto: 'otra' }))[0].content, /Espera 10 min/);
  assert.equal(c.enviados.length, 1);
});

test('tickets: uno por persona, privado, y lo cierra quien corresponde', async () => {
  const e = crearEscena();
  const ana = e.miembro('1'); const otro = e.miembro('2');
  await e.comando(ana, 'panel-tickets', {}, { admin: true });
  assert.deepEqual(ids(e.general.enviados[0]), ['tickets:abrir']);
  assert.equal((await e.boton(ana, 'tickets:abrir'))[0].custom_id, 'tickets:crear');
  await e.modal(ana, 'tickets:crear', { asunto: 'ayuda **ya**' });
  const hilo = e.guild.channels.cache.find((c) => c.name.startsWith('ticket-1'));
  assert.equal(hilo.type, 12);
  assert.deepEqual(hilo.enviados[0].allowedMentions, { users: ['1'], roles: ['staff'] });
  assert.match((await e.modal(ana, 'tickets:crear', { asunto: 'x' }))[0].content, /Ya tienes/);
  assert.match((await e.boton(otro, 'tickets:cerrar:1', { canal: hilo }))[0].content, /Solo lo cierra/);
  assert.match((await e.boton(ana, 'tickets:cerrar:1'))[0].content, /no corresponde/);
  await e.boton(ana, 'tickets:cerrar:1', { canal: hilo, message: hilo.enviados[0] });
  assert.equal(hilo.archived, true);
  await e.modal(ana, 'tickets:crear', { asunto: 'otra' });
  assert.ok(e.guild.channels.cache.find((c) => c.name.startsWith('ticket-2')));
});

test('si falla la creación del hilo, el ticket no queda pegado', async () => {
  const e = crearEscena();
  const ana = e.miembro('1');
  const { create } = e.general.threads;
  e.general.threads.create = async () => { throw new Error('50001'); };
  await assert.rejects(e.modal(ana, 'tickets:crear', { asunto: 'x' }));
  e.errores.length = 0;
  e.general.threads.create = create;
  assert.match((await e.modal(ana, 'tickets:crear', { asunto: 'x' }))[0].content, /Listo/);
});

test('cumpleaños: valida, saluda una vez y cubre el 29 de febrero', async () => {
  const e = crearEscena();
  const ana = e.miembro('1'); e.miembro('2');
  assert.match((await e.comando(ana, 'cumple guardar', { dia: 31, mes: 4 }))[0].content, /no tiene día 31/);
  await e.comando(ana, 'cumple guardar', { dia: 29, mes: 2 });
  unico(e.db, cumples).guardar('ido', 28, 2);
  e.ajustes.guardarCanal('cumples', 'general');
  const el = (anio, mes, dia, hora = 10) => saludarCumples(e.ctx, e.guild, { anio, mes, dia, hora });
  await el(2027, 2, 28, 8);
  assert.equal(e.general.enviados.length, 0);
  await el(2027, 2, 28); await el(2027, 2, 28);
  assert.equal(e.general.enviados.length, 1);
  assert.match(e.general.enviados[0].content, /<@1>/);
  await el(2028, 2, 28);
  assert.equal(e.general.enviados.length, 1);
  await el(2028, 2, 29);
  assert.equal(e.general.enviados.length, 2);
  assert.match(tarjeta((await e.comando(ana, 'cumple lista'))[0]).description, /29 de febrero/);
});

test('destacados: cuenta sin el autor, no se repite ni filtra canales privados', async () => {
  const e = crearEscena();
  e.canal('dest'); e.ajustes.guardarCanal('destacados', 'dest');
  let reenvios = 0;
  const reaccion = (canal, votantes, id = 'x') => ({
    emoji: { name: '⭐' }, count: votantes.length,
    message: { id, channelId: canal.id, channel: canal, guild: e.guild, author: { id: 'autor' }, async forward() { reenvios++; } },
    users: { fetch: async () => new Collection(votantes.map((u) => [u, { id: u, bot: false }])) },
  });
  await alReaccionar(e.ctx, reaccion(e.general, ['autor', '1', '2']));
  assert.equal(reenvios, 0);
  await alReaccionar(e.ctx, reaccion(e.general, ['1', '2', '3']));
  await alReaccionar(e.ctx, reaccion(e.general, ['1', '2', '3', '4']));
  assert.equal(reenvios, 1);
  await alReaccionar(e.ctx, reaccion(e.canal('priv', { permisos: new PermissionsBitField([]) }), ['1', '2', '3'], 'y'));
  await alReaccionar(e.ctx, reaccion(e.canal('adulto', { nsfw: true }), ['1', '2', '3'], 'z'));
  assert.equal(reenvios, 1);
});
