import { Readable } from 'node:stream';
import {
  createAudioPlayer, createAudioResource, entersState, joinVoiceChannel, StreamType, VoiceConnectionStatus as Estado,
} from '@discordjs/voice';

/**
 * Entra al canal y devuelve { sonar(buffer), salir() }.
 * Los clips ya vienen en Opus: se mandan tal cual, sin ffmpeg ni conversión.
 */
async function conectar(canal, { log, alCortarse }) {
  const conexion = joinVoiceChannel({
    channelId: canal.id, guildId: canal.guild.id, adapterCreator: canal.guild.voiceAdapterCreator, selfDeaf: true,
  });
  let saliendo = false;
  const salir = () => {
    if (saliendo) return;
    saliendo = true;
    reproductor.stop(true);
    if (conexion.state.status !== Estado.Destroyed) conexion.destroy();
  };
  const reproductor = createAudioPlayer();
  reproductor.on('error', (err) => log.warn({ err }, 'Falló un clip de Hitster'));
  conexion.on('error', (err) => log.warn({ err }, 'Falló la conexión de voz'));
  conexion.on('stateChange', async (_, ahora) => {
    if (saliendo) return;
    if (ahora.status === Estado.Destroyed) {
      saliendo = true;
      alCortarse();
      return;
    }
    if (ahora.status !== Estado.Disconnected) return;
    // Si lo movieron de canal, se reconecta solo; si lo echaron, la partida termina.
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
    sonar: (datos) => reproductor.play(createAudioResource(Readable.from([datos]), { inputType: StreamType.OggOpus })),
    salir,
  };
}

// Objeto y no función suelta para poder reemplazarlo en los tests.
export const voz = { conectar };
