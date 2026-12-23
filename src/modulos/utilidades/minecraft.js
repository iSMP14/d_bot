import { resolveSrv } from 'node:dns/promises';
import { connect } from 'node:net';
import { EmbedBuilder, escapeMarkdown, SlashCommandBuilder } from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { abrirRespuesta } from '../../nucleo/respuestas.js';

const MAX_RESPUESTA = 1 << 20;

function varint(n) {
  const b = [];
  let v = n >>> 0;
  do { b.push((v & 0x7f) | (v > 0x7f ? 0x80 : 0)); v >>>= 7; } while (v);
  return Buffer.from(b);
}
/** Devuelve [valor, posición siguiente], o null si todavía faltan bytes. */
function leerVarint(buf, pos) {
  let valor = 0;
  for (let n = 0; n < 5; n++) {
    if (pos + n >= buf.length) return null;
    valor |= (buf[pos + n] & 0x7f) << (7 * n);
    if (!(buf[pos + n] & 0x80)) return [valor, pos + n + 1];
  }
  throw new Error('Respuesta inválida');
}
const paquete = (...partes) => { const c = Buffer.concat(partes); return Buffer.concat([varint(c.length), c]); };

/** Consulta de estado de Minecraft Java (Server List Ping). */
export function consultar(host, puerto, plazo = 5000) {
  return new Promise((resolve, reject) => {
    const s = connect({ host, port: puerto });
    let buf = Buffer.alloc(0);
    const fin = (error, datos) => { clearTimeout(reloj); s.destroy(); if (error) reject(error); else resolve(datos); };
    // Un plazo total, no por inactividad: así nadie lo mantiene abierto mandando de a poco.
    const reloj = setTimeout(() => fin(new Error('Sin respuesta')), plazo);
    s.once('error', fin);
    s.once('close', () => fin(new Error('Conexión cerrada')));
    s.once('connect', () => {
      const h = Buffer.from(host);
      const p = Buffer.alloc(2);
      p.writeUInt16BE(puerto);
      s.write(Buffer.concat([paquete(varint(0), varint(-1), varint(h.length), h, p, varint(1)), paquete(varint(0))]));
    });
    s.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      if (buf.length > MAX_RESPUESTA) return fin(new Error('Respuesta muy grande'));
      try {
        const largo = leerVarint(buf, 0);
        if (!largo || buf.length < largo[1] + largo[0]) return undefined;
        const id = leerVarint(buf, largo[1]);
        const texto = leerVarint(buf, id[1]);
        return fin(null, JSON.parse(buf.subarray(texto[1], texto[1] + texto[0]).toString('utf8')));
      } catch (error) {
        return fin(error);
      }
    });
  });
}

async function direccion(texto) {
  const [host, puerto] = texto.split(':');
  if (puerto) return [host, Number(puerto)];
  const [srv] = await resolveSrv(`_minecraft._tcp.${host}`).catch(() => []);
  return srv ? [srv.name, srv.port] : [host, 25565];
}

/** "Survival=mc.ejemplo.cl, Create=mc.ejemplo.cl:25566". El nombre es opcional: sin él se muestra la dirección. */
export function leerServidores(texto = '') {
  return texto.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 10).map((x) => {
    const n = x.indexOf('=');
    const lugar = x.slice(n + 1).trim();
    return { nombre: (n > 0 && x.slice(0, n).trim()) || lugar, lugar };
  });
}

const limpio = (x) => escapeMarkdown(String(x).replace(/§./g, ''));

async function resumen({ nombre, lugar }, ctx) {
  try {
    const e = await consultar(...await direccion(lugar));
    const gente = (e.players?.sample ?? []).map((p) => limpio(p.name)).filter(Boolean);
    return { name: `🟢 ${nombre}`.slice(0, 256), value: [
      `**En línea:** ${e.players?.online ?? 0} de ${e.players?.max ?? '?'}`,
      `**Versión:** ${limpio(e.version?.name ?? 'sin dato').slice(0, 100)}`,
      ...(gente.length ? [`**Jugando:** ${gente.join(', ')}`] : []),
    ].join('\n').slice(0, 1024) };
  } catch (err) {
    ctx.log.info({ err: err.message, servidor: nombre }, 'Minecraft no respondió');
    return { name: `🔴 ${nombre}`.slice(0, 256), value: 'Apagado o no responde.' };
  }
}

export default {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('minecraft').setDescription('Estado de los servidores de Minecraft y quién está jugando'),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i, { publica: true });
    // Las direcciones van en el entorno y no en un comando, para que nadie use al bot para explorar la red de la casa.
    const servidores = leerServidores(process.env.MINECRAFT_HOST);
    if (!servidores.length) return responder('Falta configurar `MINECRAFT_HOST` en Dokploy.');
    return responder({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle('Minecraft')
      .addFields(await Promise.all(servidores.map((s) => resumen(s, ctx))))] });
  },
};
