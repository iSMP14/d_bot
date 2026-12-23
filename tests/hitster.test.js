import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEscena, ids, json, tarjeta } from './escena.js';
import hitster, { vigilar } from '../src/modulos/hitster/index.js';
import { agregar, armarMazo, cabe, lugares } from '../src/modulos/hitster/reglas.js';
import { almacen as ranking } from '../src/modulos/hitster/ranking.js';
import { voz } from '../src/modulos/hitster/voz.js';
import { almacen as monedero } from '../src/modulos/economia/monedero.js';

const texto = (r) => r.at(-1).content ?? tarjeta(r.at(-1)).description;

test('siempre hay un lugar correcto entre los que se ofrecen', () => {
  for (let vuelta = 0; vuelta < 500; vuelta++) {
    const linea = [];
    for (let n = 0; n <= vuelta % 10; n++) agregar(linea, { year: 1995 + Math.floor(Math.random() * 25) });
    assert.deepEqual(linea.map((c) => c.year), linea.map((c) => c.year).toSorted());
    for (let y = 1990; y < 2025; y++) assert.ok(lugares(linea).some((o) => cabe(o, y)), `${y} en ${linea.map((c) => c.year)}`);
  }
  assert.equal(cabe(lugares([{ year: 2000 }])[0], 2001), false);
  assert.deepEqual(lugares([{ year: 2001 }, { year: 2002 }, { year: 2003 }]).map((o) => o.texto), ['2001 o antes', 'Entre 2001 y 2002', 'Entre 2002 y 2003', '2003 o después']);
  assert.deepEqual(lugares([{ year: 2000 }, { year: 2000 }, { year: 2005 }]).map((o) => o.texto), ['2000 o antes', 'Entre 2000 y 2005', '2005 o después']);
});

test('el mazo deja arriba las que no han salido', () => {
  const c = Array.from({ length: 200 }, (_, id) => ({ id }));
  const mazo = armarMazo(c, new Set(c.slice(0, 100).map((x) => x.id)));
  assert.equal(mazo.length, 200);
  assert.ok(mazo.slice(-100).every((x) => x.id >= 100));
  assert.equal(new Set(armarMazo(c, new Set(c.slice(0, 190).map((x) => x.id)))).size, 200);
});

async function mesa(t, { fallan = () => false, vozCae = false } = {}) {
  const e = crearEscena();
  const g = ['1', '2', '3'].map((x) => e.miembro(x));
  const canal = e.canal('sala', { type: 2 });
  for (const q of g) { q.voice = { channel: canal, channelId: 'sala' }; canal.members.set(q.id, q); }
  const audio = { sonadas: 0, salio: 0 };
  let cortar;
  t.mock.method(voz, 'conectar', async (_, o) => {
    if (vozCae) throw new Error('timeout');
    cortar = o.alCortarse;
    return { sonar: () => { audio.sonadas++; }, salir: () => { audio.salio++; } };
  });
  const canciones = Array.from({ length: 80 }, (_, n) => ({ id: n + 1, artist: `Artista${n}`, title: `Tema${n}`, year: 1960 + (n % 60), v: 1 }));
  t.mock.method(globalThis, 'fetch', async (u) => {
    const r = new URL(u).pathname;
    if (fallan(r)) return { ok: false, status: 404 };
    return { ok: true, json: async () => (r === '/api/decks' ? [{ id: 1, name: 'Reggaetón', songs: 80 }, { id: 5, name: 'Rock', songs: 9 }] : canciones), arrayBuffer: async () => new Uint8Array(Buffer.from('OggS....')) };
  });
  t.after(() => hitster.cerrar());
  const tablero = () => e.general.enviados.findLast((x) => ids(x).length || x.embeds);
  const p = (q, accion, extra) => {
    const message = tablero();
    return e.boton(q, ids(message).find((x) => x.split(':')[1] === accion), { message, ...extra });
  };
  return { e, g, canal, audio, p, tablero, canciones, cortar: () => cortar() };
}

/** Lo que haría alguien que sí se sabe el año. */
function acertar(tablero, canciones, turno, bien = true) {
  const menu = json(tablero.components[0]).components[0];
  const anio = canciones.actual;
  const ok = (o) => {
    const n = o.label.match(/\d+/g).map(Number);
    return /antes/.test(o.label) ? anio <= n[0] : /después/.test(o.label) ? anio >= n[0] : anio >= n[0] && anio <= n[1];
  };
  return menu.options.find((o) => ok(o) === bien)?.value;
}

