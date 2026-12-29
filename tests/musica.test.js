import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as respiro } from 'node:timers/promises';
import { crearEscena, ids, json, tarjeta } from './escena.js';
import { ffmpeg, filtros } from '../src/modulos/musica/audio.js';
import musica, { leerTiempo, vigilar } from '../src/modulos/musica/index.js';
import { leerPedido, youtube } from '../src/modulos/musica/youtube.js';
import { voz } from '../src/nucleo/voz.js';

test('leerPedido distingue búsquedas, links de YouTube y otros links', () => {
  const id = 'jNQXAC9IVRw';
  for (const u of [`https://www.youtube.com/watch?v=${id}&list=x`, `https://youtu.be/${id}?si=a`, `https://music.youtube.com/watch?v=${id}`, `https://youtube.com/shorts/${id}`]) {
    assert.deepEqual(leerPedido(u), { id }, u);
  }
  assert.deepEqual(leerPedido('https://youtube.com/playlist?list=PLFgquLnL59alCl_2TQv'), { lista: 'PLFgquLnL59alCl_2TQv' });
  assert.deepEqual(leerPedido('https://soundcloud.com/forss/flickermood?si=a'), { url: 'https://soundcloud.com/forss/flickermood' });
  assert.deepEqual(leerPedido('https://open.spotify.com/intl-es/track/0DiWol3AO6WpXZgp0goxAV?si=a'), { spotify: '0DiWol3AO6WpXZgp0goxAV' });
  assert.deepEqual(leerPedido(' --exec algo '), { texto: '--exec algo' });
  for (const u of ['https://malo.com/watch?v=jNQXAC9IVRw', 'http://127.0.0.1/', 'https://youtube.com.malo.com/watch?v=jNQXAC9IVRw', 'https://youtu.be/../x', 'https://soundcloud.com/forss/sets/x', 'https://open.spotify.com/playlist/0DiWol3AO6WpXZgp0goxAV', 'https://', ' ']) {
    assert.equal(leerPedido(u), null, u);
  }
});

function mesa(t) {
  const e = crearEscena();
  const [a, b] = ['1', '2'].map((x) => e.miembro(x));
  const canal = e.canal('sala', { type: 2 });
  a.voice = { channel: canal, channelId: 'sala' };
  canal.members.set('1', a);
  const audio = { sonaron: [], opciones: [], salio: 0, fin: null, ms: 60_000, pausas: 0 };
  t.mock.method(ffmpeg, 'convertir', (datos, opciones) => { audio.opciones.push(opciones); return datos; });
  t.mock.method(voz, 'conectar', async () => ({
    sonar: (datos) => new Promise((listo) => { audio.sonaron.push(String(datos)); audio.fin = listo; }),
    pausar: () => { audio.pausas++; return true; }, seguir: () => { audio.pausas--; }, transcurrido: () => audio.ms,
    parar: () => audio.fin(), salir: () => { audio.salio++; audio.fin?.(); },
  }));
  const bajadas = [];
  const cancion = (x) => ({ url: x, id: x, titulo: x, autor: 'alguien', segundos: { vivo: null, larga: 3600 }[x] === undefined ? 200 : { vivo: null, larga: 3600 }[x] });
  t.mock.method(youtube, 'buscar', async ({ texto, urls, lista }) => (texto === 'nada' ? [] : (urls ?? (lista ? ['l1', 'l2', 'l3'] : [texto])).map(cancion)));
  t.mock.method(youtube, 'parecidas', async () => ['uno', 'otra'].map(cancion));
  t.mock.method(youtube, 'bajar', async (url) => { bajadas.push(url); if (url === 'rota') throw new Error('403'); return Buffer.from(url); });
  t.after(() => musica.cerrar());
  const poner = async (q, cancion) => { const r = await e.comando(q, 'play', { cancion }); await respiro(); return r.at(-1).content; };
  const m = async (q, sub, opciones, extra) => { const r = await e.comando(q, sub, opciones, extra); await respiro(); return r.at(-1).content; };
  const cola = async () => [...(await m(a, 'queue')).matchAll(/^\d+\. \*\*(.+?)\*\*/gm)].map((x) => x[1]);
  return { e, a, b, canal, audio, bajadas, poner, m, cola };
}

