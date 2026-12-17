// مُدرك — محرك الرياضيات بالكود (بلا eval ولا مكتبات). كل دالة نقية وسريعة ومحدودة الحجم.
const AD = '٠١٢٣٤٥٦٧٨٩', PD = '۰۱۲۳۴۵۶۷۸۹';
const SUPD = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };

export function norm(s) {
  return String(s == null ? '' : s)
    .replace(/[٠-٩]/g, d => AD.indexOf(d)).replace(/[۰-۹]/g, d => PD.indexOf(d))
    .replace(/٫/g, '.').replace(/٬/g, '').replace(/(?<=\d),(?=\d{3}(?!\d))/g, '')
    .replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_, u) => '^' + [...u].map(c => SUPD[c]).join(''))
    .replace(/[−–—‒]/g, '-').replace(/[×✕✖⋅∙]/g, '*').replace(/÷/g, '/').replace(/√/g, ' sqrt ').replace(/π/g, ' pi ');
}

export function fmt(n) {
  if (typeof n !== 'number' || Number.isNaN(n)) return 'غير معرّف';
  if (!Number.isFinite(n)) return n > 0 ? '∞' : '-∞';
  if (Object.is(n, -0) || Math.abs(n) < 1e-12) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-6) {
    const e = Math.floor(Math.log10(a)); let m = n / 10 ** e; m = Number(m.toPrecision(6));
    if (Math.abs(m) >= 10) { m /= 10; return Number(m.toPrecision(6)) + '×10^' + (e + 1); }
    return m + '×10^' + e;
  }
  return String(Number(n.toPrecision(12)));
}

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const snap = v => (Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(14)));
const RAD = Math.PI / 180;
const fact = n => { if (!Number.isInteger(n) || n < 0 || n > 170) throw new Error('fact'); let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };

export function evalExpr(src, { vars = {}, deg = false, digits = false } = {}) {
  const s = norm(src).replace(/\*\*/g, '^');
  if (s.length > 300) throw new Error('long');
  const FN1 = {
    sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2, exp: Math.exp,
    floor: Math.floor, ceil: Math.ceil, round: Math.round, fact,
    sin: v => snap(Math.sin(deg ? v * RAD : v)), cos: v => snap(Math.cos(deg ? v * RAD : v)), tan: v => snap(Math.tan(deg ? v * RAD : v)),
    asin: v => snap(Math.asin(v) / (deg ? RAD : 1)), acos: v => snap(Math.acos(v) / (deg ? RAD : 1)), atan: v => snap(Math.atan(v) / (deg ? RAD : 1)),
  };
  const FN2 = { pow: Math.pow, max: Math.max, min: Math.min, mod: (a, b) => a % b, root: (n, x) => Math.pow(x, 1 / n), gcd, ncr: (n, r) => fact(n) / (fact(r) * fact(n - r)), npr: (n, r) => fact(n) / fact(n - r) };
  const T = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    let m;
    if ((m = /^(\d+(?:\.\d+)?|\.\d+)(?:[eE]([+-]?\d+)(?![A-Za-z]))?/.exec(s.slice(i, i + 40)))) { T.push({ k: 'n', v: parseFloat(m[1] + (m[2] ? 'e' + m[2] : '')) }); i += m[0].length; continue; }
    if ((m = (digits ? /^[A-Za-z_][A-Za-z_0-9]*/ : /^[A-Za-z_]+/).exec(s.slice(i, i + 20)))) { T.push({ k: 'i', v: m[0].toLowerCase() === m[0] ? m[0] : m[0] }); i += m[0].length; continue; }
    if ('+-*/^()!%,'.includes(c)) { T.push({ k: 'o', v: c }); i++; continue; }
    throw new Error('char');
  }
  let p = 0;
  const peek = () => T[p], isO = (t, c) => t && t.k === 'o' && t.v === c;
  const expect = c => { if (isO(T[p], c)) p++; else throw new Error('expect ' + c); };
  function expr() { let v = term(); for (;;) { const t = peek(); if (isO(t, '+')) { p++; v += term(); } else if (isO(t, '-')) { p++; v -= term(); } else return v; } }
  function term() {
    let v = unary();
    for (;;) {
      const t = peek(), prev = T[p - 1];
      if (isO(t, '*')) { p++; v *= unary(); }
      else if (isO(t, '/')) { p++; v /= unary(); }
      else if (t && (t.k === 'i' || isO(t, '(') || (t.k === 'n' && prev && (prev.k === 'o' && prev.v === ')')))) { v *= power(); }
      else return v;
    }
  }
  function unary() { const t = peek(); if (isO(t, '-')) { p++; return -unary(); } if (isO(t, '+')) { p++; return unary(); } return power(); }
  function power() { const b = postfix(); if (isO(peek(), '^')) { p++; const e = unary(); const r = Math.pow(b, e); if (!Number.isFinite(r) && Number.isFinite(b) && Number.isFinite(e) && !(b === 0 && e < 0)) throw new Error('pow'); return r; } return b; }
  function postfix() { let v = primary(); for (;;) { const t = peek(); if (isO(t, '!')) { p++; v = fact(v); } else if (isO(t, '%')) { p++; v /= 100; } else return v; } }
  function primary() {
    const t = T[p++];
    if (!t) throw new Error('end');
    if (t.k === 'n') return t.v;
    if (isO(t, '(')) { const v = expr(); expect(')'); return v; }
    if (t.k === 'i') {
      const name = t.v, low = name.toLowerCase();
      if (has(FN1, low) && !has(vars, name)) {
        if (isO(peek(), '(')) { p++; const v = expr(); expect(')'); return FN1[low](v); }
        return FN1[low](power());
      }
      if (has(FN2, low) && isO(peek(), '(')) { p++; const a = [expr()]; while (isO(peek(), ',')) { p++; a.push(expr()); } expect(')'); return FN2[low](...a); }
      if (has(vars, name)) return vars[name];
      if (low === 'pi') return Math.PI;
      if (low === 'e' && !has(vars, 'e')) return Math.E;
      if (name.length > 1 && [...name].every(ch => has(vars, ch) || ch === 'e' || ch === 'p')) { // مثل xy أو 2xy
        let r = 1; for (const ch of name) r *= has(vars, ch) ? vars[ch] : Math.E; return r;
      }
      throw new Error('var ' + name);
    }
    throw new Error('tok');
  }
  const v = expr();
  if (p < T.length) throw new Error('trail');
  return v;
}

