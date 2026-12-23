import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { COLOR, permisosFaltantes } from '../../nucleo/mensajeria.js';
import { abrirRespuesta } from '../../nucleo/respuestas.js';
import { ahoraEnChile, unico } from '../../nucleo/util.js';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const HORA_SALUDO = 9;

const bisiesto = (a) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
export const fechaValida = (dia, mes) => dia <= DIAS[mes - 1];

export function almacen(db) {
  // Al cambiar la fecha se olvida el saludo de este año.
  const guardar = db.prepare(`INSERT INTO cumples (usuario, dia, mes) VALUES (?, ?, ?)
    ON CONFLICT (usuario) DO UPDATE SET dia = excluded.dia, mes = excluded.mes`);
  const borrar = db.prepare('DELETE FROM cumples WHERE usuario = ?');
  const todos = db.prepare('SELECT * FROM cumples ORDER BY mes, dia');
  const pendientes = db.prepare('SELECT usuario FROM cumples WHERE mes = ? AND dia BETWEEN ? AND ? AND saludado IS NOT ?');
  const saludar = db.prepare('UPDATE cumples SET saludado = ? WHERE usuario = ?');
  return {
    guardar: (u, dia, mes) => guardar.run(u, dia, mes),
    borrar: (u) => borrar.run(u).changes === 1,
    todos: () => todos.all(),
    /** Quienes cumplen hoy. El 29 de febrero se saluda el 28 en los años que no son bisiestos. */
    pendientes({ anio, mes, dia }) {
      const hasta = mes === 2 && dia === 28 && !bisiesto(anio) ? 29 : dia;
      return pendientes.all(mes, dia, hasta, anio).map((f) => f.usuario);
    },
    saludado: (u, anio) => saludar.run(anio, u),
  };
}

const cumple = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('cumple').setDescription('Cumpleaños del servidor')
    .addSubcommand((s) => s.setName('guardar').setDescription('Guarda el tuyo. No se pide el año')
      .addIntegerOption((o) => o.setName('dia').setDescription('Día').setMinValue(1).setMaxValue(31).setRequired(true))
      .addIntegerOption((o) => o.setName('mes').setDescription('Mes').setRequired(true)
        .addChoices(...MESES.map((name, n) => ({ name, value: n + 1 })))))
    .addSubcommand((s) => s.setName('borrar').setDescription('Borra el tuyo'))
    .addSubcommand((s) => s.setName('lista').setDescription('Muestra los próximos')),
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const bd = unico(ctx.db, almacen);
    const sub = i.options.getSubcommand();
    if (sub === 'guardar') {
      const dia = i.options.getInteger('dia', true);
      const mes = i.options.getInteger('mes', true);
      if (!fechaValida(dia, mes)) return responder(`${MESES[mes - 1]} no tiene día ${dia}.`);
      bd.guardar(i.user.id, dia, mes);
      return responder(`Guardado: ${dia} de ${MESES[mes - 1]}.${ctx.ajustes.canal('cumples') ? '' : ' Falta que el staff elija el canal de cumpleaños para que se salude.'}`);
    }
    if (sub === 'borrar') return responder(bd.borrar(i.user.id) ? 'Borré tu cumpleaños.' : 'No tenía tu cumpleaños.');

    const hoy = ahoraEnChile();
    // Los que ya pasaron este año van al final.
    const clave = (c) => c.mes * 100 + c.dia;
    const orden = (c) => clave(c) + (clave(c) < clave(hoy) ? 10_000 : 0);
    const lista = bd.todos().sort((a, b) => orden(a) - orden(b)).slice(0, 15);
    if (!lista.length) return responder('Todavía no hay cumpleaños. Guarda el tuyo con `/cumple guardar`.');
    return responder({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle('Próximos cumpleaños')
      .setDescription(lista.map((c) => `**${c.dia} de ${MESES[c.mes - 1]}:** <@${c.usuario}>`).join('\n'))] });
  },
};

export async function saludarCumples(ctx, guild, hoy = ahoraEnChile()) {
  if (hoy.hora < HORA_SALUDO) return;
  const id = ctx.ajustes.canal('cumples');
  if (!id) return;
  const bd = unico(ctx.db, almacen);
  const pendientes = bd.pendientes(hoy);
  if (!pendientes.length) return;
  const canal = await guild.channels.fetch(id).catch(() => null);
  if (!canal || permisosFaltantes(canal, guild.members.me).length) return;
  for (const usuario of pendientes) {
    const sigue = await guild.members.fetch(usuario).catch(() => null);
    // Se marca antes de enviar: mejor perder un saludo que repetirlo cada diez minutos.
    bd.saludado(usuario, hoy.anio);
    if (sigue) await canal.send({ content: `¡Feliz cumpleaños <@${usuario}>! 🎂`, allowedMentions: { users: [usuario] } });
  }
}

export default {
  id: 'cumples',
  nombre: 'Cumpleaños',
  descripcion: 'Guarda los cumpleaños y saluda a las 9:00',
  canales: [{ clave: 'cumples', nombre: 'Cumpleaños' }],
  comandos: [cumple],
  tareas: [{ nombre: 'saludos', cada: 600_000, ejecutar: saludarCumples }],
};
