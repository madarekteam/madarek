// مُدرك — قارئ الكتب بالذكاء الاصطناعي (للإدارة فقط): قراءة صفحة ممسوحة، فحص جودة، استخراج فهرس.
// يُستدعى من mudrik-admin.js بعد التحقق من مفتاح الإدارة. أي فشل يعود برسالة واضحة ولا يمس الفهارس المرفوعة.
import { J, runAI, textOf } from './mudrik-core.js';

const OCR_SYS = 'أنت قارئ دقيق لصفحات الكتب المدرسية السعودية. اكتب كل معادلة أو عبارة رياضية أو قانون بصيغة LaTeX بين علامتي $ (مثل $d=\\sqrt{(x_2-x_1)^2+(y_2-y_1)^2}$ و $\\frac{15}{30}$)، والمعادلة المستقلة في سطر بين $$ و $$، دون اختراع رموز غير موجودة في الصورة، ولا تضع علامة $ حول أي نص عادي أو كلمات عربية أو أسماء (الصفحات الخالية من المعادلات بلا $ إطلاقًا)؛ والصيغ الكيميائية بلا LaTeX (NaH2PO4). انقل نص الصفحة في الصورة حرفيًا كما هو بالعربية مع الإنجليزية والأرقام، بالترتيب الصحيح للقراءة (من الأعلى للأسفل، والعربية من اليمين لليسار). العناوين في أسطر مستقلة. المعادلات والرموز بصيغة نصية بسيطة (مثل x^2 و H2O و ½). الجداول سطرًا لكل صف وفواصل " | ". صف الأشكال والرسوم بجملة قصيرة بين قوسين مربعين [شكل: ...]. إن كانت الصفحة بعمودين أو أكثر فاقرأ كل عمود كاملًا قبل الذي يليه، وحافظ على ترقيم الخطوات والأمثلة والتمارين (مثال 3، الخطوة 2، 26) وعلى الحواشي والملاحظات الجانبية في أسطر مستقلة تبدأ بكلمتها (تذكّر، ملاحظة، إرشاد). ضع في وصف الشكل كل ما كُتب عليه من رموز وأرقام وتسميات وأطوال (مثل [شكل: مستقيمان متوازيان l و m يقطعهما مستقيم t، الزاويتان 65° و x]). انقل المعطيات والأجوبة المكتوبة كما هي. لا تلخّص ولا تشرح ولا تضف شيئًا من عندك، ولا تكتب أي مقدمة. إن كانت الصفحة فارغة أو غلاف فاكتب: [صفحة بلا نص].';
const REVIEW_SYS = 'أنت مدقق جودة استخراج نصوص من كتب مدرسية عربية. ستصلك عينات صفحات مستخرجة آليًا (PDF أو OCR). قيّم سلامة النص: هل الكلمات العربية سليمة ومتصلة؟ هل الحروف أو ترتيب الكلمات معكوس؟ هل توجد رموز غريبة أو كلمات مقطّعة أو أرقام مختلطة؟ هل المعادلات مفهومة؟ أخرج JSON فقط بالشكل: {"score":0-100,"reversed":true|false,"garbled":true|false,"badPages":[أرقام الصفحات الرديئة],"problems":["مشكلة قصيرة"],"summary":"جملة واحدة بالعربية"} دون أي نص آخر.';
const OUTLINE_SYS = 'أنت تستخرج فهرس كتاب مدرسي سعودي. ستصلك نصوص صفحات المحتويات. استخرج الوحدات/الفصول والدروس مع رقم الصفحة المطبوع لكل منها كما هو مكتوب، ولا تخترع عناوين غير موجودة في النص. أخرج JSON فقط: {"units":[{"title":"...","page":N}],"lessons":[{"title":"...","page":N}]}. إن لم تجد فهرسًا فأعد {"units":[],"lessons":[]}.';
const NO_THINK = { chat_template_kwargs: { enable_thinking: false } };

const day = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10); // بتوقيت الرياض
const limitOf = env => Math.max(1, Math.min(2000, Number(env.AI_READ_DAILY) || 120));
// ميزانية وحدات Workers AI اليومية المسموحة لقراءة الكتب (الباقي من الـ10,000 المجانية يبقى لأجوبة الطلاب). تُضبط بـ AI_READ_NEURONS.
const budgetOf = env => Math.max(500, Number(env.AI_READ_NEURONS) || 6000);
// تقدير وحدات Workers AI (Neurons) من عدد الرموز: gemma-4-26b ≈ 9091 وحدة لكل مليون رمز إدخال و27273 لكل مليون رمز إخراج (تسعير Cloudflare المنشور).
const neu = r => { const u = r && r.usage; return u ? (Number(u.prompt_tokens) || 0) * 0.009091 + (Number(u.completion_tokens) || 0) * 0.027273 : 0; };
async function usedRec(env) { try { const v = await env.KB.get('aiu:' + day(), 'json'); return { n: Number(v && v.n) || 0, nu: Number(v && v.nu) || 0 }; } catch { return { n: 0, nu: 0 }; } }
async function used(env) { return (await usedRec(env)).n; }
async function bump(env, n, nu = 0) { try { const u = await usedRec(env); await env.KB.put('aiu:' + day(), JSON.stringify({ n: u.n + n, nu: Math.round((u.nu + nu) * 10) / 10 }), { expirationTtl: 172800 }); } catch { /* تجاهل */ } }

