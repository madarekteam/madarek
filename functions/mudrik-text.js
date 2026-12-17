// مُدرك v2.5 — مكتبة النص: تطبيع العربية، تجذيع خفيف، بناء الفهرس، وتقطيع صفحات الكتب.
// ملف مستقل بلا استيراد: يُستخدم في الخادم (functions) وفي لوحة الإدارة (admin.html) بنفس الكود.
// admin.html يحمل نسخة مضمّنة بين علامتي TEXT-LIB؛ حدّثها بـ: node tools/sync-admin.mjs

/*TEXT-LIB*/
const DIAC=/[ً-ٰٟـ]/g;
const AR=s=>String(s==null?'':s).normalize('NFKC').replace(DIAC,'').replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').toLowerCase();
const STOP=new Set('في من على الي الى عن ما هو هي هل ان كان ماذا كيف لماذا ليش وش ايش هذا هذه ذلك تلك مع او ثم قد لا لم لن كل بين عند اذا الذي التي يعني اشرح لي شرح وضح اعطني اريد ابغى ابي'.split(' '));
const PREF=['وبال','وكال','وفال','ولل','وال','بال','كال','فال','لل','ال','و'];
const SUFF=['ات','ان','ون','ين','يه','ها','هم','هن','كم','نا','ه','ي','ك'];
const isAr=w=>/^[ء-ي]+$/.test(w);
function stem(w){
 if(!isAr(w))return w;
 for(const p of PREF){if(w.startsWith(p)&&w.length-p.length>=3){w=w.slice(p.length);break}}
 for(let pass=0;pass<2;pass++){let cut=false;for(const s of SUFF){if(w.endsWith(s)&&w.length-s.length>=(pass?3:2)&&w.length>=3){w=w.slice(0,-s.length);cut=true;break}}if(!cut)break}
 return w;
}
const tok=s=>AR(s).split(/[^ء-يa-z0-9]+/).filter(w=>w.length>1&&!STOP.has(w)).map(stem);
// مجموعات مترادفات/جموع شائعة في العلوم؛ تُحوَّل إلى جذوعها عند التحميل.
const SYN_GROUPS=[['ذرة','ذرات'],['رابطة','روابط'],['عجلة','تسارع'],['قوة','قوى'],['خلية','خلايا'],['وراثة','جينات','جين'],['نسبة','تناسب'],['معادلة','معادلات'],['حمض','احماض'],['قاعدة','قواعد'],['عنصر','عناصر'],['مركب','مركبات'],['جزيء','جزيئات'],['أيون','ايونات'],['إلكترون','الكترونات'],['سرعة','سرعه'],['طاقة','طاقه'],['دالة','دوال'],['مثلث','مثلثات'],['زاوية','زوايا'],['نظام بيئي','نظم بيئية'],['كائن','كائنات'],['تفاعل','تفاعلات'],['محلول','محاليل'],['غاز','غازات'],['كتلة','كتل'],['موجة','موجات'],['حركة','حركه']];
const SYN=(()=>{const m={};for(const g of SYN_GROUPS){const st=[...new Set(g.flatMap(x=>tok(x)))];for(const a of st){m[a]=[...new Set([...(m[a]||[]),...st.filter(b=>b!==a)])]}}return m})();
function shardOf(term,n){let h=2166136261;for(let i=0;i<term.length;i++){h^=term.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0)%n}
// تقطيع النص إلى مقاطع ~650 حرفًا بدون كسر الفقرات إن أمكن.
function splitText(t,max=650,hard=900){
 const ps=String(t||'').replace(/\r/g,'').split(/\n+/).map(s=>s.trim()).filter(Boolean),out=[];let cur='';
 for(const p of ps){
  if(cur&&(cur+' '+p).length>max){out.push(cur);cur=p}else cur=cur?cur+'\n'+p:p;
  while(cur.length>hard){let i=cur.lastIndexOf('.',max+50);if(i<200)i=cur.lastIndexOf(' ',max);if(i<200)i=max;out.push(cur.slice(0,i+1).trim());cur=cur.slice(i+1).trim()}
 }
 if(cur)out.push(cur);return out.filter(x=>x.length>=20);
}
// ===== بناء الفهرس المقسّم: رأس + صفحات مقاطع + شظايا فهرس مقلوب =====
// chunks: [{b,e,sem,u,l,p,t}]. الناتج يُرفع كما هو إلى /mudrik-admin (kb2put).
function buildIndex(chunks,{nsh=12,ps=100}={}){
 const n=chunks.length,len=new Array(n),shards=Array.from({length:nsh},()=>({}));
 const add=(term,d,tf)=>{if(!term||term.length>24)return;const sh=shards[shardOf(term.replace(/^~/,''),nsh)];(sh[term]||(sh[term]=[])).push(d,tf)};
 chunks.forEach((c,d)=>{
  const w=tok(c.t),tf=new Map();for(const x of w)tf.set(x,(tf.get(x)||0)+1);
  len[d]=w.length;for(const [x,f] of tf)add(x,d,f);
  const meta=new Set(tok([c.l,c.u,c.b].join(' ')));for(const x of meta)add('~'+x,d,1);
 });
 const pages=[];for(let i=0;i<n;i+=ps)pages.push(chunks.slice(i,i+ps).map(c=>({b:c.b||'',e:c.e||'',sem:c.sem||'',u:c.u||'',l:c.l||'',p:String(c.p||''),t:c.t})));
 const books=[...new Set(chunks.map(c=>c.b).filter(Boolean))].slice(0,20);
 const avg=n?len.reduce((a,b)=>a+b,0)/n:1;
 return{header:{v:2,n,avg:Number(avg.toFixed(2)),len,ps,nsh,books},pages,shards};
}
// ===== تنظيف صفحات الكتاب وتحويلها إلى مقاطع موسومة بالوحدة والدرس والصفحة =====
const D2L=s=>String(s).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)));
const NUMLINE=/^\s*[\d٠-٩۰-۹]{1,4}\s*$/;
const UNIT_RE=/^\s*(?:الفصل|الوحدة)\s+([\d٠-٩]+|[^\s:：\-–]{2,12})\s*[:：\-–.]?\s*(.{0,80})$/;
const LESSON_RE=/^\s*(?:الدرس|درس)\s+([\d٠-٩]+(?:\s*[-–ـ.]\s*[\d٠-٩]+)?)\s*[:：\-–.]?\s*(.{0,90})$/;
function detectHeading(line){
 const s=line.trim();if(s.length>110||s.length<4)return null;
 let m=s.match(LESSON_RE);if(m){
  // أرقام الدروس المركّبة (1-2) قد يعكسها استخراج PDF العربي، فنحذفها من التسمية إن وُجد عنوان للدرس.
  const num=D2L(m[1]).replace(/\s+/g,''),title=(m[2]||'').trim(),compound=/[-–ـ.]/.test(num);
  return{type:'lesson',label:(title&&compound?'الدرس: '+title:'الدرس '+num+(title?': '+title:'')).slice(0,80)};
 }
 m=s.match(UNIT_RE);if(m){const first=s.split(/\s+/)[0];return{type:'unit',label:((first==='الوحدة'?'الوحدة ':'الفصل ')+D2L(m[1])+(m[2]?': '+m[2].trim():'')).slice(0,80)}}
 return null;
}
// pages: [{idx,lines:[...]}]. يزيل الترويسات المتكررة وأرقام الصفحات، ويكتشف رقم الصفحة المطبوع إن أمكن.
function cleanPages(pagesIn){
 const pages=pagesIn.map(p=>({idx:p.idx,lines:p.lines.map(l=>String(l).normalize('NFKC').replace(/\s+([\u064B-\u065F\u0670])/g,'$1').replace(/\s+/g,' ').trim()).filter(Boolean)}));
 const N=pages.length,freq=new Map();
 for(const p of pages){const seen=new Set(p.lines.map(l=>AR(l).replace(/[\d٠-٩]+/g,'#').trim()).filter(Boolean));for(const k of seen)freq.set(k,(freq.get(k)||0)+1)}
 const limit=Math.max(4,Math.floor(N*.25));
 const offsets=new Map();
 const out=pages.map(p=>{
  let printed=null;const L=p.lines;
  for(const i of [L.length-1,L.length-2,0,1]){if(i>=0&&i<L.length&&NUMLINE.test(L[i])){printed=Number(D2L(L[i]).trim());break}}
  if(printed!=null){const off=printed-p.idx;offsets.set(off,(offsets.get(off)||0)+1)}
  const keep=L.filter(l=>{const k=AR(l).replace(/[\d٠-٩]+/g,'#').trim();if(!k)return false;if(NUMLINE.test(l))return false;if(l.length<90&&freq.get(k)>=limit&&N>=5)return false;return true});
  return{idx:p.idx,lines:keep};
 });
 let best=null,bc=0;for(const [o,c] of offsets)if(c>bc){best=o;bc=c}
 const usePrinted=best!=null&&bc>=Math.max(3,N*.3);
 return{pages:out.map(p=>({n:usePrinted?p.idx+best:p.idx,lines:p.lines})),printedOffset:usePrinted?best:null};
}
function chunkBook(pages,{book='',edition='',sem='',autoHeadings=true,unit='',lesson='',aiOutline=null}={}){
 const ai=aiOutline&&aiOutline.length?[...aiOutline].sort((a,b)=>a.p-b.p):null;let aiI=0;
 let curU=unit,curL=lesson;const out=[];let buf=[],bufP=null,bufU=curU,bufL=curL;const outline=[];
 const flush=()=>{if(!buf.length)return;for(const t of splitText(buf.join('\n')))out.push({b:book,e:edition,sem,u:bufU,l:bufL,p:String(bufP),t});buf=[];bufP=null};
 for(const pg of pages){
  if(pg.n<1)continue; // غلاف ومقدمات قبل الصفحة الأولى المرقّمة
  const label=pg.n;
  if(ai){let moved=false;while(aiI<ai.length&&ai[aiI].p<=pg.n){const h=ai[aiI++];if(!moved){flush();moved=true}if(h.type==='unit'){curU=h.label;curL=lesson}else curL=h.label;outline.push({type:h.type,label:h.label,p:h.p})}if(moved){bufU=curU;bufL=curL}}
  for(const line of pg.lines){
   const h=(autoHeadings&&!ai)?detectHeading(line):null;
   if(h){flush();if(h.type==='unit'){curU=h.label;curL=lesson}else curL=h.label;outline.push({type:h.type,label:h.label,p:label});bufU=curU;bufL=curL;continue}
   if(bufP==null){bufP=label;bufU=curU;bufL=curL}
   buf.push(line);
  }
  flush(); // كل مقطع ينتمي لصفحة واحدة حتى تكون الإحالة إلى الصفحة دقيقة
 }
 return{chunks:out,outline};
}
// كشف النص المعكوس الحروف (يحدث في بعض ملفات PDF العربية).
const FWD=['في','من','على','التي','الذي','عن','هذا','الى','إلى','مع','كل','عند','بين'].map(AR);
const REV=FWD.map(w=>[...w].reverse().join(''));
function extractionHealth(text){
 const t=AR(text),words=t.split(/[^ء-ي]+/).filter(Boolean);
 const cnt=list=>words.filter(w=>list.includes(w)).length;
 const f=cnt(FWD),r=cnt(REV),ar=(t.match(/[ء-ي]/g)||[]).length,all=t.replace(/\s/g,'').length||1;
 return{arabicRatio:Number((ar/all).toFixed(2)),forward:f,reversed:r,looksReversed:r>=5&&r>f*1.5,garbled:ar/all<.3&&all>400,words:words.length};
}
const revWord=w=>/[ء-ي]/.test(w)?[...w].reverse().join(''):w;
const fixLetters=s=>s.split('\n').map(l=>l.split(' ').map(revWord).join(' ')).join('\n');
const fixWordOrder=s=>s.split('\n').map(l=>l.split(' ').reverse().join(' ')).join('\n');

