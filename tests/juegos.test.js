import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEscena, ids, json, tarjeta } from './escena.js';
import PREGUNTAS from '../src/modulos/juegos/preguntas.js';
import PALABRAS from '../src/modulos/juegos/palabras.js';
import { estado, partidasAhorcado, simple } from '../src/modulos/juegos/ahorcado.js';
import { resultado } from '../src/modulos/juegos/gato.js';
import { masVotado, partidasImpostor } from '../src/modulos/juegos/impostor.js';
import { partidasTrivia } from '../src/modulos/juegos/trivia.js';
import { partidas } from '../src/modulos/nsfw/index.js';
import MAZO, { NIVELES, TIPOS } from '../src/modulos/nsfw/mazo.js';

const id = (m, accion) => ids(m).find((x) => x.split(':')[1] === accion);
const texto = (r) => r[0].content ?? tarjeta(r[0]).description;

test('los datos de los juegos son válidos', () => {
  for (const [p, ...o] of PREGUNTAS) {
    assert.equal(o.length, 4, p); assert.equal(new Set(o).size, 4, p);
    assert.ok(p.length <= 256 && o.every((x) => x.length <= 80), p);
  }
  assert.equal(new Set(PREGUNTAS.map(([p]) => p)).size, PREGUNTAS.length);
  for (const w of Object.values(PALABRAS).flat()) assert.match(simple(w), /^[a-zñ]+$/, w);
  for (const t of Object.keys(TIPOS)) for (const n of Object.keys(NIVELES)) {
    assert.ok(new Set(MAZO[t][n]).size === MAZO[t][n].length && MAZO[t][n].length >= 12, `${t} ${n}`);
  }
});

test('trivia: una respuesta por persona y se cierra una vez', async () => {
  const e = crearEscena();
  const [a, b] = ['1', '2'].map((x) => e.miembro(x));
  await e.comando(a, 'trivia');
  const message = e.general.enviados[0];
  assert.match(texto(await e.comando(b, 'trivia')), /Ya hay una pregunta/);
  const p = partidasTrivia.enCanal('general');
  const bien = p.opciones.indexOf(p.correcta);
  await e.boton(a, ids(message)[bien], { message });
  assert.match(texto(await e.boton(a, ids(message)[(bien + 1) % 4], { message })), /Ya respondiste/);
  await e.boton(b, ids(message)[(bien + 1) % 4], { message });
  await p.cerrar(); await p.cerrar();
  assert.match(tarjeta(message).description, /Acertaron: <@1>$/);
  assert.match(texto(await e.boton(b, ids(message)[0], { message })), /ya terminó/);
});

test('ahorcado: tildes, ganar y perder', async () => {
  const p = { palabra: 'charquicán', usadas: new Set('charquin') };
  assert.ok(estado(p).gana);
  assert.equal(simple('PINGÜINO ñandú'), 'pinguino ñandu');
  const e = crearEscena();
  const a = e.miembro('1');
  await e.comando(a, 'ahorcado');
  const message = e.general.enviados[0];
  const partida = partidasAhorcado.ver(ids(message)[0].split(':')[2]);
  partida.palabra = 'cóndor';
  const letra = (l) => e.boton(a, ids(message)[0], { message, values: [l] });
  await letra('o');
  assert.match(tarjeta(message).description, /_ Ó _ _ O _/);
  assert.match(texto(await letra('o')), /ya salió/);
  for (const l of 'zxwyk') await letra(l);
  await letra('j');
  assert.match(tarjeta(message).description, /C Ó N D O R/);
  assert.equal(message.components.length, 0);
});

