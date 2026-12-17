// مُدرك — محرك الكيمياء بالكود: جدول دوري كامل، كتلة مولية، توزيع إلكتروني، موازنة معادلات.
import { fmt } from './mudrik-calc.js';

// [رمز، إنجليزي، عربي، الكتلة الذرية]
const RAW = `H|Hydrogen|هيدروجين|1.008;He|Helium|هيليوم|4.0026;Li|Lithium|ليثيوم|6.94;Be|Beryllium|بيريليوم|9.0122;B|Boron|بورون|10.81;C|Carbon|كربون|12.011;N|Nitrogen|نيتروجين|14.007;O|Oxygen|أكسجين|15.999;F|Fluorine|فلور|18.998;Ne|Neon|نيون|20.18;
Na|Sodium|صوديوم|22.99;Mg|Magnesium|مغنيسيوم|24.305;Al|Aluminium|ألومنيوم|26.982;Si|Silicon|سيليكون|28.085;P|Phosphorus|فوسفور|30.974;S|Sulfur|كبريت|32.06;Cl|Chlorine|كلور|35.45;Ar|Argon|أرجون|39.948;K|Potassium|بوتاسيوم|39.098;Ca|Calcium|كالسيوم|40.078;
Sc|Scandium|سكانديوم|44.956;Ti|Titanium|تيتانيوم|47.867;V|Vanadium|فاناديوم|50.942;Cr|Chromium|كروم|51.996;Mn|Manganese|منغنيز|54.938;Fe|Iron|حديد|55.845;Co|Cobalt|كوبالت|58.933;Ni|Nickel|نيكل|58.693;Cu|Copper|نحاس|63.546;Zn|Zinc|زنك|65.38;
Ga|Gallium|غاليوم|69.723;Ge|Germanium|جرمانيوم|72.63;As|Arsenic|زرنيخ|74.922;Se|Selenium|سيلينيوم|78.971;Br|Bromine|بروم|79.904;Kr|Krypton|كريبتون|83.798;Rb|Rubidium|روبيديوم|85.468;Sr|Strontium|سترونشيوم|87.62;Y|Yttrium|إتريوم|88.906;Zr|Zirconium|زركونيوم|91.224;
Nb|Niobium|نيوبيوم|92.906;Mo|Molybdenum|موليبدينوم|95.95;Tc|Technetium|تكنيشيوم|98;Ru|Ruthenium|روثينيوم|101.07;Rh|Rhodium|روديوم|102.91;Pd|Palladium|بلاديوم|106.42;Ag|Silver|فضة|107.87;Cd|Cadmium|كادميوم|112.41;In|Indium|إنديوم|114.82;Sn|Tin|قصدير|118.71;
Sb|Antimony|أنتيمون|121.76;Te|Tellurium|تيلوريوم|127.6;I|Iodine|يود|126.9;Xe|Xenon|زينون|131.29;Cs|Cesium|سيزيوم|132.91;Ba|Barium|باريوم|137.33;La|Lanthanum|لانثانوم|138.91;Ce|Cerium|سيريوم|140.12;Pr|Praseodymium|براسيوديميوم|140.91;Nd|Neodymium|نيوديميوم|144.24;
Pm|Promethium|بروميثيوم|145;Sm|Samarium|ساماريوم|150.36;Eu|Europium|يوروبيوم|151.96;Gd|Gadolinium|غادولينيوم|157.25;Tb|Terbium|تربيوم|158.93;Dy|Dysprosium|ديسبروسيوم|162.5;Ho|Holmium|هولميوم|164.93;Er|Erbium|إربيوم|167.26;Tm|Thulium|ثوليوم|168.93;Yb|Ytterbium|إتربيوم|173.05;
Lu|Lutetium|لوتيتيوم|174.97;Hf|Hafnium|هافنيوم|178.49;Ta|Tantalum|تانتالوم|180.95;W|Tungsten|تنغستن|183.84;Re|Rhenium|رينيوم|186.21;Os|Osmium|أوزميوم|190.23;Ir|Iridium|إيريديوم|192.22;Pt|Platinum|بلاتين|195.08;Au|Gold|ذهب|196.97;Hg|Mercury|زئبق|200.59;
Tl|Thallium|ثاليوم|204.38;Pb|Lead|رصاص|207.2;Bi|Bismuth|بزموت|208.98;Po|Polonium|بولونيوم|209;At|Astatine|أستاتين|210;Rn|Radon|رادون|222;Fr|Francium|فرانسيوم|223;Ra|Radium|راديوم|226;Ac|Actinium|أكتينيوم|227;Th|Thorium|ثوريوم|232.04;
Pa|Protactinium|بروتاكتينيوم|231.04;U|Uranium|يورانيوم|238.03;Np|Neptunium|نبتونيوم|237;Pu|Plutonium|بلوتونيوم|244;Am|Americium|أمريسيوم|243;Cm|Curium|كوريوم|247;Bk|Berkelium|بركليوم|247;Cf|Californium|كاليفورنيوم|251;Es|Einsteinium|أينشتاينيوم|252;Fm|Fermium|فيرميوم|257;
Md|Mendelevium|مندليفيوم|258;No|Nobelium|نوبليوم|259;Lr|Lawrencium|لورنسيوم|266;Rf|Rutherfordium|رذرفورديوم|267;Db|Dubnium|دوبنيوم|268;Sg|Seaborgium|سيبورغيوم|269;Bh|Bohrium|بوريوم|270;Hs|Hassium|هاسيوم|277;Mt|Meitnerium|مايتنريوم|278;Ds|Darmstadtium|دارمشتاتيوم|281;
Rg|Roentgenium|رونتجينيوم|282;Cn|Copernicium|كوبرنيسيوم|285;Nh|Nihonium|نيهونيوم|286;Fl|Flerovium|فليروفيوم|289;Mc|Moscovium|موسكوفيوم|290;Lv|Livermorium|ليفرموريوم|293;Ts|Tennessine|تينيسين|294;Og|Oganesson|أوغانيسون|294`;

