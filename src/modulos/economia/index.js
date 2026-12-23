import { randomInt } from 'node:crypto';
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder,
} from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { rolNoAsignable } from '../../nucleo/permisos.js';
import { abrirRespuesta, actualizar, avisoPrivado } from '../../nucleo/respuestas.js';
import { elegir, plural, unico } from '../../nucleo/util.js';
import { almacen } from './monedero.js';

const VENCE_DUELO_MS = 10 * 60_000;
const m = (n) => plural(n, 'moneda', 'monedas');
const opcionMonto = (o) => o.setName('monto').setDescription('Cuántas monedas').setMinValue(1).setMaxValue(1_000_000).setRequired(true);
const tarjeta = (titulo, texto) => ({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle(titulo).setDescription(texto.slice(0, 4096))] });

const saldo = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('saldo').setDescription('Muestra tus monedas o las de otra persona')
    .addUserOption((o) => o.setName('persona').setDescription('Tú, si no eliges')),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const u = i.options.getUser('persona') ?? i.user;
    return responder(`${u} tiene **${m(unico(ctx.db, almacen).saldo(u.id))}**.`);
  },
};

const diario = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('diario').setDescription('Cobra tus monedas del día'),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i, { publica: true });
    const r = unico(ctx.db, almacen).diario(i.user.id);
    return responder(r ? `${i.user} cobró **${m(r.premio)}**. Racha: ${plural(r.racha, 'día', 'días')}.` : 'Ya cobraste hoy. Vuelve mañana.');
  },
};

const pagar = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('pagar').setDescription('Pásale monedas a alguien')
    .addUserOption((o) => o.setName('persona').setDescription('A quién').setRequired(true)).addIntegerOption(opcionMonto),
  async ejecutar(i, ctx) {
    const a = i.options.getUser('persona', true);
    const monto = i.options.getInteger('monto', true);
    if (a.bot || a.id === i.user.id) return avisoPrivado(i, 'Elige a otra persona.');
    if (!unico(ctx.db, almacen).transferir(i.user.id, a.id, monto)) return avisoPrivado(i, 'No te alcanza.');
    return i.reply({ content: `${i.user} le pasó **${m(monto)}** a ${a}.`, allowedMentions: { users: [a.id] } });
  },
};

const ricos = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('ricos').setDescription('Los 10 con más monedas'),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i, { publica: true });
    const lista = unico(ctx.db, almacen).mejores();
    return responder(lista.length
      ? tarjeta('Los más ricos', lista.map((f, n) => `**${n + 1}.** <@${f.usuario}> · ${m(f.saldo)}`).join('\n'))
      : 'Nadie tiene monedas todavía. Parte con `/diario`.');
  },
};

const apostar = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('apostar').setDescription('Cara o sello contra el bot, con monedas de juego')
    .addIntegerOption(opcionMonto)
    .addStringOption((o) => o.setName('lado').setDescription('Cara o sello').setRequired(true)
      .addChoices({ name: 'Cara', value: 'cara' }, { name: 'Sello', value: 'sello' })),
  async ejecutar(i, ctx) {
    const bd = unico(ctx.db, almacen);
    const monto = i.options.getInteger('monto', true);
    // Se cobra antes de lanzar, así dos comandos a la vez no apuestan las mismas monedas.
    if (!bd.cobrar(i.user.id, monto)) return avisoPrivado(i, `No te alcanza: tienes ${m(bd.saldo(i.user.id))}.`);
    const salio = elegir(['cara', 'sello']);
    const gana = salio === i.options.getString('lado', true);
    if (gana) bd.sumar(i.user.id, monto * 2);
    return i.reply({
      content: `Salió **${salio}**. ${i.user} ${gana ? 'ganó' : 'perdió'} **${m(monto)}** y queda con ${m(bd.saldo(i.user.id))}.`,
      allowedMentions: { parse: [] },
    });
  },
};

const duelo = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('duelo').setDescription('Reta a alguien a cara o sello por monedas')
    .addUserOption((o) => o.setName('persona').setDescription('A quién').setRequired(true)).addIntegerOption(opcionMonto),
  async ejecutar(i, ctx) {
    const rival = i.options.getUser('persona', true);
    const monto = i.options.getInteger('monto', true);
    if (rival.bot || rival.id === i.user.id) return avisoPrivado(i, 'Elige a otra persona.');
    if (unico(ctx.db, almacen).saldo(i.user.id) < monto) return avisoPrivado(i, 'No te alcanza.');
    const boton = (accion, label, style) => new ButtonBuilder()
      .setCustomId(`economia:duelo:${accion}:${i.user.id}:${rival.id}:${monto}`).setLabel(label).setStyle(style);
    return i.reply({
      content: `${rival}, ${i.user} te reta por **${m(monto)}**. Tienes 10 minutos.`,
      allowedMentions: { users: [rival.id] },
      components: [new ActionRowBuilder().addComponents(
        boton('si', 'Aceptar', ButtonStyle.Success), boton('no', 'Rechazar', ButtonStyle.Secondary),
      )],
    });
  },
};

