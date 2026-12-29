import test from 'node:test';
import assert from 'node:assert/strict';
import { Collection } from 'discord.js';
import { crearEscena } from './escena.js';
import { enviarRecordatorios } from '../src/modulos/utilidades/recordatorios.js';
import { enviarProgramados } from '../src/modulos/utilidades/programados.js';
import tts, { alEscribir, limpiar, trozos, vigilar, voces } from '../src/modulos/tts/index.js';
import { TONOS, tonoDe } from '../src/modulos/tts/tono.js';
import { voz } from '../src/nucleo/voz.js';
import { chileAMs, leerRepeticion, siguiente } from '../src/nucleo/util.js';

const texto = (r) => r.at(-1).content ?? r.at(-1);
const hora = (ms) => new Date(ms).toLocaleString('es-CL', { timeZone: 'America/Santiago', hour: 'numeric', minute: '2-digit' });

test('lo que se repite cae siempre a la misma hora de Chile y salta lo que ya pasó', () => {
  // En abril de 2026 Chile atrasa la hora: el diario de las 21:00 sigue a las 21:00.
  const a = chileAMs({ anio: 2026, mes: 3, dia: 30, hora: 21, minuto: 0 });
  const despues = siguiente(a, 1440, a + 10 * 864e5);
  assert.equal(hora(despues), hora(a));
  assert.ok(despues > a + 10 * 864e5 && despues - a < 12 * 864e5);
  assert.equal(siguiente(0, 60, 5.5 * 3_600_000), 6 * 3_600_000);
  assert.equal(siguiente(0, 60, 0), 3_600_000);
  assert.equal(leerRepeticion(''), null);
  assert.equal(leerRepeticion('7d'), 10080);
  assert.ok(Number.isNaN(leerRepeticion('5m')));
  assert.ok(Number.isNaN(leerRepeticion('semanal')));
});

test('/recordar y /programar se repiten hasta que se borran', async () => {
  const e = crearEscena();
  const a = e.miembro('1');
  assert.match(texto(await e.comando(a, 'recordar crear', { cuando: '10m', texto: 'x', repetir: '1m' })), /cada cuánto/);
  assert.match(texto(await e.comando(a, 'recordar crear', { cuando: '10m', texto: 'agua', repetir: '1d' })), /cada 1 día/);
  for (let n = 0; n < 2; n++) {
    e.db.exec('UPDATE recordatorios SET cuando = 1');
    await enviarRecordatorios(e.ctx, e.guild);
  }
  assert.equal(a.user.dms.length, 2);
  assert.ok(e.db.prepare('SELECT cuando FROM recordatorios').get().cuando > Date.now());
  assert.match(JSON.stringify(await e.comando(a, 'recordar lista')), /cada 1 día/);
  await e.comando(a, 'recordar borrar', { numero: 1 });
  e.db.exec('UPDATE recordatorios SET cuando = 1');
  await enviarRecordatorios(e.ctx, e.guild);
  assert.equal(a.user.dms.length, 2);

  const s = e.miembro('2', { suyos: ['staff'] });
  const campos = (repetir) => ({ fields: { getTextInputValue: (k) => ({ cuando: '10m', texto: 'voten', repetir })[k], getSelectedChannels: () => new Collection([['general', e.general]]) } });
  assert.match(texto(await e.modal(s, 'utilidades:programar', {}, campos('a veces'))), /cada cuánto/);
  await e.modal(s, 'utilidades:programar', {}, campos('7d'));
  for (let n = 0; n < 3; n++) {
    e.db.exec('UPDATE programados SET cuando = 1');
    await enviarProgramados(e.ctx, e.guild);
  }
  assert.equal(e.general.enviados.filter((m) => m.content === 'voten' || m.embeds).length, 3);
  // Si falla, sigue programado y lo avisa en la bitácora.
  e.general.send = async () => { throw new Error('Missing Access'); };
  e.db.exec('UPDATE programados SET cuando = 1');
  await enviarProgramados(e.ctx, e.guild);
  assert.match(e.bitacora.at(-1)[1], /de nuevo cada 7 días/);
  assert.equal(e.db.prepare('SELECT count(*) n FROM programados').get().n, 1);
});

test('el TTS lee sin enlaces ni emojis y corta lo largo', () => {
  const m = (cleanContent, extra) => ({ cleanContent, ...extra });
  assert.equal(limpiar(m('**mira** https://x.cl <:kuromi:123> ||final||')), 'mira un enlace kuromi spoiler');
  assert.equal(limpiar(m('', { attachments: { size: 1 } })), 'mandó un archivo');
  assert.equal(limpiar(m('')), '');
  assert.equal(limpiar(m('papiii papii holaaaa jajaja acción leer')), 'papi papi hola jajaja acción leer');
  assert.equal(limpiar(m('wn q onda xq no vienes xD JSJSJS jajajajaja')), 'weón que onda porque no vienes equis de jajaja jajaja');
  assert.equal(limpiar(m('Ja, la casa de Quique tmb')), 'Ja, la casa de Quique también');
  const partes = trozos('palabra '.repeat(60).trim());
  assert.ok(partes.length === 3 && partes.every((p) => p.length <= 200));
  assert.equal(partes.join(' '), 'palabra '.repeat(60).trim());
});