// ===== كثيرات الحدود =====
function solveLin(A, y) {
  const n = y.length, M = A.map((r, i) => [...r, y[i]]);
  for (let c = 0; c < n; c++) {
    let b = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[b][c])) b = r;
    if (Math.abs(M[b][c]) < 1e-12) return null;
    [M[c], M[b]] = [M[b], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
const hornerEval = (c, x) => c.reduceRight((a, v) => a * x + v, 0);
const tidy = v => (Math.abs(v) < 1e-9 ? 0 : Math.abs(v - Math.round(v)) < 1e-8 ? Math.round(v) : Number(v.toPrecision(10)));

// يستخرج معاملات كثير حدود (من الدرجة الصفر حتى maxDeg) من دالة، أو null إن لم تكن كثيرة حدود.
export function polyFit(f, maxDeg = 6) {
  const n = maxDeg + 1, xs = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5].slice(0, n);
  const y = xs.map(f);
  if (y.some(v => !Number.isFinite(v))) return null;
  const c = solveLin(xs.map(x => Array.from({ length: n }, (_, k) => x ** k)), y);
  if (!c) return null;
  for (const x of [0.5, -1.5, 2.5, 6, -0.7, 3.3, -5.2]) { const a = hornerEval(c, x), b = f(x); if (!Number.isFinite(b) || Math.abs(a - b) > 1e-6 * (1 + Math.abs(b))) return null; }
  const cc = c.map(tidy); while (cc.length > 1 && cc[cc.length - 1] === 0) cc.pop();
  return cc;
}

const SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = n => [...String(n)].map(d => SUPS[+d]).join('');
export function polyStr(c, v = 'x') {
  const parts = [];
  for (let k = c.length - 1; k >= 0; k--) {
    const a = c[k]; if (a === 0 && c.length > 1) continue;
    const ab = Math.abs(a), body = k === 0 ? fmt(ab) : (ab === 1 ? '' : fmt(ab)) + v + (k > 1 ? sup(k) : '');
    parts.push((parts.length ? (a < 0 ? ' - ' : ' + ') : (a < 0 ? '-' : '')) + body);
  }
  return parts.join('') || '0';
}

function frac(v, maxD = 24) { // كسر بسيط إن وُجد
  if (!Number.isFinite(v)) return null;
  for (let d = 1; d <= maxD; d++) { const n = v * d; if (Math.abs(n - Math.round(n)) < 1e-9) return [Math.round(n), d]; }
  return null;
}
export function numStr(v) {
  const f = frac(v), s = fmt(v);
  if (f && f[1] > 1 && Math.abs(v) < 1e6) return (f[0] < 0 ? '-' : '') + Math.abs(f[0]) + '/' + f[1] + ' (= ' + s + ')';
  return s;
}

