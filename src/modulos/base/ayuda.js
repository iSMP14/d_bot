import { EmbedBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { tieneNivel } from '../../nucleo/permisos.js';
import { COLOR } from '../../nucleo/mensajeria.js';

export default {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('ayuda').setDescription('Muestra los comandos que puedes usar'),
  async ejecutar(i, { registro, ajustes }) {
    const embed = new EmbedBuilder().setColor(COLOR).setTitle('Comandos disponibles');
    for (const modulo of registro.activos()) {
      const suyos = (modulo.comandos ?? []).filter((c) => tieneNivel(i, c.nivel, ajustes));
      if (!suyos.length) continue;
      const detalle = suyos.map((c) => `\`/${c.datos.name}\` ${c.datos.description}`).join('\n');
      // Discord permite 1024 letras por módulo: si no caben las descripciones, van solo los nombres.
      const value = detalle.length <= 1024 ? detalle : suyos.map((c) => `\`/${c.datos.name}\``).join(' ');
      embed.addFields({ name: modulo.nombre, value });
    }
    await i.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
