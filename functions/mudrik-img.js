// مُدرك — صور توضيحية من ويكيميديا كومنز (ترخيص حر)، مع منع صور البشر تمامًا.
const HUMAN = /\b(woman|women|girl|girls|lady|ladies|female|males?|bride|actress|actor|portrait|man|men|boy|boys|child|children|kid|kids|people|person|persons|human|humans|face|faces|selfie|athlete|player|politician|king|queen|prince|princess|singer|crowd|family|baby|babies|student|students|teacher|doctor|nurse|soldier|worker|workers|nude|naked|bikini|swimsuit|lingerie|wedding|dancer|fashion|celebrity|president|minister|team|fans?|audience)\b|امرأة|امراة|نساء|فتاة|فتيات|بنت|سيدة|عروس|ممثل|رجل|رجال|ولد|طفل|أطفال|اطفال|شخص|ناس|وجه|لاعب|ملك|ملكة|أمير|مغني|مغنية|عارية|مايوه|بشر|إنسان|انسان|عائلة|جمهور|حفل زفاف/i;
const RL = new Map();
const J = (o, st = 200, h = {}) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=86400', ...h } });
const strip = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();

export const isHumanText = t => HUMAN.test(String(t || ''));

export function pickImage(pages, q) {
  const words = String(q).toLowerCase().split(/\s+/).filter(w => w.length > 2);
  const list = Object.values(pages || {}).sort((a, b) => (a.index || 99) - (b.index || 99));
  let best = null, score = -1;
  for (const p of list) {
    const ii = p.imageinfo && p.imageinfo[0];
    if (!ii || !/^image\/(jpeg|png)$/.test(ii.mime || '') || !ii.thumburl) continue;
    const md = ii.extmetadata || {};
    const lic = strip(md.LicenseShortName && md.LicenseShortName.value);
    if (!/^(CC[ -]|Public domain|PD|CC0|GFDL)/i.test(lic)) continue;
    const cats = (p.categories || []).map(c => c.title).join(' ');
    const all = [p.title, strip(md.ImageDescription && md.ImageDescription.value), strip(md.ObjectName && md.ObjectName.value), cats].join(' ');
    if (isHumanText(all)) continue;
    const sc = words.filter(w => all.toLowerCase().includes(w)).length;
    if (sc > score) { score = sc; best = { url: ii.thumburl, page: ii.descriptionurl, credit: strip(md.Artist && md.Artist.value).slice(0, 40) || 'ويكيميديا كومنز', title: String(p.title).replace(/^File:/, '') }; }
  }
  return best;
}

const UA = { 'user-agent': 'Mudrik/2.33 (madarek-alg.pages.dev)' };
async function getJ(u, ms = 4000) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(u, { signal: ac.signal, headers: UA }); if (!r.ok) throw new Error('http'); return await r.json(); }
  finally { clearTimeout(tm); }
}
const commonsURL = q => 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=15&gsrsearch=' + encodeURIComponent(q + ' filetype:bitmap') + '&prop=imageinfo|categories&iiprop=url|mime|extmetadata&iiurlwidth=640&cllimit=30';
const wikiURL = q => 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&generator=search&gsrsearch=' + encodeURIComponent(q) + '&gsrlimit=6&prop=pageimages|info|description&piprop=thumbnail&pithumbsize=640&inprop=url';

// صورة رئيسية حرة الترخيص من مقال ويكيبيديا مناسب (بدون مقالات الأشخاص).
export function pickWikiImage(pages) {
  const list = Object.values(pages || {}).sort((a, b) => (a.index || 99) - (b.index || 99));
  for (const p of list) {
    const th = p.thumbnail && p.thumbnail.source;
    if (!th || !/\.(jpe?g|png)(\?|$)/i.test(th)) continue;
    const info = String(p.title || '') + ' ' + String(p.description || '');
    if (isHumanText(info) || /\bborn\b|\b\d{4}\s*[–-]\s*\d{4}\b|\bsinger\b|\bfootballer\b|\bmusician\b|\bpolitician\b/i.test(info)) continue;
    return { url: th, page: p.fullurl, credit: 'ويكيبيديا', title: p.title };
  }
  return null;
}

export async function findImage(q) {
  const tries = [q];
  const short = q.split(/\s+/).slice(0, 2).join(' ');
  if (short !== q && short.length > 3) tries.push(short);
  for (const t of tries) {
    try { const b = pickImage((await getJ(commonsURL(t))).query?.pages, t); if (b) return b; } catch {}
    try { const b = pickWikiImage((await getJ(wikiURL(t))).query?.pages); if (b) return b; } catch {}
  }
  return null;
}

export async function onRequestGet({ request }) {
  const ip = request.headers.get('cf-connecting-ip') || 'x';
  const now = Date.now(); let v = RL.get(ip);
  if (!v || now - v.t > 600000) v = { n: 0, t: now };
  if (++v.n > 80) return J({ error: 'كثير' }, 429, { 'cache-control': 'no-store' });
  RL.set(ip, v); if (RL.size > 3000) RL.clear();
  const q = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 80);
  if (q.length < 3) return J({ url: null });
  if (isHumanText(q)) return J({ url: null, blocked: true });
  try {
    const best = await findImage(q);
    return J(best || { url: null }, 200, best ? {} : { 'cache-control': 'no-store' });
  } catch { return J({ url: null }, 200, { 'cache-control': 'no-store' }); }
}