export const EL = RAW.replace(/\n/g, '').split(';').map((r, i) => { const [s, en, ar, m] = r.split('|'); return { z: i + 1, s, en, ar, m: parseFloat(m) }; });
export const BY_SYM = Object.fromEntries(EL.map(e => [e.s, e]));

const aN = s => s.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ً-ْـ]/g, '');
const ALIASES = { 'خارصين': 'Zn', 'اوكسجين': 'O', 'مغنسيوم': 'Mg', 'منجنيز': 'Mn', 'الومنيوم': 'Al', 'المنيوم': 'Al', 'هيدروجين': 'H', 'نتروجين': 'N', 'ازوت': 'N', 'بوتاسيوم': 'K', 'صوديوم': 'Na', 'كلورين': 'Cl', 'فلورين': 'F', 'برومين': 'Br', 'ايود': 'I', 'سيزيوم': 'Cs', 'تنجستن': 'W', 'ونغستن': 'W', 'كالسيوم': 'Ca', 'سليكون': 'Si', 'سيليكون': 'Si', 'سيلكون': 'Si', 'ثاليوم': 'Tl' };
const NAME2SYM = new Map();
for (const e of EL) { NAME2SYM.set(aN(e.ar), e.s); NAME2SYM.set(e.en.toLowerCase(), e.s); }
NAME2SYM.set('aluminum', 'Al'); NAME2SYM.set('caesium', 'Cs'); NAME2SYM.set('sulphur', 'S');
for (const [k, v] of Object.entries(ALIASES)) NAME2SYM.set(aN(k), v);

// عناصر مذكورة بالاسم (عربي/إنجليزي)
export function elementsByName(text) {
  const out = [], seen = new Set();
  for (const w0 of aN(text).split(/[^ء-يa-zA-Z]+/)) {
    if (!w0) continue;
    const cands = [w0, w0.toLowerCase()];
    for (let k = 0; k < cands.length && k < 12; k++) { const c = cands[k]; if (/^[\u0648\u0628\u0644\u0643\u0641]/.test(c) && c.length > 3) cands.push(c.slice(1)); if (c.startsWith('\u0627\u0644') && c.length > 4) cands.push(c.slice(2)); if (c.startsWith('\u0644\u0644') && c.length > 4) cands.push(c.slice(2)); }
    for (const c of cands) { const s = NAME2SYM.get(c); if (s && !seen.has(s)) { seen.add(s); out.push(BY_SYM[s]); break; } }
  }
  return out;
}