const divisors = n => { const r = []; for (let i = 1; i * i <= n; i++) if (n % i === 0) { r.push(i); if (i * i !== n) r.push(n / i); } return r; };
function rationalRoot(c) {
  if (!c.every(Number.isInteger)) return null;
  let k = 0; while (c[k] === 0) k++;
  if (k > 0) return 0;
  const a0 = Math.abs(c[0]), an = Math.abs(c[c.length - 1]);
  if (a0 > 1e6 || an > 1e6) return null;
  for (const p of divisors(a0)) for (const q of divisors(an)) for (const sg of [1, -1]) { const x = sg * p / q; if (Math.abs(hornerEval(c, x)) < 1e-9) return x; }
  return null;
}
function deflate(c, r) { // قسمة تركيبية على (x - r)
  const n = c.length - 1, out = new Array(n); let carry = 0;
  for (let k = n; k >= 1; k--) { carry = c[k] + carry * r; out[k - 1] = carry; }
  return out;
}
function dk(c) { // Durand–Kerner: كل الجذور (مركّبة)
  const n = c.length - 1, a = c.map(v => v / c[n]);
  const R = 1 + Math.max(...a.slice(0, n).map(Math.abs));
  let z = Array.from({ length: n }, (_, k) => [R * Math.cos(2 * Math.PI * k / n + 0.4), R * Math.sin(2 * Math.PI * k / n + 0.4)]);
  const mul = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]], sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
  const div = (p, q) => { const d = q[0] * q[0] + q[1] * q[1]; return [(p[0] * q[0] + p[1] * q[1]) / d, (p[1] * q[0] - p[0] * q[1]) / d]; };
  const ev = x => { let r = [0, 0]; for (let k = n; k >= 0; k--) { r = mul(r, x); r[0] += a[k]; } return r; };
  for (let it = 0; it < 400; it++) {
    let mv = 0;
    for (let k = 0; k < n; k++) { let den = [1, 0]; for (let j = 0; j < n; j++) if (j !== k) den = mul(den, sub(z[k], z[j])); const d = div(ev(z[k]), den); z[k] = sub(z[k], d); mv = Math.max(mv, Math.abs(d[0]) + Math.abs(d[1])); }
    if (mv < 1e-13) break;
  }
  return z;
}
// جذور حقيقية ومركّبة لكثير حدود (معاملات من الأدنى للأعلى)
export function polyRoots(c0) {
  let c = [...c0], reals = [];
  while (c.length > 3) { const r = rationalRoot(c); if (r === null) break; reals.push(r); c = deflate(c, r); if (c.length > 1 && c[0] === 0) { /* جذر صفري متكرر */ } }
  let complex = [];
  if (c.length === 3) {
    const [C, B, A] = c, D = B * B - 4 * A * C;
    if (D > 1e-12) { reals.push((-B + Math.sqrt(D)) / (2 * A), (-B - Math.sqrt(D)) / (2 * A)); }
    else if (Math.abs(D) <= 1e-12) reals.push(-B / (2 * A));
    else complex.push([-B / (2 * A), Math.sqrt(-D) / (2 * A)]);
  } else if (c.length === 2) reals.push(-c[0] / c[1]);
  else if (c.length > 3) {
    for (const z of dk(c)) { if (Math.abs(z[1]) < 1e-6) reals.push(z[0]); else if (z[1] > 0) complex.push(z); }
  }
  reals = reals.map(r => Math.abs(r) < 1e-9 ? 0 : Number(r.toPrecision(10))).sort((a, b) => a - b);
  return { reals, complex };
}

// ===== حل المعادلات =====
const VARMAP = s => s.replace(/(?<![\u0600-\u06FFa-zA-Z])س(?![\u0600-\u06FFa-zA-Z])/g, 'x').replace(/(?<![\u0600-\u06FFa-zA-Z])ص(?![\u0600-\u06FFa-zA-Z])/g, 'y').replace(/(?<![\u0600-\u06FFa-zA-Z])ع(?![\u0600-\u06FFa-zA-Z])/g, 'z');
const EQCH = '0-9a-zA-Z\\s.+\\-*/^()%!,';

