// Reads title, main picture and (if present) dimensions from a product page.
export default async (req) => {
  const url = new URL(req.url).searchParams.get('url');
  const bad = (m, s = 400) => Response.json({ error: m }, { status: s });
  try { var u = new URL(url); } catch { return bad('invalid url'); }
  if (!/^https?:$/.test(u.protocol) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname)) return bad('not allowed');
  const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Apartment3D/0.1)', accept: 'text/html' } });
  if (!r.ok) return bad('page returned ' + r.status, 502);
  const html = (await r.text()).slice(0, 2_000_000);
  const meta = (p) => (html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]*content=["']([^"']+)`, 'i')) || [])[1];
  const out = { title: meta('og:title') || (html.match(/<title>([^<]+)/i) || [])[1], image: meta('og:image') };
  if (out.image) out.image = new URL(out.image, u).href;
  // 1) JSON-LD width/height/depth  2) text like "120 x 60 x 80 cm" (W x D x H)
  const toCm = (v) => { const m = String(v?.value ?? v).match(/[\d.,]+/); if (!m) return; const n = parseFloat(m[0].replace(',', '.')); const unit = String(v?.unitCode ?? v?.unitText ?? v).toLowerCase(); return /mm|mmt/.test(unit) ? n / 10 : /\bm\b|mtr/.test(unit) && n < 10 ? n * 100 : /in|inh/.test(unit) ? n * 2.54 : n; };
  for (const m of html.matchAll(/<script[^>]+ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (o) => { if (!o || typeof o !== 'object') return; if (o.width && o.height && o.depth) { out.w = toCm(o.width); out.h = toCm(o.height); out.d = toCm(o.depth); } Object.values(o).forEach(walk); };
      walk(JSON.parse(m[1]));
    } catch {}
  }
  if (!out.w) {
    const t = html.replace(/<[^>]+>/g, ' ');
    const m = t.match(/(\d{2,3}(?:[.,]\d)?)\s*(?:x|×|\*)\s*(\d{2,3}(?:[.,]\d)?)\s*(?:x|×|\*)\s*(\d{2,3}(?:[.,]\d)?)\s*cm/i);
    if (m) [out.w, out.d, out.h] = [m[1], m[2], m[3]].map((s) => parseFloat(s.replace(',', '.')));
  }
  return Response.json(out);
};
