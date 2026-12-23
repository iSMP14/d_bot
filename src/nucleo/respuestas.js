import { MessageFlags } from 'discord.js';

const normalizar = (r) => ({ allowedMentions: { parse: [] }, ...(typeof r === 'string' ? { content: r } : r) });

/** Difiere de inmediato (Discord da 3 segundos) y devuelve la función para responder. Privada por defecto. */
export async function abrirRespuesta(i, { publica = false } = {}) {
  await i.deferReply(publica ? {} : { flags: MessageFlags.Ephemeral });
  return (contenido, components) => i.editReply({ ...normalizar(contenido), ...(components ? { components } : {}) });
}

/** Respuesta privada de un solo paso, para lo que no espera nada. */
export const avisoPrivado = (i, contenido) => i.reply({ ...normalizar(contenido), flags: MessageFlags.Ephemeral });

/** Actualiza el mensaje donde está el botón o menú que se usó. */
export const actualizar = (i, contenido) => i.update(normalizar(contenido));
