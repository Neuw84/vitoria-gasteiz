// Predicción oficial de Euskalmet para Vitoria-Gasteiz (XML abierto, sin clave).
const FEED = 'https://opendata.euskadi.eus/contenidos/prevision_tiempo/met_forecast/opendata/met_forecast.xml';
const DIRS = { norte: 0, nordeste: 45, noreste: 45, este: 90, sureste: 135, sudeste: 135, sur: 180, suroeste: 225, sudoeste: 225, oeste: 270, noroeste: 315 };

/** Traduce el texto del símbolo de Euskalmet a parámetros del cielo. */
export function interpret(text, outlook = '') {
  const t = text.toLowerCase(), o = [...t.matchAll(/(\d)\/8/g)].map((m) => +m[1]);
  const s = { cover: 0.15, cirrus: 0.2, rain: 0, fog: 0, tall: 0.35 };
  if (o.length) s.cover = o.reduce((a, b) => a + b) / o.length / 8;
  else if (/despejado|soleado/.test(t)) s.cover = 0.05;
  else if (/cubierto/.test(t)) s.cover = 1;
  else if (/muy nuboso/.test(t)) s.cover = 0.85;
  else if (/nuboso/.test(t)) s.cover = 0.55;
  if (/lluvia|llovizna|sirimiri|precipit/.test(t)) { s.cover = Math.max(s.cover, 0.9); s.rain = /fuerte|intensa/.test(t) ? 1 : 0.5; }
  if (/chubasco/.test(t)) { s.cover = 0.72; s.rain = 0.5; s.tall = 0.8; }
  if (/tormenta/.test(t)) { s.cover = 0.8; s.rain = 0.8; s.tall = 1; }
  if (/nieve/.test(t)) { s.cover = 0.92; s.rain = 0.4; }
  if (/niebla|bruma|neblina/.test(t)) { s.fog = 1; }
  if (/nubes altas|velado/.test(t)) { s.cirrus = 0.9; s.cover = Math.min(s.cover, 0.15); }
  const w = outlook.toLowerCase().match(/viento[^.]*?(nor[od]?este|noroeste|su[rd]o?este|norte|sur|este|oeste)[^.]*/);
  s.windDir = w ? DIRS[w[1]] ?? 315 : 315;
  s.windSpeed = w ? (/intens|fuerte|racha/.test(w[0]) ? 22 : 9) : 6;
  return s;
}

export async function forecast() {
  const r = await fetch(FEED, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('Euskalmet ' + r.status);
  const text = new TextDecoder('iso-8859-1').decode(await r.arrayBuffer());
  const x = new DOMParser().parseFromString(text.replace(/encoding=['"][^'"]+['"]/, ''), 'text/xml');
  return [...x.querySelectorAll('forecast')].map((f) => {
    const c = [...f.querySelectorAll('cityForecastData')].find((e) => e.getAttribute('cityCode') === '19');
    if (!c) return null;
    const [d, m, y] = f.getAttribute('forecastDate').split('/');
    const desc = c.querySelector('descriptions > es').textContent.trim();
    const outlook = [...f.children].find((e) => e.tagName === 'description')?.querySelector('es')?.textContent.trim() ?? '';
    return { iso: `${y}-${m}-${d}`, text: desc.split(':')[0], desc, outlook, min: c.querySelector('tempMin').textContent, max: c.querySelector('tempMax').textContent, sky: interpret(desc, outlook) };
  }).filter(Boolean);
}

// ---------------------------------------------------------------- por horas
// Euskalmet solo da un símbolo por día. El detalle horario sale de Open-Meteo (CC BY 4.0, sin clave, con CORS).
const HOURLY = 'https://api.open-meteo.com/v1/forecast?latitude=42.85&longitude=-2.67&timezone=Europe%2FMadrid&forecast_days=7'
  + '&hourly=cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation,visibility,wind_speed_10m,wind_direction_10m';
const clamp = (v) => Math.min(1, Math.max(0, v));

/** Respuesta de Open-Meteo → { 'AAAA-MM-DD': [24 cielos] }, con las nubes suavizadas entre horas vecinas. */
export function hours(json) {
  const h = json?.hourly, n = h?.time?.length ?? 0, out = {};
  const soft = (a) => a.map((v, i) => ((a[i - 1] ?? v ?? 0) + 2 * (v ?? 0) + (a[i + 1] ?? v ?? 0)) / 400);
  if (!n) return out;
  const low = soft(h.cloud_cover_low), mid = soft(h.cloud_cover_mid), high = soft(h.cloud_cover_high);
  for (let i = 0; i < n; i++) {
    const rain = clamp(Math.sqrt((h.precipitation[i] ?? 0) / 4));             // 1 mm/h = lluvia, 4 mm/h = fuerte
    let cover = 1 - (1 - low[i]) * (1 - mid[i]);                               // la capa volumétrica hace de nubes bajas y medias
    if (rain > .15) cover = Math.max(cover, .75);
    const sky = { cover, cirrus: .05 + .9 * high[i], rain, fog: clamp((8000 - (h.visibility[i] ?? 24000)) / 7000), tall: .35 + .5 * rain,
      windDir: h.wind_direction_10m[i] ?? 315, windSpeed: h.wind_speed_10m[i] ?? 6 };
    const [iso, t] = h.time[i].split('T');
    (out[iso] ??= [])[+t.slice(0, 2)] = sky;
  }
  return out;
}

/** Cielo de un instante (minutos desde medianoche), interpolado entre las dos horas que lo rodean. null si no hay datos. */
export function skyAt(table, iso, min) {
  const day = table?.[iso], i = Math.min(23, Math.max(0, Math.floor(min / 60))), a = day?.[i];
  if (!a) return null;
  const next = new Date(Date.parse(iso + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
  const b = day[i + 1] ?? table[next]?.[0] ?? a, f = clamp(min / 60 - i), s = {};
  for (const k of ['cover', 'cirrus', 'rain', 'fog', 'tall', 'windSpeed']) s[k] = a[k] + (b[k] - a[k]) * f;
  s.windDir = (f < .5 ? a : b).windDir;
  return s;
}

/** Descripción breve de un cielo, con los términos de Euskalmet. */
export function describe(s) {
  const o = Math.round(s.cover * 8);
  let t = o <= 1 ? (s.cirrus > .5 ? 'nubes altas' : 'despejado') : o <= 3 ? 'poco nuboso' : o <= 5 ? 'nuboso' : o <= 7 ? 'muy nuboso' : 'cubierto';
  if (s.rain > .12) t += s.rain > .7 ? ', lluvia fuerte' : s.rain > .35 ? ', lluvia' : ', lluvia débil';
  if (s.fog > .85) t += s.fog >= 1 ? ', niebla' : ', neblina';   // menos de 1 km y de 2 km de visibilidad
  return t;
}

export async function hourly() {
  const r = await fetch(HOURLY, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('Open-Meteo ' + r.status);
  return hours(await r.json());
}
