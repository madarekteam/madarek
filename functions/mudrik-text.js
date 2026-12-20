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
// بعض ملفات PDF تعكس ترتيب لام-ألف (ثلاث→ثالث): نوحّد الشكلين في المصطلحات كي يتطابق السؤال مع الكتاب.
const LF=w=>w.replace(/لا/g,'ال');
const tok=s=>AR(s).split(/[^ء-يa-z0-9]+/).filter(w=>w.length>1&&!STOP.has(w)).map(stem).map(LF);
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
 // pf: رقم صفحة كل مقطع (للإجابة عن «ماذا في صفحة 33»). ol: بداية كل درس/فصل (للإجابة عن «صفحة كم درس كذا»).
 const pf=chunks.map(c=>String(c.p||'').slice(0,10)),ol=[],seenOl=new Set();
 for(const c of chunks){const k=[c.b,c.u,c.l].join('|');if((c.u||c.l)&&!seenOl.has(k)&&ol.length<400){seenOl.add(k);ol.push([c.b||'',c.u||'',c.l||'',String(c.p||'')])}}
 return{header:{v:2,n,avg:Number(avg.toFixed(2)),len,ps,nsh,books,pf,ol},pages,shards};
}
// ===== تنظيف صفحات الكتاب وتحويلها إلى مقاطع موسومة بالوحدة والدرس والصفحة =====
const D2L=s=>String(s).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)));
const NUMLINE=/^\s*[\d٠-٩۰-۹]{1,4}\s*$/;
const UNIT_RE=/^\s*(?:الفصل|الوحدة)\s+([\d٠-٩]+|[^\s:：\-–]{2,12})\s*[:：\-–.]?\s*(.{0,80})$/;
const LESSON_RE=/^\s*(?:الدرس|درس)\s+([\d٠-٩]+(?:\s*[-–ـ.]\s*[\d٠-٩]+)?)\s*[:：\-–.]?\s*(.{0,90})$/;
const ARW=t=>{const a=(t.match(/[ء-ي]/g)||[]).length,all=t.replace(/[\s:：\-–.]/g,'').length||1;return a/all};
const ORD_FIX={'الثاين':'الثاني','الثالث':'الثالث','الخامس':'الخامس'};
// عنوان مشوّه من OCR: كلمات مقطّعة (حرف/حرفان) أو حروف متكررة بلا معنى.
const JUNK_T=t=>{const w=String(t||'').trim().split(/\s+/).filter(Boolean);if(!w.length)return false;if(!/^[ء-ي]/.test(String(t).trim())||/[؛.؟?!]/.test(t)||w.some(x=>/^(هذا|هذه|ستبرهن|سوف|ستتعلم|يمكنك|الذي|التي)$/.test(x))||/(في|هذا|هذه) الدرس/.test(t))return true;const short=w.filter(x=>x.replace(/[^ء-ي]/g,'').length<=2).length;return short/w.length>=.4||/(ا{2,}|ـ|\b[ء-ي]\b.*\b[ء-ي]\b)/.test(t)};
function detectHeading(line){
 const s=line.trim();if(s.length>110||s.length<4)return null;
 // دروس بصيغة «1-1 عنوان» أو «عنوان 1-1» (كتب التمارين): رقم الفصل-رقم الدرس.
 {const a=s.match(/^(\d{1,2})\s*[-–]\s*(\d{1,2})\s+([ء-ي][ء-ي\s،]{3,60})$/)||s.match(/^([ء-ي][ء-ي\s،]{3,60}?)\s+(\d{1,2})\s*[-–]\s*(\d{1,2})$/);
  if(a){const n1=a.length===4&&/^\d/.test(a[1])?[a[1],a[2],a[3]]:[a[3],a[2],a[1]],t=n1[2].trim();
   if(+n1[0]<=15&&+n1[1]<=15&&t.split(/\s+/).length>=2&&!/[.:؟?]$/.test(t)&&!JUNK_T(t))return{type:'lesson',label:('الدرس '+n1[0]+'-'+n1[1]+': '+t).slice(0,80)}}}
 let m=s.match(LESSON_RE);if(m){
  // أرقام الدروس المركّبة (1-2) قد يعكسها استخراج PDF العربي، فنحذفها من التسمية إن وُجد عنوان للدرس.
  const num=D2L(m[1]).replace(/\s+/g,''),compound=/[-–ـ.]/.test(num);let title=(m[2]||'').trim();
  // عنوان فيه أرقام أو حروف لاتينية أو رموز (قراءة OCR تالفة) لا يُعتمد.
  if(compound){const pr=num.split(/[-–ـ.]/).map(Number);if(pr[0]>9||pr[1]>12)return null}else if(/^\d+$/.test(num)&&+num>12)return null;
  if(title&&(/[0-9٠-٩A-Za-z()=]/.test(title)||ARW(title)<.85||JUNK_T(title)||title.split(/\s+/).length>6)){title='';if(compound)return null}
  return{type:'lesson',label:(title&&compound?'الدرس: '+title:'الدرس '+num+(title?': '+title:'')).slice(0,80)};
 }
 m=s.match(UNIT_RE);if(m&&!(/^[\d٠-٩]+$/.test(m[1])||/^(ال)?(اول|أول|ثان|ثاين|ثالث|رابع|خامس|سادس|سابع|ثامن|تاسع|عاشر|حادي)/.test(m[1])))m=null;
 if(m){const first=s.split(/\s+/)[0];let t=(m[2]||'').trim(),n=ORD_FIX[m[1]]||m[1];
  // العنوان يجب أن يكون كلمات عربية؛ وإلا فالسطر ليس عنوان فصل (جملة أو رموز).
  if(t&&(ARW(t)<.85||/[0-9()]/.test(t)||t.split(/\s+/).length>6||JUNK_T(t)||/^(دليل الدراسة|مراجعة|تمارين|اختبار الفصل)/.test(t)))t='';
  if(!t&&/[^ء-ي0-9٠-٩\s]/.test(String(m[2]||'').trim()[0]||''))return null;
  if(!t&&m[2]&&m[2].trim()&&ARW(m[2].trim())<.5)return null;
  return{type:'unit',label:((first==='الوحدة'?'الوحدة ':'الفصل ')+D2L(n)+(t?': '+t:'')).slice(0,80)}}
 return null;
}
// pages: [{idx,lines:[...]}]. يزيل الترويسات المتكررة وأرقام الصفحات، ويكتشف رقم الصفحة المطبوع إن أمكن.

