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
