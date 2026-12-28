import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Collection, ChannelType, PermissionFlagsBits as P, PermissionsBitField } from 'discord.js';
import { leerEntorno } from '../src/entorno.js';
import { abrirDb } from '../src/nucleo/db.js';
import { crearAjustes } from '../src/nucleo/ajustes.js';
import { crearRegistro } from '../src/nucleo/registro.js';
import { crearDespachador } from '../src/nucleo/interacciones.js';
import { publicarComandos } from '../src/nucleo/publicar.js';
import { formulario } from '../src/modulos/mensajes/enviar.js';
import { modulos } from '../src/modulos/index.js';

const GUILD = '1426633595375714306';
const silencio = { info() {}, warn() {}, error() {} };
const ESCRIBIR = [P.ViewChannel, P.SendMessages, P.EmbedLinks];

function preparar() {
  const ajustes = crearAjustes(abrirDb());
  const bitacora = [];
  const publicados = [];
  const client = { application: { id: '1', commands: { set: async (d, g) => publicados.push([d, g]) } } };
  const ctx = {
    client, guildId: GUILD, ajustes, registro: crearRegistro(modulos, ajustes), log: silencio,
    bitacora: async (...a) => bitacora.push(a),
  };
  return { ctx, ajustes, bitacora, publicados, despachar: crearDespachador(ctx) };
}

function interaccion(tipo, extra = {}) {
  const respuestas = [];
  const guardar = (v) => { respuestas.push(v.toJSON?.() ?? v); };
  const { permisos = [], roles = [], ...resto } = extra;
  return {
    respuestas,
    guildId: GUILD,
    user: { id: '5' },
    member: { id: 'persona', roles: { cache: new Map(roles.map((r) => [r, {}])) } },
    memberPermissions: new PermissionsBitField(permisos),
    client: { uptime: 1000, ws: { ping: 20 } },
    isRepliable: () => tipo !== 'auto',
    isChatInputCommand: () => tipo === 'comando',
    isAutocomplete: () => tipo === 'auto',
    isMessageComponent: () => tipo === 'componente',
    isModalSubmit: () => tipo === 'modal',
    async reply(v) { this.replied = true; guardar(v); },
    async deferReply() { this.deferred = true; },
    async deferUpdate() { this.deferred = true; },
    async editReply(v) { this.replied = true; guardar(v); },
    async followUp(v) { guardar(v); },
    async showModal(v) { guardar(v); },
    async respond(v) { guardar(v); },
    ...resto,
  };
}

function canal(id, { persona = ESCRIBIR, bot = ESCRIBIR, falla = false } = {}) {
  const enviados = [];
  return {
    id, enviados,
    isThread: () => false,
    permissionsFor: (q) => new PermissionsBitField(q.id === 'bot' ? bot : persona),
    async send(m) { if (falla) throw new Error('403'); enviados.push(m); return { url: `https://discord.com/${id}` }; },
  };
}

function envio(canales, { formato = 'texto', texto = 'hola', titulo = '', archivos = [], ...extra } = {}) {
  const mapa = new Collection(canales.map((c) => [c.id, c]));
  return interaccion('modal', {
    customId: `mensajes:enviar:${formato}`,
    permisos: [P.ManageGuild],
    guild: { members: { me: { id: 'bot' } }, channels: { fetch: async (id) => mapa.get(id) } },
    fields: { getTextInputValue: (k) => ({ texto, titulo })[k], getSelectedChannels: () => mapa,
      getUploadedFiles: () => (archivos.length ? new Collection(archivos.map((a, n) => [String(n), a])) : null),
    },
    ...extra,
  });
}

test('el entorno informa todo lo que falta', () => {
  assert.throws(() => leerEntorno({}), /DISCORD_TOKEN[\s\S]*GUILD_ID/);
  assert.throws(() => leerEntorno({ DISCORD_TOKEN: 'x', GUILD_ID: 'abc' }), /no parece/);
  assert.equal(leerEntorno({ DISCORD_TOKEN: 'x', GUILD_ID: GUILD }).guildId, GUILD);
});