export function parseJSON(t) {
  const m = /\{[\s\S]*\}/.exec(String(t || '')); if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}
const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
const pageNo = v => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 2000 ? n : null; };

export function cleanReview(j) {
  if (!j || typeof j !== 'object') return null;
  const score = Math.max(0, Math.min(100, Math.round(Number(j.score))));
  if (!Number.isFinite(score)) return null;
  return {
    score, reversed: j.reversed === true, garbled: j.garbled === true,
    badPages: (Array.isArray(j.badPages) ? j.badPages : []).map(pageNo).filter(Boolean).slice(0, 12),
    problems: (Array.isArray(j.problems) ? j.problems : []).map(x => s(x, 120)).filter(Boolean).slice(0, 5),
    summary: s(j.summary, 220),
  };
}
export function cleanOutline(j) {
  if (!j || typeof j !== 'object') return null;
  const take = (a, type, max) => (Array.isArray(a) ? a : []).map(x => ({ type, label: s(x && x.title, 90), p: pageNo(x && x.page) })).filter(x => x.label.length >= 3 && x.p).slice(0, max);
  const all = [...take(j.units, 'unit', 60), ...take(j.lessons, 'lesson', 300)].sort((a, b) => a.p - b.p || (a.type === 'unit' ? -1 : 1));
  return all.length ? all : null;
}