test('el tono del TTS sale de cómo está escrito el mensaje', () => {
  const casos = {
    risa: ['JAJAJAJA', 'no puede ser xD', 'me morí 💀', 'jsjsjs!!!'],
    pena: ['se murió mi perro 😢', 'ya no puedo ir :(', 'perdimos T_T'],
    grito: ['VENGAN TODOS', 'gol!!', 'ya po 😡'],
    null: ['hola, qué tal', 'ya!', 'OK', 'la casa', 'mira https://x.cl/JAJAJA!!', '<:XD:123>', '2026', ''],
  };
  for (const [tono, textos] of Object.entries(casos)) for (const x of textos) assert.equal(String(tonoDe(x)), tono, x);
});

test('/tts entra, lee solo a quienes están en la llamada y sale', async (t) => {
  const e = crearEscena();
  const [a, b] = ['1', '2'].map((x) => e.miembro(x));
  const sala = e.canal('sala', { type: 2 });
  a.voice = { channel: sala, channelId: 'sala' };
  sala.members.set('1', a);
  const dicho = [];
  const tonos = [];
  let salio = 0;
  t.mock.method(voz, 'conectar', async () => ({ sonar: async () => {}, salir: () => { salio++; } }));
  t.mock.method(voces, 'edge', async (x, tono) => { dicho.push(x); tonos.push(tono); return Buffer.alloc(1); });
  t.after(() => tts.cerrar());

  assert.match(texto(await e.comando(b, 'tts entrar')), /entra a un canal de voz/);
  assert.match(texto(await e.comando(a, 'tts entrar')), /Leo lo que escriban/);
  const escribir = (quien, contenido, canal = 'general') => alEscribir(e.ctx, {
    author: quien.user, member: quien, channelId: canal, cleanContent: contenido,
  });
  await escribir(a, 'hola');
  await escribir(a, 'qué tal!!');
  await escribir(b, 'no estoy en la llamada');
  await escribir(a, 'otro canal', 'random');
  await escribir(a, 'desde la sala', 'sala');
  assert.deepEqual(dicho, ['n1 dice: hola', 'qué tal!!', 'desde la sala']);
  assert.deepEqual(tonos, [null, 'grito', null]);

  assert.match(texto(await e.comando(b, 'tts salir')), /Entra a/);
  sala.members.clear();
  vigilar(e.ctx, e.guild);
  vigilar(e.ctx, e.guild);
  assert.equal(salio, 1);
  assert.match(e.general.enviados.at(-1).content, /quedó vacío/);
  assert.match(texto(await e.comando(a, 'tts salir')), /No estoy leyendo/);
});

test('el TTS entra solo al escribir en el chat de la llamada donde estás', async (t) => {
  const e = crearEscena();
  const [a, b] = ['1', '2'].map((x) => e.miembro(x));
  const sala = e.canal('sala', { type: 2 });
  const otra = e.canal('otra', { type: 2 });
  a.voice = { channel: sala, channelId: 'sala' };
  b.voice = { channel: otra, channelId: 'otra' };
  const dicho = [];
  let entradas = 0;
  let ocupada = null;
  t.mock.method(voz, 'conectar', async (c) => { entradas++; ocupada = { canal: c.id }; return { sonar: async () => {}, salir() { ocupada = null; } }; });
  t.mock.method(voz, 'ocupado', () => ocupada);
  t.mock.method(voces, 'edge', async (x) => { dicho.push(x); return Buffer.alloc(1); });
  t.after(() => tts.cerrar());
  const escribir = (quien, canal, contenido) => alEscribir(e.ctx, {
    author: quien.user, member: quien, channel: canal, channelId: canal.id, guild: e.guild, cleanContent: contenido,
  });
  await escribir(a, e.general, 'en el general no');
  await escribir(b, sala, 'no estoy en esta llamada');
  assert.equal(entradas, 0);
  await escribir(a, sala, 'hola');
  await escribir(a, sala, 'sigo');
  await new Promise((r) => setImmediate(r));
  await escribir(b, otra, 'ya está ocupada en otra sala');
  await escribir(b, otra, 'otra vez');
  assert.equal(entradas, 1);
  assert.equal(otra.enviados.length, 1);
  assert.match(otra.enviados[0].content, /otra llamada \(<#sala>\)/);
  assert.deepEqual(dicho, ['n1 dice: hola', 'sigo']);
});

test('si falla Salomé, habla la voz de Google en trozos', async (t) => {
  const avisos = [];
  t.mock.method(voces, 'edge', async () => { throw new Error('403'); });
  t.mock.method(voces, 'google', async (x) => Buffer.from(x));
  const audios = await voces.decir({ texto: 'hola '.repeat(60).trim() }, { warn: (x) => avisos.push(x) });
  assert.equal(audios.length, 2);
  assert.equal(avisos.length, 1);
});

test('Salomé de verdad, si está instalada (TTS_REAL=1)', { skip: !process.env.TTS_REAL }, async () => {
  for (const tono of [null, ...Object.keys(TONOS)]) assert.ok((await voces.edge('-h prueba', tono)).length > 1000, tono);
});
