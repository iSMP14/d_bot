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

export default {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('minecraft').setDescription('Estado del servidor de Minecraft y quién está jugando'),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i, { publica: true });
    // La dirección va en el entorno y no en un comando, para que nadie use al bot para explorar la red de la casa.
    const texto = process.env.MINECRAFT_HOST?.trim();
    if (!texto) return responder('Falta configurar `MINECRAFT_HOST` en Dokploy.');
    let e;
    try {
      e = await consultar(...await direccion(texto));
    } catch (err) {
      ctx.log.info({ err: err.message }, 'Minecraft no respondió');
      return responder('El servidor está apagado o no responde.');
    }
    const gente = (e.players?.sample ?? []).map((p) => escapeMarkdown(String(p.name).replace(/§./g, ''))).filter(Boolean);
    return responder({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle('Minecraft')
      .setDescription([
        `**En línea:** ${e.players?.online ?? 0} de ${e.players?.max ?? '?'}`,
        `**Versión:** ${escapeMarkdown(String(e.version?.name ?? 'sin dato')).slice(0, 100)}`,
        ...(gente.length ? [`**Jugando:** ${gente.join(', ').slice(0, 1500)}`] : []),
      ].join('\n'))] });
  },
};
