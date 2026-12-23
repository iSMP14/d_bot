import { PermissionFlagsBits as P, PollLayoutType, SlashCommandBuilder } from 'discord.js';
import { permisosFaltantes } from '../../nucleo/mensajeria.js';
import { abrirRespuesta } from '../../nucleo/respuestas.js';

/** Separa por "|" o por comas. Discord admite entre 2 y 10 opciones de 55 caracteres. */
export function leerOpciones(texto) {
  const opciones = texto.split(texto.includes('|') ? '|' : ',').map((o) => o.trim()).filter(Boolean);
  if (opciones.length < 2 || opciones.length > 10) return { error: 'Escribe entre 2 y 10 opciones, separadas por comas o por |.' };
  const larga = opciones.find((o) => o.length > 55);
  if (larga) return { error: `Esta opción pasa los 55 caracteres: ${larga.slice(0, 80)}` };
  if (new Set(opciones.map((o) => o.toLowerCase())).size !== opciones.length) return { error: 'Hay opciones repetidas.' };
  return { opciones };
}

export default {
  nivel: 'todos',
  datos: new SlashCommandBuilder()
    .setName('encuesta').setDescription('Publica una encuesta en este canal')
    .addStringOption((o) => o.setName('pregunta').setDescription('Qué quieres preguntar').setMaxLength(300).setRequired(true))
    .addStringOption((o) => o.setName('opciones').setDescription('Separadas por comas. Ejemplo: LoL, Minecraft, Tarkov').setMaxLength(600).setRequired(true))
    .addIntegerOption((o) => o.setName('duracion').setDescription('24 horas si no eliges').addChoices(
      { name: '1 hora', value: 1 }, { name: '4 horas', value: 4 }, { name: '8 horas', value: 8 },
      { name: '24 horas', value: 24 }, { name: '3 días', value: 72 }, { name: '1 semana', value: 168 },
    ))
    .addBooleanOption((o) => o.setName('varias').setDescription('Permitir elegir más de una')),
  async ejecutar(i) {
    const responder = await abrirRespuesta(i);
    const { opciones, error } = leerOpciones(i.options.getString('opciones', true));
    if (error) return responder(error);
    // El bot no puede servir para escribir donde la persona no podría.
    if (!i.channel || permisosFaltantes(i.channel, i.member).length) return responder('No puedes escribir en este canal.');
    const faltan = permisosFaltantes(i.channel, i.guild.members.me);
    if (!i.channel.permissionsFor(i.guild.members.me)?.has(P.SendPolls)) faltan.push('Crear encuestas');
    if (faltan.length) return responder(`Me faltan permisos aquí: ${faltan.join(', ')}.`);
    await i.channel.send({
      content: `Encuesta de ${i.user}`,
      allowedMentions: { parse: [] },
      poll: {
        question: { text: i.options.getString('pregunta', true) },
        answers: opciones.map((text) => ({ text })),
        duration: i.options.getInteger('duracion') ?? 24,
        allowMultiselect: i.options.getBoolean('varias') ?? false,
        layoutType: PollLayoutType.Default,
      },
    });
    return responder('Encuesta publicada.');
  },
};