test('/play toca en orden, adelanta solo la siguiente y salta las que fallan', async (t) => {
  const { e, a, b, audio, bajadas, poner } = mesa(t);
  assert.match(await poner(b, 'uno'), /canal de voz/);
  assert.match(await poner(a, 'https://malo.com'), /link de YouTube/);
  assert.match(await poner(a, 'nada'), /No encontré/);
  assert.match(await poner(a, 'vivo'), /en vivo/);
  assert.match(await poner(a, 'larga'), /1:00:00/);
  assert.equal(voz.conectar.mock.callCount(), 0);

  await poner(a, 'uno');
  assert.match(await poner(a, 'rota'), /puesto 1/);
  await poner(a, 'tres');
  assert.deepEqual(audio.sonaron, ['uno']);
  assert.deepEqual(bajadas, ['uno', 'rota']);
  assert.match((await e.comando(a, 'queue'))[0].content, /Suena \*\*uno.*\n1\. \*\*rota.*\n2\. \*\*tres/);

  assert.match((await e.comando(b, 'skip'))[0].content, /Entra a/);
  await e.comando(a, 'skip');
  await respiro();
  assert.deepEqual(audio.sonaron, ['uno', 'tres']);
  assert.ok(e.general.enviados.some((m) => m.embeds && /No pude poner \*\*rota/.test(tarjeta(m).description)));

  await e.comando(a, 'disconnect');
  assert.equal(audio.salio, 1);
  assert.match((await e.comando(a, 'queue'))[0].content, /No hay música/);
});

test('la música sale sola si el canal queda vacío o se acaba la cola', async (t) => {
  const { e, a, canal, audio, poner } = mesa(t);
  await poner(a, 'uno');
  canal.members.clear();
  vigilar(e.ctx, e.guild);
  assert.equal(audio.salio, 0);
  vigilar(e.ctx, e.guild);
  assert.equal(audio.salio, 1);
  await respiro();

  canal.members.set('1', a);
  await poner(a, 'dos');
  audio.fin();
  await respiro();
  vigilar(e.ctx, e.guild);
  assert.equal(audio.salio, 1);
  const ahora = Date.now();
  t.mock.method(Date, 'now', () => ahora + 4 * 60_000);
  vigilar(e.ctx, e.guild);
  assert.equal(audio.salio, 2);
});

test('leerTiempo y los filtros de ffmpeg', () => {
  for (const [t, s] of [['1:30', 90], ['1:02:03', 3723], ['2m45s', 165], ['3 minutos 10 segundos', 190], ['45', 45], ['1:75', null], ['algo', null]]) {
    assert.equal(leerTiempo(t), s, t);
  }
  assert.equal(filtros({}), 'aresample=48000');
  assert.match(filtros({ desde: 30, volumen: 50, tono: 125, velocidad: 125 }), /^atrim=start=30,.*asetrate=60000,aresample=48000,volume=0.5$/);
  assert.match(filtros({ velocidad: 150 }), /atempo=1.5/);
});

