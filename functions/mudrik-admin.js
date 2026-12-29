// مُدرك v2.5 — إدارة مقاطع المنهج. المسار: /mudrik-admin
// يتطلب KV باسم KB ومتغيرًا سريًا ADMIN_KEY. احمِ المسار أيضًا بـ Cloudflare Access وWAF Rate Limiting.
import { J, sha, semNorm, scopeKey, semKey } from './mudrik-core.js';
import { listStudents } from './mudrik-auth.js';
import { splitText } from './mudrik-text.js';
import { bookAi } from './mudrik-bookai.js';

const GR=['1','2','3'],SB=['math','phys','chem','bio','envr','arab','eng'];
const FAIL=new Map();
function failed(ip){const n=Date.now(),v=FAIL.get(ip)||{n:0,t:n};if(n-v.t>15*60*1000){v.n=0;v.t=n}v.n++;FAIL.set(ip,v);if(FAIL.size>2000)FAIL.clear();return v.n>=12}
function clearFails(ip){FAIL.delete(ip)}
// مقارنة المفتاح بزمن ثابت عبر بصمتي SHA-256
async function keyOk(given,real){if(typeof given!=='string'||given.length>256||typeof real!=='string'||!real)return false;const [a,b]=await Promise.all([sha(given),sha(real)]);let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}

const str=(v,n)=>String(v==null?'':v).slice(0,n);
const intArr=a=>Array.isArray(a)&&a.length%2===0&&a.every(x=>Number.isInteger(x)&&x>=0&&x<1e7);
function cleanHeader(v){
 if(!v||v.v!==2||!Number.isInteger(v.n)||v.n<1||v.n>12000||!Array.isArray(v.len)||v.len.length!==v.n)return null;
 if(!v.len.every(x=>Number.isInteger(x)&&x>=0&&x<100000))return null;
 if(!Number.isInteger(v.nsh)||v.nsh<1||v.nsh>32||!Number.isInteger(v.ps)||v.ps<1||v.ps>200||typeof v.avg!=='number'||!(v.avg>0))return null;
 const pf=Array.isArray(v.pf)&&v.pf.length===v.n?v.pf.map(x=>str(x,10)):null;
 const ol=Array.isArray(v.ol)?v.ol.slice(0,400).filter(Array.isArray).map(r=>[str(r[0],140),str(r[1],90),str(r[2],100),str(r[3],10)]):[];
 return{v:2,n:v.n,avg:v.avg,len:v.len,ps:v.ps,nsh:v.nsh,books:(Array.isArray(v.books)?v.books:[]).slice(0,20).map(x=>str(x,140)),...(pf?{pf}:{}),ol};
}
function cleanPage(v,ps){
 if(!Array.isArray(v)||v.length<1||v.length>ps)return null;const out=[];
 for(const c of v){if(!c||typeof c.t!=='string'||c.t.length<10)return null;out.push({b:str(c.b,140),e:str(c.e,60),sem:str(c.sem,20),u:str(c.u,90),l:str(c.l,100),p:str(c.p,20),t:c.t.slice(0,3000)})}
 return out;
}
function cleanShard(v){
 if(!v||typeof v!=='object'||Array.isArray(v))return null;const out={};let total=0;
 for(const [k,a] of Object.entries(v)){if(k.length>26||!intArr(a))return null;total+=a.length;if(total>3_000_000)return null;out[k]=a}
 return out;
}
async function purge(env,prefix,keep){
 let cursor,deleted=0;
 do{const l=await env.KB.list({prefix,cursor,limit:1000});for(const k of l.keys){if(keep(k.name))continue;await env.KB.delete(k.name);deleted++}cursor=l.list_complete?undefined:l.cursor}while(cursor);
 return deleted;
}