export function findEquations(q) {
  const n = VARMAP(norm(q));
  const re = new RegExp('([' + EQCH + ']{1,80}?)(<=|>=|=|<|>|≤|≥|≠)([' + EQCH + ']{1,80})', 'g');
  const out = [];
  for (const part of n.split(/\band\b|[;\n\u060C]|\s\u0648\s/)) {
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(part)) && out.length < 4) {
    const lhs = m[1].trim(), rhs = m[3].trim().replace(/[,،.]+$/, '');
    if (!/[xyz]/.test(lhs + rhs) || !/\d|[xyz]/.test(lhs) || !rhs) continue;
    // المتغير المنفرد فقط (نمنع كلمات إنجليزية)
    if (/[a-wA-Z]{2,}/.test((lhs + rhs).replace(/sqrt|sin|cos|tan|log|ln|abs|exp|pi/gi, ''))) continue;
    out.push({ lhs, op: m[2], rhs, raw: lhs + ' ' + m[2] + ' ' + rhs });
  }
  }
  return out;
}

const mk1 = (lhs, rhs) => x => evalExpr(lhs, { vars: { x } }) - evalExpr(rhs, { vars: { x } });
const mk2 = (lhs, rhs) => (x, y) => evalExpr(lhs, { vars: { x, y } }) - evalExpr(rhs, { vars: { x, y } });

export function solveOne(eq) {
  const f = mk1(eq.lhs, eq.rhs);
  let co = polyFit(f, 4);
  const lines = [], keys = [];
  if (eq.op !== '=') return solveIneq(eq, co);
  if (!co) {
    // جذور عددية على مجال بحث
    const roots = [];
    try {
      let prev = f(-100), px = -100;
      for (let x = -99.9; x <= 100; x += 0.1) { const v = f(x); if (Number.isFinite(prev) && Number.isFinite(v) && prev * v < 0) { let a = px, b = x; for (let k = 0; k < 60; k++) { const mid = (a + b) / 2; if (f(a) * f(mid) <= 0) b = mid; else a = mid; } roots.push(Number(((a + b) / 2).toPrecision(8))); } prev = v; px = x; }
    } catch { /* تجاهل */ }
    if (!roots.length) return null;
    lines.push(`المعادلة ${eq.raw}: الحلول العددية التقريبية في [-100، 100]: x ≈ ${roots.slice(0, 6).map(fmt).join('، ')}`);
    return { lines, keys: roots.slice(0, 6) };
  }
  const deg = co.length - 1;
  const shown = `${eq.raw}`;
  if (deg === 0) { lines.push(`${shown}: ${co[0] === 0 ? 'صحيحة لكل الأعداد (متطابقة)' : 'لا حل لها (تناقض)'}`); return { lines, keys: [] }; }
  const r = polyRoots(co);
  if (deg === 1) { lines.push(`${shown} ⟹ ${polyStr(co)} = 0 ⟹ x = ${numStr(r.reals[0])}`); keys.push(r.reals[0]); return { lines, keys }; }
  if (deg === 2) {
    const [c, b, a] = co, D = b * b - 4 * a * c;
    lines.push(`${shown.replace(/\s+/g,'')===(polyStr(co)+'=0').replace(/\s+/g,'')?polyStr(co)+' = 0':shown+' ⟹ '+polyStr(co)+' = 0'} (a=${fmt(a)}, b=${fmt(b)}, c=${fmt(c)})؛ المميّز Δ = b²-4ac = ${fmt(D)}`);
    if (D > 1e-12) {
      lines.push(`جذران حقيقيان مختلفان: x₁ = ${numStr(r.reals[0])} ، x₂ = ${numStr(r.reals[1])}`);
      const sq = Math.sqrt(D); if (!Number.isInteger(sq) && Number.isInteger(b) && Number.isInteger(a) && Number.isInteger(c)) lines.push(`الصيغة: x = (${fmt(-b)} ± √${fmt(D)}) ÷ ${fmt(2 * a)}`);
      const f1 = frac(r.reals[0]), f2 = frac(r.reals[1]);
      if (f1 && f2 && a !== 0) lines.push(`التحليل: ${fmt(a) === '1' ? '' : fmt(a)}(x ${r.reals[0] <= 0 ? '+' : '-'} ${numStr(Math.abs(r.reals[0])).split(' ')[0]})(x ${r.reals[1] <= 0 ? '+' : '-'} ${numStr(Math.abs(r.reals[1])).split(' ')[0]})`.replace('(x - 0)', 'x').replace('(x + 0)', 'x'));
      keys.push(...r.reals);
    } else if (Math.abs(D) <= 1e-12) { lines.push(`جذر حقيقي مكرر: x = ${numStr(r.reals[0])}`); keys.push(r.reals[0]); }
    else { const z = r.complex[0]; lines.push(`لا جذور حقيقية لأن Δ < 0؛ الجذران مركّبان: x = ${fmt(z[0])} ± ${fmt(Math.abs(z[1]))}i`); }
    const vx = -b / (2 * a), vy = a * vx * vx + b * vx + c;
    lines.push(`رأس القطع المكافئ: (${numStr(vx).split(' ')[0]}، ${numStr(vy).split(' ')[0]})، ${a > 0 ? 'قيمة صغرى' : 'قيمة عظمى'} = ${fmt(vy)}، محور التماثل x = ${numStr(vx).split(' ')[0]}، مقطع y = ${fmt(c)}`);
    return { lines, keys };
  }
  lines.push(`${shown} ⟹ ${polyStr(co)} = 0 (درجة ${deg})`);
  lines.push(`الجذور الحقيقية: ${r.reals.length ? r.reals.map(numStr).join('، ') : 'لا يوجد'}` + (r.complex.length ? `؛ وجذور مركّبة: ${r.complex.map(z => `${fmt(z[0])} ± ${fmt(Math.abs(z[1]))}i`).join('، ')}` : ''));
  keys.push(...r.reals);
  return { lines, keys };
}