/** Juega hasta que el equipo 1 gana. `antes(n)` corre antes de revelar la canción n. */
async function ganarUno({ p, tablero, canciones }, [a, confirma, b], antes = async () => {}) {
  for (let n = 1; n < 60; n++) {
    await antes(n);
    const pedidos = globalThis.fetch.mock.calls.map((x) => String(x.arguments[0])).filter((u) => u.includes('/clips/'));
    const { year } = canciones[Number(pedidos.at(-2).match(/clips\/(\d+)/)[1]) - 1];
    const uno = tarjeta(tablero()).description.includes('**Equipo 1**');
    await p(uno ? a : b, 'ubicar', { values: [acertar(tablero(), { actual: year }, 0, uno) ?? '0'] });
    await p(uno ? confirma(n) : b, 'confirmar');
    if (!tablero().components.length) return n;
    await p(b, 'siguiente');
  }
  throw new Error('No terminó');
}

test('partida completa: confirma otra persona, no se filtra la respuesta y gana el primero en 10', async (t) => {
  const { e, g, audio, p, tablero, canciones } = await mesa(t);
  const [a, b, c] = g;
  await e.comando(a, 'hitster');
  assert.match(texto(await p(a, 'empezar')), /Falta gente/);
  await p(b, 'equipo2'); await p(c, 'equipo1');
  assert.match(texto(await p(b, 'mazos', { values: ['5'] })), /quien creó/);
  await p(a, 'mazos', { values: ['5'] });
  assert.match(tarjeta(tablero()).description, /Mazos:\*\* Rock$/);
  await p(a, 'empezar');
  assert.equal(audio.sonadas, 1);

  // El año real se saca revelando con una partida espía: el clip pedido identifica la canción.
  const anioDe = () => {
    const pedidos = globalThis.fetch.mock.calls.map((x) => String(x.arguments[0])).filter((u) => u.includes('/clips/'));
    return canciones[Number(pedidos.at(-2).match(/clips\/(\d+)/)[1]) - 1];
  };
  assert.match(texto(await p(b, 'ubicar', { values: ['0'] })), /turno del Equipo 1/);
  await p(a, 'ubicar', { values: ['0'] });
  assert.match(texto(await p(a, 'confirmar')), /otra persona/);
  assert.ok(!ids(tablero()).some((x) => x.startsWith('hitster:siguiente')));

  let vueltas = 0;
  while (json(tablero().components[0] ?? {}).components) {
    const actual = anioDe();
    const uno = tarjeta(tablero()).description.includes('**Equipo 1**');
    assert.ok(!JSON.stringify(tablero().embeds.map(json)).includes(`${actual.title}"`) && !tarjeta(tablero()).description.includes(actual.title));
    const valor = acertar(tablero(), { actual: actual.year }, 0, uno);
    await p(uno ? a : b, 'ubicar', { values: [valor ?? '0'] });
    await p(uno ? c : b, 'confirmar');
    if (!tablero().components.length) break;
    await p(b, 'siguiente');
    assert.ok(++vueltas < 60);
  }
  assert.match(tarjeta(tablero()).description, /Ganó el Equipo 1.*50 monedas/s);
  assert.equal(tarjeta(tablero()).fields[0].value.split('\n').length, 11);
  assert.deepEqual(['1', '2', '3'].map((x) => monedero(e.db).saldo(x)), [50, 0, 50]);
  assert.ok(audio.salio >= 1);

  // A y B proponen siempre; C solo confirma, así que suma la victoria pero no aciertos.
  const f = ranking(e.db).mejores();
  assert.deepEqual(f.map((x) => [x.usuario, x.partidas, x.ganadas]), [['1', 1, 1], ['3', 1, 1], ['2', 1, 0]]);
  assert.equal(f[0].aciertos, 9);
  assert.equal(f[1].intentos, 0);
  assert.ok(f[2].intentos > 0 && f[2].aciertos < f[2].intentos);
  assert.match(texto(await e.comando(b, 'ranking-hitster')), /1\.\*\* <@1> · 1 victoria de 1 partida · \d+% de aciertos/);
});

test('una partida a la vez, solo desde el canal de voz, y se vuelve a mostrar', async (t) => {
  const { e, g, p } = await mesa(t);
  const fuera = e.miembro('9');
  assert.match(texto(await e.comando(fuera, 'hitster')), /entra a un canal de voz/);
  await e.comando(g[0], 'hitster');
  assert.match(texto(await e.comando(g[1], 'hitster')), /Ya hay una partida/);
  assert.match(texto(await p(fuera, 'equipo2')), /Entra a/);
  await e.comando(g[0], 'hitster');
  assert.equal(e.general.enviados.length, 2);
  assert.match(texto(await p(g[1], 'fin')), /La termina/);
  await p(g[0], 'fin');
  await e.comando(g[1], 'hitster');
  assert.equal(e.general.enviados.length, 3);
  assert.match(texto(await e.comando(g[0], 'ranking-hitster')), /Todavía/);
});

