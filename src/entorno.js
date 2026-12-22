const ID_DISCORD = /^\d{17,20}$/;

/** Lee y valida las variables de entorno. Lanza un error con todo lo que falta. */
export function leerEntorno(env = process.env) {
  const token = env.DISCORD_TOKEN?.trim();
  const guildId = env.GUILD_ID?.trim();
  const problemas = [];
  if (!token) problemas.push('Falta DISCORD_TOKEN (Developer Portal > Bot > Reset Token).');
  if (!guildId) problemas.push('Falta GUILD_ID (el ID del servidor).');
  else if (!ID_DISCORD.test(guildId)) problemas.push('GUILD_ID no parece un ID de Discord.');
  if (problemas.length) throw new Error(problemas.join('\n'));
  return { token, guildId };
}

export const DATA_DIR = process.env.DATA_DIR?.trim() || './data';
