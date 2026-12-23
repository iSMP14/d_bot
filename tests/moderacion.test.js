import test from 'node:test';
import assert from 'node:assert/strict';
import { Collection, PermissionFlagsBits as P, PermissionsBitField } from 'discord.js';
import { abrirDb } from '../src/nucleo/db.js';
import { crearAjustes } from '../src/nucleo/ajustes.js';
import { crearRegistro } from '../src/nucleo/registro.js';
import { crearDespachador } from '../src/nucleo/interacciones.js';
import { sancionesDe } from '../src/modulos/moderacion/sanciones.js';
import { duracion } from '../src/modulos/moderacion/comun.js';
import { modulos } from '../src/modulos/index.js';

const GUILD = '1426633595375714306';
const TODO = [P.ModerateMembers, P.KickMembers, P.BanMembers, P.ManageMessages];

function rol(posicion) {
  return { highest: { posicion, comparePositionTo: (o) => posicion - o.posicion }, cache: new Map() };
}

function persona(id, posicion, { permisos = [], bot = false, dm = true } = {}) {
  const llamadas = [];
  const usuario = {
    id, bot, username: `u${id}`, dms: [], toString: () => `<@${id}>`,
    async send(m) { if (!dm) throw new Error('50007'); this.dms.push(m.content); },
  };
  return {
    id, user: usuario, roles: rol(posicion), permissions: new PermissionsBitField(permisos), llamadas,
    silenciado: false,
    isCommunicationDisabled() { return this.silenciado; },
    async timeout(ms, r) { llamadas.push(['timeout', ms, r]); },
    async kick(r) { llamadas.push(['kick', r]); },
  };
}

function escena({ permisosBot = TODO, posicionBot = 50 } = {}) {
  const db = abrirDb();
  const ajustes = crearAjustes(db);
  ajustes.guardarRol('staff', 'rolstaff');
  const bitacora = [];
  const errores = [];
  const ctx = {
    db, ajustes, guildId: GUILD, registro: crearRegistro(modulos, ajustes),
    log: { info() {}, warn() {}, error: (e) => errores.push(e) }, bitacora: async (...a) => bitacora.push(a),
  };
  const bot = persona('99', posicionBot, { permisos: permisosBot, bot: true });
  const gente = {
    dueno: persona('1', 5), admin: persona('2', 40), staff: persona('3', 30),
    igual: persona('4', 30), normal: persona('5', 1), cerrada: persona('6', 1, { dm: false }),
    alto: persona('7', 60), otrobot: persona('8', 1, { bot: true }),
    conAdmin: persona('9', 1, { permisos: [P.Administrator] }),
  };
  gente.staff.roles.cache.set('rolstaff', {});
  const bans = [];
  const guild = {
    id: GUILD, name: 'Slay', ownerId: '1',
    members: {
      me: bot,
      async fetch({ user }) {
        const m = Object.values(gente).find((x) => x.id === user);
        if (!m || m.fuera) throw Object.assign(new Error('Unknown Member'), { code: 10007 });
        return m;
      },
      async ban(id, o) { bans.push([id, o]); },
      async unban(id) { if (id !== '5') throw Object.assign(new Error('Unknown Ban'), { code: 10026 }); },
    },
  };
  const despachar = crearDespachador(ctx);

  async function usar(quien, tipo, extra) {
    const respuestas = [];
    const i = {
      guildId: GUILD, guild, user: quien.user, member: quien, channelId: '77',
      memberPermissions: new PermissionsBitField(['1', '2'].includes(quien.id) ? [P.ManageGuild] : []),
      isRepliable: () => true, isAutocomplete: () => false, isModalSubmit: () => false,
      isChatInputCommand: () => tipo === 'comando', isMessageComponent: () => tipo === 'boton',
      async reply(v) { this.replied = true; respuestas.push(v); },
      async deferReply() { this.deferred = true; }, async deferUpdate() { this.deferred = true; },
      async editReply(v) { respuestas.push(v); }, async update(v) { respuestas.push(v); },
      ...extra,
    };
    await despachar(i);
    return respuestas.at(-1);
  }
  const comando = (quien, commandName, objetivo, opciones = {}, extra = {}) => usar(quien, 'comando', {
    commandName,
    options: {
      getUser: () => objetivo?.user ?? null,
      getMember: () => (objetivo?.fuera ? null : objetivo),
      getString: (k) => opciones[k] ?? null,
      getInteger: (k) => opciones[k] ?? null,
    },
    ...extra,
  });
  const boton = (quien, customId) => usar(quien, 'boton', { customId });
  return { ctx, gente, bans, bitacora, errores, comando, boton, sanciones: sancionesDe(ctx) };
}