test('los ajustes sobreviven a un reinicio', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dbot-'));
  let db = abrirDb(dir);
  crearAjustes(db).guardarCanal('registros', '9');
  db.close();
  db = abrirDb(dir);
  const ajustes = crearAjustes(db);
  assert.equal(ajustes.canal('registros'), '9');
  ajustes.guardarCanal('registros', null);
  assert.equal(ajustes.canal('registros'), null);
  db.close();
  rmSync(dir, { recursive: true });
});

test('los comandos y formularios cumplen el formato de Discord', () => {
  const { ctx } = preparar();
  const datos = ctx.registro.comandosActivos().map((c) => c.datos.toJSON());
  assert.ok(datos.length <= 100);
  for (const c of datos) {
    // Discord cuenta nombres, descripciones y opciones: el tope es 8000 por comando.
    const largo = JSON.stringify(c).length;
    assert.ok(largo < 8000, `/${c.name} mide ${largo}`);
    assert.match(c.name, /^[\p{Ll}\d_-]{1,32}$/u);
  }
  assert.equal(formulario('texto', { id: GUILD, type: ChannelType.GuildText }).toJSON().components.length, 3);
  assert.equal(formulario('tarjeta', null).toJSON().components.length, 4);
});

test('publica los comandos solo cuando cambian', async () => {
  const { ctx, ajustes, publicados } = preparar();
  assert.equal(await publicarComandos(ctx), true);
  assert.equal(await publicarComandos(ctx), false);
  ajustes.activarModulo('mensajes', false);
  assert.equal(await publicarComandos(ctx), true);
  assert.equal(publicados[1][1], GUILD);
  assert.ok(!publicados[1][0].some((c) => c.name === 'enviar'));
});

test('ignora otros servidores', async () => {
  const { despachar } = preparar();
  const i = interaccion('comando', { commandName: 'ping', guildId: '1' });
  await despachar(i);
  assert.match(i.respuestas[0].content, /solo funciona/);
});

test('respeta los niveles de permiso', async () => {
  const { despachar, ajustes } = preparar();
  const base = { commandName: 'enviar', options: { getString: () => null }, channel: null };
  const nadie = interaccion('comando', base);
  await despachar(nadie);
  assert.match(nadie.respuestas[0].content, /No tienes permiso/);

  ajustes.guardarRol('staff', '77');
  const staff = interaccion('comando', { ...base, roles: ['77'] });
  await despachar(staff);
  assert.equal(staff.respuestas[0].custom_id, 'mensajes:enviar:texto');

  const config = interaccion('comando', { commandName: 'config', roles: ['77'] });
  await despachar(config);
  assert.match(config.respuestas[0].content, /No tienes permiso/);
});

