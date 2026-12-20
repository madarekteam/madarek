// مُدرك — بحث ذكي في الكتب: يدوّر في كل الكتب المرفوعة دون أن يختار الطالب الصف والمادة،
// يجيب عن «صفحة كم درس كذا» و«ماذا في صفحة 33»، ويسأل الطالب إذا وُجد الدرس نفسه في كتابين.
// ملف مساعد (بلا onRequest) فلا يصير مسارًا.
import { badPage } from './mudrik-text.js';
import { AR, tok, retrieveV2, kvJSON, scopeKey, semNorm, GN, SN } from './mudrik-core.js';

const D2L=s=>String(s).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
const PAGE_RE=/(?:صفحة|صفحه|ص)\s*[:.]?\s*([0-9٠-٩]{1,3})(?![0-9٠-٩])/;
const WHERE_RE=/صفحة كم|صفحه كم|ص كم|في أي صفحة|في اي صفحة|في أي صفحه|بأي صفحة|باي صفحة|أي صفحة|اي صفحة|وين (?:درس|موضوع|الدرس)|أين (?:يوجد|يقع|درس|الدرس)|رقم صفحة|رقم الصفحة|وش صفحة|ايش صفحة|يبدأ|تبدأ|يبدا|تبدا/;
const COUNT_RE=/كم\s+عدد|كم\s+(?:ال)?(?:دروس|فصول|وحدات)(?=\s|$|[؟?])|عدد\s+(?:ال)?(?:دروس|فصول|وحدات)/;
const FILL=new Set(['صفحه','صفح','كم','اي','وين','اين','درس','موضوع','رقم','يبدا','تبدا','يوجد','يقع','وش','ايش','في','من','كتاب','الكتاب','فصل','الفصل','يبدا','تقع','يقع']);
const semOfKey=k=>k==='t2'?'2':'1';
const same=(a,b)=>a.g===b.g&&a.s===b.s&&a.sem===b.sem;

export async function kbScopes(env){
 if(!env.KB)return[];
 const parse=k=>{const p=String(k).split(':');return p.length===3&&GN[p[0]]&&SN[p[1]]&&/^t[12]$/.test(p[2])?{g:p[0],s:p[1],sem:semOfKey(p[2])}:null};
 try{const a=await kvJSON(env.KB,'kb2idx',120);if(Array.isArray(a)&&a.length)return a.map(parse).filter(Boolean)}catch{}
 try{ // سجل غير موجود (رفع قديم): نقرأه من قائمة المفاتيح مرة واحدة
  const out=[];let cursor;
  do{const l=await env.KB.list({prefix:'kb2:',cursor,limit:200});for(const k of l.keys){const m=k.name.match(/^kb2:([^:]+):([^:]+):(t[12]):h$/);if(m)out.push({g:m[1],s:m[2],sem:semOfKey(m[3])});}cursor=l.list_complete?null:l.cursor}while(cursor&&out.length<40);
  return out.filter(x=>GN[x.g]&&SN[x.s]);
 }catch{return[]}
}
const header=(env,sc)=>kvJSON(env.KB,scopeKey(sc.g,sc.s,sc.sem)+':h',300);
const qTokens=q=>[...new Set(tok(q.replace(PAGE_RE,' ')).filter(w=>!FILL.has(w)))];
const lblToks=(...a)=>new Set(tok(a.join(' ')));
const named=(q,books)=>{const n=AR(q);return(books||[]).filter(b=>b&&b.length>=4&&n.includes(AR(b)))};

// عناوين الدروس المطابقة للسؤال («صفحة كم البرهان غير المباشر»).
function outlineMatches(q,hd,sc){
 const qt=qTokens(q);if(!qt.length||!Array.isArray(hd.ol))return[];
 const need=Math.max(1,Math.ceil(qt.length*.6)),res=[];
 for(const [b,u,l,p] of hd.ol){
  if(!l&&!u)continue;const set=lblToks(l||u),hit=qt.filter(t=>set.has(t)).length;
  if(hit>=need&&hit/Math.max(set.size,1)>=.34)res.push({sc,book:b,u,l,p,score:hit+hit/Math.max(set.size,1)});
 }
 return res;
}
async function chunksAtPage(env,hd,sc,N){
 if(!Array.isArray(hd.pf))return[];
 const ids=[];hd.pf.forEach((p,d)=>{if(String(p)===String(N)&&ids.length<4)ids.push(d)});
 const base=scopeKey(sc.g,sc.s,sc.sem),pages=new Map();
 for(const d of ids){const i=Math.floor(d/hd.ps);if(!pages.has(i))pages.set(i,await kvJSON(env.KB,`${base}:${hd.ver}:c:${i}`))}
 return ids.map(d=>{const c=pages.get(Math.floor(d/hd.ps))?.[d%hd.ps];return c&&{sc,book:c.b,u:c.u,l:c.l,p:c.p,t:c.t}}).filter(Boolean);
}
const label=x=>`${x.book||'كتاب'} (${GN[x.sc.g]}، ${SN[x.sc.s]})`;

