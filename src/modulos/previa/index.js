import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder, StringSelectMenuBuilder,
} from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { alternarJugador, conPartida, crearPartidas, manda } from '../../nucleo/partidas.js';
import { actualizar, avisoPrivado } from '../../nucleo/respuestas.js';
import { barajar, plural, unico } from '../../nucleo/util.js';
import { almacen, carta, esMas18 } from './cartas.js';
import { NIVELES, TIPOS } from './mazo.js';

const MINIMO = 2;
const MAXIMO = 20;
const RONDA = ['turno', 'nunca', 'probable'];
export const partidas = crearPartidas();

const m = (id) => `<@${id}>`;
const fila = (...c) => new ActionRowBuilder().addComponents(...c);
const boton = (p, accion, label, style = ButtonStyle.Secondary) => new ButtonBuilder()
  .setCustomId(`previa:${accion}:${p.id}:${p.numero}`).setLabel(label).setStyle(style);

/** Saca una carta sin repetir hasta que se acabe el mazo. */
function sacar(p, ctx, tipo) {
  if (!p.mazos[tipo]?.length) p.mazos[tipo] = barajar(unico(ctx.db, almacen).mazo(tipo, p.nivel));
  return p.mazos[tipo].pop();
}

function sala(p) {
  return {
    embeds: [new EmbedBuilder().setColor(COLOR).setTitle(`Previa: ${NIVELES[p.nivel]}`).setDescription([
      'Verdad o reto, yo nunca nunca y quién es más probable, por turnos.', 'Puedes pasar cualquier carta y salirte cuando quieras.', '',
      `**Juegan (${p.jugadores.size}, mínimo ${MINIMO}):**`, [...p.jugadores.keys()].map(m).join('\n') || 'nadie',
    ].join('\n'))],
    components: [fila(boton(p, 'unir', 'Unirme o salir', ButtonStyle.Success), boton(p, 'empezar', 'Empezar', ButtonStyle.Primary), boton(p, 'fin', 'Cancelar'))],
    allowedMentions: { parse: [] },
  };
}

/** Pie común: entrar o salir a mitad de partida y terminar. */
const pie = (p) => fila(boton(p, 'unir', 'Unirme o salir'), boton(p, 'fin', 'Terminar', ButtonStyle.Danger));

function vista(p) {
  const c = p.carta;
  const embed = new EmbedBuilder().setColor(COLOR).setTitle(TIPOS[c.tipo] ?? 'Verdad o reto');
  const base = { embeds: [embed], allowedMentions: { parse: [] } };
  const siguiente = boton(p, 'siguiente', 'Siguiente', ButtonStyle.Primary);
  if (c.modo === 'turno') {
    if (!c.tipo) {
      embed.setDescription(`${m(c.quien)}, ¿verdad o reto?`);
      return { ...base, components: [fila(boton(p, 'verdad', 'Verdad', ButtonStyle.Primary), boton(p, 'reto', 'Reto', ButtonStyle.Danger), boton(p, 'paso', 'Paso')), pie(p)] };
    }
    embed.setDescription(`${m(c.quien)}: ${c.texto}`);
    return { ...base, components: [fila(siguiente, boton(p, 'paso', 'Paso')), pie(p)] };
  }
  const votos = `**Respondieron:** ${c.votos.size} de ${p.jugadores.size}`;
  if (c.modo === 'nunca') {
    if (c.lista) {
      const si = [...c.votos.values()].filter((v) => v === 'si').length;
      embed.setDescription(`${c.texto}\n\n**Yo sí:** ${si}\n**Yo nunca:** ${[...c.votos.values()].filter((v) => v === 'no').length}`);
      return { ...base, components: [fila(siguiente), pie(p)] };
    }
    embed.setDescription(`${c.texto}\n\n${votos}`);
    return { ...base, components: [fila(boton(p, 'si', 'Yo sí', ButtonStyle.Primary), boton(p, 'no', 'Yo nunca'), boton(p, 'paso', 'Paso'), boton(p, 'cerrar', 'Ver resultado')), pie(p)] };
  }
  const pregunta = `¿Quién es más probable que ${c.texto}?`;
  if (c.lista) {
    const cuenta = new Map();
    for (const v of c.votos.values()) if (v !== 'paso') cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
    const orden = [...cuenta].sort((a, b) => b[1] - a[1]);
    embed.setDescription(`${pregunta}\n\n${orden.map(([j, n]) => `${m(j)}: ${plural(n, 'voto', 'votos')}`).join('\n') || 'Nadie votó.'}`);
    return { ...base, components: [fila(siguiente), pie(p)] };
  }
  embed.setDescription(`${pregunta}\n\n${votos}\nEl voto es secreto.`);
  return { ...base, components: [
    fila(new StringSelectMenuBuilder().setCustomId(`previa:votar:${p.id}:${p.numero}`).setPlaceholder('Elige a alguien')
      .addOptions([...p.jugadores].map(([value, nombre]) => ({ label: nombre.slice(0, 100), value })))),
    fila(boton(p, 'paso', 'Paso'), boton(p, 'cerrar', 'Ver resultado')), pie(p),
  ] };
}

