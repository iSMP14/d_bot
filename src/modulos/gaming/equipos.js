import { EmbedBuilder, escapeMarkdown, SlashCommandBuilder } from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { abrirRespuesta } from '../../nucleo/respuestas.js';
import { barajar } from '../../nucleo/util.js';

/** Reparte parejo: ningún equipo tiene más de una persona de diferencia. */
export function repartir(personas, cantidad) {
  const equipos = Array.from({ length: cantidad }, () => []);
  barajar(personas).forEach((p, n) => equipos[n % cantidad].push(p));
  return equipos;
}

export default {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('equipos').setDescription('Arma equipos al azar con tu canal de voz o con una lista')
    .addIntegerOption((o) => o.setName('cantidad').setDescription('Cuántos equipos. 2 si no eliges').setMinValue(2).setMaxValue(10))
    .addStringOption((o) => o.setName('personas').setDescription('Nombres separados por comas').setMaxLength(1000)),
  async ejecutar(i) {
    const cantidad = i.options.getInteger('cantidad') ?? 2;
    const texto = i.options.getString('personas');
    const personas = texto
      ? texto.split(',').map((p) => p.trim()).filter(Boolean).map((p) => escapeMarkdown(p.slice(0, 60)))
      : [...(i.member.voice?.channel?.members.values() ?? [])].filter((m) => !m.user.bot).map((m) => `${m}`);
    const problema = !personas.length ? 'Entra a un canal de voz o escribe los nombres en **personas**.'
      : personas.length < cantidad ? `Hay ${personas.length} y pediste ${cantidad} equipos.`
        : personas.length > 60 ? 'Son demasiadas personas, máximo 60.' : null;
    const responder = await abrirRespuesta(i, { publica: !problema });
    if (problema) return responder(problema);
    return responder({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle('Equipos')
      .addFields(repartir(personas, cantidad).map((e, n) => ({
        name: `Equipo ${n + 1}`, value: e.join('\n').slice(0, 1024), inline: true,
      })))] });
  },
};