const idBoton = (r, n = 0) => r.components[0].toJSON().components[n].custom_id;

test('advertir guarda, avisa y registra', async () => {
  const { gente, comando, sanciones, bitacora } = escena();
  const r = await comando(gente.staff, 'advertir', gente.normal, { motivo: 'spam' });
  assert.match(r.content, /caso 1\). Lleva 1\.$/);
  assert.match(gente.normal.user.dms[0], /spam/);
  assert.equal(sanciones.totales('5').advertencia, 1);
  assert.match(bitacora[0][0], /Advertencia \(caso 1\)/);
  const cerrada = await comando(gente.staff, 'advertir', gente.cerrada, { motivo: 'x' });
  assert.match(cerrada.content, /No pude avisarle/);
});

test('la jerarquía impide sancionar a quien no corresponde', async () => {
  const { gente, comando, sanciones, ctx } = escena();
  const casos = [
    [gente.staff, gente.staff, /ti mismo/], [gente.staff, gente.dueno, /dueño/],
    [gente.staff, gente.igual, /igual o superior/], [gente.staff, gente.admin, /igual o superior/],
    [gente.staff, gente.otrobot, /bots/], [gente.staff, ctx.registro && { ...gente.otrobot, id: '99', user: { id: '99', bot: true } }, /mí mismo/],
    [gente.normal, gente.cerrada, /No tienes permiso/],
  ];
  for (const [quien, a, esperado] of casos) {
    assert.match((await comando(quien, 'advertir', a, { motivo: 'x' })).content, esperado);
  }
  for (const id of ['1', '2', '3', '4', '8']) assert.deepEqual(sanciones.ultimas(id), []);
  // El dueño puede sancionar aunque su rol sea bajo.
  assert.match((await comando(gente.dueno, 'advertir', gente.admin, { motivo: 'x' })).content, /caso 1/);
});

test('timeout aplica, quita y respeta los límites del bot', async () => {
  const { gente, comando } = escena();
  await comando(gente.staff, 'timeout', gente.normal, { duracion: 60, motivo: 'calma' });
  assert.deepEqual(gente.normal.llamadas[0], ['timeout', 3_600_000, 'u3: calma']);
  assert.match((await comando(gente.staff, 'timeout', gente.normal, { duracion: 0 })).content, /no tiene un timeout/);
  gente.normal.silenciado = true;
  await comando(gente.staff, 'timeout', gente.normal, { duracion: 0 });
  assert.equal(gente.normal.llamadas[1][1], null);
  assert.match((await comando(gente.dueno, 'timeout', gente.alto, { duracion: 5 })).content, /Mi rol está/);
  assert.match((await comando(gente.dueno, 'timeout', gente.conAdmin, { duracion: 5 })).content, /administradores/);

  const sin = escena({ permisosBot: [] });
  assert.match((await sin.comando(sin.gente.staff, 'timeout', sin.gente.normal, { duracion: 5 })).content, /Me falta el permiso/);
});

test('kick y ban exigen administración y confirmación', async () => {
  const { gente, comando, boton, bans, sanciones } = escena();
  assert.match((await comando(gente.staff, 'ban', gente.normal)).content, /No tienes permiso/);

  const r = await comando(gente.admin, 'ban', gente.normal, { motivo: 'grave', borrar: 24 });
  assert.equal(bans.length, 0);
  // Otra persona no puede usar la confirmación, y tampoco la gasta.
  assert.match((await boton(gente.dueno, idBoton(r))).content, /venció/);
  assert.match((await boton(gente.staff, idBoton(r))).content, /No tienes permiso/);
  await boton(gente.admin, idBoton(r));
  assert.deepEqual(bans, [['5', { reason: 'u2: grave', deleteMessageSeconds: 86400 }]]);
  // Un segundo clic no banea de nuevo.
  assert.match((await boton(gente.admin, idBoton(r))).content, /venció/);
  assert.equal(bans.length, 1);
  assert.equal(sanciones.totales('5').ban, 1);

  const k = await comando(gente.admin, 'kick', gente.cerrada);
  await boton(gente.admin, idBoton(k));
  assert.equal(gente.cerrada.llamadas[0][0], 'kick');
});