function final(p, motivo) {
  const orden = [...p.puntos].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 10);
  return {
    embeds: [new EmbedBuilder().setColor(COLOR).setTitle('Fin de la previa').setDescription([
      ...(motivo ? [motivo, ''] : []),
      ...(orden.length ? ['**Los que más han hecho cosas (Yo nunca nunca):**', ...orden.map(([j, n], k) => `${k + 1}. ${m(j)}: ${n}`)] : ['Gracias por jugar.']),
    ].join('\n'))],
    components: [], allowedMentions: { parse: [] },
  };
}

/** El +18 se revisa al partir y en cada carta, por si alguien le quita la restricción al canal. */
const permitido = (i, p) => p.nivel !== 'mas18' || esMas18(i.channel);

function nuevaCarta(p, ctx) {
  p.numero++;
  const modo = RONDA[p.ronda++ % RONDA.length];
  if (modo === 'turno') {
    // El siguiente en la fila que siga jugando; quien entra tarde queda al final.
    p.fila = [...p.fila.filter((j) => p.jugadores.has(j)), ...[...p.jugadores.keys()].filter((j) => !p.fila.includes(j))];
    const quien = p.fila.shift();
    p.fila.push(quien);
    p.carta = { modo, quien };
  } else p.carta = { modo, tipo: modo, texto: sacar(p, ctx, modo), votos: new Map() };
}

/** Deja la carta anterior sin botones y publica la nueva abajo, para que no se pierda en el chat. */
async function avanzar(i, p, ctx) {
  const anterior = { ...vista(p), components: [] };
  if (!permitido(i, p)) return terminar(i, p, 'Este canal ya no tiene restricción de edad.');
  if (p.jugadores.size < MINIMO) return terminar(i, p, 'Quedaron muy pocas personas.');
  nuevaCarta(p, ctx);
  await actualizar(i, anterior);
  return i.followUp({ ...vista(p), allowedMentions: { users: p.carta.quien ? [p.carta.quien] : [] } });
}

function terminar(i, p, motivo) {
  partidas.borrar(p.id);
  return actualizar(i, final(p, motivo));
}

function contar(p) {
  p.carta.lista = true;
  if (p.carta.modo === 'nunca') for (const [j, v] of p.carta.votos) if (v === 'si') p.puntos.set(j, (p.puntos.get(j) ?? 0) + 1);
}

const completa = (p) => p.jugadores.size > 0 && [...p.jugadores.keys()].every((j) => p.carta.votos.has(j));

/** Valida que la carta siga vigente y que quien presiona esté jugando. */
const jugada = (fn) => conPartida(partidas, (i, p, [numero], ctx) => {
  if (Number(numero) !== p.numero || !p.carta) return avisoPrivado(i, 'Esa carta ya pasó.');
  if (!p.jugadores.has(i.user.id)) return avisoPrivado(i, 'No estás jugando. Presiona **Unirme o salir**.');
  return fn(i, p, ctx);
});

const elegirTurno = (tipo) => jugada((i, p, ctx) => {
  const c = p.carta;
  if (c.modo !== 'turno' || c.tipo) return avisoPrivado(i, 'Esa carta ya pasó.');
  if (c.quien !== i.user.id) return avisoPrivado(i, 'No es tu turno.');
  if (!permitido(i, p)) return terminar(i, p, 'Este canal ya no tiene restricción de edad.');
  Object.assign(c, { tipo, texto: sacar(p, ctx, tipo) });
  return actualizar(i, vista(p));
});

function votar(i, p, valor) {
  if (!p.carta.votos || p.carta.lista) return avisoPrivado(i, 'La votación ya se cerró.');
  p.carta.votos.set(i.user.id, valor);
  if (completa(p)) contar(p);
  return actualizar(i, vista(p));
}

