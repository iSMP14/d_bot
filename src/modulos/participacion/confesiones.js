import {
  LabelBuilder, ModalBuilder, SlashCommandBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import { enviarACanal, permisosFaltantes } from '../../nucleo/mensajeria.js';
import { abrirRespuesta } from '../../nucleo/respuestas.js';

const ESPERA_MS = 10 * 60_000;
// ponytail: en memoria, un reinicio libera la espera; pasarla a la base si alguien abusa.
const ultima = new Map();

async function canalDeConfesiones(i, ctx) {
  const id = ctx.ajustes.canal('confesiones');
  const canal = id && await i.guild.channels.fetch(id).catch(() => null);
  return canal && !permisosFaltantes(canal, i.guild.members.me, { embed: true }).length ? canal : null;
}

export default {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('confesar').setDescription('Manda una confesión anónima al canal de confesiones'),
  async ejecutar(i) {
    return i.showModal(new ModalBuilder().setCustomId('participacion:confesion').setTitle('Confesión anónima').addLabelComponents(
      new LabelBuilder().setLabel('Tu confesión').setDescription('Sale sin tu nombre, pero el staff puede ver quién la mandó')
        .setTextInputComponent(new TextInputBuilder().setCustomId('texto').setStyle(TextInputStyle.Paragraph).setMaxLength(1500).setRequired(true)),
    ));
  },
};

export const recibirConfesion = {
  nivel: 'todos',
  async ejecutar(i, ctx) {
    const responder = await abrirRespuesta(i);
    const texto = i.fields.getTextInputValue('texto').trim();
    if (!texto) return responder('La confesión está vacía.');
    const falta = (ultima.get(i.user.id) ?? 0) + ESPERA_MS - Date.now();
    if (falta > 0) return responder(`Espera ${Math.ceil(falta / 60_000)} min para mandar otra.`);
    const canal = await canalDeConfesiones(i, ctx);
    if (!canal) return responder('Las confesiones no están disponibles. El staff tiene que elegir el canal con `/config canal`.');
    // Se manda al canal y no como respuesta, para que el mensaje no quede ligado a quien lo escribió.
    const m = await enviarACanal(canal, { embed: true, titulo: 'Confesión anónima', texto });
    ultima.set(i.user.id, Date.now());
    await responder(`Confesión enviada: ${m.url}`);
    return ctx.bitacora('Confesión anónima', `${i.user} mandó ${m.url}:\n${texto}`);
  },
};