// صفحة رديئة الاستخراج؟ يعيد سببًا ('empty' | 'garbled') أو ''.
function badPage(lines){
 const text=lines.join(' '),chars=text.replace(/\s/g,'').length;
 if(chars<40)return'empty';
 const toks=text.split(/\s+/).filter(Boolean),single=toks.filter(t=>t.length===1&&!/[\d+\-=×÷()%.,:;؟?]/.test(t)).length/(toks.length||1);
 const odd=(text.match(/\ufffd|(?<=[\u0600-\u06FF])\?|\?(?=[\u0600-\u06FF])/g)||[]).length/chars;
 return odd>0.004||single>0.35?'garbled':'';
}
// يتحقق من فهرس اقترحه الذكاء: لا يقبل عنوانًا لا يظهر نصه قرب صفحته. يعيد null إن لم يوثق إلا القليل.
function verifyOutline(entries,pages){
 if(!Array.isArray(entries)||!entries.length)return null;
 const byN=new Map(pages.map(p=>[p.n,AR(p.lines.join(' '))]));
 const ok=entries.filter(e=>{
  const ws=AR(e.label).split(/[^ء-ي0-9a-z]+/).filter(w=>w.length>2&&!STOP.has(w));if(ws.length<1)return false;
  let win='';for(let n=e.p-1;n<=e.p+2;n++)win+=' '+(byN.get(n)||'');
  return ws.filter(w=>win.includes(w)).length/ws.length>=0.6;
 });
 return ok.length>=Math.max(2,Math.ceil(entries.length*0.4))?ok:null;
}
/*END TEXT-LIB*/

export{AR,STOP,SYN,stem,tok,shardOf,splitText,buildIndex,detectHeading,cleanPages,chunkBook,extractionHealth,fixLetters,fixWordOrder,D2L,badPage,verifyOutline};