// ===== موقع العنصر =====
const NOBLE = [2, 10, 18, 36, 54, 86, 118];
export function position(z) {
  const period = NOBLE.findIndex(n => z <= n) + 1;
  let group, block;
  if (period === 1) { group = z === 1 ? 1 : 18; block = z === 1 ? 's' : 's'; if (z === 2) block = 's'; }
  else if (period <= 3) { const o = z - NOBLE[period - 2]; group = o <= 2 ? o : o + 10; block = o <= 2 ? 's' : 'p'; }
  else if (period <= 5) { const o = z - NOBLE[period - 2]; group = o; block = o <= 2 ? 's' : o <= 12 ? 'd' : 'p'; }
  else { const o = z - NOBLE[period - 2]; if (o <= 2) { group = o; block = 's'; } else if (o <= 16) { group = null; block = 'f'; } else { group = o - 14; block = o <= 18 ? 'd' : o <= 30 ? 'd' : 'p'; if (o - 14 >= 13) block = 'p'; else block = 'd'; } }
  if (period >= 6 && group === 3 && (z === 57 || z === 89)) { /* La و Ac تُعدّان غالبًا ضمن f في الكتب السعودية */ }
  return { period, group, block };
}
const NM = new Set(['H', 'C', 'N', 'O', 'P', 'S', 'Se']), MLD = new Set(['B', 'Si', 'Ge', 'As', 'Sb', 'Te']);
export function category(e) {
  const s = e.s, z = e.z;
  if (['Li', 'Na', 'K', 'Rb', 'Cs', 'Fr'].includes(s)) return 'فلز قلوي';
  if (['Be', 'Mg', 'Ca', 'Sr', 'Ba', 'Ra'].includes(s)) return 'فلز قلوي أرضي';
  if (['F', 'Cl', 'Br', 'I', 'At', 'Ts'].includes(s)) return 'هالوجين';
  if (['He', 'Ne', 'Ar', 'Kr', 'Xe', 'Rn', 'Og'].includes(s)) return 'غاز نبيل';
  if (z >= 57 && z <= 71) return 'لانثانيد';
  if (z >= 89 && z <= 103) return 'أكتينيد';
  if (MLD.has(s)) return 'شبه فلز';
  if (NM.has(s)) return 'لا فلز';
  const p = position(z); if (p.block === 'd') return 'فلز انتقالي';
  return 'فلز';
}
// ===== التوزيع الإلكتروني =====
const FILL = ['1s', '2s', '2p', '3s', '3p', '4s', '3d', '4p', '5s', '4d', '5p', '6s', '4f', '5d', '6p', '7s', '5f', '6d', '7p'];
const CAP = { s: 2, p: 6, d: 10, f: 14 };
const EXC = { 24: { '4s': 1, '3d': 5 }, 29: { '4s': 1, '3d': 10 }, 41: { '5s': 1, '4d': 4 }, 42: { '5s': 1, '4d': 5 }, 44: { '5s': 1, '4d': 7 }, 45: { '5s': 1, '4d': 8 }, 46: { '5s': 0, '4d': 10 }, 47: { '5s': 1, '4d': 10 },
  57: { '4f': 0, '5d': 1 }, 58: { '4f': 1, '5d': 1 }, 64: { '4f': 7, '5d': 1 }, 78: { '6s': 1, '5d': 9 }, 79: { '6s': 1, '5d': 10 }, 89: { '5f': 0, '6d': 1 }, 90: { '5f': 0, '6d': 2 }, 91: { '5f': 2, '6d': 1 }, 92: { '5f': 3, '6d': 1 }, 93: { '5f': 4, '6d': 1 }, 96: { '5f': 7, '6d': 1 } };
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = n => [...String(n)].map(d => SUP[+d]).join('');
const SUB = '₀₁₂₃₄₅₆₇₈₉';
export const sub = n => [...String(n)].map(d => SUB[+d]).join('');
export function config(z) {
  const occ = {}; let left = z;
  for (const sh of FILL) { if (left <= 0) break; const c = Math.min(CAP[sh[1]], left); occ[sh] = c; left -= c; }
  const ex = EXC[z]; if (ex) for (const [k, v] of Object.entries(ex)) occ[k] = v;
  const order = FILL.filter(k => occ[k] > 0);
  const text = order.map(k => k + sup(occ[k])).join(' ');
  // الصيغة المختصرة بالغاز النبيل السابق
  let short = text;
  for (let i = NOBLE.length - 1; i >= 0; i--) if (z > NOBLE[i] && i < 6) { const g = EL[NOBLE[i] - 1].s; const noble = config0(NOBLE[i]); const rest = order.filter(k => !(noble.includes(k) && occ[k] === noble.occ[k])); const part = order.filter(k => { return !(k in noble.occ) || occ[k] !== noble.occ[k]; }); short = `[${g}] ` + part.map(k => k + sup(occ[k])).join(' '); break; }
  const maxN = Math.max(...order.map(k => +k[0]));
  const val = order.filter(k => +k[0] === maxN).reduce((a, k) => a + occ[k], 0);
  return { text, short, occ, valence: val, maxN, unpaired: unpaired(occ) };
}
function config0(z) { const occ = {}; let left = z; for (const sh of FILL) { if (left <= 0) break; const c = Math.min(CAP[sh[1]], left); occ[sh] = c; left -= c; } const arr = Object.keys(occ); arr.occ = occ; return arr; }
function unpaired(occ) { // قاعدة هوند على الغلاف الأخير الممتلئ جزئيًا
  let u = 0;
  for (const [k, c] of Object.entries(occ)) { const orb = { s: 1, p: 3, d: 5, f: 7 }[k[1]]; if (c < 2 * orb) u += c <= orb ? c : 2 * orb - c; }
  return u;
}