test('gato: turnos, casillas y resultado', async () => {
  assert.equal(resultado([0, 0, 0, 1, 1, null, null, null, null]), 0);
  assert.equal(resultado([1, 0, 0, 0, 1, null, null, null, 1]), 1);
  assert.equal(resultado([0, 1, 0, 0, 1, 1, 1, 0, 0]), 'empate');
  assert.equal(resultado(Array(9).fill(null)), null);
  const e = crearEscena();
  const g = { 1: e.miembro('1'), 2: e.miembro('2') };
  await e.comando(g[1], 'gato', { persona: g[2] });
  const message = e.general.enviados[0];
  const [x, y] = [...message.content.matchAll(/<@(\d)> [❌⭕]/gu)].slice(0, 2).map((r) => g[r[1]]);
  const j = (q, n) => e.boton(q, ids(message)[n], { message });
  assert.match(texto(await j(y, 0)), /No es tu turno/);
  assert.match(texto(await j(e.miembro('3'), 0)), /No estás/);
  await j(x, 0); assert.match(texto(await j(y, 0)), /ocupada/);
  await j(y, 3); await j(x, 1); await j(y, 4); await j(x, 2);
  assert.match(message.content, /Ganó/);
  assert.match(texto(await j(y, 5)), /ya terminó/);
});

test('impostor: la palabra es privada y los votos deciden', async () => {
  assert.equal(masVotado(new Map([['a', 'x'], ['b', 'y']])), null);
  assert.equal(masVotado(new Map([['a', 'x'], ['b', 'x'], ['c', 'y']])), 'x');
  const e = crearEscena();
  const g = ['1', '2', '3'].map((x) => e.miembro(x));
  await e.comando(g[0], 'impostor');
  const message = e.general.enviados[0];
  const p = (q, accion, extra) => e.boton(q, id(message, accion), { message, ...extra });
  assert.match(texto(await p(g[0], 'impempezar')), /al menos 3/);
  await p(g[1], 'impunir'); await p(g[2], 'impunir');
  assert.match(texto(await p(g[1], 'impempezar')), /Empieza quien/);
  await p(g[0], 'impempezar');
  const juego = partidasImpostor.ver(ids(message)[0].split(':')[2]);
  const vistas = await Promise.all(g.map((q) => p(q, 'imppalabra')));
  assert.ok(vistas.every((r) => r[0].flags));
  assert.equal(vistas.filter((r) => /Eres el impostor/.test(r[0].content)).length, 1);
  assert.doesNotMatch(tarjeta(message).description, new RegExp(juego.palabra));
  assert.match(texto(await p(e.miembro('9'), 'impvotar', { values: ['1'] })), /No estás/);
  assert.match(texto(await p(g[0], 'impvotar', { values: ['1'] })), /por ti/);
  for (const q of g) await p(q, 'impvotar', { values: [q.id === juego.impostor ? g.find((x) => x !== q).id : juego.impostor] });
  assert.equal(tarjeta(message).title, '¡Lo pillaron!');
});

test('/cita: la borra quien corresponde', async () => {
  const e = crearEscena();
  const [a, b, c] = ['1', '2', '3'].map((x) => e.miembro(x));
  assert.match(texto(await e.comando(a, 'cita azar')), /No hay citas/);
  await e.comando(a, 'cita guardar', { persona: b, texto: 'fue lag' });
  assert.match(texto(await e.comando(c, 'cita azar', { persona: b })), /fue lag/);
  assert.match(texto(await e.comando(c, 'cita azar', { persona: a })), /No hay citas/);
  assert.match(texto(await e.comando(c, 'cita borrar', { numero: 1 })), /La puede borrar/);
  assert.match(texto(await e.comando(b, 'cita borrar', { numero: 1 })), /borrada/);
});

async function previa(nivel = 'tranqui', cantidad = 3, extra = {}) {
  const e = crearEscena();
  Object.assign(e.general, extra);
  const g = Array.from({ length: cantidad }, (_, n) => e.miembro(String(n + 1)));
  await e.comando(g[0], 'nsfw', { nivel });
  const ultimo = () => e.general.enviados.at(-1);
  const p = (q, accion, x) => { const message = ultimo(); return e.boton(q, id(message, accion), { message, ...x }); };
  for (const q of g.slice(1)) await p(q, 'unir');
  return { e, g, p, ultimo, partida: partidas.enCanal('general') };
}