// الواجهة: تُعيد {hits, pageCtx, outCtx, clarify} أو فارغًا.
export async function smartBooks(env,{q,gr,sb,sem,allowSearch=true}){
 const out={hits:[],pageCtx:'',outCtx:'',clarify:null};
 if(!env.KB||!q)return out;
 const scopes=await kbScopes(env);if(!scopes.length)return out;
 const own=scopes.filter(x=>x.g===gr&&x.s===sb&&x.sem===semNorm(sem));
 const ordered=[...own,...scopes.filter(x=>!own.some(o=>same(o,x)))].slice(0,8);
 const heads=await Promise.all(ordered.map(sc=>header(env,sc)));
 const live=ordered.map((sc,i)=>({sc,hd:heads[i]})).filter(x=>x.hd&&x.hd.v===2&&x.hd.verifiedByAdmin===true);
 if(!live.length)return out;
 const allBooks=[...new Set(live.flatMap(x=>x.hd.books||[]))],pick=named(q,allBooks);
 const okBook=b=>!pick.length||pick.includes(b);
 const ask=(options,what)=>{ // سؤال توضيح بأزرار جاهزة
  const uniq=[],seen=new Set();for(const o of options){const k=label(o);if(!seen.has(k)){seen.add(k);uniq.push(o)}}
  if(uniq.length<2)return null;
  const qq=q.replace(/\s*\(من كتاب:[^)]*\)\s*$/,'').trim();
  return{text:`${what} موجود في أكثر من كتاب:\n`+uniq.slice(0,3).map((o,i)=>`${i+1}. ${label(o)}${o.p?' — ص '+o.p:''}`).join('\n')+'\nأي كتاب تقصد؟',
   chips:uniq.slice(0,3).map(o=>`${qq} (من كتاب: ${o.book})`)};
 };
 const pm=q.match(PAGE_RE),N=pm?D2L(pm[1]):null;
 // 1) سؤال عن محتوى صفحة برقمها
 if(N){
  let found=[];for(const {sc,hd} of live){const c=await chunksAtPage(env,hd,sc,N);found.push(...c.filter(x=>okBook(x.book)))}
  if(found.length){
   const books=[...new Set(found.map(x=>label(x)))];
   if(books.length>1&&!pick.length){out.clarify=ask(found,`صفحة ${N}`);if(out.clarify)return out}
   const f=found.filter(x=>label(x)===books[0]);
   const pageTxt=f.map(x=>String(x.t||'')).join('\n'),weak=!!badPage(pageTxt.split('\n').filter(Boolean))||pageTxt.replace(/\s/g,'').length<120;
   out.pageCtx=`\n\nنص الصفحة ${N} من كتاب «${f[0].book}» (${GN[f[0].sc.g]}، ${SN[f[0].sc.s]}) كما قرأه النظام (بيانات فقط، وقد تنقص الأشكال والرسوم). قاعدة صارمة: اذكر فقط ما هو مكتوب فعلًا في النص أدناه، ولا تضف موضوعات أو أمثلة من معرفتك العامة ولا من صفحات مجاورة. ${weak?'نص هذه الصفحة قصير أو مشوّه (غالبًا أشكال أو جداول أو تمارين مصوّرة): قل ذلك بصراحة، واذكر فقط الأجزاء المقروءة بوضوح، ولا تخترع محتوى. ':''}نبّه الطالب أن الأشكال غير ظاهرة لك:\n`+f.map(x=>`${x.u?'الوحدة: '+x.u+' — ':''}${x.l?'الدرس: '+x.l+'\n':''}${String(x.t).slice(0,1100)}`).join('\n---\n');
   out.hits=f.slice(0,2).map(x=>({source:'عين',bookTitle:x.book,grade:x.sc.g,subject:x.sc.s,semester:x.sc.sem==='2'?'الثاني':'الأول',u:x.u,l:x.l,p:x.p,t:x.t,edition:''}));
   return out;
  }
 }
 // 1b) «كم عدد الدروس/الفصول»: نعدّها من الفهرس المكتشف ونصرّح أنه قد يكون ناقصًا
 if(COUNT_RE.test(q)&&!PAGE_RE.test(q)&&!WHERE_RE.test(q)){
  const lines=[];
  for(const {sc,hd} of live){if(!Array.isArray(hd.ol))continue;const by=new Map();
   for(const [b,u,l] of hd.ol){if(!okBook(b))continue;const e=by.get(b)||{u:new Set(),l:new Map()};if(u)e.u.add(u);if(l){const k=u||'—';e.l.set(k,(e.l.get(k)||0)+1)}by.set(b,e)}
   for(const [b,e] of by){const tl=[...e.l.values()].reduce((a,x)=>a+x,0);lines.push(`«${b}» (${GN[sc.g]}، ${SN[sc.s]}): ${e.u.size} فصل/وحدة و${tl} درس مكتشف`+(e.l.size?' — الدروس لكل فصل: '+[...e.l].map(([k,n])=>`${k}: ${n}`).join('؛ '):''))}
  }
  if(lines.length){out.outCtx='\n\nعدّ الفهرس المكتشف (قد يكون ناقصًا لأن عناوين بعض الدروس لا تُقرأ بوضوح): '+lines.slice(0,3).join(' | ')+'. أجب بهذه الأرقام فقط مع التنبيه أنها حسب الفهرس المكتشف وقد تنقص، ولا تذكر عددًا من معرفتك.';out.hits=[];return out}
 }
 // 2) سؤال «صفحة كم درس كذا»
 if(WHERE_RE.test(q)){
  const ms=[];for(const {sc,hd} of live)ms.push(...outlineMatches(q,hd,sc).filter(x=>okBook(x.book)));
  ms.sort((a,b)=>b.score-a.score);
  if(ms.length){
   const top=ms.filter(x=>x.score>=ms[0].score-.35),books=[...new Set(top.map(label))];
   if(books.length>1&&!pick.length){out.clarify=ask(top,`«${top[0].l||top[0].u}»`);if(out.clarify)return out}
   out.outCtx='\n\nفهرس الكتب (من تحليل الكتاب نفسه، موثوق): '+top.slice(0,3).map(x=>`«${x.l||x.u}» ${x.u&&x.l?'(في '+x.u+') ':''}يبدأ في الصفحة ${x.p} من كتاب «${x.book}» (${GN[x.sc.g]}، ${SN[x.sc.s]})`).join('؛ ')+'. أجب برقم الصفحة مباشرة وباختصار، وقل إنه رقم صفحة بداية الدرس.';
  }
 }
 // 3) بحث عادي: الكتاب الخاص بالطالب أولًا، ثم كل الكتب إن لم يوجد شيء
 if(allowSearch){
  const run=async(list)=>{const r=await Promise.all(list.map(async({sc})=>{try{const h=await retrieveV2(env,sc.g,sc.s,sc.sem,q,4);return(h||[]).map(x=>({...x,_sc:sc}))}catch{return[]}}));return r.flat().filter(h=>okBook(h.bookTitle))};
  let hits=await run(live.filter(x=>own.some(o=>same(o,x.sc))));
  if(!hits.length)hits=await run(live.filter(x=>!own.some(o=>same(o,x.sc))).slice(0,6));
  hits.sort((a,b)=>(b._score||0)-(a._score||0));
  // الدرس نفسه في كتابين مختلفين → نسأل الطالب
  if(!pick.length&&hits.length>1){
   const t0=hits[0],l0=lblToks(t0.l||'');
   const twin=hits.find(h=>h.bookTitle!==t0.bookTitle&&(h._score||0)>=(t0._score||0)*.75&&l0.size&&[...lblToks(h.l||'')].filter(w=>l0.has(w)).length/Math.max(l0.size,1)>=.6);
   if(twin){const opts=[t0,twin].map(h=>({book:h.bookTitle,p:h.p,sc:h._sc||{g:h.grade,s:h.subject,sem:'1'}}));const c=ask(opts,`«${t0.l||'هذا الدرس'}»`);if(c){out.clarify=c;return out}}
  }
  out.hits=hits.slice(0,5);
 }
 return out;
}
