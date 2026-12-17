// مُدرك — "العقل": يحسب بالكود ما يخطئ فيه النموذج (حساب، معادلات، كيمياء، تواريخ) ويحقنه كنتائج موثوقة.
// أي فشل داخلي يعود بنتيجة فارغة فيعمل مُدرك كما كان (v2.19).
import * as C from './mudrik-calc.js';
import * as K from './mudrik-sci.js';
import { sheetsFor, protoFor } from './mudrik-ref.js';

const fmt = C.fmt;
const NO_BRAIN = new Set(['chef', 'ql', 'plan', 'sum']);
const CHEM_CTX = /كيمياء|عنصر|ذر[ةي]|توزيع|الكتروني|إلكتروني|العدد الذري|الكتلة الذرية|الجدول الدوري|تكافؤ|مجموعة|دورة|مول|كتلة مولية|الكتلة المولية|جزيئية|وازن|موازنة|معادلة كيميائية|مركب|element|electron|atomic|molar|mole|balance/i;
const CHEMNAMES = [[/ثاني أكسيد الكربون|ثاني اكسيد الكربون/, 'CO2'], [/أول أكسيد الكربون|اول اكسيد الكربون/, 'CO'], [/ملح الطعام|كلوريد الصوديوم/, 'NaCl'], [/الجلوكوز|سكر العنب/, 'C6H12O6'], [/الأمونيا|الامونيا/, 'NH3'], [/الميثان/, 'CH4'], [/حمض الكبريتيك|حمض كبريتيك/, 'H2SO4'], [/حمض الهيدروكلوريك|حمض الهيدروكلوريك/, 'HCl'], [/حمض النيتريك/, 'HNO3'], [/هيدروكسيد الصوديوم|الصودا الكاوية/, 'NaOH'], [/كربونات الكالسيوم/, 'CaCO3'], [/كلوريد الكالسيوم/, 'CaCl2'], [/هيدروكسيد الكالسيوم/, 'Ca(OH)2'], [/كبريتات النحاس/, 'CuSO4'], [/بيكربونات الصوديوم/, 'NaHCO3'], [/الإيثانول|الايثانول/, 'C2H5OH'], [/الماء|\bماء\b/, 'H2O'], [/الأكسجين الجزيئي/, 'O2']];

const J = n => (Number.isInteger(n) ? String(n) : fmt(n));
const nums = s => C.numbersIn(s);
const hasIntent = (t, re) => re.test(t);