function solveIneq(eq, co) {
  if (!co || co.length !== 2) {
    if (co && co.length === 3) {
      const r = polyRoots(co).reals, [, , a] = co;
      if (r.length) {
        const pos = eq.op === '>' || eq.op === '>=' || eq.op === '≥';
        const eqn = eq.op.includes('=') || eq.op === '≤' || eq.op === '≥';
        const sgn = (a > 0) === pos ? 'outside' : 'inside';
        const [x1, x2] = [r[0], r[1] ?? r[0]]; const o = eqn ? '≤' : '<', c = eqn ? '≥' : '>';
        return { lines: [`${eq.raw}: الجذران ${fmt(x1)} و${fmt(x2)}؛ الحل: ` + (sgn === 'inside' ? `${fmt(x1)} ${o} x ${o} ${fmt(x2)}` : `x ${o} ${fmt(x1)} أو x ${c} ${fmt(x2)}`)], keys: [x1, x2] };
      }
    }
    return null;
  }
  const [b, a] = co, x0 = -b / a;
  let op = eq.op === '≤' ? '<=' : eq.op === '≥' ? '>=' : eq.op;
  if (op === '≠') return { lines: [`${eq.raw}: الحل: x ≠ ${numStr(x0)}`], keys: [x0] };
  if (a < 0) op = { '<': '>', '>': '<', '<=': '>=', '>=': '<=' }[op];
  const sym = { '<': '<', '>': '>', '<=': '≤', '>=': '≥' }[op];
  return { lines: [`${eq.raw} ⟹ ${polyStr(co)} ${eq.op === '≤' ? '≤' : eq.op === '≥' ? '≥' : eq.op} 0 ⟹ x ${sym} ${numStr(x0)}${a < 0 ? ' (انعكس اتجاه المتباينة لأن المعامل سالب)' : ''}`], keys: [x0] };
}

export function solveSystem(e1, e2) {
  try {
    const f1 = mk2(e1.lhs, e1.rhs), f2 = mk2(e2.lhs, e2.rhs);
    const lin = f => { const c = f(0, 0), a = f(1, 0) - c, b = f(0, 1) - c; for (const [x, y] of [[2, 3], [-1, 4], [5, -2]]) if (Math.abs(a * x + b * y + c - f(x, y)) > 1e-8 * (1 + Math.abs(f(x, y)))) return null; return [a, b, -c]; };
    const A = lin(f1), B = lin(f2);
    if (!A || !B) return null;
    const [a1, b1, c1] = A, [a2, b2, c2] = B, det = a1 * b2 - a2 * b1;
    const co1 = v => (Math.abs(v) === 1 ? '' : fmt(Math.abs(v)));
    const row = (a, b, c) => `${a < 0 ? '-' : ''}${co1(a)}x ${b < 0 ? '-' : '+'} ${co1(b)}y = ${fmt(c)}`;
    if (Math.abs(det) < 1e-10) {
      const same = Math.abs(a1 * c2 - a2 * c1) < 1e-9 && Math.abs(b1 * c2 - b2 * c1) < 1e-9;
      return { lines: [`النظام: ${row(a1, b1, c1)} ، ${row(a2, b2, c2)} ⟹ ${same ? 'عدد لا نهائي من الحلول (المعادلتان متكافئتان)' : 'لا حل (مستقيمان متوازيان)'}`], keys: [] };
    }
    const x = (c1 * b2 - c2 * b1) / det, y = (a1 * c2 - a2 * c1) / det;
    return { lines: [`النظام: ${row(a1, b1, c1)} ، ${row(a2, b2, c2)} ⟹ المحدد = ${fmt(det)} ⟹ x = ${numStr(x)} ، y = ${numStr(y)}`], keys: [x, y] };
  } catch { return null; }
}