test('/config canal guarda, muestra y apaga módulos', async () => {
  const { despachar, ajustes, publicados } = preparar();
  const admin = { commandName: 'config', permisos: [P.ManageGuild], guild: { members: { me: { id: 'bot' } } } };
  const c = canal('123');
  await despachar(interaccion('comando', {
    ...admin, options: { getSubcommand: () => 'canal', getString: () => 'registros', getChannel: () => c },
  }));
  assert.equal(ajustes.canal('registros'), '123');

  const ver = interaccion('comando', { ...admin, options: { getSubcommand: () => 'ver' } });
  await despachar(ver);
  assert.match(ver.respuestas[0].embeds[0].toJSON().fields[0].value, /<#123>/);
  ver.respuestas[0].components[0].toJSON();

  await despachar(interaccion('componente', { ...admin, customId: 'base:modulos', values: [] }));
  assert.equal(ajustes.moduloActivo({ id: 'mensajes' }), false);
  assert.equal(publicados.length, 1);
  const i = envio([canal('1')]);
  await despachar(i);
  assert.match(i.respuestas[0].content, /desactivado/);
});

test('envía a varios canales aunque uno falle', async () => {
  const { despachar, bitacora } = preparar();
  const a = canal('1');
  const sinPermiso = canal('2', { persona: [P.ViewChannel] });
  const botSinPermiso = canal('3', { bot: [P.ViewChannel] });
  const roto = canal('4', { falla: true });
  const b = canal('5');
  const i = envio([a, sinPermiso, botSinPermiso, roto, b]);
  await despachar(i);
  assert.equal(a.enviados.length, 1);
  assert.equal(b.enviados.length, 1);
  assert.equal(sinPermiso.enviados.length + botSinPermiso.enviados.length, 0);
  assert.equal(i.respuestas[0].content.split('\n').length, 5);
  assert.match(bitacora[0][1], /<#1>, <#5>/);
});

test('solo menciona a todos quien tiene ese permiso', async () => {
  const { despachar } = preparar();
  const normal = canal('1');
  const masivo = canal('2', { persona: [...ESCRIBIR, P.MentionEveryone] });
  await despachar(envio([normal, masivo], { formato: 'tarjeta', texto: '@everyone', titulo: 'Aviso' }));
  assert.deepEqual(normal.enviados[0].allowedMentions.parse, ['users']);
  assert.ok(masivo.enviados[0].allowedMentions.parse.includes('everyone'));
  assert.equal(masivo.enviados[0].embeds[0].toJSON().title, 'Aviso');
});

test('envía imágenes y pide permiso para adjuntar', async () => {
  const { despachar } = preparar();
  const foto = { url: 'https://cdn.discordapp.com/x.png', name: 'mi foto.png', contentType: 'image/png' };
  const a = canal('1', { persona: [...ESCRIBIR, P.AttachFiles], bot: [...ESCRIBIR, P.AttachFiles] });
  const sinAdjuntar = canal('2', { persona: [...ESCRIBIR, P.AttachFiles] });
  const i = envio([a, sinAdjuntar], { formato: 'tarjeta', texto: '', archivos: [foto] });
  await despachar(i);
  assert.equal(a.enviados[0].files[0].name, '1-mi_foto.png');
  assert.equal(a.enviados[0].embeds[0].toJSON().image.url, 'attachment://1-mi_foto.png');
  assert.match(i.respuestas[0].content, /<#2>: me falta Adjuntar archivos/);

  const vacio = envio([a], { texto: '' });
  await despachar(vacio);
  assert.match(vacio.respuestas[0].content, /vacío/);
});

test('un error devuelve un código y no bota el bot', async () => {
  const { despachar, bitacora } = preparar();
  const i = interaccion('comando', {
    commandName: 'enviar', permisos: [P.ManageGuild], options: { getString: () => { throw new Error('ups'); } },
  });
  await despachar(i);
  assert.match(i.respuestas[0].content, /código `[0-9A-F]{6}`/);
  assert.match(bitacora[0][1], /ups/);
});

test('autocompletar y /ayuda responden', async () => {
  const { despachar } = preparar();
  const auto = interaccion('auto', {
    commandName: 'config', permisos: [P.ManageGuild],
    options: { getSubcommand: () => 'rol', getFocused: () => 'st' },
  });
  await despachar(auto);
  assert.deepEqual(auto.respuestas[0], [{ name: 'Staff', value: 'staff' }]);
  const ayuda = interaccion('comando', { commandName: 'ayuda' });
  await despachar(ayuda);
  const texto = JSON.stringify(ayuda.respuestas[0].embeds[0]);
  assert.match(texto, /\/ping/);
  assert.doesNotMatch(texto, /\/enviar/);
});

test('avisa en el log cuando una interacción llega tarde', async () => {
  const { ctx } = preparar();
  const avisos = [];
  const despachar = crearDespachador({ ...ctx, log: { ...silencio, warn: (d) => avisos.push(d) } });
  await despachar(interaccion('comando', { commandName: 'ping', createdTimestamp: Date.now() }));
  assert.equal(avisos.length, 0);
  await despachar(interaccion('comando', { commandName: 'ping', createdTimestamp: Date.now() - 5000 }));
  assert.equal(avisos[0].nombre, 'ping');
  assert.ok(avisos[0].llegada >= 5000);
});