function engines(q, o) {
  const N = C.norm(q), out = [];
  const add = (label, text, vals = [], key = '') => out.push({ label, text, vals, key });
  const mode = o.mode;
  const chem = CHEM_CTX.test(q) || /^(?:chem|كيمياء)$/.test(o.sb || '');
  let did = false;

  // ===== كيمياء: معادلة =====
  if (/->|→|=>|⟶|=|وازن|موازنة/.test(N) && /[A-Z][a-z]?\d*/.test(N)) {
    const m = /((?:[A-Za-z0-9()\[\].·₀-₉]+\s*\+?\s*)+)\s*(?:->|→|=>|⟶|=)\s*((?:[A-Za-z0-9()\[\].·₀-₉]+\s*\+?\s*)+)/.exec(q.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    if (m) {
      const eq = K.parseEquation(m[1].trim().replace(/\s*\+\s*$/, '') + ' -> ' + m[2].trim().replace(/\s*\+\s*$/, ''));
      if (eq) {
        const co = K.balance(eq);
        if (co) {
          const ty = K.typeOf(eq);
          add('معادلة موزونة', `${K.equationString(eq, co)}${ty ? ' — ' + ty : ''}`, co, 'eq');
          // عدد الذرات للتحقق
          const side = (cs, off) => { const t = {}; cs.forEach((c, i) => { for (const [e, n] of Object.entries(c)) t[e] = (t[e] || 0) + n * co[off + i]; }); return t; };
          const L = side(eq.lc, 0), tot = Object.entries(L).map(([e, n]) => `${e}=${n}`).join('، ');
          out[out.length - 1].text += `؛ عدد الذرات في كل طرف: ${tot}`;
          did = true;
        }
      }
    }
  }

  // ===== كيمياء: عناصر =====
  if (!did && chem) {
    const els = K.elementsByName(q);
    const syms = (q.match(/(?<![A-Za-z])[A-Z][a-z]?(?![a-z])/g) || []).filter(s => K.BY_SYM[s] && !(s.length === 1 && /^[A-Z]$/.test(s) && /\bpH\b/.test(q)));
    for (const s of syms) if (!els.some(e => e.s === s)) els.push(K.BY_SYM[s]);
    const zm = /(?:العدد الذري|رقمه الذري|عدده الذري|Z\s*=|atomic number)\s*(?:ل\S+\s*)?(?:=|هو|يساوي)?\s*(\d{1,3})/i.exec(N) || /عنصر\s+(?:رقم\s+)?(\d{1,3})(?!\d)/.exec(N);
    if (zm && +zm[1] >= 1 && +zm[1] <= 118) els.unshift(K.EL[+zm[1] - 1]);
    const formulaWords = /مولية|مول|جزيئية|موازنة|وازن/.test(q);
    const want = /توزيع|الكتروني|إلكتروني|العدد الذري|الكتلة الذرية|مجموعة|دورة|تكافؤ|عنصر|رمز|فلز|الجدول|electron|atomic|group|period|valence/i.test(q);
    if (want && els.length && els.length <= 3 && !(formulaWords && !/توزيع|العدد الذري|مجموعة|دورة/.test(q))) {
      for (const e of els.slice(0, 3)) {
        const p = K.position(e.z), cf = K.config(e.z), g = p.group ? `المجموعة ${p.group}` : 'الفئة f (لا تُرقَّم مجموعتها عادة)';
        add(`عنصر ${e.ar}`, `${e.ar} (${e.s}، ${e.en}): العدد الذري ${e.z}، الكتلة الذرية ${fmt(e.m)}، الدورة ${p.period}، ${g}، الفئة ${p.block}، النوع: ${K.category(e)}. التوزيع الإلكتروني: ${cf.text} ، المختصر: ${cf.short}. إلكترونات الغلاف الأخير ${cf.valence}، الإلكترونات المنفردة ${cf.unpaired}.`, [e.z, e.m, p.period, ...(p.group ? [p.group] : [])], 'el');
        did = true;
      }
    }
  }

  // ===== كيمياء: كتلة مولية ومول =====
  if (!did && chem && /مولية|مول|جزيئية|نسبة|مئوية|ذرات|جزيئات|جسيمات|molar|mole|mass/i.test(q)) {
    const forms = [];
    for (const [re, f] of CHEMNAMES) if (re.test(q) && !forms.includes(f)) forms.push(f);
    for (const t of q.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).match(/(?:[A-Z][a-z]?\d*|\((?:[A-Za-z0-9]+)\)\d*|[₀-₉]+)+(?:[.·]\d*(?:[A-Z][a-z]?\d*|\([A-Za-z0-9]+\)\d*)+)*/g) || []) {
      if (t.length < 2 && !/\d/.test(t)) continue; if (!forms.includes(t)) forms.push(t);
    }
    for (const f of forms.slice(0, 2)) {
      try {
        const c = K.parseFormula(f), M = K.molarMass(c), nice = K.normFormula(f).replace(/\d+/g, d => K.sub(d));
        let line = `الكتلة المولية لـ ${nice} = ${Object.entries(c).map(([s, n]) => `${n > 1 ? n + '×' : ''}${fmt(K.BY_SYM[s].m)}`).join(' + ')} = ${fmt(Number(M.toFixed(3)))} غ/مول`;
        const vals = [Number(M.toFixed(2))];
        if (Object.keys(c).length > 1 && /نسبة|مئوية|تركيب/.test(q)) line += `؛ النسب المئوية الكتلية: ` + K.composition(c).map(x => `${x.s} ${fmt(Number(x.pct.toFixed(2)))}%`).join('، ');
        const mg = /(\d+(?:\.\d+)?)\s*(?:غرام|جرام|غم|جم|g|غ)(?![A-Za-z])/i.exec(N), mo = /(\d+(?:\.\d+)?)\s*مول(?!ية)/.exec(N);
        if (mg) { const n = +mg[1] / M; line += `؛ عدد المولات في ${fmt(+mg[1])} غ = ${fmt(Number(n.toPrecision(6)))} مول، عدد الجسيمات = ${fmt(n * K.AVO)}`; vals.push(Number(n.toPrecision(3))); }
        else if (mo) { const m2 = +mo[1] * M; line += `؛ كتلة ${fmt(+mo[1])} مول = ${fmt(Number(m2.toPrecision(6)))} غ، عدد الجسيمات = ${fmt(+mo[1] * K.AVO)}`; vals.push(Number(m2.toPrecision(3))); }
        add('كتلة مولية', line, vals, 'mm'); did = true;
      } catch { /* ليست صيغة */ }
    }
  }

  // ===== رياضيات =====
  const eqs = !did ? C.findEquations(q) : [];
  if (eqs.length >= 2 && eqs.every(e => e.op === '=') && /y/.test(eqs.map(e => e.raw).join(''))) {
    const r = C.solveSystem(eqs[0], eqs[1]); if (r) { add('نظام معادلات', r.lines[0], r.keys, 'sys'); did = true; }
  }
  if (!did && eqs.length) {
    for (const e of eqs.slice(0, 2)) {
      let r = null; try { r = C.solveOne(e); } catch { /* تجاهل */ }
      if (r) { add('حل معادلة', r.lines.join('\n  '), r.keys, 'eq'); did = true; }
    }
  }

  // نسب مئوية
  if (!did) {
    const P = '(\\d+(?:\\.\\d+)?)\\s*(?:%|٪|في المئة|بالمئة|بالمائة|في المائة|بالمية)';
    let m;
    if ((m = new RegExp(P + '\\s*(?:من|of)\\s*(\\d+(?:\\.\\d+)?)').exec(N))) { const r = +m[1] / 100 * +m[2]; add('نسبة مئوية', `${m[1]}% من ${m[2]} = ${fmt(Number(r.toPrecision(12)))}`, [r], 'pct'); did = true; }
    else if ((m = new RegExp('(?:خصم|تخفيض|discount)\\D{0,12}' + P).exec(N)) || (m = new RegExp(P + '\\s*(?:خصم|تخفيض|discount)').exec(N))) {
      const rest = N.replace(m[0], ' '), pr = nums(rest).filter(v => v > 0)[0];
      if (pr != null) { const d = +m[1], fin = pr * (1 - d / 100); add('خصم', `السعر ${fmt(pr)} بعد خصم ${fmt(d)}% = ${fmt(Number(fin.toFixed(6)))} (قيمة الخصم ${fmt(Number((pr - fin).toFixed(6)))})`, [Number(fin.toFixed(4)), Number((pr - fin).toFixed(4))], 'disc'); did = true; }
    } else if (/ضريب[ةه]|القيمة المضافة|VAT/i.test(N) && /\d/.test(N)) {
      const pm = new RegExp(P).exec(N), rate = pm ? +pm[1] : 15, rest = pm ? N.replace(pm[0], ' ') : N, pr = nums(rest.replace(/\b15\b(?=\s*(?:%|٪))/, '')).filter(v => v > 0)[0];
      if (pr != null) { const withT = pr * (1 + rate / 100), pre = pr / (1 + rate / 100); add('ضريبة', `إن كان ${fmt(pr)} قبل الضريبة (${fmt(rate)}%) فالإجمالي = ${fmt(Number(withT.toFixed(4)))} (الضريبة ${fmt(Number((withT - pr).toFixed(4)))})؛ وإن كان ${fmt(pr)} شاملًا الضريبة فالسعر قبلها = ${fmt(Number(pre.toFixed(4)))}`, [Number(withT.toFixed(2)), Number(pre.toFixed(2))], 'vat'); did = true; }
    } else if (/نسبة|النسبة|مئوية|كم %|بالمئة/.test(N) && (m = /(\d+(?:\.\d+)?)\s*من\s*(\d+(?:\.\d+)?)/.exec(N)) && +m[2] > 0) { const r = +m[1] / +m[2] * 100; add('نسبة مئوية', `${m[1]} من ${m[2]} = ${fmt(Number(r.toPrecision(10)))}%`, [Number(r.toPrecision(6))], 'pct'); did = true; }
    else if (/(?:الزيادة|النقص|التغير|التغيّر|الارتفاع|الانخفاض)/.test(N) && (m = /من\s*(\d+(?:\.\d+)?)\s*(?:إلى|الى|الي|ل)\s*(\d+(?:\.\d+)?)/.exec(N)) && +m[1] > 0) { const r = (+m[2] - +m[1]) / +m[1] * 100; add('نسبة التغير', `التغير من ${m[1]} إلى ${m[2]} = ${fmt(Number(r.toPrecision(10)))}% (${r >= 0 ? 'زيادة' : 'نقص'})`, [Number(r.toPrecision(6))], 'pct'); did = true; }
  }

  // إحصاء
  if (!did && /متوسط|معدل|وسيط|منوال|مدى|انحراف|تباين|mean|median|std|average|إحصاء/i.test(N)) {
    const body = N.replace(/(?:الصف|صف|سؤال|رقم|الفصل)\s*\d+/g, ' '), a = nums(body);
    if (a.length >= 2 && a.length <= 60) {
      const s = C.stats(a), md = s.mode.length ? s.mode.map(fmt).join('، ') : 'لا يوجد';
      add('إحصاء', `الأعداد (${s.n}): المجموع ${fmt(s.sum)}، المتوسط ${fmt(Number(s.mean.toPrecision(10)))}، الوسيط ${fmt(s.med)}، المنوال ${md}، المدى ${fmt(s.range)} (أصغر ${fmt(s.min)}، أكبر ${fmt(s.max)})، التباين للمجتمع ${fmt(Number(s.varP.toPrecision(8)))}، الانحراف المعياري للمجتمع ${fmt(Number(s.sdP.toPrecision(8)))}${s.n > 1 ? `، الانحراف المعياري للعينة ${fmt(Number(s.sdS.toPrecision(8)))}` : ''}`, [Number(s.mean.toPrecision(6)), s.med, Number(s.sdP.toPrecision(5))], 'stat'); did = true;
    }
  }

  // نظرية الأعداد
  if (!did) {
    const ints = nums(N).filter(v => Number.isInteger(v) && v > 0 && v <= 1e12);
    if (/ق\.?\s*م\.?\s*أ|القاسم المشترك|العامل المشترك الأكبر|gcd|hcf/i.test(N) && ints.length >= 2) { const g = ints.reduce(C.gcd); add('ق.م.أ', `ق.م.أ(${ints.join('، ')}) = ${g}`, [g], 'gcd'); did = true; }
    if (/م\.?\s*م\.?\s*أ|المضاعف المشترك|lcm/i.test(N) && ints.length >= 2 && ints.every(v => v < 1e6)) { const l = ints.reduce(C.lcm2); add('م.م.أ', `م.م.أ(${ints.join('، ')}) = ${l}`, [l], 'lcm'); did = true; }
    if (!did && ints.length >= 1 && /أولي|اولي|prime/.test(N)) { const n = ints[0]; const p = C.isPrime(n); add('عدد أولي', `${n} ${p ? 'عدد أولي' : 'ليس أوليًا؛ تحليله: ' + C.factorString(n)}`, [], 'prime'); did = true; }
    else if (!did && ints.length >= 1 && /عوامل|تحليل|قواسم|divisor|factor/i.test(N)) { const n = ints[0]; const f = C.factorString(n), d = n <= 1e9 ? [...new Set((() => { const r = []; for (let i = 1; i * i <= n; i++) if (n % i === 0) { r.push(i, n / i); } return r; })())].sort((a, b) => a - b) : []; add('تحليل', `${n} = ${f}${d.length && d.length <= 40 ? `؛ قواسمه (${d.length}): ${d.join('، ')}` : ''}`, [], 'fac'); did = true; }
    const fm = /(\d+)\s*!|مضروب\s*(\d+)|factorial\s*(\d+)/i.exec(N); if (!did && fm) { const n = +(fm[1] || fm[2] || fm[3]); if (n <= 170) { add('مضروب', `${n}! = ${fmt(C.evalExpr(n + '!'))}`, [C.evalExpr(n + '!')], 'fact'); did = true; } }
  }

  // متتاليات
  if (!did && /متتالي|متتابع|نمط|الحد (?:ال)?(?:تالي|نوني|رقم)|sequence|الحد\s*\d/.test(N)) {
    const lst = (/(-?\d+(?:\.\d+)?(?:\s*[,،]\s*-?\d+(?:\.\d+)?){2,})/.exec(N) || [])[1];
    const a = lst ? nums(lst) : [];
    const si = C.sequenceInfo(a);
    if (si) {
      const nm = /الحد\s*(?:ال)?(?:رقم\s*)?(\d{1,3})(?!\d)/.exec(N.replace(lst, ' ')) || /(?:n|ن)\s*=\s*(\d{1,3})/.exec(N);
      const nn = nm ? +nm[1] : null;
      if (si.type === 'arith') {
        let t = `متتالية حسابية: الحد الأول ${fmt(si.a1)}، الأساس ${fmt(si.d)}، الحد العام aₙ = ${fmt(si.a1)} + (n-1)×${fmt(si.d)}، الحدود التالية: ${si.next.map(fmt).join('، ')}`; const v = [...si.next];
        if (nn) { const an = si.a1 + (nn - 1) * si.d, sn = nn * (2 * si.a1 + (nn - 1) * si.d) / 2; t += `؛ الحد ${nn} = ${fmt(an)}، مجموع أول ${nn} حدًا = ${fmt(sn)}`; v.push(an, sn); }
        add('متتالية', t, v, 'seq');
      } else {
        let t = `متتالية هندسية: الحد الأول ${fmt(si.a1)}، الأساس ${fmt(si.r)}، الحد العام aₙ = ${fmt(si.a1)} × ${fmt(si.r)}^(n-1)، الحدود التالية: ${si.next.map(x => fmt(Number(x.toPrecision(12)))).join('، ')}`; const v = [...si.next];
        if (nn && nn <= 300) { const an = si.a1 * si.r ** (nn - 1), sn = si.r === 1 ? si.a1 * nn : si.a1 * (1 - si.r ** nn) / (1 - si.r); t += `؛ الحد ${nn} = ${fmt(Number(an.toPrecision(12)))}، مجموع أول ${nn} حدًا = ${fmt(Number(sn.toPrecision(12)))}`; v.push(an, sn); }
        add('متتالية', t, v, 'seq');
      }
      did = true;
    }
  }

  // اشتقاق وتكامل لكثيرات الحدود
  if (!did && /اشتق|مشتق|تفاضل|derivative|differentiat|تكامل|كامل|integral|integrate|∫/i.test(q)) {
    const V = N.replace(/(?<![؀-ۿa-zA-Z])س(?![؀-ۿa-zA-Z])/g, 'x');
    const spans = (V.match(/[0-9x+\-*\/^().\s]{3,}/g) || []).map(s => s.trim()).filter(s => /x/.test(s) && /[\dx]/.test(s));
    spans.sort((a, b) => b.length - a.length);
    for (const sp of spans) {
      const expr = sp.replace(/^[+\-*\/^\s]+|[+\-*\/^\s]+$/g, '').replace(/^f\s*\(x\)\s*=/, '');
      let co = null; try { co = C.polyFit(x => C.evalExpr(expr, { vars: { x } }), 6); } catch { co = null; }
      if (!co) continue;
      const integ = /تكامل|كامل|integral|integrate|∫/i.test(q), d1 = C.derivativeCoeffs(co);
      if (!integ) { const d2 = C.derivativeCoeffs(d1); add('مشتقة', `f(x) = ${C.polyStr(co)} ⟹ f′(x) = ${C.polyStr(d1)}${d1.length > 1 ? ` ، f″(x) = ${C.polyStr(d2)}` : ''}`, d1.filter((_, i) => i < 0).concat([]), 'der'); out[out.length - 1].vals = d1.filter(v => v !== 0 && Math.abs(v) < 1e6); }
      else { const I = C.integralCoeffs(co), pr = /من\s*(-?\d+(?:\.\d+)?)\s*(?:إلى|الى|الي)\s*(-?\d+(?:\.\d+)?)/.exec(N.replace(sp, ' ')); let t = `∫(${C.polyStr(co)})dx = ${C.polyStr(I)} + C`; const v = I.filter(x => x !== 0 && Math.abs(x) < 1e6); if (pr) { const a = +pr[1], b = +pr[2], r = C.polyAt(I, b) - C.polyAt(I, a); t += `؛ والتكامل المحدود من ${a} إلى ${b} = ${fmt(Number(r.toPrecision(10)))}`; v.push(Number(r.toPrecision(6))); } add('تكامل', t, v, 'int'); }
      did = true; break;
    }
  }

  // هندسة سريعة
  if (!did && /مساح|محيط|حجم|وتر|area|perimeter|volume/i.test(q)) {
    const g = (re) => { const m = re.exec(N); return m ? +m[1] : null; };
    const r0 = g(/(?:نصف\s*قطر[\u0621-\u064A]*|r\s*=)\s*(\d+(?:\.\d+)?)/), dm = g(/(?<!نصف)\s*قطر[\u0621-\u064A]*\s*(\d+(?:\.\d+)?)/);
    const r = r0 != null ? r0 : dm != null ? dm / 2 : null;
    const h = g(/(?:ارتفاع[\u0621-\u064A]*|h\s*=)\s*(\d+(?:\.\d+)?)/), l = g(/(?:طول[\u0621-\u064A]*|l\s*=)\s*(\d+(?:\.\d+)?)/), w = g(/(?:عرض[\u0621-\u064A]*|w\s*=)\s*(\d+(?:\.\d+)?)/), sd = g(/(?:ضلع[\u0621-\u064A]*)\s*(\d+(?:\.\d+)?)/);
    const P = Math.PI;
    if (/كر[ةه]/.test(q) && r != null) { const V = 4 / 3 * P * r ** 3, A = 4 * P * r * r; add('كرة', `كرة نصف قطرها ${fmt(r)}: الحجم = 4/3 π r³ = ${fmt(Number(V.toPrecision(8)))}، المساحة السطحية = 4π r² = ${fmt(Number(A.toPrecision(8)))}`, [Number(V.toPrecision(5)), Number(A.toPrecision(5))], 'geo'); did = true; }
    else if (/أسطوان|اسطوان/.test(q) && r != null && h != null) { const V = P * r * r * h, A = 2 * P * r * (r + h); add('أسطوانة', `أسطوانة r=${fmt(r)}، h=${fmt(h)}: الحجم = π r² h = ${fmt(Number(V.toPrecision(8)))}، المساحة الجانبية = 2π r h = ${fmt(Number((2 * P * r * h).toPrecision(8)))}، الكلية = ${fmt(Number(A.toPrecision(8)))}`, [Number(V.toPrecision(5)), Number(A.toPrecision(5))], 'geo'); did = true; }
    else if (/مخروط/.test(q) && r != null && h != null) { const V = P * r * r * h / 3, sl = Math.hypot(r, h); add('مخروط', `مخروط r=${fmt(r)}، h=${fmt(h)}: الحجم = ⅓ π r² h = ${fmt(Number(V.toPrecision(8)))}، الارتفاع الجانبي = ${fmt(Number(sl.toPrecision(8)))}، المساحة الجانبية = π r l = ${fmt(Number((P * r * sl).toPrecision(8)))}`, [Number(V.toPrecision(5))], 'geo'); did = true; }
    else if (/دائر/.test(q) && r != null) { const A = P * r * r, Cc = 2 * P * r; add('دائرة', `دائرة نصف قطرها ${fmt(r)}: المساحة = π r² = ${fmt(Number(A.toPrecision(8)))}، المحيط = 2π r = ${fmt(Number(Cc.toPrecision(8)))}`, [Number(A.toPrecision(5)), Number(Cc.toPrecision(5))], 'geo'); did = true; }
    else if (/مستطيل/.test(q) && l != null && w != null) { add('مستطيل', `مستطيل ${fmt(l)}×${fmt(w)}: المساحة = ${fmt(l * w)}، المحيط = ${fmt(2 * (l + w))}، القطر = ${fmt(Number(Math.hypot(l, w).toPrecision(8)))}`, [l * w, 2 * (l + w)], 'geo'); did = true; }
    else if (/مربع/.test(q) && (sd != null || l != null)) { const a = sd ?? l; add('مربع', `مربع ضلعه ${fmt(a)}: المساحة = ${fmt(a * a)}، المحيط = ${fmt(4 * a)}، القطر = ${fmt(Number((a * Math.SQRT2).toPrecision(8)))}`, [a * a, 4 * a], 'geo'); did = true; }
    else if (/وتر|فيثاغور|قائم/.test(q)) { const ab = nums(N).filter(v => v > 0); if (ab.length === 2 && /وتر/.test(q)) { const c = Math.hypot(ab[0], ab[1]); add('فيثاغورس', `الوتر = √(${fmt(ab[0])}² + ${fmt(ab[1])}²) = ${fmt(Number(c.toPrecision(10)))}`, [Number(c.toPrecision(6))], 'geo'); did = true; } }
  }

  // وحدات
  if (!did && /حوّل|حول|حوِّل|convert|إلى|الى|يساوي|كم\s+\S+\s+في/i.test(N)) { const c = C.convertUnits(q); if (c) { add('تحويل وحدات', c.line, [Number(c.key.toPrecision(8))], 'unit'); did = true; } }

  // تواريخ وأعمار
  if (!did) {
    const ds = C.findDates(q);
    if (ds.length && /عمر|كم (?:سنة|يوم|شهر)|الفرق|المدة|منذ|بين|مرّ|مر على|age|since|between|days/i.test(N)) {
      let a = ds[0], b = ds[1];
      if (!b && o.now) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(o.now); if (m) b = { y: +m[1], m: +m[2], d: +m[3] }; }
      if (b && !(!ds[1] && a.y === b.y && a.m === b.m && a.d === b.d)) {
        const ka = a.y * 372 + a.m * 31 + a.d, kb = b.y * 372 + b.m * 31 + b.d; if (ka > kb) [a, b] = [b, a];
        const d = C.dateDiff(a, b), pad = x => String(x).padStart(2, '0');
        add('فرق تواريخ', `من ${a.y}-${pad(a.m)}-${pad(a.d)} إلى ${b.y}-${pad(b.m)}-${pad(b.d)}: ${d.y} سنة و${d.mo} شهر و${d.d} يوم (إجمالي ${d.days} يوم ≈ ${fmt(Number((d.days / 7).toFixed(1)))} أسبوع)${!ds[1] ? ' — التاريخ الحالي حسب ساعة النظام' : ''}`, [d.y, d.days], 'date'); did = true;
      }
    }
  }

  // حساب مباشر
  if (!did) {
    const body = N.replace(/\bpi\b/gi, ' pi ');
    const cand = (body.match(/(?:\d[\d.]*|\bsqrt\b|\bsin\b|\bcos\b|\btan\b|\blog\b|\bln\b|\bpi\b|[()])(?:\s*(?:[\d.+\-*\/^()!%]|\bsqrt\b|\bsin\b|\bcos\b|\btan\b|\blog\b|\bln\b|\bpi\b))*/g) || []).map(s => s.trim()).filter(s => /[+\-*\/^!%]|sqrt|sin|cos|tan|log|ln/.test(s) && /\d/.test(s) && !/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(s) && !/^\d+\s*%$/.test(s));
    cand.sort((a, b) => b.length - a.length);
    const sp = cand[0];
    if (sp && (/احسب|كم يساوي|ناتج|حاصل|قيمة|بسّط|بسط|يساوي|=\s*[؟?]?\s*$|[؟?]\s*$|calculate|evaluate/i.test(N) || sp.replace(/\s/g, '').length >= 0.5 * N.replace(/\s/g, '').length)) {
      try {
        const deg = !/راديان|rad\b/i.test(N);
        const v = C.evalExpr(sp, { deg });
        if (Number.isFinite(v)) { add('حساب', `${sp.replace(/\*/g, '×').replace(/\s+/g, ' ')} = ${fmt(Number(v.toPrecision(12)))}${/sin|cos|tan/.test(sp) ? (deg ? ' (بالدرجات)' : ' (بالراديان)') : ''}`, [Number(v.toPrecision(8))], 'calc'); did = true; }
      } catch { /* ليست عملية */ }
    }
  }
  return out;
}

