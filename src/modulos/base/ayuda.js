import { EmbedBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { tieneNivel } from '../../nucleo/permisos.js';
import { COLOR } from '../../nucleo/mensajeria.js';

export default {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('ayuda').setDescription('Muestra los comandos que puedes usar'),
  async ejecutar(i, { registro, ajustes }) {
    const embed = new EmbedBuilder().setColor(COLOR).setTitle('Comandos disponibles');
    for (const modulo of registro.activos()) {
      const lineas = (modulo.comandos ?? [])
        .filter((c) => tieneNivel(i, c.nivel, ajustes))
        .map((c) => `\`/${c.datos.name}\` ${c.datos.description}`);
      if (lineas.length) embed.addFields({ name: modulo.nombre, value: lineas.join('\n').slice(0, 1024) });
    }
    await i.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
