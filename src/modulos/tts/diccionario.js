// Cómo se leen las abreviaciones y el slang del chat. La clave va en minúsculas y se compara palabra por palabra.
// Para sumar una, agrégala acá.
export const DICCIONARIO = {
  q: 'que', k: 'que', ke: 'que', qe: 'que',
  xq: 'porque', pq: 'porque', porq: 'porque', xk: 'porque', pk: 'porque',
  x: 'por', xfa: 'por favor', xfavor: 'por favor', pls: 'por favor', plis: 'por favor', plz: 'por favor',
  tb: 'también', tmb: 'también', tbn: 'también', tmbn: 'también',
  d: 'de', dl: 'del', sq: 'es que', ps: 'pues', pz: 'pues', pos: 'pues',
  bn: 'bien', bno: 'bueno', wena: 'buena', wenas: 'buenas', bkn: 'bacán',
  grax: 'gracias', grx: 'gracias', grs: 'gracias', thx: 'gracias',
  msj: 'mensaje', msjs: 'mensajes', dsp: 'después', dps: 'después', cdo: 'cuando', dnd: 'dónde',
  aki: 'aquí', aka: 'acá', vdd: 'verdad', mñn: 'mañana', hr: 'hora', hrs: 'horas', min: 'minutos', seg: 'segundos',
  nose: 'no sé', ns: 'no sé', nc: 'no cacho', ntp: 'no te preocupes', npi: 'ni idea', nd: 'nada',
  tqm: 'te quiero mucho', tkm: 'te quiero mucho', ily: 'te amo', bb: 'bebé', amix: 'amigos',
  wn: 'weón', won: 'weón', weon: 'weón', hueon: 'weón', wna: 'weona', wns: 'weones',
  ql: 'culiao', ctm: 'ce te eme', csm: 'ce ese eme', hdp: 'hache de pe', ptm: 'pe te eme',
  xd: 'equis de', xdd: 'equis de', xddd: 'equis de', omg: 'oh por dios',
  gg: 'ge ge', ez: 'easy', ggwp: 'ge ge, wel plei', wp: 'wel plei', afk: 'a efe ka', brb: 'ya vuelvo',
  ok: 'okey',
};

// "jajaja", "jsjsjs", "jajsjajs", "JAJAJ": todas se leen como una risa corta.
export const RISA = /^(?:j+[aeiou]+|j+s+|s+j+)+j*$/i;

/** Cambia las palabras del chat por como se dicen. */
export function decirComo(texto) {
  return texto.replace(/[\p{L}\p{N}]+/gu, (p) => {
    const clave = p.toLowerCase();
    if (p.length >= 4 && RISA.test(p)) return 'jajaja';
    return Object.hasOwn(DICCIONARIO, clave) ? DICCIONARIO[clave] : p;
  });
}