// إصلاح عيب شائع في PDF الكتب: حرفا لام+ألف (لا، لأ، لإ، لآ) يُستخرجان بترتيب معكوس (ثلاث→ثالث، الأول→األول).
const HAMZA_BARE=new Set('إلى إلا إله إلغاء إلكترون إلكترونات إلكتروني إلزام إلزامي إلحاق ألف ألوان ألقى ألم ألعاب أليس ألحق ألماني ألمانيا ألقاب ألمنيوم إلكترونية'.split(' '));
// صيغ معكوسة شائعة في كتب الرياضيات والعلوم → الصحيحة (تُطبق على الجذع بعد نزع «ال» والحروف الملصقة).
const LAM_FIX={'التربير':'التبرير','الربهان':'البرهان','ربهان':'برهان','تربير':'تبرير','املامس':'المماس','املامسات':'المماسات','واملامس':'والمماس','الثاين':'الثاني','اإلحدايث':'الإحداثي','الإحدايث':'الإحداثي','ثالث':'ثلاث','عالقة':'علاقة','عالقات':'علاقات','خالل':'خلال','كالم':'كلام','سالم':'سلام','أضالع':'أضلاع','تحويالت':'تحويلات','إطالق':'إطلاق','إصالح':'إصلاح','طاوالت':'طاولات','طاولة':'طاولة','زالزل':'زلازل','مالحة':'ملاحة','أسالك':'أسلاك','دوالب':'دولاب','تشكالن':'تشكلان','ثالثة':'ثلاثة','ثالثي':'ثلاثي','مالحظة':'ملاحظة','مالحظات':'ملاحظات','عالمة':'علامة','عالمات':'علامات','معادالت':'معادلات','تماثالت':'تماثلات','هالل':'هلال','حالل':'حلال','تالقي':'تلاقي','أعاله':'أعلاه','مالئم':'ملائم','مالئمة':'ملائمة','ماليين':'ملايين','يالحظ':'يلاحظ','نالحظ':'نلاحظ','الحظ':'لاحظ','الحظي':'لاحظي','ال':'لا','وال':'ولا','بال':'بلا','كال':'كلا','فال':'فلا','إال':'إلا','أال':'ألا','ألن':'لأن','ألنه':'لأنه','ألنها':'لأنها','ألنهم':'لأنهم','ألنني':'لأنني','ألنك':'لأنك','ألي':'لأي','ألحد':'لأحد','ألجل':'لأجل','ألخر':'لآخر','إليجاد':'لإيجاد','إلثبات':'لإثبات','إلجابة':'لإجابة','إلنشاء':'لإنشاء','إلكمال':'لإكمال','إلعطاء':'لإعطاء','إلصالح':'لإصلاح'};
const PFX1=/^(و|ف|ب|ك|ل|لل|ال|وال|فال|بال|كال|ولل)/;
// يعيد عدد المواضع التي تدل على العيب (للكشف) أو النص المصلَّح.
function lamDefectCount(t){return(String(t).match(/ا[أإآ]ل|االلا|اال(?=[ء-ي])|[^ء-ي]لإل|لإل[ء-ي]/g)||[]).filter(x=>/ا[أإآ]ل|لإل/.test(x)).length}
function fixLamAlef(line){
 return String(line).replace(/[ء-يٱ]+/g,w=>{
  let o=w;
  o=o.replace(/ا([أإآ])ل/g,'ال$1');             // األول→الأول، اآلتية→الآتية، اإلجابة→الإجابة
  o=o.replace(/لإل(?=[ء-ي])/g,'للإ').replace(/لأل(?=[ء-ي])/g,'للأ'); // لإلجابة→للإجابة
  o=o.replace(/اال/g,'الا').replace(/يئ$/,'ئي').replace(/ايئ$/,'ائي');                      // االستقراء→الاستقراء، الحاالت→الحالات
  // الكلمة كلها أو جذعها
  const hit=(x)=>LAM_FIX[x];
  if(hit(o))return hit(o);
  const m=o.match(PFX1);let pre='',rest=o;if(m&&o.length>m[0].length+1){pre=m[0];rest=o.slice(pre.length)}
  if(pre&&hit(rest)&&!(/^(ال|وال|فال|بال|كال)$/.test(pre)&&rest==='ثالث'))return pre+hit(rest);
  if(pre.length>1){const p1=o[0];const r2=o.slice(1);if(hit(r2))return p1+hit(r2)}
  // كلمة تبدأ بـ«أل/إل/آل» وليست من القائمة البيضاء: أصلها «لأ/لإ/لآ»
  if(!pre&&/^[أإ]ل/.test(o)&&!HAMZA_BARE.has(o)&&!HAMZA_BARE.has(o.replace(/(ات|ها|ه|ية|ي)$/,'')))return'ل'+o[0]+o.slice(2);
  return o;
 });
}
function cleanPages(pagesIn){
 let pages=pagesIn.map(p=>({idx:p.idx,lines:p.lines.map(l=>String(l).normalize('NFKC').replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g,'').replace(/\s+([\u064B-\u065F\u0670])/g,'$1').replace(/\s+/g,' ').trim()).filter(Boolean)}));
 // كشف عيب ترتيب لام-ألف على مستوى الكتاب كله ثم الإصلاح (لا نمسّ كتابًا سليم الاستخراج).
 const lamHits=pages.reduce((n,p)=>n+lamDefectCount(p.lines.join(' ')),0),lamFixed=lamHits>=3;
 if(lamFixed)pages=pages.map(p=>({idx:p.idx,lines:p.lines.map(fixLamAlef)}));
 pages=pages.map(p=>({idx:p.idx,lines:p.lines.map(fixFormulas)}));
 // ترقيم البنود يظهر معكوسًا في أسطر الرموز («RT = TS )2» تصبح «2) RT = TS»).
 pages=pages.map(p=>({idx:p.idx,lines:p.lines.map(l=>{const m=l.match(/^(.*\S)\s+\)\s*(\d{1,2})$/);return m&&(m[1].match(/\(/g)||[]).length===(m[1].match(/\)/g)||[]).length?m[2]+') '+m[1]:l})}));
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
 return{pages:out.map(p=>({n:usePrinted?p.idx+best:p.idx,lines:p.lines})),printedOffset:usePrinted?best:null,lamFixed};
}
const ORDS=['الاول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر'];
function chapNo(u){const w=String(u||'').replace(/^(الفصل|الوحدة)\s+/,'').split(':')[0].trim();if(/^\d+$/.test(w))return +w;const i=ORDS.indexOf(AR(w).replace(/^ال/,'ال'));return i>=0?i+1:0}
function chunkBook(pages,{book='',edition='',sem='',autoHeadings=true,unit='',lesson='',aiOutline=null}={}){
 const ai=aiOutline&&aiOutline.length?[...aiOutline].sort((a,b)=>a.p-b.p):null;let aiI=0;
 let curU=unit,curL=lesson;const out=[];let buf=[],bufP=null,bufU=curU,bufL=curL;const outline=[];
 const flush=()=>{if(!buf.length)return;for(const t of splitText(buf.join('\n')))out.push({b:book,e:edition,sem,u:bufU,l:bufL,p:String(bufP),t});buf=[];bufP=null};
 for(const pg of pages){
  if(pg.n<1)continue; // غلاف ومقدمات قبل الصفحة الأولى المرقّمة
  const label=pg.n;
  if(ai){let moved=false;while(aiI<ai.length&&ai[aiI].p<=pg.n){const h=ai[aiI++];if(!moved){flush();moved=true}if(h.type==='unit'){curU=h.label;curL=lesson}else curL=h.label;outline.push({type:h.type,label:h.label,p:h.p})}if(moved){bufU=curU;bufL=curL}}
  // صفحة فهرس المحتويات تحمل عناوين كثيرة: لا نبني منها فصولًا ودروسًا.
  const hs=(autoHeadings&&!ai)?pg.lines.map(detectHeading):[],toc=new Set(hs.filter(x=>x&&x.type==='unit').map(x=>x.label.split(':')[0])).size>=2||new Set(hs.filter(x=>x&&x.type==='lesson').map(x=>x.label.split(':')[0])).size>=4;
  for(const line of pg.lines){
   let h=(autoHeadings&&!ai&&!toc)?detectHeading(line):null;
   // «a-b» قد يظهر معكوسًا في الاستخراج: رقم الفصل هو الذي يطابق الفصل الحالي.
   if(h&&h.type==='lesson'){const mm=h.label.match(/^الدرس (\d+)-(\d+): (.*)$/),cn=chapNo(curU);if(mm&&cn&&+mm[1]!==cn&&+mm[2]===cn)h={type:'lesson',label:('الدرس '+mm[2]+'-'+mm[1]+': '+mm[3]).slice(0,80)}}
   if(h&&h.type==='unit'&&curU&&curU.split(':')[0]===h.label.split(':')[0]){ // ترويسة الفصل تتكرر في كل صفحة: لا تبدأ فصلًا جديدًا
    if(h.label.includes(':')&&!curU.includes(':')){curU=h.label;bufU=curU;const o=[...outline].reverse().find(x=>x.type==='unit');if(o)o.label=h.label}
    continue}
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

// جودة صفحة عربية: نسبة الحروف العربية مقابل اللاتينية والرموز. الصفحة الرديئة تظهر فيها رموز لاتينية بلا معنى.
const DIRM=/[\u200E\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g;
function pageScore(lines){
 const t=lines.join(' ').replace(DIRM,'').normalize('NFKC'),chars=t.replace(/\s/g,'').length;
 if(chars<40)return{ok:false,why:'empty',chars};
 const ar=(t.match(/[ء-ي]/g)||[]).length,la=(t.match(/[A-Za-z]/g)||[]).length,dg=(t.match(/[0-9٠-٩]/g)||[]).length;
 const share=ar/((ar+la)||1),symb=1-(ar+la+dg)/chars,odd=(t.match(/\ufffd|(?<=[ء-ي])\?|\?(?=[ء-ي])/g)||[]).length/chars;
 const toks=t.split(/\s+/).filter(Boolean),single=toks.filter(x=>x.length===1&&!/[0-9٠-٩+\-=×÷()%.,:;؟?]/.test(x)).length/(toks.length||1);
 const bad=odd>0.004||single>0.35||(chars>=60&&share<0.4)||symb>0.45;
 return{ok:!bad,why:bad?'garbled':'',chars,share:Number(share.toFixed(2))};
}
// صفحة رديئة الاستخراج؟ يعيد سببًا ('empty' | 'garbled') أو ''.
function badPage(lines,{arabic=true}={}){
 const r=pageScore(lines);if(r.ok)return'';
 if(!arabic&&r.why==='garbled'){const t=lines.join(' '),odd=(t.match(/\ufffd/g)||[]).length;return odd?'garbled':''}
 return r.why;
}
// صحة الكتاب كله: نسبة الصفحات السليمة بين الصفحات التي فيها نص (نتجاهل أول 3 صفحات: أغلفة).

// ===== صيغ كيميائية مشوّهة من OCR =====
// نصلح فقط ما نتأكد منه (الصفر بدل O داخل الصيغة)، ونعدّ الرموز المشبوهة لنرسل صفحتها لقراءة الذكاء.
const FTOK=/[A-Za-z0-9(),;]{3,}/g;
function fixFormulas(line){
 return String(line).replace(FTOK,t=>{
  if(!/[A-Z]/.test(t)||!/[A-Za-z]/.test(t))return t;
  // (0H) أو Na0H أو K0H: الصفر قبل H أو ) وليس بعد رقم → حرف O
  return t.replace(/(?<![0-9])0(?=H\b|H\)|H[0-9]|\))/g,'O').replace(/(?<=\()0(?=[A-Z])/g,'O');
 });
}
function formulaSuspect(lines){
 let n=0;
 for(const l of lines)for(const t of (String(l).match(FTOK)||[])){
  if(!/^[A-Z]/.test(t)||t.length<3||/^([A-Z][,;])+[A-Z]?$/.test(t))continue;
  if(/[A-Za-z0-9][,;]([A-Z]|$)/.test(t)||/[,;]$/.test(t)&&/[A-Z]/.test(t.slice(1))||/^H[o][A-Z]/.test(t))n++;
 }
 return n;
}
function bookHealth(pages,opt){
 const body=pages.slice(3).filter(p=>p.lines.join('').replace(/\s/g,'').length>=40);
 if(body.length<4)return{good:0,total:body.length,pct:null};
 const good=body.filter(p=>!badPage(p.lines,opt)).length;
 return{good,total:body.length,pct:Math.round(good/body.length*100)};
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

export{AR,STOP,SYN,stem,tok,shardOf,splitText,buildIndex,detectHeading,cleanPages,chunkBook,extractionHealth,fixLetters,fixWordOrder,D2L,badPage,pageScore,bookHealth,verifyOutline,fixLamAlef,lamDefectCount,fixFormulas,formulaSuspect};