// ===== الصيغة الكيميائية =====
const SUBM = {}; for (let i = 0; i < 10; i++) SUBM[SUB[i]] = String(i);
export function normFormula(s) { return s.replace(/[₀-₉]/g, c => SUBM[c]).replace(/[‎‏]/g, '').replace(/[·•∙⋅]/g, '.'); }
export function parseFormula(f0) {
  const f = normFormula(f0).replace(/\s+/g, '');
  if (!f || f.length > 60) throw new Error('bad');
  let i = 0;
  function num() { let m = /^\d+/.exec(f.slice(i)); if (!m) return 1; i += m[0].length; return +m[0]; }
  function group(close) {
    const c = {};
    const add = (k, v) => { c[k] = (c[k] || 0) + v; };
    while (i < f.length) {
      const ch = f[i];
      if (ch === close) { i++; return c; }
      if (ch === '(' || ch === '[') { i++; const inner = group(ch === '(' ? ')' : ']'); const n = num(); for (const [k, v] of Object.entries(inner)) add(k, v * n); }
      else if (/[A-Z]/.test(ch)) {
        let s = ch; i++; if (i < f.length && /[a-z]/.test(f[i])) { s += f[i]; i++; }
        if (!BY_SYM[s]) throw new Error('el ' + s);
        add(s, num());
      } else if (ch === '.') { i++; const n = num(); const rest = group(close); for (const [k, v] of Object.entries(rest)) add(k, v * n); return c; }
      else if (/[+\-^]/.test(ch) || /\d/.test(ch) && false) { // شحنة أيون: نتجاهلها
        i++; while (i < f.length && /[\d+\-]/.test(f[i])) i++;
      }
      else throw new Error('ch ' + ch);
    }
    if (close) throw new Error('open');
    return c;
  }
  return group(null);
}
export function molarMass(counts) { return Object.entries(counts).reduce((a, [s, n]) => a + BY_SYM[s].m * n, 0); }
export function composition(counts) { const M = molarMass(counts); return Object.entries(counts).map(([s, n]) => ({ s, n, pct: BY_SYM[s].m * n / M * 100 })); }
export const AVO = 6.022e23;

