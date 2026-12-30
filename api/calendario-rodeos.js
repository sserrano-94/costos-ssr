// Vercel Serverless Function: lee el calendario de caballoyrodeo.cl y lo devuelve como JSON.
// Vercel guarda la respuesta en caché 6 horas, así que la página carga rápido y se actualiza sola.
const ORIGEN = 'https://www.caballoyrodeo.cl/portal_rodeo/extra/port/calendario-rodeos/';

function limpiar(s) {
  return String(s || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function parsear(html) {
  const filas = [];
  const reTr = /<tr class="fila[12]">([\s\S]*?)<\/tr>/g;
  let m;
  while ((m = reTr.exec(html))) filas.push(m[1]);
  const rodeos = [];
  for (let i = 0; i + 1 < filas.length; i += 2) {
    const tds = [...filas[i].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(x => x[1]);
    const sub = [...filas[i + 1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(x => limpiar(x[1]));
    if (tds.length < 8) continue;
    const fecha = limpiar(tds[0]);
    const fm = fecha.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    const contactoRaw = tds[7] || '';
    const email = (contactoRaw.match(/mailto:([^"']+)/i) || [])[1] || '';
    const partes = limpiar(contactoRaw).split('\n').map(s => s.trim()).filter(Boolean);
    let telefono = (partes[0] || '').replace(/\s+/g, ' ');
    if (!/\d{6,}/.test(telefono.replace(/\D/g, ''))) telefono = '';
    const asoc = (sub.find(s => /^ASOCIACION:/i.test(s)) || '').replace(/^ASOCIACION:\s*/i, '');
    const medialuna = (sub.find(s => /^MEDIALUNA:/i.test(s)) || '').replace(/^MEDIALUNA:\s*/i, '');
    rodeos.push({
      fecha: fm ? `${fm[3]}-${fm[2]}-${fm[1]}` : fecha,
      club: limpiar(tds[1]),
      categoria: limpiar(tds[2]),
      hora: limpiar(tds[5]),
      serie_inicio: limpiar(tds[6]),
      telefono,
      email,
      asociacion: asoc,
      medialuna
    });
  }
  const act = (html.match(/Actualizado el ([^<]+?)\s*</i) || [])[1] || '';
  return { actualizado: act.trim(), rodeos };
}

module.exports = async (req, res) => {
  try {
    const r = await fetch(ORIGEN, { headers: { 'User-Agent': 'Mozilla/5.0 (MANCOS calendario)' } });
    if (!r.ok) throw new Error('Origen respondió ' + r.status);
    const html = await r.text();
    const data = parsear(html);
    res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=86400');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(200).send(JSON.stringify(data));
  } catch (e) {
    res.setHeader('Cache-Control', 's-maxage=300');
    res.status(502).json({ error: String(e.message || e), rodeos: [] });
  }
};
module.exports.parsear = parsear;