test('si falla la voz o Hitster, avisa y se puede reintentar', async (t) => {
  const { e, g, p, tablero } = await mesa(t, { vozCae: true });
  await e.comando(g[0], 'hitster'); await p(g[1], 'equipo2');
  assert.match(texto(await p(g[0], 'empezar')), /No pude entrar/);
  assert.ok(ids(tablero()).some((x) => x.startsWith('hitster:empezar')));
  hitster.cerrar();
  globalThis.fetch.mock.mockImplementation(async () => ({ ok: false, status: 502 }));
  assert.match(texto(await e.comando(g[0], 'hitster')), /No pude cargar/);
  assert.match(texto(await e.comando(g[1], 'hitster')), /No pude cargar/);
});

test('salta los clips que faltan', async (t) => {
  let n = 0;
  const { e, g, p, audio } = await mesa(t, { fallan: (r) => r.startsWith('/clips/') && n++ < 2 });
  await e.comando(g[0], 'hitster'); await p(g[1], 'equipo2'); await p(g[0], 'empezar');
  assert.equal(audio.sonadas, 1);
});

test('dos personas no pueden avanzar a la vez', async (t) => {
  const { e, g, p, audio, tablero } = await mesa(t);
  await e.comando(g[0], 'hitster'); await p(g[1], 'equipo2'); await p(g[0], 'empezar');
  await p(g[0], 'ubicar', { values: ['0'] }); await p(g[0], 'confirmar');
  await Promise.all([p(g[0], 'siguiente'), p(g[1], 'siguiente')]);
  assert.equal(audio.sonadas, 2);
  assert.match(tarjeta(tablero()).description, /Canción 2.*Equipo 2/);
});

test('se va si el canal queda vacío, por inactividad o si lo desconectan', async (t) => {
  const { e, g, canal, p, audio, tablero, cortar } = await mesa(t);
  const partir = async () => { await e.comando(g[0], 'hitster'); await p(g[1], 'equipo2'); await p(g[0], 'empezar'); };
  await partir();
  await vigilar(e.ctx, e.guild); assert.equal(audio.salio, 0);
  const gente = [...canal.members]; canal.members.clear();
  await vigilar(e.ctx, e.guild); assert.equal(audio.salio, 0);
  await vigilar(e.ctx, e.guild); assert.equal(audio.salio, 1);
  assert.match(tarjeta(tablero()).description, /vacío/);
  for (const [k, v] of gente) canal.members.set(k, v);
  await partir();
  await vigilar(e.ctx, e.guild, Date.now() + 21 * 60_000);
  assert.match(tarjeta(tablero()).description, /inactividad/);
  await partir();
  cortar();
  await new Promise((r) => { setImmediate(r); });
  assert.match(tarjeta(tablero()).description, /desconectaron/);
});

test('con la partida andando nadie se cambia de equipo, pero se puede entrar tarde', async (t) => {
  const { e, g, p, tablero } = await mesa(t);
  const [a, b, c] = g;
  const equipos = () => tarjeta(tablero()).fields.map((f) => f.value.split('\n')[0]);
  await e.comando(a, 'hitster');
  await p(b, 'equipo1'); await p(b, 'equipo2'); // antes de empezar sí se puede
  await p(a, 'empezar');
  assert.match(texto(await p(b, 'equipo1')), /Ya jugaste por el Equipo 2/);
  assert.deepEqual(equipos(), ['<@1>', '<@2>']);
  await p(b, 'equipo2'); // sale
  assert.match(texto(await p(b, 'equipo1')), /Ya jugaste/);
  await p(b, 'equipo2'); // y vuelve al suyo
  await p(c, 'equipo2'); // entra tarde
  assert.match(texto(await p(c, 'equipo1')), /Ya jugaste/);
  assert.deepEqual(equipos(), ['<@1>', '<@2> <@3>']);
});

test('la victoria y las monedas cuentan desde 3 canciones jugadas', async (t) => {
  const { e, g, ...m } = await mesa(t);
  const [a, b, c] = g;
  const d = e.miembro('4'); const canal = e.guild.channels.cache.get('sala');
  d.voice = { channel: canal, channelId: 'sala' }; canal.members.set('4', d);
  await e.comando(a, 'hitster'); await m.p(b, 'equipo2'); await m.p(a, 'empezar');
  // El equipo 1 gana en la canción 17: C entra con 3 por revelar y D con 2.
  const total = await ganarUno(m, [a, (n) => (n < 15 ? a : c), b], async (n) => {
    if (n === 15) await m.p(c, 'equipo1');
    if (n === 16) await m.p(d, 'equipo1');
  });
  assert.equal(total, 17);
  assert.deepEqual(['1', '2', '3', '4'].map((x) => monedero(e.db).saldo(x)), [50, 0, 50, 0]);
  assert.deepEqual(ranking(e.db).mejores().map((x) => [x.usuario, x.partidas, x.ganadas]), [['1', 1, 1], ['3', 1, 1], ['2', 1, 0]]);
});
