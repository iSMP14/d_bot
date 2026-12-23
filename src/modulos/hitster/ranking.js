import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { abrirRespuesta } from '../../nucleo/respuestas.js';
import { plural, transaccion, unico } from '../../nucleo/util.js';

/** Solo cuentan las partidas que terminan. El acierto es de quien propuso el lugar, no de quien confirmó. */
export function almacen(db) {
  const sumar = db.prepare(`INSERT INTO hitster (usuario, partidas, ganadas, aciertos, intentos) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (usuario) DO UPDATE SET partidas = partidas + excluded.partidas, ganadas = ganadas + excluded.ganadas,
      aciertos = aciertos + excluded.aciertos, intentos = intentos + excluded.intentos`);
  const mejores = db.prepare(`SELECT * FROM hitster WHERE partidas > 0
    ORDER BY ganadas DESC, aciertos DESC, partidas, usuario LIMIT 10`);
  return {
    /** `ganador` es 0, 1 o null si empataron. */
    guardar: (equipos, puntos, ganador) => transaccion(db, () => {
      equipos.forEach((e, n) => e.forEach((u) => sumar.run(u, 1, Number(n === ganador), 0, 0)));
      for (const [u, x] of puntos) sumar.run(u, 0, 0, x.aciertos, x.intentos);
    }),
    mejores: () => mejores.all(),
  };
}

export const comando = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('ranking-hitster').setDescription('Quiénes ganan más en Hitster'),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i, { publica: true });
    const lista = unico(ctx.db, almacen).mejores();
    if (!lista.length) return responder('Todavía no termina ninguna partida. Empieza una con `/hitster`.');
    return responder({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle('Ranking de Hitster')
      .setDescription(lista.map((f, n) => [
        `**${n + 1}.** <@${f.usuario}>`, `${plural(f.ganadas, 'victoria', 'victorias')} de ${plural(f.partidas, 'partida', 'partidas')}`,
        ...(f.intentos ? [`${Math.round((f.aciertos / f.intentos) * 100)}% de aciertos`] : []),
      ].join(' · ')).join('\n'))
      .setFooter({ text: 'Cuenta quien jugó 3 canciones o más. El acierto es de quien elige el lugar.' })] });
  },
};
