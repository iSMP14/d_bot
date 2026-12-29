import { spawn } from 'node:child_process';

export const NORMAL = { graves: 0, tono: 100, velocidad: 100 };
export const EFECTOS = {
  normal: { nombre: 'Normal', ...NORMAL },
  graves: { nombre: 'Más graves', ...NORMAL, graves: 10 },
  nightcore: { nombre: 'Nightcore', graves: 0, tono: 125, velocidad: 125 },
  lento: { nombre: 'Lento', graves: 0, tono: 85, velocidad: 85 },
};

/** Filtros de ffmpeg. desde va en segundos de la canción original; tono, velocidad y volumen, en porcentaje. */
export function filtros({ desde = 0, volumen = 100, graves = 0, tono = 100, velocidad = 100 }) {
  return [
    // Cortar con un filtro y no con -ss: la entrada es un pipe y ahí no se puede retroceder ni saltar.
    desde > 0 && `atrim=start=${desde},asetpts=PTS-STARTPTS`,
    'aresample=48000',
    graves > 0 && `bass=g=${graves}`,
    // Cambiar la frecuencia mueve tono y velocidad juntos; atempo compensa la velocidad.
    tono !== 100 && `asetrate=${480 * tono},aresample=48000`,
    tono !== velocidad && `atempo=${velocidad / tono}`,
    volumen !== 100 && `volume=${volumen / 100}`,
    (volumen > 100 || graves > 0) && 'alimiter=level=false',
  ].filter(Boolean).join(',');
}

// Objeto y no función suelta para poder reemplazarla en los tests.
export const ffmpeg = {
  /** Flujo Ogg Opus listo para Discord. Si nadie lo sigue leyendo, ffmpeg se cierra. */
  convertir(datos, opciones) {
    const p = spawn('ffmpeg', [
      '-v', 'error', '-i', 'pipe:0', '-vn', '-af', filtros(opciones), '-ac', '2', '-c:a', 'libopus', '-b:a', '128k', '-f', 'ogg', 'pipe:1',
    ], { stdio: ['pipe', 'pipe', 'ignore'] });
    p.on('error', (err) => p.stdout.destroy(err));
    p.stdout.on('close', () => p.kill('SIGKILL'));
    // Al saltar la canción se corta la entrada a medio escribir: es lo esperado.
    p.stdin.on('error', () => {});
    p.stdin.end(datos);
    return p.stdout;
  },
};
