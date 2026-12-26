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
const SECT_T=/^(دليل|مراجعه|مراجعة|مختبر|مخطط|تقويم|اختبار|تمارين|مسائل|أسئلة|اسئلة|خريطة|خلاصة)(?![ء-ي])/;
function detectHeading(line){
 const s=line.trim();if(s.length>110||s.length<4)return null;
 // دروس بصيغة «1-1 عنوان» أو «عنوان 1-1» (كتب التمارين): رقم الفصل-رقم الدرس.
 {const a=s.match(/^(\d{1,2})\s*[-–]\s*(\d{1,2})\s+([ء-ي][ء-ي\s،]{3,60})$/)||s.match(/^([ء-ي][ء-ي\s،]{3,60}?)\s+(\d{1,2})\s*[-–]\s*(\d{1,2})$/);
  if(a){const n1=a.length===4&&/^\d/.test(a[1])?[a[1],a[2],a[3]]:[a[3],a[2],a[1]],t=n1[2].trim();
   if(+n1[0]<=15&&+n1[1]<=15&&t.split(/\s+/).length>=2&&!/[.:؟?]$/.test(t)&&!JUNK_T(t)&&!SECT_T.test(t))return{type:'lesson',label:('الدرس '+n1[0]+'-'+n1[1]+': '+t).slice(0,80)}}}
 let m=s.match(LESSON_RE);if(m){
  // أرقام الدروس المركّبة (1-2) قد يعكسها استخراج PDF العربي، فنحذفها من التسمية إن وُجد عنوان للدرس.
  const num=D2L(m[1]).replace(/\s+/g,''),compound=/[-–ـ.]/.test(num);let title=(m[2]||'').trim();
  // عنوان فيه أرقام أو حروف لاتينية أو رموز (قراءة OCR تالفة) لا يُعتمد.
  if(SECT_T.test(title))return null; // «مراجعة المفردات»، «مختبر تحليل البيانات»…: أقسام وليست دروسًا
  if(compound){const pr=num.split(/[-–ـ.]/).map(Number);if(pr[0]>9||pr[1]>12)return null}else if(/^\d+$/.test(num)&&+num>12)return null;
  if(title&&(/[0-9٠-٩A-Za-z()=]/.test(title)||ARW(title)<.85||JUNK_T(title)||title.split(/\s+/).length>6)){title='';if(compound)return null}
  return{type:'lesson',label:(title&&compound?'الدرس: '+title:'الدرس '+num+(title?': '+title:'')).slice(0,80)};
 }
 m=s.match(UNIT_RE);if(m&&!(/^[\d٠-٩]+$/.test(m[1])||/^(ال)?(اول|أول|ثان|ثاين|ثالث|رابع|خامس|سادس|سابع|ثامن|تاسع|عاشر|حادي)/.test(m[1])))m=null;
 if(m){const first=s.split(/\s+/)[0];let t=(m[2]||'').trim(),n=ORD_FIX[m[1]]||m[1];
  // العنوان يجب أن يكون كلمات عربية؛ وإلا فالسطر ليس عنوان فصل (جملة أو رموز).
  if(t&&(ARW(t)<.85||/[0-9()]/.test(t)||t.split(/\s+/).length>6||JUNK_T(t)||/^(دليل|مراجعة|تمارين|اختبار|مختبر)/.test(t)))t='';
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
// قياس بسيط بوحدته لا يحتاج LaTeX: «$50 \text{ m}$» ← «50 m»، و«$\text{cm}$» ← «cm».
function plainUnits(l){return String(l).replace(/\$\s*([0-9\u0660-\u0669][0-9\u0660-\u0669.,\u066B]*)\s*\\(?:text|mathrm)\{\s*([^{}$]*?)\s*\}\s*\$/g,'$1 $2').replace(/\$\s*\\(?:text|mathrm)\{\s*([^{}$]*?)\s*\}\s*\$/g,'$1')}
// الذكاء يقرأ «؛» فيكتبها «؟» قبل «فهي/فهو/فإن…» (جملة لا تستمر بعد علامة سؤال هكذا).
function fixQMark(l){return String(l).replace(/\u061F(\s+)(\u0641(?:\u0647\u064A|\u0647\u0648|\u0647\u0645|\u0625\u0646|\u0625\u0646\u0647|\u0625\u0646\u0647\u0627|\u0644\u0630\u0644\u0643|\u0644\u0647\u0630\u0627)(?=\s|$|[\u060C.]))/g,'\u061B$1$2')}
function cleanPages(pagesIn){
 let pages=pagesIn.map(p=>({idx:p.idx,lines:p.lines.map(l=>String(l).normalize('NFKC').replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g,'').replace(/\s+([\u064B-\u065F\u0670])/g,'$1').replace(/\s+/g,' ').trim()).filter(Boolean)}));
 // كشف عيب ترتيب لام-ألف على مستوى الكتاب كله ثم الإصلاح (لا نمسّ كتابًا سليم الاستخراج).
 const lamHits=pages.reduce((n,p)=>n+lamDefectCount(p.lines.join(' ')),0),lamFixed=lamHits>=3;
 if(lamFixed)pages=pages.map(p=>({idx:p.idx,lines:p.lines.map(fixLamAlef)}));
 pages=pages.map(p=>({idx:p.idx,lines:p.lines.map(fixFormulas)}));
 pages=pages.map(p=>({idx:p.idx,lines:p.lines.map(l=>fixQMark(plainUnits(l)))}));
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
 let curU=unit,curL=lesson;const seenL=new Set(),lastNo=new Map(),pend=new Map();const nk=x=>AR(String(x)).replace(/[^ء-ي]/g,''),keyOf=l=>l.replace(/^الدرس[^:]*:\s*/,'').trim();const out=[];let buf=[],bufP=null,bufU=curU,bufL=curL;const outline=[];
 const flush=()=>{if(!buf.length)return;for(const t of splitText(buf.join('\n')))out.push({b:book,e:edition,sem,u:bufU,l:bufL,p:String(bufP),t});buf=[];bufP=null};
 for(const pg of pages){
  if(pg.n<1)continue; // غلاف ومقدمات قبل الصفحة الأولى المرقّمة
  const label=pg.n;
  if(ai){let moved=false;while(aiI<ai.length&&ai[aiI].p<=pg.n){const h=ai[aiI++];if(!moved){flush();moved=true}if(h.type==='unit'){curU=h.label;curL=lesson}else curL=h.label;outline.push({type:h.type,label:h.label,p:h.p})}if(moved){bufU=curU;bufL=curL}}
  // صفحة فهرس المحتويات تحمل عناوين كثيرة: لا نبني منها فصولًا ودروسًا.
  const hs=(autoHeadings&&!ai)?pg.lines.map(detectHeading):[],toc=new Set(hs.filter(x=>x&&x.type==='unit').map(x=>x.label.split(':')[0])).size>=2||new Set(hs.filter(x=>x&&x.type==='lesson').map(x=>x.label.split(':')[0])).size>=4;
  // صفحة افتتاحية للفصل تسرد دروسه متتابعة (الدرس 1-1 … الدرس 1-2): ليست بداية الدروس. نؤجّل كل درس إلى أول صفحة يظهر فيها عنوانه فعلًا.
  const listSet=new Set(),lessIdx=hs.map((x,i)=>x&&x.type==='lesson'?i:-1).filter(i=>i>=0);
  if(!toc&&lessIdx.length>=2){const runs=[];let run=[lessIdx[0]];for(let k=1;k<lessIdx.length;k++){if(lessIdx[k]-lessIdx[k-1]<=2)run.push(lessIdx[k]);else{runs.push(run);run=[lessIdx[k]]}}runs.push(run);
   for(const r of runs)if(r.length>=2&&new Set(r.map(i=>nk(keyOf(hs[i].label)))).size>=2&&r.every(i=>!seenL.has(keyOf(hs[i].label))))r.forEach(i=>listSet.add(i))}
  for(let li=0;li<pg.lines.length;li++){const line=pg.lines[li];
   let h=(autoHeadings&&!ai&&!toc&&!listSet.has(li))?detectHeading(line):null;
   if(listSet.has(li)){const hh=hs[li];pend.set(nk(keyOf(hh.label)),{label:hh.label,p:label})}
   else if(!h&&pend.size&&autoHeadings&&!ai&&line.trim().length<=70){const k=nk(line);if(k.length>=6&&pend.has(k))h={type:'lesson',label:pend.get(k).label}}
   if(h&&h.type==='lesson')pend.delete(nk(keyOf(h.label)));
   // «a-b» قد يظهر معكوسًا في الاستخراج: رقم الفصل هو الذي يطابق الفصل الحالي.
   if(h&&h.type==='lesson'){const mm=h.label.match(/^الدرس (\d+)-(\d+): (.*)$/),cn=chapNo(curU);if(mm&&cn&&+mm[1]!==cn&&+mm[2]===cn)h={type:'lesson',label:('الدرس '+mm[2]+'-'+mm[1]+': '+mm[3]).slice(0,80)};else if(mm&&cn&&+mm[1]!==cn)h={type:'lesson',label:('الدرس: '+mm[3]).slice(0,80)}}
   if(h&&h.type==='unit'&&curU&&curU.split(':')[0]===h.label.split(':')[0]){ // ترويسة الفصل تتكرر في كل صفحة: لا تبدأ فصلًا جديدًا
    if(h.label.includes(':')&&!curU.includes(':')){curU=h.label;bufU=curU;const o=[...outline].reverse().find(x=>x.type==='unit');if(o)o.label=h.label}
    continue}
   if(h&&h.type==='lesson'){
    // ترويسة الدرس تتكرر في كل صفحة منه: العنوان نفسه لا يبدأ درسًا جديدًا في الفهرس
    const key=h.label.replace(/^الدرس[^:]*:\s*/,'').trim();
    if(seenL.has(key)){const o=outline.find(x=>x.type==='lesson'&&x.label.replace(/^الدرس[^:]*:\s*/,'').trim()===key);if(o&&!/^الدرس \d/.test(o.label)&&/^الدرس \d/.test(h.label)){o.label=h.label;if(curL&&curL.replace(/^الدرس[^:]*:\s*/,'').trim()===key)curL=h.label}continue}
    // رقم الدرس لا يتراجع داخل الفصل الواحد: إن تراجع أو تكرر برقم مختلف فالأرجح أنه مقروء خطأ، فنحذف الرقم ونبقي العنوان
    const mm=h.label.match(/^الدرس (\d+)-(\d+): (.*)$/);
    if(mm){const last=lastNo.get(mm[1])||0;if(+mm[2]<=last)h={type:'lesson',label:'الدرس: '+mm[3]};else lastNo.set(mm[1],+mm[2])}
    seenL.add(key);
   }
   if(h){flush();if(h.type==='unit'){curU=h.label;curL=lesson}else curL=h.label;outline.push({type:h.type,label:h.label,p:label});bufU=curU;bufL=curL;continue}
   if(bufP==null){bufP=label;bufU=curU;bufL=curL}
   buf.push(line);
  }
  flush(); // كل مقطع ينتمي لصفحة واحدة حتى تكون الإحالة إلى الصفحة دقيقة
 }
 for(const v of pend.values())outline.push({type:'lesson',label:v.label,p:v.p}); // دروس لم يظهر عنوانها لاحقًا: تبقى عند صفحة القائمة
 if(pend.size)outline.sort((a,b)=>a.p-b.p);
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

// ===== قراءة بالمناطق: الذكاء يقرأ فقط الأجزاء المشكوك فيها من الصفحة المقروءة بالـOCR (معادلات، جداول، أشكال، أسطر ضعيفة الثقة) =====
// lines: [{t,c,b:[x0,y0,x1,y1]}]، ink: شبكة gw×gh فيها 1 إن وُجد حبر في الخانة، W/H أبعاد الصفحة بالبكسل.
const MATHY=/[=<>≤≥±×÷√∑∫^]|\b[A-Za-z]\s*[=,;]\s*[-—–\d]|\d\s*[\/+\-—–]\s*\d|\(\s*[-—–]?\d[\d.,\s—–-]*\)/;
function susLine(l,confMin){
 const t=String(l.t||''),ar=(t.match(/[ء-ي]/g)||[]).length,lat=(t.match(/[A-Za-z]/g)||[]).length,dig=/\d/.test(t);
 if((l.c||0)<confMin)return true;
 if(dig&&MATHY.test(t))return true;
 if(lat>=3&&ar<lat*1.2)return true;           // أحرف لاتينية بين عربية قليلة: غالبًا معادلة أو OCR تالف
 if(!ar&&!lat&&t.replace(/\s/g,'').length>2&&!/^[\d٠-٩\s.,:;()\-–—/]+$/.test(t))return true; // رموز فقط
 return false;
}
function planRegions(o){
 const W=o.W,H=o.H,lines=o.lines||[],cm=o.confMin||78,gw=o.gw||0,gh=o.gh||0,ink=o.ink;
 if(!W||!H)return{full:false,regions:[],frac:0};
 const lh=lines.length?lines.map(l=>l.b[3]-l.b[1]).sort((a,b)=>a-b)[Math.floor(lines.length/2)]||30:30;
 let rs=[];
 // 1) أسطر مشكوك فيها، تُدمج الأسطر المتجاورة عموديًا
 const sus=lines.map((l,i)=>({i,b:l.b})).filter(x=>susLine(lines[x.i],cm)).sort((a,b)=>a.b[1]-b.b[1]);
 for(const x of sus){const last=rs[rs.length-1];
  if(last&&x.b[1]-last.y1<=lh*.9){last.y1=Math.max(last.y1,x.b[3]);last.x0=Math.min(last.x0,x.b[0]);last.x1=Math.max(last.x1,x.b[2])}
  else rs.push({x0:x.b[0],y0:x.b[1],x1:x.b[2],y1:x.b[3],kind:'math'})}
 // 2) حبر غير مغطّى بأي سطر مقروء (أشكال، جداول، نص فاتته القراءة)
 if(ink&&gw&&gh){
  const cw=W/gw,ch=H/gh,cov=new Uint8Array(gw*gh);
  for(const l of lines){const a=Math.max(0,Math.floor(l.b[0]/cw)-1),b=Math.min(gw-1,Math.ceil(l.b[2]/cw)+1),c=Math.max(0,Math.floor(l.b[1]/ch)-1),d=Math.min(gh-1,Math.ceil(l.b[3]/ch)+1);for(let y=c;y<=d;y++)for(let x=a;x<=b;x++)cov[y*gw+x]=1}
  const seen=new Uint8Array(gw*gh);
  for(let y0=0;y0<gh;y0++)for(let x0=0;x0<gw;x0++){const k0=y0*gw+x0;if(!ink[k0]||cov[k0]||seen[k0])continue;
   const st=[k0];seen[k0]=1;let n=0,mx=x0,Mx=x0,my=y0,My=y0;
   while(st.length){const k=st.pop(),x=k%gw,y=(k/gw)|0;n++;if(x<mx)mx=x;if(x>Mx)Mx=x;if(y<my)my=y;if(y>My)My=y;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=gw||ny>=gh)continue;const nk=ny*gw+nx;if(ink[nk]&&!cov[nk]&&!seen[nk]){seen[nk]=1;st.push(nk)}}}
   if(n>=10&&Mx-mx>=2&&My-my>=2)rs.push({x0:mx*cw,y0:my*ch,x1:(Mx+1)*cw,y1:(My+1)*ch,kind:'gap'})}
 }
 // 3) هوامش ثم دمج المتداخل
 const padY=lh*.4,padX=Math.max(12,lh*.5);
 rs=rs.map(r=>({...r,x0:Math.max(0,r.x0-padX),y0:Math.max(0,r.y0-padY),x1:Math.min(W,r.x1+padX),y1:Math.min(H,r.y1+padY)}));
 for(let ch=true;ch;){ch=false;
  outer:for(let i=0;i<rs.length;i++)for(let j=i+1;j<rs.length;j++){const a=rs[i],b=rs[j];
   if(a.x0<=b.x1&&b.x0<=a.x1&&a.y0<=b.y1+lh*.3&&b.y0<=a.y1+lh*.3){rs[i]={x0:Math.min(a.x0,b.x0),y0:Math.min(a.y0,b.y0),x1:Math.max(a.x1,b.x1),y1:Math.max(a.y1,b.y1),kind:a.kind==='gap'&&b.kind==='gap'?'gap':'math'};rs.splice(j,1);ch=true;break outer}}}
 // 4) الأسطر التي تقع داخل كل منطقة تُستبدل بنص الذكاء
 rs.forEach(r=>{r.li=[];lines.forEach((l,i)=>{const cx=(l.b[0]+l.b[2])/2,cy=(l.b[1]+l.b[3])/2;if(cx>=r.x0&&cx<=r.x1&&cy>=r.y0&&cy<=r.y1)r.li.push(i)});if(!r.li.length)r.kind='gap'});
 rs.sort((a,b)=>a.y0-b.y0||b.x1-a.x1);
 const frac=rs.reduce((a,r)=>a+(r.x1-r.x0)*(r.y1-r.y0),0)/(W*H);
 if(frac>.6||rs.length>8)return{full:true,regions:[],frac:1};
 return{full:false,regions:rs.map(r=>({x0:Math.round(r.x0),y0:Math.round(r.y0),x1:Math.round(r.x1),y1:Math.round(r.y1),kind:r.kind,li:r.li})),frac:Math.round(frac*100)/100};
}
// يدمج نصوص الذكاء (texts[i] لكل منطقة، أو null إن فشلت) مع أسطر الـOCR بالترتيب.
function mergeRegions(lines,regions,texts){
 const drop=new Set(),at=new Map(),tail=[];
 regions.forEach((r,i)=>{const tx=texts[i];if(tx==null||!String(tx).trim())return;
  const ls=String(tx).split('\n').map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean);if(!ls.length)return;
  r.li.forEach(k=>drop.add(k));
  if(r.li.length)at.set(r.li[0],(at.get(r.li[0])||[]).concat(ls));
  else{ // منطقة بلا أسطر: تدخل قبل أول سطر يقع تحتها
   let k=lines.findIndex(l=>l.b[1]>r.y0&&!drop.has(lines.indexOf(l)));if(k<0)tail.push(...ls);else at.set(k,(at.get(k)||[]).concat(ls))}});
 const out=[];
 lines.forEach((l,i)=>{if(at.has(i))out.push(...at.get(i));if(!drop.has(i))out.push(l.t)});
 return out.concat(tail);
}