export async function onRequestPost({request,env}){
 if(!env.KB||!env.ADMIN_KEY)return J({error:'إعداد الإدارة غير مكتمل: اربط KV باسم KB وأضف ADMIN_KEY.'},503);
 const origin=request.headers.get('origin');
 if(!origin||origin!==new URL(request.url).origin)return J({error:'الطلب غير مسموح.'},403);
 const ip=request.headers.get('cf-connecting-ip')||'unknown';
 if((FAIL.get(ip)?.n||0)>=12)return J({error:'محاولات كثيرة. انتظر 15 دقيقة ثم حاول.'},429);
 const len=Number(request.headers.get('content-length')||0);if(len>1_600_000)return J({error:'حجم الطلب كبير جدًا.'},413);
 let b,raw;try{raw=await request.text();if(raw.length>1_600_000)return J({error:'حجم الطلب كبير جدًا.'},413);b=JSON.parse(raw)}catch{return J({error:'صيغة الطلب غير صحيحة.'},400)}
 if(!await keyOk(b.key,env.ADMIN_KEY)){failed(ip);return J({error:'مفتاح الإدارة غير صحيح.'},401)}
 clearFails(ip);
 const big=new Set(['kb2put','ai_ocr','ai_ocr_regions']);
 if(raw.length>120_000&&!big.has(b.action))return J({error:'حجم الطلب كبير جدًا.'},413);

 if(typeof b.action==='string'&&b.action.startsWith('ai_')){const r=await bookAi(env,b);if(r)return r}
 if(b.action==='fb_list'){
  const l=await env.KB.list({prefix:'fb:',limit:200}),names=l.keys.map(k=>k.name).sort().reverse().slice(0,40);
  const items=(await Promise.all(names.map(n=>env.KB.get(n,'json').catch(()=>null)))).filter(Boolean);
  return J({items,total:l.keys.length,more:!l.list_complete});
 }
 if(b.action==='stats'){
  const scopes=[];let cursor;
  do{const l=await env.KB.list({prefix:'kb2:',cursor,limit:200});for(const k of l.keys){if(!k.name.endsWith(':h')||scopes.length>=60)continue;const h=await env.KB.get(k.name,'json');if(h)scopes.push({scope:k.name.slice(4,-2),books:h.books||[],chunks:h.n,updated:h.updated||null,verified:h.verifiedByAdmin===true})}cursor=l.list_complete?undefined:l.cursor}while(cursor&&scopes.length<60);
  const legacy={};const l=await env.KB.list({prefix:'kb:',limit:100});for(const x of l.keys){const a=(await env.KB.get(x.name,'json'))||[];legacy[x.name]=Array.isArray(a)?a.length:0}
  return J({scopes,legacy});
 }
 if(b.action==='students'){return J({students:await listStudents(env)})}
 if(b.action==='gaps'){
  const l=await env.KB.list({prefix:'gaps:',limit:30}),days={};
  for(const k of l.keys)days[k.name.slice(5)]=(await env.KB.get(k.name,'json'))||[];
  return J({days});
 }

 if(!GR.includes(String(b.grade))||!SB.includes(String(b.subject)))return J({error:'اختر الصف والمادة.'},400);
 const semester=semNorm(b.semester);if(!semester)return J({error:'حدد الفصل الدراسي الأول أو الثاني.'},400);
 if(String(b.grade)!=='1'&&semester!=='1')return J({error:'إعداد الكتب المتاح لهذا الصف يقتصر على الفصل الأول.'},400);
 const grade=String(b.grade),subject=String(b.subject);
 const legacyKey='kb:'+grade+':'+subject+':'+semKey(semester);
 const base=scopeKey(grade,subject,semester);

 // ===== الفهرس الجديد (v2.5) =====
 if(b.action==='kb2begin'){
  const live=await env.KB.get(base+':h','json');
  const deleted=await purge(env,base+':',n=>n===base+':h'||(live?.ver&&n.startsWith(base+':'+live.ver+':')));
  return J({ok:1,deleted});
 }
 if(b.action==='kb2clear'){const deleted=await purge(env,base+':',()=>false);return J({ok:1,deleted})}
 if(b.action==='kb2put'){
  if(b.verifiedByAdmin!==true)return J({error:'أكد أنك راجعت النص وبياناته في منصة عين قبل إضافته.'},400);
  const ver=String(b.ver||'');if(!/^[a-z0-9]{6,14}$/.test(ver))return J({error:'رقم النسخة غير صالح.'},400);
  const items=Array.isArray(b.items)?b.items:null;if(!items||!items.length||items.length>60)return J({error:'قائمة العناصر غير صالحة.'},400);
  let header=null,ps=100;const writes=[];
  for(const it of items){
   const k=String(it?.k||'');
   if(k==='h'){header=cleanHeader(it.v);if(!header)return J({error:'رأس الفهرس غير صالح.'},400);ps=header.ps}
  }
  for(const it of items){
   const k=String(it.k||'');
   if(k==='h')continue;
   let m;
   if(m=k.match(/^s:(\d{1,2})$/)){const v=cleanShard(it.v);if(!v)return J({error:'شظية فهرس غير صالحة: '+k},400);writes.push([`${base}:${ver}:s:${Number(m[1])}`,v])}
   else if(m=k.match(/^c:(\d{1,3})$/)){const v=cleanPage(it.v,header?header.ps:200);if(!v)return J({error:'صفحة مقاطع غير صالحة: '+k},400);writes.push([`${base}:${ver}:c:${Number(m[1])}`,v])}
   else return J({error:'مفتاح عنصر غير معروف.'},400);
  }
  for(let i=0;i<writes.length;i+=6)await Promise.all(writes.slice(i,i+6).map(([k,v])=>env.KB.put(k,JSON.stringify(v))));
  if(header){
   const lastPage=Math.ceil(header.n/header.ps)-1;
   const must=[`${base}:${ver}:c:${lastPage}`,`${base}:${ver}:s:0`,`${base}:${ver}:s:${header.nsh-1}`];
   for(const k of must){if(await env.KB.get(k)==null)return J({error:'لم تكتمل الشظايا المرفوعة (ينقص '+k.slice(base.length+1)+'). أعد الرفع.'},409)}
   const full={...header,ver,grade,subject,semester:semester==='1'?'الأول':'الثاني',stage:'ثانوي',source:'عين',verifiedByAdmin:true,updated:Date.now()};
   await env.KB.put(base+':h',JSON.stringify(full));
   // سجل المجالات المرفوعة: يسمح لمُدرك بالبحث في كل الكتب دون أن يختار الطالب الصف والمادة.
   try{const cur=(await env.KB.get('kb2idx','json'))||[],key=[grade,subject,semKey(semester)].join(':');const set=new Set((Array.isArray(cur)?cur:[]).filter(x=>typeof x==='string'));set.add(key);await env.KB.put('kb2idx',JSON.stringify([...set].slice(0,60)))}catch{}
   return J({ok:1,written:writes.length,activated:true,chunks:header.n});
  }
  return J({ok:1,written:writes.length,activated:false});
 }

 // ===== الإدخال اليدوي القديم (يبقى متاحًا) =====
 if(b.action==='clear'){await env.KB.delete(legacyKey);return J({ok:1})}
 const t=String(b.text||'').trim();if(t.length<30)return J({error:'النص قصير جدًا.'},400);if(t.length>50_000)return J({error:'الحد الأقصى لنص الدرس 50 ألف حرف.'},413);
 const unit=String(b.unit||'').slice(0,80),lesson=String(b.lesson||'').slice(0,80),page=String(b.page||'').slice(0,20);
 const bookTitle=String(b.bookTitle||'').trim().slice(0,140),semesterLabel=semester==='1'?'الأول':'الثاني',edition=String(b.edition||'').slice(0,60);
 if(bookTitle.length<3)return J({error:'اكتب اسم الكتاب كما يظهر في منصة عين.'},400);
 if(b.verifiedByAdmin!==true)return J({error:'أكد أنك راجعت النص وبياناته في منصة عين قبل إضافته.'},400);
 const cur=(await env.KB.get(legacyKey,'json'))||[];
 const chunks=splitText(t),add=chunks.map(x=>({source:'عين',verifiedByAdmin:true,stage:'ثانوي',grade,subject,bookTitle,semester:semesterLabel,edition,u:unit,l:lesson,p:page,t:x}));
 const sig=x=>[x.source,x.bookTitle,x.semester,x.edition,x.u,x.l,x.p,x.t].join('|'),seen=new Set(cur.map(sig)),fresh=add.filter(x=>!seen.has(sig(x)));
 if(!fresh.length)return J({ok:1,added:0,total:cur.length,message:'هذا النص موجود مسبقًا.'});
 const all=cur.concat(fresh),serialized=JSON.stringify(all);
 if(serialized.length>600_000)return J({error:'الإدخال اليدوي محدود بـ600 ألف حرف لهذه المادة حفاظًا على سرعة الاستجابة. استخدم «استيراد ملف الكتاب» (PDF) للكتب الكاملة.'},413);
 await env.KB.put(legacyKey,serialized);return J({ok:1,added:fresh.length,total:all.length});
}
export async function onRequest({request}){return J({error:'POST only'},405)}
