import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { COLOR } from '../../nucleo/mensajeria.js';
import { abrirRespuesta } from '../../nucleo/respuestas.js';

export async function pedirJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`${new URL(url).host} respondió ${r.status}`);
  return r.json();
}

const pesos = (n) => new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 2 }).format(n);
const INDICADORES = { uf: 'UF', dolar: 'Dólar observado', euro: 'Euro', utm: 'UTM' };
let guardado = { hasta: 0 };

/** Si el servicio externo falla se responde en simple: no es un error del bot. */
const conServicio = (nombre, fn) => async (i, ctx) => {
  const responder = await abrirRespuesta(i, { publica: true });
  try {
    return await responder(await fn(i));
  } catch (err) {
    ctx.log.warn({ err }, `Falló ${nombre}`);
    return responder(`${nombre} no está respondiendo. Prueba en un rato.`);
  }
};

export const indicadores = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('indicadores').setDescription('Dólar, UF, euro y UTM de hoy'),
  ejecutar: conServicio('mindicador.cl', async () => {
    if (guardado.hasta < Date.now()) guardado = { datos: await pedirJson('https://mindicador.cl/api'), hasta: Date.now() + 3_600_000 };
    const { datos } = guardado;
    return { embeds: [new EmbedBuilder().setColor(COLOR).setTitle('Indicadores')
      .addFields(Object.entries(INDICADORES).filter(([k]) => Number.isFinite(datos[k]?.valor))
        .map(([k, name]) => ({ name, value: pesos(datos[k].valor), inline: true })))
      .setFooter({ text: 'Fuente: mindicador.cl' })] };
  }),
};

// Códigos WMO que usa Open-Meteo.
const CIELO = [
  [0, 'Despejado'], [2, 'Algo nublado'], [3, 'Nublado'], [48, 'Neblina'], [57, 'Llovizna'], [67, 'Lluvia'],
  [77, 'Nieve'], [82, 'Chubascos'], [86, 'Chubascos de nieve'], [99, 'Tormenta eléctrica'],
];
export const cielo = (codigo) => CIELO.find(([tope]) => codigo <= tope)?.[1] ?? 'Sin dato';

export const clima = {
  nivel: 'todos',
  datos: new SlashCommandBuilder().setName('clima').setDescription('El clima ahora en una ciudad')
    .addStringOption((o) => o.setName('ciudad').setDescription('Santiago si no eliges').setMaxLength(80)),
  ejecutar: conServicio('Open-Meteo', async (i) => {
    const ciudad = i.options.getString('ciudad') ?? 'Santiago de Chile';
    const { results } = await pedirJson(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=es&name=${encodeURIComponent(ciudad)}`);
    const l = results?.[0];
    if (!l) return 'No encontré esa ciudad.';
    const { current: c, daily: d } = await pedirJson(`https://api.open-meteo.com/v1/forecast?latitude=${l.latitude}&longitude=${l.longitude}`
      + '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m'
      + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1');
    return { embeds: [new EmbedBuilder().setColor(COLOR)
      .setTitle([l.name, l.admin1, l.country].filter(Boolean).join(', ').slice(0, 256))
      .setDescription([
        `**${Math.round(c.temperature_2m)} °C**, ${cielo(c.weather_code).toLowerCase()}`,
        `Sensación de ${Math.round(c.apparent_temperature)} °C, viento de ${Math.round(c.wind_speed_10m)} km/h`,
        `Hoy: mínima ${Math.round(d.temperature_2m_min[0])} °C, máxima ${Math.round(d.temperature_2m_max[0])} °C, ${d.precipitation_probability_max[0] ?? 0}% de probabilidad de lluvia`,
      ].join('\n')).setFooter({ text: 'Fuente: Open-Meteo' })] };
  }),
};