// ===== فحص حسابي محلي مجاني: أي سلسلة مساواة أرقام فقط (مثل 15/30 = 0.5) نحسبها ونتأكد أنها تتطابق؛ إن لم تتطابق فالقراءة أخطأت رقمًا =====
function arithEval(src){
 let i=0;const s=src.replace(/\s+/g,'');
 const peek=()=>s[i],num=()=>{const m=/^\d+(\.\d+)?/.exec(s.slice(i));if(!m)return NaN;i+=m[0].length;return parseFloat(m[0])};
 function prim(){if(s[i]==='('){i++;const v=expr();if(s[i]!==')')return NaN;i++;return v}
  if(s.startsWith('sqrt(',i)){i+=5;const v=expr();if(s[i]!==')')return NaN;i++;return v<0?NaN:Math.sqrt(v)}
  return num()}
 function un(){if(peek()==='-'){i++;return -un()}if(peek()==='+'){i++;return un()}return prim()}
 function pow(){const b=un();if(peek()==='^'){i++;return Math.pow(b,pow())}return b}
 function term(){let v=pow();while(peek()==='*'||peek()==='/'){const o=s[i++],r=pow();v=o==='*'?v*r:v/r}return v}
 function expr(){let v=term();while(peek()==='+'||peek()==='-'){const o=s[i++],r=term();v=o==='+'?v+r:v-r}return v}
 const v=expr();return i===s.length&&Number.isFinite(v)?v:NaN;
}
function mathToEval(m){
 let t=String(m).replace(/\\left|\\right|\\,|\\;|\\!/g,'').replace(/\\times|\\cdot|×|·/g,'*').replace(/\\div|÷/g,'/').replace(/[−–—]/g,'-').replace(/\\approx|≈/g,'~').replace(/\\dfrac/g,'\\frac');
 for(let k=0;k<6&&/\\frac\{[^{}]*\}\{[^{}]*\}/.test(t);k++)t=t.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g,'(($1)/($2))');
 for(let k=0;k<6&&/\\sqrt\{[^{}]*\}/.test(t);k++)t=t.replace(/\\sqrt\{([^{}]*)\}/g,'sqrt($1)');
 return t.replace(/\^\{([^{}]*)\}/g,'^($1)').replace(/(\d),(\d{3})/g,'$1$2');
}
// يرجع الأسطر التي فيها مساواة رقمية لا تتطابق.
function arithFlags(lines){
 const bad=[];
 for(const ln of lines||[]){
  const segs=[...String(ln).matchAll(/\$([^$]+)\$/g)].map(m=>m[1]);
  if(!segs.length&&!/[ء-ي]/.test(ln)&&/\d/.test(ln)&&/[=≈]/.test(ln))segs.push(String(ln));
  for(const sg of segs){
   if(/%|[A-Za-z]/.test(sg.replace(/\\(frac|dfrac|sqrt|times|cdot|div|approx|left|right)/g,'')))continue;
   const t=mathToEval(sg);if(!/[=~]/.test(t)||!/^[\d.+\-*/()^=~\s]*(sqrt\([\d.+\-*/()^\s]*\)[\d.+\-*/()^=~\s]*)*$/.test(t))continue;
   const parts=t.split(/(=|~)/),vals=[],ops=[];let okp=true;
   for(let k=0;k<parts.length;k++){if(k%2){ops.push(parts[k])}else{const v=arithEval(parts[k]);if(Number.isNaN(v)){okp=false;break}vals.push(v)}}
   if(!okp||vals.length<2)continue;
   for(let k=0;k<ops.length;k++){const a=vals[k],b=vals[k+1],sc=Math.max(1e-9,Math.abs(a),Math.abs(b)),tol=ops[k]==='='?0.006:0.04;if(Math.abs(a-b)/sc>tol&&Math.abs(a-b)>0.006){bad.push(ln);okp=false;break}}
   if(!okp)break;
  }
 }
 return bad;
}
// ===== معجم الكتاب الذاتي: كشف كلمات قرئت خطأ (مجاني، بلا قاموس خارجي) =====
// نبني تكرار كل كلمة في الكتاب كله. كلمة ظهرت مرة واحدة وبينها وبين كلمة شائعة في الكتاب حرف واحد مختلف
// من حروف التباس OCR (نقطة زائدة/ناقصة: ب ت ث ن ي، ج ح خ، ...) تُعدّ «مشكوكًا فيها». لا نصحّح تلقائيًا: نعلّم الصفحة لقراءتها بالذكاء أو مراجعتها.
const LX_GROUPS=['بتثني','جحخ','دذ','رز','سش','صض','طظ','عغ','فق','ةه','وؤ'];
const LX_ALT=new Map();for(const g of LX_GROUPS)for(const c of g)LX_ALT.set(c,g.replace(c,''));
const lxNorm=w=>w.replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[آأإٱ]/g,'ا').replace(/ى/g,'ي');
const lxStem=w=>w.replace(/^[وفبكل]?ال(?=.{3,})/,'').replace(/^[وفبكل](?=.{4,})/,'');
function lexWords(lines){const out=[];for(const l of lines)for(const m of String(l).matchAll(/[\u0621-\u064A\u0670-\u06D3\u064B-\u065F]{4,}/g)){const raw=m[0],n=lxStem(lxNorm(raw));if(n.length>=4)out.push({raw,n})}return out}
function lexScan(pages,{minWords=2500,common=6,ratio=6}={}){
 const per=pages.map(p=>lexWords(p.lines||[])),freq=new Map();let total=0;
 for(const ws of per)for(const w of ws){freq.set(w.n,(freq.get(w.n)||0)+1);total++}
 const empty=()=>({words:[]});if(total<minWords)return pages.map(empty);
 const near=n=>{let best=null,bf=0;for(let i=0;i<n.length&&i<14;i++){const alts=LX_ALT.get(n[i]);if(!alts)continue;for(const a of alts){const v=n.slice(0,i)+a+n.slice(i+1),f=freq.get(v)||0;if(f>bf){bf=f;best=v}}}return bf>=common?{to:best,f:bf}:null};
 const memo=new Map();
 return per.map(ws=>{const seen=new Set(),words=[];for(const w of ws){if((freq.get(w.n)||0)>1||seen.has(w.n))continue;seen.add(w.n);let r=memo.get(w.n);if(r===undefined){r=near(w.n);memo.set(w.n,r)}if(r&&r.f>=ratio)words.push({w:w.raw,to:r.to,f:r.f})}return{words}});
}
// ===== فحص قراءة الذكاء للصفحة (مجاني): قطع في آخر الصفحة، تكرار مرضي، كلام تمهيدي، أو نص لا يشبه النص الآلي =====
function cleanOcrText(t){
 let ls=String(t||'').replace(/^```[a-z]*\n?|```$/gi,'').split('\n').map(x=>x.replace(/\s+$/,''));
 while(ls.length&&/^\s*(بالطبع|إليك|اليك|فيما يلي|هذا هو|هذا نص|نص الصفحة|النص المستخرج|Here is|Sure)/i.test(ls[0])&&ls[0].length<120)ls.shift();
 const out=[];let rep=0;for(const l of ls){if(out.length&&l.trim().length>=3&&l.trim()===out[out.length-1].trim()){rep++;if(rep>=2)continue}else rep=0;out.push(l)}
 return out.join('\n').trim();
}
// تكرار داخل السطر الواحد أو عبر الأسطر: نسبة الكلمات المغطاة بمقاطع من 6 كلمات تتكرر 3 مرات أو أكثر.
// نعدّ كل الرموز (أرقام ومعادلات أيضًا): تمارين الرياضيات المتشابهة تختلف أرقامها فلا تُحسب تكرارًا.
function loopCover(t){
 const w=AR(String(t||'')).split(/\s+/).filter(Boolean),K=6;if(w.length<K+10)return 0;
 const key=i=>w.slice(i,i+K).join(' '),cnt=new Map();
 for(let i=0;i+K<=w.length;i++){const k=key(i);cnt.set(k,(cnt.get(k)||0)+1)}
 const cov=new Uint8Array(w.length);
 for(let i=0;i+K<=w.length;i++)if(cnt.get(key(i))>=3)for(let j=i;j<i+K;j++)cov[j]=1;
 return cov.reduce((a,b)=>a+b,0)/w.length;
}
// يقصّ التكرار من نص الذكاء: يبقي أول ظهور فقط (يقطع السطر عند أول مقطع من 6 كلمات سبق ورود مثله، ويحذف السطر إن كان أكثره مكررًا).
function collapseLoops(t){
 const K=6,seen=new Set(),out=[];
 for(const line of String(t||'').split('\n')){
  const ws=line.split(/\s+/).filter(Boolean),nw=ws.map(AR);
  if(nw.length<K){out.push(line);continue}
  const local=new Set();let cut=-1,hit=0,tot=0;
  for(let i=0;i+K<=nw.length;i++){tot++;const k=nw.slice(i,i+K).join(' ');if(seen.has(k)||local.has(k)){hit++;if(cut<0)cut=i}local.add(k)}
  if(cut<0){local.forEach(k=>seen.add(k));out.push(line);continue}
  if(cut===0&&hit/tot>=.6)continue; // سطر مكرر كله
  const keep=ws.slice(0,cut);if(keep.length)out.push(keep.join(' '));
  for(let i=0;i+K<=keep.length;i++)seen.add(nw.slice(i,i+K).join(' '));
 }
 return out.join('\n').trim();
}
function aiTextCheck(oldLines,newText,finish){
 const nt=String(newText||'');if(finish==='length')return{ok:false,why:'cut'};
 const ls=nt.split('\n').map(x=>AR(x).replace(/\s+/g,' ').trim()).filter(x=>x.length>=14),cnt=new Map();
 for(const l of ls)cnt.set(l,(cnt.get(l)||0)+1);
 if([...cnt.values()].some(v=>v>=4))return{ok:false,why:'loop'};
 if(loopCover(nt)>=.25)return{ok:false,why:'loop'};
 const old=(oldLines||[]).join(' '),oldAr=(old.match(/[ء-ي]/g)||[]).length;
 if(oldAr<150||badPage(oldLines||[]))return{ok:true,why:''}; // لا مرجع موثوق للمقارنة
 const stems=x=>AR(x).split(/[^ء-ي]+/).filter(w=>w.length>=4).map(w=>w.replace(/^(?:ال|وال|بال|لل|فال)/,'')),os=new Set(stems(old)),ns=stems(nt);
 if(ns.length>=25){const hit=ns.filter(w=>os.has(w)).length;if(hit/ns.length<.2)return{ok:false,why:'diverge'}}
 const nAr=(nt.match(/[ء-ي]/g)||[]).length;
 if(oldAr>=500&&nAr<oldAr*.45&&(old.match(/[=<>≤≥±×÷√∑∫^]/g)||[]).length<8)return{ok:false,why:'short'};
 return{ok:true,why:''};
}
// ===== v2.33: الفهرس من صفحة «المحتويات» المطبوعة نفسها، ثم توثيق كل عنوان بنص الصفحة الفعلية وتصحيح الإزاحة =====
const TOC_HEAD=/^[\s\W]*(?:فهرس\s*)?(?:المحتويات|محتويات\s*الكتاب|الفهرس)[\s\W]*$/;
const TOC_ORD='الأول|الاول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر|الحادي عشر|الثاني عشر';
const tocClean=l=>D2L(String(l==null?'':l).replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g,' ')).replace(/(?:\s*[.·…_ـ]){2,}\s*/g,' ').replace(/\s+/g,' ').trim();
const tocTitleOk=t=>t.length>=3&&ARW(t)>=.8&&!/[0-9A-Za-z=()]/.test(t)&&t.split(/\s+/).length<=9;
function tocEntry(raw){
 let s=tocClean(raw);if(s.length<4||s.length>150)return null;
 let pg=null,m;
 if(m=s.match(/^(.*[^\d\s])\s+(\d{1,3})$/)){s=m[1].trim();pg=+m[2]}
 else if(m=s.match(/^(\d{1,3})\s+([^\d\s].*)$/)){s=m[2].trim();pg=+m[1]}
 if(!pg||pg<1||pg>999)return null;
 s=s.replace(/\s*[:：]\s*$/,'');
 if(m=s.match(new RegExp('^(?:ال)?(?:فصل|وحدة)\\s*(?:رقم\\s*)?(\\d{1,2}|'+TOC_ORD+')\\s*[:：\\-–—]?\\s*(.*)$'))){const t=m[2].trim();return{type:'unit',label:('الفصل '+m[1]+(tocTitleOk(t)?': '+t:'')).slice(0,80),p:pg}}
 if(m=s.match(/^(?:الدرس\s*)?(\d{1,2})\s*[-–—]\s*(\d{1,2})\s*[:：\-–—]?\s*(.+)$/)){const t=m[3].trim();if(tocTitleOk(t)&&!SECT_T.test(t))return{type:'lesson',label:('الدرس '+m[1]+'-'+m[2]+': '+t).slice(0,80),p:pg};return null}
 if(m=s.match(/^(.+?)\s+(\d{1,2})\s*[-–—]\s*(\d{1,2})$/)){const t=m[1].trim();if(tocTitleOk(t)&&!SECT_T.test(t))return{type:'lesson',label:('الدرس '+m[2]+'-'+m[3]+': '+t).slice(0,80),p:pg};return null}
 if(m=s.match(new RegExp('^الدرس\\s*(?:(\\d{1,2}|'+TOC_ORD+')\\s*)?[:：\\-–—]?\\s*(.+)$'))){const t=m[2].trim();if(tocTitleOk(t)&&!SECT_T.test(t))return{type:'lesson',label:('الدرس'+(m[1]?' '+m[1]:'')+': '+t).slice(0,80),p:pg};return null}
 if(tocTitleOk(s)&&s.split(/\s+/).length>=2&&!SECT_T.test(s)&&!JUNK_T(s))return{type:'plain',label:s.slice(0,80),p:pg};
 return null}
