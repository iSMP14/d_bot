import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client, Events, PermissionFlagsBits as P, PermissionsBitField } from 'discord.js';
import { DATA_DIR, leerEntorno } from './entorno.js';
import { log } from './nucleo/log.js';
import { abrirDb } from './nucleo/db.js';
import { crearAjustes } from './nucleo/ajustes.js';
import { crearRegistro } from './nucleo/registro.js';
import { crearBitacora } from './nucleo/mensajeria.js';
import { crearDespachador } from './nucleo/interacciones.js';
import { publicarComandos } from './nucleo/publicar.js';
import { iniciarTareas } from './nucleo/tareas.js';
import { modulos } from './modulos/index.js';

// Lo mínimo para los módulos actuales. Se amplía cuando un módulo nuevo lo necesite.
const PERMISOS_INVITACION = PermissionsBitField.resolve([
  P.ViewChannel, P.SendMessages, P.SendMessagesInThreads, P.EmbedLinks, P.AttachFiles, P.ReadMessageHistory, P.MentionEveryone,
  P.KickMembers, P.BanMembers, P.ModerateMembers, P.ManageMessages, P.ManageRoles,
  P.SendPolls, P.CreatePrivateThreads, P.ManageThreads,
  P.Connect, P.Speak, P.ManageChannels, P.MoveMembers, P.ManageGuild,
]);

async function iniciar() {
  const { token, guildId } = leerEntorno();
  const db = abrirDb(DATA_DIR);
  const ajustes = crearAjustes(db);
  const registro = crearRegistro(modulos, ajustes);
  const client = new Client({
    intents: registro.intents(),
    partials: registro.partials(),
    // Nada menciona a nadie salvo que se pida de forma explícita (ver enviarACanal).
    allowedMentions: { parse: [] },
  });

  const ctx = { client, db, guildId, ajustes, registro, log };
  ctx.bitacora = crearBitacora(ctx);

  const latido = join(DATA_DIR, 'latido');
  rmSync(latido, { force: true });
  const pulso = setInterval(() => {
    if (client.isReady()) writeFileSync(latido, '');
  }, 20_000);

  const detenerTareas = iniciarTareas(ctx, modulos);

  let cerrando = false;
  const cerrar = async (codigo) => {
    if (cerrando) return;
    cerrando = true;
    clearInterval(pulso);
    detenerTareas();
    for (const modulo of modulos) modulo.cerrar?.();
    await client.destroy();
    db.close();
    process.exitCode = codigo;
  };

  client.on(Events.Error, (err) => log.error({ err }, 'Error del cliente de Discord'));
  client.on(Events.InteractionCreate, crearDespachador(ctx));

  // Los eventos de un módulo solo corren si está activo y el evento es de este servidor.
  for (const modulo of modulos) {
    for (const { nombre, ejecutar } of modulo.eventos ?? []) {
      client.on(nombre, async (...args) => {
        const guild = args[0]?.guild ?? args[0]?.message?.guild ?? args[1]?.guild;
        if (guild?.id !== guildId || !ajustes.moduloActivo(modulo)) return;
        try {
          await ejecutar(ctx, ...args);
        } catch (err) {
          log.error({ err, modulo: modulo.id, evento: nombre }, 'Falló un evento');
        }
      });
    }
  }

  const preparar = async () => {
    try {
      await publicarComandos(ctx);
      log.info({ bot: client.user.tag, servidor: client.guilds.cache.get(guildId)?.name }, 'Bot listo');
    } catch (err) {
      log.error({ err }, 'No se pudieron publicar los comandos');
    }
  };

  client.once(Events.ClientReady, async () => {
    writeFileSync(latido, '');
    if (client.guilds.cache.has(guildId)) return preparar();
    const url = `https://discord.com/oauth2/authorize?client_id=${client.application.id}`
      + `&scope=bot+applications.commands&permissions=${PERMISOS_INVITACION}&guild_id=${guildId}`;
    log.warn(`El bot todavía no está en el servidor ${guildId}. Invítalo con: ${url}`);
  });
  client.on(Events.GuildCreate, (guild) => {
    if (guild.id === guildId) {
      ajustes.guardar('comandos:huella', null);
      return preparar();
    }
    log.warn({ servidor: guild.name }, 'Me agregaron a otro servidor: ahí no hago nada');
  });

  process.once('SIGINT', () => cerrar(0));
  process.once('SIGTERM', () => cerrar(0));

  try {
    await client.login(token);
  } catch (error) {
    await cerrar(1);
    throw error;
  }
}

process.on('unhandledRejection', (err) => log.error({ err }, 'Promesa sin manejar'));

iniciar().catch((err) => {
  const ayuda = {
    TokenInvalid: 'Discord rechazó el token. Revisa DISCORD_TOKEN.',
    DisallowedIntents: 'Falta activar un intent en el Developer Portal > Bot > Privileged Gateway Intents. Ver README.',
  };
  log.fatal(ayuda[err.code] ?? (/disallowed intents/i.test(err.message) ? ayuda.DisallowedIntents : err.message));
  process.exitCode = 1;
});
