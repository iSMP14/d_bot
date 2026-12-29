import { Readable } from 'node:stream';
import { PermissionFlagsBits as P } from 'discord.js';
import {
  AudioPlayerStatus, createAudioPlayer, createAudioResource, entersState, joinVoiceChannel, StreamType,
  VoiceConnectionStatus as Estado,
} from '@discordjs/voice';

const NECESARIOS = [[P.ViewChannel, 'Ver canal'], [P.Connect, 'Conectar'], [P.Speak, 'Hablar']];

export const faltantesVoz = (canal, bot) => {
  const permisos = canal.permissionsFor(bot);
  return NECESARIOS.filter(([b]) => !permisos?.has(b)).map(([, n]) => n);
};

// Un bot solo puede estar en un canal de voz por servidor: Hitster, el TTS y la música se turnan.
let ocupado = null;

/**
 * Entra al canal y devuelve { sonar(audio, tipo), pausar(), seguir(), transcurrido(), parar(), salir() }. sonar termina cuando acaba el audio.
 * audio es un Buffer o un flujo. Por defecto ya viene en Opus y se manda tal cual; con StreamType.Arbitrary lo convierte ffmpeg.
 */
async function conectar(canal, { log, alCortarse, quien }) {
  if (ocupado) throw new Error(`La voz está ocupada con ${ocupado.quien}`);
  const conexion = joinVoiceChannel({
    channelId: canal.id, guildId: canal.guild.id, adapterCreator: canal.guild.voiceAdapterCreator, selfDeaf: true,
  });
  const yo = { quien, canal: canal.id };
  ocupado = yo;
  let saliendo = false;
  const salir = () => {
    if (ocupado === yo) ocupado = null;
    if (saliendo) return;
    saliendo = true;
    reproductor.stop(true);
    if (conexion.state.status !== Estado.Destroyed) conexion.destroy();
  };
  let recurso = null;
  const reproductor = createAudioPlayer();
  reproductor.on('error', (err) => log.warn({ err, quien }, 'Falló un audio'));
  conexion.on('error', (err) => log.warn({ err }, 'Falló la conexión de voz'));
  conexion.on('stateChange', async (_, ahora) => {
    if (saliendo) return;
    if (ahora.status === Estado.Destroyed) {
      salir();
      alCortarse();
      return;
    }
    if (ahora.status !== Estado.Disconnected) return;
    // Si lo movieron de canal, se reconecta solo; si lo echaron, se corta.
    try {
      await Promise.race([entersState(conexion, Estado.Signalling, 5000), entersState(conexion, Estado.Connecting, 5000)]);
    } catch {
      if (saliendo) return;
      salir();
      alCortarse();
    }
  });
  try {
    await entersState(conexion, Estado.Ready, 15_000);
  } catch (error) {
    salir();
    throw error;
  }
  conexion.subscribe(reproductor);
  return {
    sonar: (datos, inputType = StreamType.OggOpus) => new Promise((listo) => {
      const flujo = datos instanceof Readable ? datos : Readable.from([datos]);
      if (saliendo) {
        flujo.destroy();
        return listo();
      }
      reproductor.once(AudioPlayerStatus.Idle, listo);
      recurso = createAudioResource(flujo, { inputType });
      reproductor.play(recurso);
    }),
    pausar: () => reproductor.pause(),
    seguir: () => reproductor.unpause(),
    /** Milisegundos que se han escuchado del último audio, sin contar las pausas. */
    transcurrido: () => recurso?.playbackDuration ?? 0,
    /** Corta el audio que suena; su sonar termina de inmediato. */
    parar: () => reproductor.stop(true),
    salir,
  };
}

// Objeto y no funciones sueltas para poder reemplazarlas en los tests.
export const voz = { conectar, ocupado: () => ocupado };