test('/nsfw: una ronda completa de los tres modos', async () => {
  const { e, g, p, ultimo, partida } = await previa();
  assert.match(texto(await p(g[1], 'empezar')), /Empieza quien/);
  await p(g[0], 'empezar');
  const quien = e.guild.members.cache.get(partida.carta.quien);
  const otro = g.find((q) => q !== quien);
  assert.match(texto(await p(otro, 'verdad')), /No es tu turno/);
  assert.match(texto(await p(e.miembro('99'), 'verdad')), /No estás jugando/);
  await p(quien, 'verdad');
  const vieja = ultimo();
  await p(otro, 'siguiente');
  assert.equal(vieja.components.length, 0);

  assert.equal(partida.carta.modo, 'nunca');
  await p(g[0], 'si'); await p(g[1], 'no');
  assert.match(tarjeta(ultimo()).description, /2 de 3/);
  await p(g[2], 'si');
  assert.match(tarjeta(ultimo()).description, /Yo sí:\*\* 2/);
  await p(g[1], 'siguiente');

  assert.equal(partida.carta.modo, 'probable');
  assert.match(texto(await p(g[0], 'votar', { values: ['99'] })), /ya no está/);
  await p(g[0], 'votar', { values: ['2'] }); await p(g[1], 'paso');
  assert.doesNotMatch(tarjeta(ultimo()).description, /<@2>/);
  await p(g[2], 'cerrar');
  assert.match(tarjeta(ultimo()).description, /<@2>: 1 voto/);
  await p(g[0], 'siguiente');
  assert.notEqual(partida.carta.quien, quien.id);
  assert.match(texto(await e.boton(quien, `nsfw:verdad:${partida.id}:1`, { message: vieja })), /ya pasó/);
  assert.match(texto(await p(g[1], 'fin')), /La termina/);
  await p(g[0], 'fin');
  assert.match(tarjeta(ultimo()).description, /<@1>: 1[\s\S]*<@3>: 1/);
});

test('/nsfw +18 solo con restricción de edad, revisada en cada carta', async () => {
  const e = crearEscena();
  assert.match(texto(await e.comando(e.miembro('1'), 'nsfw', { nivel: 'mas18' })), /restricción de edad/);
  const j = await previa('mas18', 2, { nsfw: true });
  await j.p(j.g[0], 'empezar');
  j.e.general.nsfw = false;
  const quien = j.g.find((q) => q.id === j.partida.carta.quien);
  await j.p(quien, 'reto');
  assert.match(tarjeta(j.ultimo()).description, /ya no tiene restricción/);
  assert.equal(partidas.enCanal('general'), null);
  // Un hilo dentro de un canal +18 también vale.
  const padre = e.canal('adulto', { nsfw: true });
  const hilo = e.canal('hilo', { isThread: () => true, parent: padre });
  await e.comando(e.miembro('1'), 'nsfw', { nivel: 'mas18' }, { canal: hilo });
  assert.equal(partidas.enCanal('hilo').nivel, 'mas18');
});

test('/nsfw aguanta entradas y salidas a mitad de partida', async () => {
  const { e, g, p, ultimo, partida } = await previa();
  await p(g[0], 'empezar');
  const quien = g.find((q) => q.id === partida.carta.quien);
  await p(quien, 'unir'); // se sale en su turno: pasa a la siguiente carta
  assert.equal(partida.carta.modo, 'nunca');
  const [a, b] = g.filter((q) => q !== quien);
  await p(a, 'si');
  await p(b, 'unir'); // al salirse, ya respondieron todos
  assert.match(tarjeta(ultimo()).description, /Yo sí:\*\* 1/);
  await p(a, 'siguiente');
  assert.match(tarjeta(ultimo()).description, /pocas personas/);
  assert.match(texto(await e.boton(a, `nsfw:unir:${partida.id}:2`, {})), /ya terminó/);
});