const SCI = new Set(['math', 'phys', 'chem', 'bio']);
export function analyze(q, o = {}) {
  const res = { block: '', src: [], checks: [], plan: false, n: 0 };
  try {
    q = String(q || '').slice(0, 1500);
    const mode = o.mode || 'daily';
    if (!q.trim() || NO_BRAIN.has(mode)) return res;
    const items = o.hasImage ? [] : engines(q, { ...o, mode });
    const qnums = nums(C.norm(q)).length;
    const lines = items.map(i => `- ${i.text.replace(/\n\s*/g, '\n  ')}`);
    const sheets = /^(?:daily|tm|tp|tc|tb|qk|check|hint|quiz)$/.test(mode) ? sheetsFor(q, 2) : [];
    let block = '';
    if (items.length) {
      const how = mode === 'hint' ? 'لا تكشف الناتج النهائي للطالب؛ استخدمها فقط لتتأكد أن تلميحك صحيح.' : mode === 'check' ? 'قارن إجابة الطالب بها وأخبره بدقة أين الصواب والخطأ.' : mode === 'quiz' ? 'استخدمها للتحقق من مفتاح الإجابة ولا تعرضها قبل أن يجيب الطالب.' : 'اعتمد هذه الأرقام حرفيًا ولا تعد حسابها، واشرح الطريقة للطالب باختصار وبخطوات واضحة.';
      block += `\n\nنتائج حسبها الكود بدقة (موثوقة): ${how}\n${lines.join('\n')}`;
      res.src.push({ k: 'c', t: 'حُسب بالكود', x: items.map(i => i.text).join('\n').slice(0, 900) });
    }
    if (sheets.length && !items.length && (qnums || SCI.has(sbKey(o.sb)))) block += '\n\nقوانين مرجعية موثوقة (استخدم ما يلزم فقط):\n- ' + sheets.join('\n- ');
    const pr = protoFor(subjectName(o.sb, q)); if (pr && (items.length || qnums)) block += '\n' + pr;
    res.block = block; res.n = items.length;
    res.checks = items.filter(i => i.vals.length).map(i => ({ key: i.key, vals: i.vals }));
    const wordProb = qnums >= 2 && /احسب|جد|أوجد|اوجد|كم\b|ما (?:هو|هي) |مسألة|سيارة|جسم|قطار|يتحرك|تسقط|يقطع|يلقى|تُلقى|قوة|سرعة|تسارع|مول|تركيز|ضغط|حجم|كتلة/.test(q) && !/^(?:hint|quiz|chef|plan|sum|ql)$/.test(mode) && (SCI.has(sbKey(o.sb)) || /m\/s|م\/ث|نيوتن|جول|كجم|كغ|لتر|مول|فولت|أوم/.test(q));
    res.plan = !items.length && wordProb && !o.hasImage;
  } catch { return { block: '', src: [], checks: [], plan: false, n: 0 }; }
  return res;
}
const sbKey = sb => ({ math: 'math', phys: 'phys', chem: 'chem', bio: 'bio' })[sb] || '';
function subjectName(sb, q) {
  if (sb === 'math') return 'رياضيات'; if (sb === 'phys') return 'فيزياء'; if (sb === 'chem') return 'كيمياء'; if (sb === 'bio') return 'أحياء';
  return /فيزياء|سرعة|تسارع|نيوتن|جول/.test(q) ? 'فيزياء' : /كيمياء|مول|عنصر/.test(q) ? 'كيمياء' : '';
}