function tocPages(pages,maxScan=45){
 const P=pages.slice(0,maxScan),ents=p=>p.lines.map(tocEntry).filter(Boolean);let start=-1;
 for(let i=0;i<P.length;i++)if(P[i].lines.some(l=>TOC_HEAD.test(tocClean(l)))&&ents(P[i]).length>=4){start=i;break}
 if(start<0)for(let i=0;i<P.length;i++)if(ents(P[i]).filter(e=>e.type!=='plain').length>=6){start=i;break}
 if(start<0)return[];
 const out=[P[start]];for(let i=start+1;i<P.length&&out.length<6;i++){if(ents(P[i]).length>=3)out.push(P[i]);else break}
 return out}
// يستخرج فهرسًا خامًا من صفحات المحتويات (بلا ذكاء ولا تكلفة): [{type:'unit'|'lesson',label,p}]
function tocOutline(pages){
 const tp=tocPages(pages);if(!tp.length)return null;
 let es=tp.flatMap(p=>p.lines.map(tocEntry).filter(Boolean));
 const typed=es.filter(e=>e.type!=='plain'),nL=typed.filter(e=>e.type==='lesson').length,nU=typed.filter(e=>e.type==='unit').length;
 es=nL>=2?typed:nU>=1&&es.filter(e=>e.type==='plain').length>=3?es.map(e=>e.type==='plain'?{...e,type:'lesson'}:e):typed;
 const seen=new Set();es=es.filter(e=>{const k=e.type+AR(e.label);if(seen.has(k))return false;seen.add(k);return true});
 return es.length>=3?es:null}
