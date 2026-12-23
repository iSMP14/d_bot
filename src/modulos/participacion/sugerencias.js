import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder,
} from 'discord.js';
import { COLOR, permisosFaltantes } from '../../nucleo/mensajeria.js';
import { tieneNivel } from '../../nucleo/permisos.js';
import { abrirRespuesta, avisoPrivado } from '../../nucleo/respuestas.js';
import { unico } from '../../nucleo/util.js';

export function almacen(db) {
  const crear = db.prepare('INSERT INTO sugerencias (autor, texto, creada) VALUES (?, ?, ?)');
  const borrar = db.prepare('DELETE FROM sugerencias WHERE id = ?');
  const ver = db.prepare('SELECT * FROM sugerencias WHERE id = ?');
  const voto = db.prepare('SELECT valor FROM sugerencia_votos WHERE sugerencia = ? AND usuario = ?');
  const votar = db.prepare(`INSERT INTO sugerencia_votos VALUES (?, ?, ?)
    ON CONFLICT (sugerencia, usuario) DO UPDATE SET valor = excluded.valor`);
  const quitar = db.prepare('DELETE FROM sugerencia_votos WHERE sugerencia = ? AND usuario = ?');
  const total = db.prepare('SELECT COUNT(*) AS n FROM sugerencia_votos WHERE sugerencia = ? AND valor = ?');
  const resolver = db.prepare("UPDATE sugerencias SET estado = ?, resuelta_por = ? WHERE id = ? AND estado = 'abierta'");
  return {
    crear: (autor, texto) => Number(crear.run(autor, texto, Date.now()).lastInsertRowid),
    borrar: (id) => borrar.run(id),
    ver: (id) => ver.get(id) ?? null,
    votar(id, usuario, valor) {
      if (voto.get(id, usuario)?.valor === valor) quitar.run(id, usuario);
      else votar.run(id, usuario, valor);
    },
    votos: (id) => ({ favor: total.get(id, 1).n, contra: total.get(id, -1).n }),
    resolver: (id, estado, por) => resolver.run(estado, por, id).changes === 1,
  };
}

function mensaje(s, { favor, contra }) {
  const abierta = s.estado === 'abierta';
  const embed = new EmbedBuilder().setColor({ aprobada: 0x3ba55c, rechazada: 0xed4245 }[s.estado] ?? COLOR)
    .setTitle(`Sugerencia ${s.id}${abierta ? '' : `: ${s.estado}`}`).setDescription(s.texto)
    .addFields({ name: 'De', value: `<@${s.autor}>`, inline: true });
  if (!abierta) embed.addFields({ name: 'Respondió', value: `<@${s.resuelta_por}>`, inline: true });
  const boton = (accion, label, style) => new ButtonBuilder()
    .setCustomId(`participacion:${accion}:${s.id}`).setLabel(label).setStyle(style).setDisabled(!abierta);
  return {
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(
      boton('favor', `A favor (${favor})`, ButtonStyle.Success), boton('contra', `En contra (${contra})`, ButtonStyle.Danger),
      boton('aprobar', 'Aprobar', ButtonStyle.Secondary), boton('rechazar', 'Rechazar', ButtonStyle.Secondary),
    )],
    allowedMentions: { parse: [] },
  };
}

export default {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('sugerir').setDescription('Manda una sugerencia para el servidor')
    .addStringOption((o) => o.setName('idea').setDescription('Tu sugerencia').setMaxLength(1500).setRequired(true)),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const id = ctx.ajustes.canal('sugerencias');
    const canal = id && await i.guild.channels.fetch(id).catch(() => null);
    if (!canal || permisosFaltantes(canal, i.guild.members.me, { embed: true }).length) {
      return responder('Las sugerencias no están disponibles. El staff tiene que elegir el canal con `/config canal`.');
    }
    const bd = unico(ctx.db, almacen);
    const n = bd.crear(i.user.id, i.options.getString('idea', true));
    try {
      const m = await canal.send(mensaje(bd.ver(n), { favor: 0, contra: 0 }));
      return await responder(`Sugerencia ${n} enviada: ${m.url}`);
    } catch (error) {
      bd.borrar(n);
      throw error;
    }
  },
};

const votar = (valor) => ({
  nivel: 'todos',
  async ejecutar(i, ctx, [id]) {
    const bd = unico(ctx.db, almacen);
    const s = bd.ver(Number(id));
    if (s?.estado !== 'abierta') return avisoPrivado(i, 'Esta sugerencia ya se respondió.');
    bd.votar(s.id, i.user.id, valor);
    return i.update(mensaje(s, bd.votos(s.id)));
  },
});

const resolver = (estado) => ({
  // Lo ven todos, así que se revisa a mano para responder algo más claro.
  nivel: 'todos',
  async ejecutar(i, ctx, [id]) {
    if (!tieneNivel(i, 'staff', ctx.ajustes)) return avisoPrivado(i, 'Eso lo responde el staff. Tú puedes votar.');
    const bd = unico(ctx.db, almacen);
    if (!bd.resolver(Number(id), estado, i.user.id)) return avisoPrivado(i, 'Esta sugerencia ya se respondió.');
    return i.update(mensaje(bd.ver(Number(id)), bd.votos(Number(id))));
  },
});

export const botones = {
  favor: votar(1), contra: votar(-1), aprobar: resolver('aprobada'), rechazar: resolver('rechazada'),
};