const resueltos = new Set();
const resolverDuelo = {
  nivel: 'todos',
  async ejecutar(i, ctx, [accion, retador, rival, texto]) {
    if (accion === 'no' && i.user.id === retador) { /* quien retó también puede retirarlo */ } else if (i.user.id !== rival) {
      return avisoPrivado(i, 'Este duelo no es contigo.');
    }
    // Un doble clic no puede cobrar dos veces.
    if (resueltos.has(i.message.id)) return avisoPrivado(i, 'Este duelo ya se resolvió.');
    resueltos.add(i.message.id);
    setTimeout(() => resueltos.delete(i.message.id), VENCE_DUELO_MS + 60_000).unref();
    const cerrar = (content) => actualizar(i, { content, components: [] });
    if (accion === 'no') return cerrar(i.user.id === retador ? 'Duelo retirado.' : `<@${rival}> rechazó el duelo.`);
    if (Date.now() - i.message.createdTimestamp > VENCE_DUELO_MS) return cerrar('El duelo venció.');

    const monto = Number(texto);
    const bd = unico(ctx.db, almacen);
    if (bd.saldo(retador) < monto || bd.saldo(rival) < monto) return cerrar('A uno de los dos ya no le alcanza. Duelo cancelado.');
    const [gana, pierde] = randomInt(2) ? [retador, rival] : [rival, retador];
    bd.transferir(pierde, gana, monto);
    return cerrar(`<@${gana}> le ganó **${m(monto)}** a <@${pierde}>.`);
  },
};

const tienda = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('tienda').setDescription('Cambia monedas por roles')
    .addSubcommand((s) => s.setName('ver').setDescription('Muestra lo que hay'))
    .addSubcommand((s) => s.setName('comprar').setDescription('Compra un rol')
      .addIntegerOption((o) => o.setName('numero').setDescription('Sale en /tienda ver').setMinValue(1).setRequired(true))),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const bd = unico(ctx.db, almacen);
    if (i.options.getSubcommand() === 'ver') {
      const lista = bd.articulos();
      return responder(lista.length
        ? tarjeta('Tienda', lista.map((a) => `**${a.id}.** <@&${a.rol}> · ${m(a.precio)}`).join('\n'))
        : 'La tienda está vacía.');
    }
    const a = bd.articulo(i.options.getInteger('numero', true));
    const rol = a && i.guild.roles.cache.get(a.rol);
    if (!rol) return responder('Eso no está en la tienda.');
    if (i.member.roles.cache.has(rol.id)) return responder('Ya tienes ese rol.');
    if (rolNoAsignable(rol, i.guild.members.me)) return responder('Ese rol no se puede entregar ahora. Avísale al staff.');
    if (!bd.cobrar(i.user.id, a.precio)) return responder(`No te alcanza: cuesta ${m(a.precio)} y tienes ${m(bd.saldo(i.user.id))}.`);
    try {
      await i.member.roles.add(rol, 'Comprado en la tienda');
    } catch (error) {
      bd.sumar(i.user.id, a.precio);
      throw error;
    }
    return responder(`Compraste ${rol}. Te quedan ${m(bd.saldo(i.user.id))}.`);
  },
};

const adminTienda = {
  nivel: 'admin',
  datos: new SlashCommandBuilder().setName('tienda-admin').setDescription('Maneja la tienda y las monedas')
    .addSubcommand((s) => s.setName('agregar').setDescription('Vende un rol, o cámbiale el precio')
      .addRoleOption((o) => o.setName('rol').setDescription('Rol').setRequired(true))
      .addIntegerOption((o) => o.setName('precio').setDescription('En monedas').setMinValue(1).setMaxValue(10_000_000).setRequired(true)))
    .addSubcommand((s) => s.setName('quitar').setDescription('Saca un rol de la tienda')
      .addIntegerOption((o) => o.setName('numero').setDescription('Sale en /tienda ver').setMinValue(1).setRequired(true)))
    .addSubcommand((s) => s.setName('dar').setDescription('Regala monedas')
      .addUserOption((o) => o.setName('persona').setDescription('A quién').setRequired(true)).addIntegerOption(opcionMonto)),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const bd = unico(ctx.db, almacen);
    const sub = i.options.getSubcommand();
    if (sub === 'quitar') return responder(bd.quitar(i.options.getInteger('numero', true)) ? 'Rol fuera de la tienda.' : 'Eso no está en la tienda.');
    if (sub === 'dar') {
      const u = i.options.getUser('persona', true);
      const monto = i.options.getInteger('monto', true);
      if (u.bot) return responder('Los bots no usan monedas.');
      bd.sumar(u.id, monto);
      await ctx.bitacora('Monedas', `${i.user} le dio ${m(monto)} a ${u}.`);
      return responder(`Le di ${m(monto)} a ${u}.`);
    }
    const rol = i.options.getRole('rol', true);
    const no = rolNoAsignable(rol, i.guild.members.me);
    if (no) return responder(no);
    bd.agregar(rol.id, i.options.getInteger('precio', true));
    return responder(`${rol} está a la venta.`);
  },
};

export default {
  id: 'economia',
  nombre: 'Economía',
  descripcion: 'Monedas de juego, recompensa diaria, tienda de roles y duelos',
  comandos: [saldo, diario, pagar, ricos, apostar, duelo, tienda, adminTienda],
  componentes: { duelo: resolverDuelo },
};