test('cancelar no hace nada y los roles se revisan de nuevo al confirmar', async () => {
  const { gente, comando, boton, bans } = escena();
  const a = await comando(gente.admin, 'ban', gente.normal);
  assert.match((await boton(gente.admin, idBoton(a, 1))).content, /Cancelado/);
  assert.match((await boton(gente.admin, idBoton(a))).content, /venció/);
  const b = await comando(gente.admin, 'ban', gente.normal);
  gente.normal.roles = rol(45);
  assert.match((await boton(gente.admin, idBoton(b))).content, /igual o superior/);
  assert.equal(bans.length, 0);
});

test('ban funciona con alguien que ya se fue; kick no', async () => {
  const { gente, comando, boton, bans } = escena();
  gente.normal.fuera = true;
  assert.match((await comando(gente.admin, 'kick', gente.normal)).content, /no está en el servidor/);
  const r = await comando(gente.admin, 'ban', gente.normal);
  await boton(gente.admin, idBoton(r));
  assert.equal(bans.length, 1);
});

test('desbanear distingue a quien no estaba baneado', async () => {
  const { gente, comando } = escena();
  assert.match((await comando(gente.admin, 'desbanear', gente.normal)).content, /Le quité el ban/);
  assert.match((await comando(gente.admin, 'desbanear', gente.cerrada)).content, /no está baneado/);
});

test('historial y anular', async () => {
  const { gente, comando, sanciones } = escena();
  assert.match((await comando(gente.staff, 'historial', gente.normal)).content, /no tiene sanciones/);
  await comando(gente.staff, 'advertir', gente.normal, { motivo: 'uno' });
  await comando(gente.staff, 'timeout', gente.normal, { duracion: 1440, motivo: 'dos' });
  const texto = () => comando(gente.staff, 'historial', gente.normal).then((r) => r.embeds[0].toJSON().description);
  assert.match(await texto(), /Timeout de 1 día/);
  assert.match((await comando(gente.staff, 'anular', null, { caso: 1 })).content, /No tienes permiso/);
  assert.match((await comando(gente.admin, 'anular', null, { caso: 1 })).content, /Caso 1 anulado/);
  assert.match((await comando(gente.admin, 'anular', null, { caso: 1 })).content, /ya estaba/);
  assert.match((await comando(gente.admin, 'anular', null, { caso: 50 })).content, /No existe/);
  assert.equal(sanciones.totales('5').advertencia, undefined);
  assert.match(await texto(), /Anulada por/);
  sanciones.registrar({ usuario: '2', moderador: '1', tipo: 'advertencia', motivo: 'x' });
  assert.match((await comando(gente.admin, 'anular', null, { caso: 3 })).content, /tus propias/);
});

test('limpiar respeta fijados, antigüedad y persona', async () => {
  const { gente, comando } = escena();
  const ahora = Date.now();
  const m = (id, autor, extra = {}) => [id, { id, author: { id: autor }, pinned: false, createdTimestamp: ahora - 1000, ...extra }];
  let borrados;
  const channel = {
    permissionsFor: () => new PermissionsBitField([P.ViewChannel, P.ReadMessageHistory, P.ManageMessages]),
    messages: { fetch: async () => new Collection([
      m('a', '5'), m('b', '6'), m('c', '5', { pinned: true }),
      m('d', '5', { createdTimestamp: ahora - 15 * 864e5 }), m('e', '5'),
    ]) },
    async bulkDelete(ids) { borrados = ids; return new Collection(ids.map((x) => [x, {}])); },
  };
  await comando(gente.staff, 'limpiar', gente.normal, { cantidad: 100 }, { channel });
  assert.deepEqual(borrados, ['a', 'e']);
  await comando(gente.staff, 'limpiar', null, { cantidad: 2 }, { channel });
  assert.deepEqual(borrados, ['a', 'b']);
  channel.permissionsFor = () => new PermissionsBitField([P.ViewChannel]);
  assert.match((await comando(gente.staff, 'limpiar', null, { cantidad: 2 }, { channel })).content, /Gestionar mensajes/);
});

test('duraciones legibles', () => {
  assert.deepEqual([5, 60, 360, 1440, 38880].map(duracion), ['5 minutos', '1 hora', '6 horas', '1 día', '27 días']);
});