// يوثّق كل عنوان بنص الكتاب: يبحث قرب رقم الصفحة المطبوع، ويقدّر الإزاحة العامة ويطبّقها على ما لم يوثَّق.
function snapOutline(entries,pages){
 if(!Array.isArray(entries)||!entries.length)return null;
 const byN=new Map(pages.filter(p=>p.n>=1).map(p=>[p.n,AR(p.lines.join(' '))]));
 const wordsOf=e=>AR(String(e.label).replace(/^(?:الدرس|الفصل|الوحدة)\s*[\d\-–]*\s*:?\s*/,'')).split(/[^ء-ي0-9a-z]+/).filter(w=>w.length>2&&!STOP.has(w));
 const score=(ws,n)=>{const t=byN.get(n);if(!t||!ws.length)return 0;return ws.filter(w=>t.includes(w)).length/ws.length};
 const rows=entries.map(e=>{const ws=wordsOf(e);let best=null;
  for(let d=-3;d<=4;d++){const n=e.p+d,sc=score(ws,n);if(sc>=.6&&(!best||sc>best.sc+.001||(Math.abs(sc-best.sc)<=.001&&Math.abs(d)<Math.abs(best.d))))best={n,d,sc}}
  return{e,ws,best}});
 const ds=rows.filter(r=>r.best&&r.best.sc>=.8).map(r=>r.best.d).sort((a,b)=>a-b),med=ds.length?ds[Math.floor(ds.length/2)]:0;
 const okN=rows.filter(r=>r.best).length;
 if(okN<Math.max(2,Math.ceil(entries.length*.4)))return null;
 const out=[];
 for(const r of rows){let n=null;
  if(r.best)n=r.best.n;
  else{const g=r.e.p+med;if(byN.has(g)&&(score(r.ws,g)>=.35||r.e.type==='unit'))n=g}
  if(n!=null)out.push({type:r.e.type,label:r.e.label,p:n})}
 out.sort((a,b)=>a.p-b.p||(a.type==='unit'?-1:b.type==='unit'?1:0));
 return out.length>=2?{entries:out,verified:okN,total:entries.length,shift:med}:null}
// الأفضل بين فهرس صفحة المحتويات (مجاني) وفهرس الذكاء: الأول مفضّل إن لم يقل كثيرًا عن الثاني.
function pickOutline(toc,ai){
 if(toc&&toc.entries.length>=3&&(!ai||toc.entries.length>=ai.entries.length*.8))return{src:'toc',...toc};
 if(ai&&ai.entries.length>=2)return{src:'ai',...ai};
 return toc&&toc.entries.length>=3?{src:'toc',...toc}:null}

/*END TEXT-LIB*/


export{arithFlags,arithEval,planRegions,mergeRegions,susLine,AR,STOP,SYN,stem,tok,shardOf,splitText,buildIndex,detectHeading,cleanPages,chunkBook,extractionHealth,fixLetters,fixWordOrder,D2L,badPage,pageScore,bookHealth,verifyOutline,fixLamAlef,lamDefectCount,fixFormulas,formulaSuspect,lexScan,cleanOcrText,aiTextCheck,collapseLoops,loopCover,plainUnits,fixQMark,tocEntry,tocPages,tocOutline,snapOutline,pickOutline};