const componentes = {
  unir: conPartida(partidas, (i, p, [numero], ctx) => {
    if (Number(numero) !== p.numero) return avisoPrivado(i, 'Usa el botón de la última carta.');
    const no = alternarJugador(i, p, MAXIMO);
    if (no) return avisoPrivado(i, no);
    const c = p.carta;
    if (!c) return actualizar(i, sala(p));
    if (!p.jugadores.has(i.user.id)) {
      if (!p.jugadores.size) return terminar(i, p);
      if (c.quien === i.user.id) return avanzar(i, p, ctx);
      // Quien se sale se lleva su voto, y los que recibió.
      if (c.votos && !c.lista) {
        c.votos.delete(i.user.id);
        for (const [j, v] of c.votos) if (v === i.user.id) c.votos.delete(j);
      }
    }
    if (c.votos && !c.lista && completa(p)) contar(p);
    return actualizar(i, vista(p));
  }),
  empezar: conPartida(partidas, (i, p, _, ctx) => {
    if (p.carta) return avisoPrivado(i, 'La partida ya empezó.');
    if (!manda(i, p, ctx)) return avisoPrivado(i, 'Empieza quien creó la partida o el staff.');
    if (p.jugadores.size < MINIMO) return avisoPrivado(i, `Se necesitan al menos ${MINIMO} personas.`);
    if (!permitido(i, p)) return terminar(i, p, 'Este canal ya no tiene restricción de edad.');
    p.fila = barajar([...p.jugadores.keys()]);
    nuevaCarta(p, ctx);
    return actualizar(i, vista(p));
  }),
  fin: conPartida(partidas, (i, p, _, ctx) => {
    if (!manda(i, p, ctx)) return avisoPrivado(i, 'La termina quien la creó o el staff.');
    return terminar(i, p);
  }),
  verdad: elegirTurno('verdad'),
  reto: elegirTurno('reto'),
  si: jugada((i, p) => votar(i, p, 'si')),
  no: jugada((i, p) => votar(i, p, 'no')),
  votar: jugada((i, p) => (p.jugadores.has(i.values[0]) ? votar(i, p, i.values[0]) : avisoPrivado(i, 'Esa persona ya no está jugando.'))),
  paso: jugada((i, p, ctx) => {
    if (p.carta.modo !== 'turno') return votar(i, p, 'paso');
    return p.carta.quien === i.user.id ? avanzar(i, p, ctx) : avisoPrivado(i, 'No es tu turno.');
  }),
  cerrar: jugada((i, p) => {
    if (!p.carta.votos || p.carta.lista) return avisoPrivado(i, 'La votación ya se cerró.');
    if (!p.carta.votos.size) return avisoPrivado(i, 'Todavía no responde nadie.');
    contar(p);
    return actualizar(i, vista(p));
  }),
  siguiente: jugada((i, p, ctx) => {
    const c = p.carta;
    if (c.modo === 'turno' ? !c.tipo : !c.lista) return avisoPrivado(i, 'Esta carta todavía no termina.');
    return avanzar(i, p, ctx);
  }),
};

const comando = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('previa').setDescription('Verdad o reto, yo nunca nunca y quién es más probable')
    .addStringOption((o) => o.setName('nivel').setDescription('El +18 funciona solo en canales con restricción de edad').setRequired(true)
      .addChoices(...Object.entries(NIVELES).map(([value, name]) => ({ name, value })))),
  async ejecutar(i, ctx) {
    const nivel = i.options.getString('nivel', true);
    if (nivel === 'mas18' && !esMas18(i.channel)) return avisoPrivado(i, 'El nivel +18 funciona solo en canales con restricción de edad.');
    const otra = partidas.enCanal(i.channelId);
    if (otra && !manda(i, otra, ctx)) return avisoPrivado(i, 'Ya hay una previa en este canal. La termina quien la creó o el staff.');
    if (otra) partidas.borrar(otra.id);
    const p = partidas.crear({
      canal: i.channelId, creador: i.user.id, nivel, numero: 0, ronda: 0, carta: null, fila: [], mazos: {}, puntos: new Map(),
      jugadores: new Map([[i.user.id, i.member.displayName]]),
    });
    return i.reply(sala(p));
  },
};

export default {
  id: 'previa',
  nombre: 'Previa',
  descripcion: 'Verdad o reto, yo nunca nunca y quién es más probable, con cartas propias',
  comandos: [comando, carta],
  componentes,
  tareas: [{ nombre: 'previas abandonadas', cada: 600_000, ejecutar: () => partidas.limpiar() }],
};