test('controles: pausa, tiempo, volumen, efectos, repetir y orden de la cola', async (t) => {
  const { a, audio, poner, m, cola } = mesa(t);
  await poner(a, 'uno');
  assert.match(await m(a, 'forward', { tiempo: '30s' }), /1:30/);
  assert.equal(audio.opciones.at(-1).desde, 90);
  assert.match(await m(a, 'seek', { tiempo: '9:00' }), /dura 3:20/);

  await m(a, 'pause');
  const veces = audio.sonaron.length;
  await m(a, 'volume', { nivel: 50 });
  assert.equal(audio.sonaron.length, veces, 'en pausa no vuelve a sonar');
  await m(a, 'resume');
  assert.match(await m(a, 'resume'), /no está en pausa/);
  assert.deepEqual([audio.sonaron.length, audio.opciones.at(-1).volumen, audio.opciones.at(-1).desde], [veces + 1, 50, 150]);
  await m(a, 'effects', { efecto: 'nightcore', graves: 5 });
  assert.deepEqual({ ...audio.opciones.at(-1), desde: 0 }, { graves: 5, tono: 125, velocidad: 125, desde: 0, volumen: 50 });

  await m(a, 'play', { cancion: 'https://youtube.com/playlist?list=PLFgquLnL59alCl_2TQv' });
  await m(a, 'playtop', { cancion: 'dos' });
  await poner(a, 'l1');
  assert.deepEqual(await cola(), ['dos', 'l1', 'l2', 'l3', 'l1']);
  assert.match(await m(a, 'removedupes'), /1 canción /);
  await m(a, 'move', { puesto: 4 });
  await m(a, 'remove', { puesto: 3 });
  assert.deepEqual(await cola(), ['l3', 'dos', 'l2']);
  assert.match(await m(a, 'remove', { puesto: 9 }), /puesto/);

  await m(a, 'queueloop');
  await m(a, 'skipto', { puesto: 2 });
  assert.equal(audio.sonaron.at(-1), 'dos');
  assert.deepEqual(await cola(), ['l2', 'l3', 'uno']);
  await m(a, 'loop');
  audio.fin();
  await respiro();
  assert.equal(audio.sonaron.at(-1), 'dos');
  await m(a, 'playskip', { cancion: 'ya' });
  assert.equal(audio.sonaron.at(-1), 'ya');
  // Un audio malo no se repite para siempre.
  audio.ms = 0;
  audio.fin();
  await respiro();
  assert.equal(audio.sonaron.at(-1), 'l2');
});

test('saltar se vota, y con rol DJ el resto queda para quien lo tenga', async (t) => {
  const { e, a, b, canal, audio, poner, m } = mesa(t);
  const c = e.miembro('3');
  await poner(a, 'uno');
  await poner(a, 'dos');
  for (const x of [b, c]) { x.voice = { channel: canal }; canal.members.set(x.id, x); }
  assert.match(await m(b, 'skip'), /1 de 2/);
  assert.match(await m(b, 'skip'), /1 de 2/);
  assert.match(await m(c, 'skip'), /Salté/);
  assert.equal(audio.sonaron.at(-1), 'dos');

  e.ajustes.guardarRol('dj', 'dj');
  assert.match(await m(b, 'forceskip'), /rol DJ/);
  assert.match(await m(b, 'playskip', { cancion: 'x' }), /rol DJ/);
  b.roles.cache.set('dj', { id: 'dj' });
  assert.match(await m(b, 'forceskip'), /Salté/);
});

test('panel, búsqueda, favoritas, historial y automático', async (t) => {
  const { e, a, audio, poner, m } = mesa(t);
  await poner(a, 'uno');
  const paneles = () => e.general.enviados.filter((x) => ids(x).includes('musica:pausa'));
  assert.equal(paneles().length, 1);
  assert.match(tarjeta(paneles()[0]).description, /1:00 \/ 3:20/);
  const [r] = await e.boton(a, 'musica:pausa');
  assert.match(json(r.embeds[0]).description, /⏸️/);
  await m(a, 'play');
  assert.equal(audio.pausas, 0, '/play sin canción sigue la que estaba en pausa');
  assert.match(tarjeta((await e.comando(a, 'nowplaying'))[0]).description, /▶️/);

  assert.match((await e.boton(a, 'musica:gusta'))[0].content, /quedó en tus favoritas/);
  assert.match(await m(a, 'liked'), /1\. \*\*uno/);
  assert.match(await m(a, 'history', { servidor: true }), /1\. \*\*uno/);

  const [res] = await e.comando(a, 'search', { cancion: 'algo' });
  assert.ok(ids(res).includes('musica:elegir'));
  await e.usar(a, 'componente', { customId: 'musica:elegir', values: ['https://youtu.be/jNQXAC9IVRw', 'https://malo.com/x'] });
  await respiro();
  assert.match(await m(a, 'queue'), /1\. .*jNQXAC9IVRw/);

  await m(a, 'clear');
  await m(a, 'autoplay');
  audio.fin();
  await respiro();
  await respiro();
  assert.equal(audio.sonaron.at(-1), 'otra', 'no repite la que ya sonó');
  assert.equal(paneles().length, 1);
});
