import { MessageFlags, SlashCommandBuilder } from 'discord.js';

export default {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('ping').setDescription('Revisa si el bot está respondiendo'),
  async ejecutar(i) {
    const desde = Math.floor((Date.now() - i.client.uptime) / 1000);
    const latencia = i.client.ws.ping >= 0 ? `${Math.round(i.client.ws.ping)} ms` : 'midiendo';
    await i.reply({
      content: `Funcionando. Latencia: ${latencia}. Encendido <t:${desde}:R>.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