// ===== مخطِّط الكود للمسائل الكلامية (استدعاء واحد قصير للنموذج) =====
export const PLAN_PROMPT = 'حوّل مسألة الطالب إلى خطة حساب بصيغة JSON فقط دون أي شرح: {"vars":{"m":2,"F":10},"steps":[{"name":"a","expr":"F/m","say":"التسارع بوحدة م/ث²"}]}. قواعد: أسماء المتغيرات إنجليزية (حرف ثم أحرف/أرقام)، التعابير حسابية فقط (+ - * / ^ sqrt sin cos tan log ln pi) وتستخدم vars وخطوات سابقة، الزوايا بالدرجات، وحّد الوحدات قبل الحساب (كم/س ÷ 3.6 = م/ث)، أقصى 8 خطوات، آخر خطوة هي المطلوب. إذا لم تكن مسألة حسابية أعد {"vars":{},"steps":[]}.';
export function runPlan(raw) {
  try {
    const m = /\{[\s\S]*\}/.exec(String(raw || '')); if (!m) return null;
    const j = JSON.parse(m[0]), vars = {}, ok = /^[A-Za-z_][A-Za-z_0-9]{0,11}$/;
    for (const [k, v] of Object.entries(j.vars || {})) { if (!ok.test(k) || typeof v !== 'number' || !Number.isFinite(v)) return null; vars[k] = v; }
    const steps = Array.isArray(j.steps) ? j.steps.slice(0, 8) : []; if (!steps.length) return null;
    const lines = [], vals = [];
    for (const s of steps) {
      if (!s || !ok.test(String(s.name || '')) || typeof s.expr !== 'string') return null;
      const v = C.evalExpr(s.expr, { vars, deg: true, digits: true }); if (!Number.isFinite(v)) return null;
      vars[s.name] = v; lines.push(`${String(s.say || s.name).replace(/[\n\r`]/g, ' ').slice(0, 60)} (${s.name} = ${s.expr.replace(/\*/g, '×').slice(0, 60)}) = ${fmt(Number(v.toPrecision(8)))}`);
    }
    const last = vars[steps[steps.length - 1].name];
    vals.push(Number(last.toPrecision(5)));
    return { text: 'خطة حساب مبنية على فهم المسألة (الأرقام دقيقة، لكن تأكد أن الخطة تطابق المسألة قبل اعتمادها):\n  ' + lines.join('\n  '), vals };
  } catch { return null; }
}
export function planBlock(p) { return p ? `\n\nحاسبة الكود نفّذت الخطة التالية:\n- ${p.text}\nإن وافقت الخطة المسألة فاعتمد أرقامها حرفيًا، وإن رأيت خللًا في فهمها فصحّحه بحذر.` : ''; }

// ===== تحقق نهائي من الجواب =====
function textNums(t) {
  const s = C.norm(t).replace(/(?<=\d)\s+(?=\d{3}\b)/g, ''), out = [];
  for (const m of s.matchAll(/(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/g)) if (+m[2]) out.push(+m[1] / +m[2]);
  for (const m of s.matchAll(/(-?\d+(?:\.\d+)?)(?:\s*[×x*]\s*10\^?(-?\d+))?/g)) out.push(m[2] ? +m[1] * 10 ** +m[2] : +m[1]);
  return out;
}
const near = (a, b) => Math.abs(a - b) <= Math.max(0.011, Math.abs(b) * 0.006);
export function verify(text, checks) {
  try {
    if (!checks || !checks.length || !text || text.length < 6) return '';
    const have = textNums(text); if (!have.length) return '';
    const miss = [];
    for (const c of checks) {
      const vals = c.vals.filter(v => Number.isFinite(v) && Math.abs(v) < 1e9 && (Number.isInteger(v) || Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 || ['pct', 'stat', 'geo', 'mm', 'unit', 'calc', 'disc', 'vat', 'seq', 'date'].includes(c.key)));
      const lost = vals.filter(v => !have.some(h => near(h, v)) && !have.some(h => near(h, -v) && false));
      if (c.key === 'eq' || c.key === 'sys' || c.key === 'el' || c.key === 'mm') { if (lost.length && lost.length === vals.length) miss.push(...lost); }
      else if (lost.length) miss.push(...lost.slice(0, 2));
    }
    const u = [...new Set(miss.map(v => fmt(Number(v.toPrecision(6)))))].slice(0, 4);
    return u.length ? '\n\nتحقّق الكود: الناتج المحسوب بدقة هو ' + u.join(' ، ') + ' — تأكّد أن حلّك أعلاه يطابقه.' : '';
  } catch { return ''; }
}