// ===== إحصاء =====
const NUM = '-?\\d+(?:\\.\\d+)?';
export function numbersIn(text) { return (norm(text).match(new RegExp(NUM, 'g')) || []).map(Number).filter(Number.isFinite); }
export function stats(arr) {
  const n = arr.length, sum = arr.reduce((a, b) => a + b, 0), mean = sum / n, s = [...arr].sort((a, b) => a - b);
  const med = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  const cnt = new Map(); for (const v of arr) cnt.set(v, (cnt.get(v) || 0) + 1);
  const mx = Math.max(...cnt.values()), mode = mx > 1 ? [...cnt].filter(([, c]) => c === mx).map(([v]) => v) : [];
  const ss = arr.reduce((a, v) => a + (v - mean) ** 2, 0);
  return { n, sum, mean, med, mode, min: s[0], max: s[n - 1], range: s[n - 1] - s[0], varP: ss / n, sdP: Math.sqrt(ss / n), varS: n > 1 ? ss / (n - 1) : NaN, sdS: n > 1 ? Math.sqrt(ss / (n - 1)) : NaN };
}

// ===== أعداد =====
export function primeFactors(n) { const f = []; let m = n; for (let p = 2; p * p <= m; p += p === 2 ? 1 : 2) while (m % p === 0) { f.push(p); m /= p; } if (m > 1) f.push(m); return f; }
export const isPrime = n => n >= 2 && primeFactors(n).length === 1 && primeFactors(n)[0] === n;
export const lcm2 = (a, b) => Math.abs(a * b) / gcd(a, b);
export { gcd };

export function factorString(n) {
  const f = primeFactors(n), c = new Map(); for (const p of f) c.set(p, (c.get(p) || 0) + 1);
  return [...c].map(([p, k]) => k > 1 ? `${p}${sup(k)}` : `${p}`).join(' × ');
}

// ===== متتابعات =====
export function sequenceInfo(a) {
  if (a.length < 3) return null;
  const d = a[1] - a[0];
  if (a.every((v, i) => i === 0 || Math.abs(v - a[i - 1] - d) < 1e-9)) return { type: 'arith', a1: a[0], d, next: [1, 2, 3].map(k => a[a.length - 1] + k * d) };
  if (a[0] !== 0) { const r = a[1] / a[0]; if (r !== 0 && a.every((v, i) => i === 0 || Math.abs(v - a[i - 1] * r) < 1e-9 * (1 + Math.abs(v)))) return { type: 'geo', a1: a[0], r, next: [1, 2, 3].map(k => a[a.length - 1] * r ** k) }; }
  return null;
}

// ===== مشتقات وتكاملات (كثيرات حدود) =====
export function derivativeCoeffs(c) { return c.length <= 1 ? [0] : c.slice(1).map((v, i) => v * (i + 1)); }
export function integralCoeffs(c) { return [0, ...c.map((v, i) => v / (i + 1))]; }
export const polyAt = hornerEval;