// ===== موازنة المعادلات =====
function gcdI(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; }
export function parseEquation(s0) {
  const s = normFormula(s0).replace(/[→⟶⟹⇒]|-+>|=+>|={1,2}|⇌/g, '=>').replace(/\s+/g, ' ').trim();
  const parts = s.split('=>'); if (parts.length !== 2) return null;
  const side = t => t.split(/\s\+\s|\+(?=\s*[\dA-Z(])/).map(x => x.trim().replace(/^\d+\s*(?=[A-Z(])/, '')).filter(Boolean);
  const L = side(parts[0]), R = side(parts[1]);
  if (!L.length || !R.length) return null;
  try { return { L, R, lc: L.map(parseFormula), rc: R.map(parseFormula) }; } catch { return null; }
}
export function balance(eq) {
  const sp = [...eq.lc, ...eq.rc.map(c => c)], nL = eq.lc.length, n = sp.length;
  const els = [...new Set(sp.flatMap(c => Object.keys(c)))];
  if (els.some(e => !eq.lc.some(c => e in c) || !eq.rc.some(c => e in c))) return null;
  // مصفوفة كسرية [num, den]
  const M = els.map(e => sp.map((c, j) => (j < nL ? 1 : -1) * (c[e] || 0)));
  // حذف غاوس بأعداد صحيحة (fraction-free)
  const rows = M.map(r => [...r]); const piv = []; let r = 0;
  for (let c = 0; c < n && r < rows.length; c++) {
    let p = -1; for (let k = r; k < rows.length; k++) if (rows[k][c] !== 0) { p = k; break; }
    if (p < 0) continue;
    [rows[r], rows[p]] = [rows[p], rows[r]];
    for (let k = 0; k < rows.length; k++) if (k !== r && rows[k][c] !== 0) { const a = rows[r][c], b = rows[k][c]; rows[k] = rows[k].map((v, j) => v * a - rows[r][j] * b); const g = rows[k].reduce((x, v) => gcdI(x, v), 0); rows[k] = rows[k].map(v => v / g); }
    piv.push(c); r++;
  }
  if (piv.length !== n - 1) return null; // لا حل وحيد
  const free = [...Array(n).keys()].find(c => !piv.includes(c));
  // free = 1 ثم حل كل محور
  let sol = new Array(n).fill(0); // كسور: نستخدم ضرب مشترك
  const fr = new Array(n).fill(null); fr[free] = [1, 1];
  piv.forEach((pc, k) => { const row = rows[k]; const num = -row[free], den = row[pc]; const g = gcdI(num, den) * (den < 0 ? -1 : 1); fr[pc] = [num / g, den / g]; });
  let L = 1; for (const f of fr) { const d = Math.abs(f[1]); L = L / gcdI(L, d) * d; }
  sol = fr.map(f => f[0] * (L / f[1]));
  const g = sol.reduce((x, v) => gcdI(x, v), 0); sol = sol.map(v => v / g);
  if (sol.every(v => v < 0)) sol = sol.map(v => -v);
  if (sol.some(v => v <= 0 || !Number.isInteger(v))) return null;
  return sol;
}
export function equationString(eq, co) {
  const t = (names, off) => names.map((nm, i) => (co[off + i] === 1 ? '' : co[off + i]) + nm.replace(/\d+/g, d => sub(d))).join(' + ');
  return t(eq.L, 0) + ' → ' + t(eq.R, eq.L.length);
}
export const typeOf = eq => {
  const l = eq.L.length, r = eq.R.length;
  if (l > 1 && r === 1) return 'تفاعل اتحاد (تكوين)';
  if (l === 1 && r > 1) return 'تفاعل تفكك';
  if (eq.L.some(x => /C\d*H\d*$/.test(x) || /^C\d*H\d*/.test(x)) && eq.L.includes('O2') && eq.R.some(x => x === 'CO2') && eq.R.some(x => x === 'H2O')) return 'تفاعل احتراق';
  if (l === 2 && r === 2) return 'تفاعل إحلال أو تبادل';
  return '';
};
export { fmt };