test('/nsfw: muchas rondas no se caen ni repiten cartas antes de tiempo', async () => {
  const { g, p, partida } = await previa('picante', 4);
  await p(g[0], 'empezar');
  const vistas = [];
  for (let n = 0; n < 36; n++) {
    const c = partida.carta;
    if (c.modo === 'turno') { if (!c.tipo) await p(g.find((q) => q.id === c.quien), 'verdad'); }
    else { await p(g[0], 'paso'); await p(g[1], 'cerrar'); }
    vistas.push(`${c.tipo}:${c.texto}`);
    assert.equal(vistas.length, new Set(vistas).size);
    await p(g[n % 4], 'siguiente');
  }
  partidas.borrar(partida.id);
});

test('/nsfw: qué prefieres, ruleta de castigos y confesiones', async () => {
  const { e, g, p, ultimo, partida } = await previa();
  await p(g[0], 'empezar');
  for (const modo of ['turno', 'nunca', 'probable']) {
    assert.equal(partida.carta.modo, modo);
    if (modo === 'turno') await p(g.find((q) => q.id === partida.carta.quien), 'paso');
    else { await p(g[0], 'paso'); await p(g[1], 'cerrar'); await p(g[1], 'siguiente'); }
  }
  assert.equal(partida.carta.modo, 'prefiere');
  await p(g[0], 'a'); await p(g[1], 'b'); await p(g[2], 'a');
  assert.match(tarjeta(ultimo()).description, /:\*\* 2\n.*:\*\* 1$/);
  await p(g[0], 'siguiente');

  assert.equal(partida.carta.tipo, 'castigo');
  assert.match(tarjeta(ultimo()).description, /La ruleta eligió a <@\d>/);
  const castigado = g.find((q) => q.id === partida.carta.quien);
  assert.match(texto(await p(g.find((q) => q !== castigado), 'paso')), /No es tu turno/);

  assert.match(texto(await p(e.miembro('9'), 'confesar')), /No estás jugando/);
  assert.match(json((await p(g[1], 'confesar'))[0].components[0]).description, /staff puede ver/);
  const antes = e.general.enviados.length;
  await e.modal(g[1], `nsfw:confesion:${partida.id}`, { texto: 'me comí el queque' });
  const confesion = e.general.enviados[antes];
  assert.equal(tarjeta(confesion).title, 'Confesión anónima');
  assert.doesNotMatch(JSON.stringify(tarjeta(confesion)), /<@2>/);
  assert.match(e.bitacora.at(-1)[1], /<@2>/);
  partidas.borrar(partida.id);
});

test('/carta: propias, con nivel +18 protegido', async () => {
  const e = crearEscena();
  const [a, b] = ['1', '2'].map((x) => e.miembro(x));
  const s = e.miembro('3', { suyos: ['staff'] });
  assert.match(texto(await e.comando(a, 'carta agregar', { tipo: 'verdad', nivel: 'mas18', texto: 'x' })), /restricción/);
  assert.match(texto(await e.comando(a, 'carta agregar', { tipo: 'prefiere', nivel: 'tranqui', texto: 'solo una' })), /separadas por \|/);
  await e.comando(a, 'carta agregar', { tipo: 'verdad', nivel: 'tranqui', texto: 'propia' });
  const canal = e.canal('adulto', { nsfw: true });
  await e.comando(a, 'carta agregar', { tipo: 'verdad', nivel: 'mas18', texto: 'hot' }, { canal });
  assert.doesNotMatch(texto(await e.comando(b, 'carta lista')), /hot/);
  assert.match(texto(await e.comando(b, 'carta lista', {}, { canal })), /hot/);
  assert.match(texto(await e.comando(b, 'carta borrar', { numero: 1 })), /La borra/);
  assert.match(texto(await e.comando(s, 'carta borrar', { numero: 1 })), /borrada/);
});

test('las partidas abandonadas se limpian', () => {
  const p = partidas.crear({ canal: 'z' });
  partidas.limpiar(Date.now() + 1000); assert.ok(partidas.enCanal('z'));
  partidas.limpiar(Date.now() + 2 * 3_600_000); assert.equal(partidas.ver(p.id), null);
  assert.ok(json(p));
});