export async function bookAi(env, b) {
  const a = b.action;
  if (a === 'ai_usage') { const rec = await usedRec(env), n = rec.n, lim = limitOf(env); return J({ neurons: Math.round(rec.nu), budget: budgetOf(env), limit: lim, left: Math.max(0, Math.floor(lim - n)), used: Math.round(n * 10) / 10, enabled: !!(env.AI || env.ANTHROPIC_API_KEY) }); }
  if (a !== 'ai_ocr' && a !== 'ai_ocr_regions' && a !== 'ai_review' && a !== 'ai_outline') return null;
  if (!env.AI && !env.ANTHROPIC_API_KEY) return J({ error: 'الذكاء الاصطناعي غير مربوط (Workers AI).' }, 503);

  if (a === 'ai_ocr_regions') {
    // قراءة مناطق مقصوصة من صفحة واحدة (معادلات/جداول/أشكال). تُحسب من الحصة بنسبة مساحتها من الصفحة.
    const imgs = (Array.isArray(b.images) ? b.images : []).slice(0, 8), kinds = Array.isArray(b.kinds) ? b.kinds : [];
    if (!imgs.length || imgs.some(x => !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(String(x)) || String(x).length < 300 || String(x).length > 700_000)) return J({ error: 'صور المناطق غير صالحة (JPEG حتى 700KB لكل منطقة).' }, 400);
    const lim = limitOf(env), rec0 = await usedRec(env), u = rec0.n;
    if (rec0.nu >= budgetOf(env)) return J({ error: `انتهت حصة قراءة الصفحات بالذكاء لهذا اليوم (ميزانية ${budgetOf(env)} وحدة محجوزة لقراءة الكتب؛ الباقي لأجوبة الطلاب). تتجدد غدًا.`, left: 0 }, 429);
    if (u >= lim) return J({ error: `انتهت حصة قراءة الصفحات بالذكاء لهذا اليوم (${lim} صفحة). تتجدد غدًا، أو ارفع AI_READ_DAILY.`, left: 0 }, 429);
    const cost = Math.max(0.15, Math.min(1, Number(b.frac) || 0.5));
    const sysOf = k => OCR_SYS + (k === 'gap' ? ' هذه قطعة مقصوصة من صفحة وقد تحوي شكلًا أو رسمًا أو جدولًا أو نصًا فاته الاستخراج: انقل كل نص فيها، وصف الشكل بدقة بين [شكل: ...] مع كل رموزه وأرقامه.' : ' هذه قطعة مقصوصة من صفحة (غالبًا معادلات أو أسطر صعبة القراءة): انقل ما فيها فقط حرفيًا، بدقة تامة في الرموز والأرقام والأسس والكسور والجذور.');
    const one = async (img, k, add) => {
      try {
        const r = await runAI(env, 'chat', { messages: [{ role: 'system', content: sysOf(k) }, { role: 'user', content: [{ type: 'text', text: 'انقل ما في هذه القطعة.' }, { type: 'image_url', image_url: { url: img } }] }], max_completion_tokens: 1500, temperature: 0, ...NO_THINK });
        add && add(neu(r));
        const t = textOf(r).trim().replace(/^```[a-z]*\n?|```$/gi, '').trim();
        return /^\[صفحة بلا نص\]$/.test(t) || t.length < 2 ? '' : t.slice(0, 6000);
      } catch (e) { return null; }
    };
    let nu = 0;
    const texts = await Promise.all(imgs.map((im, i) => one(im, kinds[i], v => { nu += v; })));
    if (texts.every(t => t === null)) return J({ error: 'تعذّرت قراءة المناطق بالذكاء.' }, 502);
    await bump(env, cost, nu);
    return J({ texts, left: Math.max(0, Math.floor(lim - u - cost)) });
  }

  if (a === 'ai_ocr') {
    const img = String(b.image || '');
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(img) || img.length < 500 || img.length > 1_300_000) return J({ error: 'صورة الصفحة غير صالحة (JPEG حتى 1MB).' }, 400);
    const lim = limitOf(env), rec0 = await usedRec(env), u = rec0.n;
    if (rec0.nu >= budgetOf(env)) return J({ error: `انتهت حصة قراءة الصفحات بالذكاء لهذا اليوم (ميزانية ${budgetOf(env)} وحدة محجوزة لقراءة الكتب؛ الباقي لأجوبة الطلاب). تتجدد غدًا.`, left: 0 }, 429);
    if (u >= lim) return J({ error: `انتهت حصة قراءة الصفحات بالذكاء لهذا اليوم (${lim} صفحة). تتجدد غدًا، أو ارفع AI_READ_DAILY.`, left: 0 }, 429);
    let text = '', lastR = null, finish = '';
    try {
      const r = await runAI(env, 'chat', { messages: [{ role: 'system', content: OCR_SYS }, { role: 'user', content: [{ type: 'text', text: 'انقل نص هذه الصفحة' + (b.n ? ` (صفحة ${Number(b.n) || ''})` : '') + '.' + (b.retry ? ' انتبه: اقرأ الصفحة كاملة حتى آخر سطر فيها، ولا تكرر أي سطر، ولا تنقل إلا ما هو مكتوب في الصورة.' : '') }, { type: 'image_url', image_url: { url: img } }] }], max_completion_tokens: 5000, temperature: 0, ...NO_THINK });
      lastR = r; text = textOf(r).trim(); finish = (r && r.choices && r.choices[0] && r.choices[0].finish_reason) || '';
    } catch (e) { return J({ error: 'تعذّرت قراءة الصفحة بالذكاء: ' + s(e && e.message, 120) }, 502); }
    await bump(env, 1, neu(lastR));
    text = text.replace(/^```[a-z]*\n?|```$/gi, '').trim();
    const blank = /^\[صفحة بلا نص\]$/.test(text) || text.length < 3;
    return J({ text: blank ? '' : text.slice(0, 12000), blank, finish, left: Math.max(0, lim - u - 1) });
  }

  if (a === 'ai_review') {
    const pages = (Array.isArray(b.pages) ? b.pages : []).slice(0, 8).map(p => ({ n: pageNo(p && p.n), t: s(p && p.t, 1100) })).filter(p => p.n && p.t.length > 20);
    if (!pages.length) return J({ error: 'لا توجد عينات صفحات.' }, 400);
    try {
      const r = await runAI(env, 'chat', { messages: [{ role: 'system', content: REVIEW_SYS }, { role: 'user', content: pages.map(p => `=== صفحة ${p.n} ===\n${p.t}`).join('\n\n') }], max_completion_tokens: 500, temperature: 0, ...NO_THINK });
      const rv = cleanReview(parseJSON(textOf(r)));
      return rv ? J({ review: rv }) : J({ error: 'ردّ الذكاء لم يكن بصيغة مفهومة؛ أعد المحاولة.' }, 502);
    } catch (e) { return J({ error: 'تعذّر فحص الجودة: ' + s(e && e.message, 120) }, 502); }
  }

  // ai_outline
  const txt = s(b.text, 11000);
  if (txt.length < 80) return J({ error: 'نص المحتويات قصير.' }, 400);
  try {
    const r = await runAI(env, 'chat', { messages: [{ role: 'system', content: OUTLINE_SYS }, { role: 'user', content: txt }], max_completion_tokens: 3600, temperature: 0, ...NO_THINK });
    const o = cleanOutline(parseJSON(textOf(r)));
    return J({ outline: o || [] });
  } catch (e) { return J({ error: 'تعذّر استخراج الفهرس: ' + s(e && e.message, 120) }, 502); }
}