// ===== وحدات =====
const UNITS = [
  ['len', 'm', 1, ['متر', 'م', 'm', 'meter', 'meters']], ['len', 'km', 1000, ['كيلومتر', 'كيلو متر', 'كم', 'km']], ['len', 'cm', 0.01, ['سنتيمتر', 'سنتي متر', 'سنتي', 'سم', 'cm']], ['len', 'mm', 0.001, ['مليمتر', 'ملي متر', 'ملم', 'mm']],
  ['len', 'in', 0.0254, ['بوصة', 'إنش', 'انش', 'in', 'inch']], ['len', 'ft', 0.3048, ['قدم', 'ft', 'feet', 'foot']], ['len', 'mi', 1609.344, ['ميل', 'mile', 'miles']], ['len', 'yd', 0.9144, ['ياردة', 'yard']],
  ['mass', 'kg', 1, ['كيلوغرام', 'كيلوجرام', 'كيلو غرام', 'كيلو جرام', 'كيلو', 'كغ', 'كجم', 'kg']], ['mass', 'g', 0.001, ['غرام', 'جرام', 'غ', 'جم', 'g']], ['mass', 'mg', 1e-6, ['ملغرام', 'ملجرام', 'ملي غرام', 'ملي جرام', 'ملغ', 'ملجم', 'mg']], ['mass', 't', 1000, ['طن', 'ton']], ['mass', 'lb', 0.45359237, ['رطل', 'باوند', 'lb']], ['mass', 'oz', 0.028349523, ['أونصة', 'اونصة', 'oz']],
  ['time', 's', 1, ['ثانية', 'ثواني', 'ثانيه', 'ث', 's', 'sec']], ['time', 'min', 60, ['دقيقة', 'دقائق', 'دقيقه', 'min']], ['time', 'h', 3600, ['ساعة', 'ساعات', 'ساعه', 'h', 'hr']], ['time', 'day', 86400, ['يوم', 'أيام', 'ايام']], ['time', 'week', 604800, ['أسبوع', 'اسبوع', 'أسابيع']],
  ['vol', 'L', 1, ['لتر', 'ل', 'L', 'l', 'liter']], ['vol', 'mL', 0.001, ['ملي لتر', 'مليلتر', 'مل', 'ml', 'mL']], ['vol', 'm3', 1000, ['متر مكعب', 'م3', 'm3']], ['vol', 'cm3', 0.001, ['سم مكعب', 'سنتيمتر مكعب', 'سم3', 'cm3']], ['vol', 'gal', 3.785411784, ['جالون', 'gallon']],
  ['spd', 'm/s', 1, ['م/ث', 'متر/ثانية', 'متر في الثانية', 'm/s']], ['spd', 'km/h', 1 / 3.6, ['كم/س', 'كم/ساعة', 'كيلومتر في الساعة', 'km/h', 'kph']], ['spd', 'mph', 0.44704, ['ميل/ساعة', 'mph']],
  ['data', 'B', 1, ['بايت', 'byte', 'B']], ['data', 'KB', 1024, ['كيلوبايت', 'KB', 'كيلو بايت']], ['data', 'MB', 1048576, ['ميغابايت', 'ميجابايت', 'MB', 'ميجا']], ['data', 'GB', 1073741824, ['غيغابايت', 'جيجابايت', 'GB', 'جيجا']], ['data', 'TB', 1099511627776, ['تيرابايت', 'TB']],
  ['energy', 'J', 1, ['جول', 'J']], ['energy', 'kJ', 1000, ['كيلوجول', 'كيلو جول', 'kJ']], ['energy', 'cal', 4.184, ['سعرة حرارية صغيرة', 'cal']], ['energy', 'kcal', 4184, ['كيلو سعرة', 'سعرة حرارية', 'سعرات', 'سعرة', 'kcal']],
  ['press', 'Pa', 1, ['باسكال', 'Pa']], ['press', 'kPa', 1000, ['كيلو باسكال', 'kPa']], ['press', 'atm', 101325, ['ضغط جوي', 'atm', 'جو']], ['press', 'mmHg', 133.322, ['مم زئبق', 'mmHg']], ['press', 'bar', 100000, ['بار', 'bar']],
  ['area', 'm2', 1, ['متر مربع', 'م2', 'm2']], ['area', 'cm2', 0.0001, ['سم مربع', 'سنتيمتر مربع', 'سم2', 'cm2']], ['area', 'km2', 1e6, ['كيلومتر مربع', 'كم مربع', 'كم2', 'km2']], ['area', 'ha', 10000, ['هكتار']],
];
const TEMP = { 'مئوية': 'C', 'سلزيوس': 'C', '°c': 'C', 'c': 'C', 'كلفن': 'K', 'k': 'K', 'فهرنهايت': 'F', 'فهرنهيت': 'F', '°f': 'F', 'f': 'F' };
const ALIAS = []; for (const u of UNITS) for (const a of u[3]) ALIAS.push([a, u]);
ALIAS.sort((x, y) => y[0].length - x[0].length);
const ARB = '\\u0621-\\u064A';
function findUnits(text) { // كل وحدة بموضعها
  const t = text.toLowerCase(), res = [];
  const used = new Array(t.length).fill(false);
  for (const [al, u] of ALIAS) {
    const a = al.toLowerCase(); let from = 0, i;
    while ((i = t.indexOf(a, from)) >= 0) {
      from = i + a.length;
      const pre = t[i - 1], post = t[i + a.length], arabic = /[ء-ي]/.test(a);
      const okPre = !pre || !(arabic ? /[ء-ي]/.test(pre) && !/[وبلفك]/.test(pre) : /[a-z0-9]/.test(pre) || /[ء-ي]/.test(pre) && false);
      const okPost = !post || !(arabic ? /[ء-ي]/.test(post) : /[a-z]/.test(post));
      if (!okPre || !okPost) continue;
      if (used.slice(i, i + a.length).some(Boolean)) continue;
      for (let k = i; k < i + a.length; k++) used[k] = true;
      res.push({ pos: i, len: a.length, u });
    }
  }
  return res.sort((x, y) => x.pos - y.pos);
}
function convTemp(v, from, to) {
  const c = from === 'C' ? v : from === 'K' ? v - 273.15 : (v - 32) * 5 / 9;
  return to === 'C' ? c : to === 'K' ? c + 273.15 : c * 9 / 5 + 32;
}
export function convertUnits(q) {
  const t = norm(q);
  const tm = /(-?\d+(?:\.\d+)?)\s*(?:درجة\s*)?(°?\s*[cfk]\b|مئوية|سلزيوس|كلفن|فهرنهايت|فهرنهيت)\s*(?:إلى|الى|الي|ل|لـ|to|=|في)\s*(?:درجة\s*)?(°?\s*[cfk]\b|مئوية|سلزيوس|كلفن|فهرنهايت|فهرنهيت)/i.exec(t);
  if (tm) { const f = TEMP[tm[2].replace(/\s/g, '').toLowerCase()], to = TEMP[tm[3].replace(/\s/g, '').toLowerCase()]; if (f && to && f !== to) { const r = convTemp(parseFloat(tm[1]), f, to); return { line: `${fmt(parseFloat(tm[1]))}°${f === 'K' ? 'K' : f} = ${fmt(Number(r.toFixed(6)))}°${to === 'K' ? 'K' : to}`, key: r }; } }
  const numM = /(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(t);
  if (!numM) return null;
  const us = findUnits(t);
  if (us.length < 2) return null;
  const val = parseFloat(numM[1]);
  // الصيغة: "كم X في N Y" — الوحدة الهدف تأتي قبل الرقم
  const before = us.filter(u => u.pos < numM.index), after = us.filter(u => u.pos > numM.index);
  let from, to;
  if (/كم\s*$/.test(t.slice(0, us[0].pos).trim() + ' ') && false) return null;
  if (before.length && after.length && /(^|\s)كم\s|how many/.test(t.slice(0, numM.index)) && /في|يساوي|inside/.test(t.slice(before[before.length - 1].pos, numM.index))) { to = before[before.length - 1].u; from = after[0].u; }
  else if (after.length >= 2) { from = after[0].u; to = after[1].u; }
  else if (before.length && after.length) { from = after[0].u; to = before[before.length - 1].u; }
  else return null;
  if (from[0] !== to[0] || from[1] === to[1]) return null;
  const r = val * from[2] / to[2];
  return { line: `${fmt(val)} ${from[1]} = ${fmt(Number(r.toPrecision(12)))} ${to[1]}`, key: r };
}

// ===== تواريخ =====
const AR_MONTHS = { 'يناير': 1, 'كانون الثاني': 1, 'فبراير': 2, 'شباط': 2, 'مارس': 3, 'آذار': 3, 'أبريل': 4, 'ابريل': 4, 'نيسان': 4, 'مايو': 5, 'أيار': 5, 'يونيو': 6, 'حزيران': 6, 'يوليو': 7, 'تموز': 7, 'أغسطس': 8, 'اغسطس': 8, 'آب': 8, 'سبتمبر': 9, 'أيلول': 9, 'أكتوبر': 10, 'اكتوبر': 10, 'تشرين الأول': 10, 'نوفمبر': 11, 'تشرين الثاني': 11, 'ديسمبر': 12, 'كانون الأول': 12 };
export function findDates(q) {
  const t = norm(q), out = [];
  let m;
  const re1 = /(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g;
  while ((m = re1.exec(t))) out.push({ y: +m[1], m: +m[2], d: +m[3], i: m.index });
  const re2 = /(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?!\d)/g;
  while ((m = re2.exec(t))) out.push({ y: +m[3], m: +m[2], d: +m[1], i: m.index });
  const names = Object.keys(AR_MONTHS).sort((a, b) => b.length - a.length).join('|');
  const re3 = new RegExp('(?<!\\d)(\\d{1,2})\\s*(' + names + ')\\s*(\\d{4})(?!\\d)', 'g');
  while ((m = re3.exec(t))) out.push({ y: +m[3], m: AR_MONTHS[m[2]], d: +m[1], i: m.index });
  return out.filter(x => x.y >= 1000 && x.y <= 2999 && x.m >= 1 && x.m <= 12 && x.d >= 1 && x.d <= 31).sort((a, b) => a.i - b.i);
}
export function dateDiff(a, b) { // a ≤ b ؛ يعيد سنوات وأشهر وأيام وإجمالي الأيام
  let y = b.y - a.y, mo = b.m - a.m, d = b.d - a.d;
  if (d < 0) { mo--; d += new Date(Date.UTC(b.y, b.m - 1, 0)).getUTCDate(); }
  if (mo < 0) { y--; mo += 12; }
  const days = Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
  return { y, mo, d, days };
}
