// مُدرك v2.5 — النواة المشتركة: ثوابت المنهج، الاسترجاع (فهرس مقسّم + احتياطي قديم)، تشغيل النماذج، البحث العلمي.
// هذا الملف لا يصدّر معالجات طلبات، لذلك لا يتحول إلى مسار في Cloudflare Pages.
import { AR, tok, SYN, shardOf } from './mudrik-text.js';
export { AR, tok };

export const GN={'1':'الأول الثانوي','2':'الثاني الثانوي','3':'الثالث الثانوي'};
export const SN={math:'الرياضيات',phys:'الفيزياء',chem:'الكيمياء',bio:'الأحياء',envr:'علم البيئة',arab:'اللغة العربية',eng:'اللغة الإنجليزية'};
export const SCIENCE_SUBJECTS=new Set(['math','phys','chem','bio','envr']);
const SEMESTERS=new Set(['1','2']);
export const DEFAULT_MODEL='@cf/google/gemma-4-26b-a4b-it';
export const RERANKER='@cf/baai/bge-reranker-base';

export function semNorm(v){const x=AR(v);if(['1','الاول','الفصل الاول','الفصل الدراسي الاول','ترم اول','الترم الاول'].includes(x))return'1';if(['2','الثاني','الفصل الثاني','الفصل الدراسي الثاني','ترم ثاني','الترم الثاني'].includes(x))return'2';return''}
export const semKey=v=>semNorm(v)==='2'?'t2':'t1';
export function semesterAllowed(g,sem){const n=semNorm(sem);return SEMESTERS.has(n)&&(String(g)==='1'||n==='1')}
export const scopeKey=(g,s,sem)=>`kb2:${g}:${s}:${semKey(sem)}`;

// ===== استدعاء النماذج: دعم نموذج لكل دور + نموذج احتياطي + استخراج نص من صيغ ردود مختلفة =====
export function modelFor(env,role){const r=String(role||'').toUpperCase();return(r&&env['MODEL_'+r])||env.MODEL||DEFAULT_MODEL}
export function textOf(r){
 if(typeof r==='string')return r;if(!r||typeof r!=='object')return'';
 if(typeof r.response==='string')return r.response;
 const c=r.choices?.[0],m=c?.message?.content??c?.text;
 if(typeof m==='string')return m;if(Array.isArray(m))return m.map(x=>typeof x==='string'?x:x?.text||'').join('');
 if(typeof r.output==='string')return r.output;
 if(Array.isArray(r.output))return r.output.filter(o=>o&&o.type!=='reasoning').map(o=>typeof o==='string'?o:Array.isArray(o.content)?o.content.map(x=>x?.text||'').join(''):typeof o.content==='string'?o.content:(o.text||'')).join('');
 if(typeof r.result==='string')return r.result;if(typeof r.result?.response==='string')return r.result.response;
 return'';
}
const QUOTA=/neuron|quota|allocation|limit|capacity|429/i;
export const isQuotaError=e=>QUOTA.test(String(e?.message||e));
// ===== مزوّد Anthropic الاختياري (يعمل فقط إذا وُجد السر ANTHROPIC_API_KEY) =====
const AN_URL='https://api.anthropic.com/v1/messages';
const anBlocks=c=>{
 if(typeof c==='string')return[{type:'text',text:c.trim()||'.'}];
 const o=[];for(const x of Array.isArray(c)?c:[]){
  if(x&&x.type==='text'&&String(x.text||'').trim())o.push({type:'text',text:String(x.text)});
  else if(x&&x.type==='image_url'){const m=String(x.image_url?.url||x.image_url||'').match(/^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/);if(m)o.push({type:'image',source:{type:'base64',media_type:m[1],data:m[2]}})}
 }
 return o.length?o:[{type:'text',text:'.'}];
};
export function toAnthropic(env,role,params){
 const smart=params.smart===true||role==='deep';
 const model=smart?(env.ANTHROPIC_SMART||'claude-sonnet-5-5'):(env.ANTHROPIC_FAST||'claude-haiku-5-5');
 let system='';const msgs=[];
 for(const m of params.messages||[]){
  if(m.role==='system'){system+=(system?'\n\n':'')+(typeof m.content==='string'?m.content:'');continue}
  const r=m.role==='assistant'?'assistant':'user',b=anBlocks(m.content),p=msgs[msgs.length-1];
  if(p&&p.role===r)p.content.push(...b);else msgs.push({role:r,content:b});
 }
 if(!msgs.length||msgs[0].role!=='user')msgs.unshift({role:'user',content:[{type:'text',text:'.'}]});
 const n=Number(params.cacheSplit)||0;
 const sys=n>200&&n<system.length?[{type:'text',text:system.slice(0,n),cache_control:{type:'ephemeral'}},{type:'text',text:system.slice(n)}]:[{type:'text',text:system||'.'}];
 return{model,max_tokens:Math.min(8000,params.max_completion_tokens||params.max_tokens||1024),system:sys,messages:msgs,stream:!!params.stream};
}
async function runAnthropic(env,role,params){
 const body=toAnthropic(env,role,params);
 const r=await fetch(AN_URL,{method:'POST',headers:{'content-type':'application/json','x-api-key':env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01'},body:JSON.stringify(body)});
 if(!r.ok){const t=await r.text().catch(()=>'');throw new Error('anthropic '+r.status+' '+t.slice(0,160))}
 if(!body.stream){const j=await r.json();return{response:(j.content||[]).filter(x=>x.type==='text').map(x=>x.text).join('')}}
 const dec=new TextDecoder(),enc=new TextEncoder();let buf='';
 const line=(l,c)=>{if(!l.startsWith('data:'))return;try{const j=JSON.parse(l.slice(5));if(j.type==='content_block_delta'&&j.delta?.type==='text_delta'&&j.delta.text)c.enqueue(enc.encode('data: '+JSON.stringify({response:j.delta.text})+'\n\n'))}catch{}};
 return r.body.pipeThrough(new TransformStream({transform(ch,c){buf+=dec.decode(ch,{stream:true});const ls=buf.split('\n');buf=ls.pop();for(const l of ls)line(l.replace(/\r$/,''),c)},flush(c){if(buf)line(buf,c)}}));
}
export async function runAI(env,role,params){
 const cf={...params};delete cf.smart;delete cf.cacheSplit;
 if(env.ANTHROPIC_API_KEY&&env.PROVIDER!=='cf'&&role!=='rerank'){
  try{return await runAnthropic(env,role,params)}catch(e){if(!env.AI)throw e}
 }
 const models=[...new Set([modelFor(env,role),env.MODEL_FALLBACK].filter(Boolean))];let last;
 for(const m of models){try{return await env.AI.run(m,cf)}catch(e){last=e;if(isQuotaError(e)&&models.length===1)break}}
 throw last;
}

// ===== ذاكرة مؤقتة داخل نسخة التشغيل لتقليل قراءات KV ومعالجة JSON =====
const HC=new Map();
export async function kvJSON(kv,key,ttl=300){
 const now=Date.now(),c=HC.get(key);if(c&&now-c.t<ttl*1000)return c.v;
 let v=null;try{v=await kv.get(key,{type:'json',cacheTtl:60})}catch{v=null}
 if(HC.size>=64){const first=HC.keys().next().value;HC.delete(first)}
 HC.set(key,{t:now,v:v??null});return v??null;
}
export function clearRetrievalCache(){HC.clear()}

// ===== الاسترجاع القديم (مصفوفة واحدة) — يبقى احتياطًا للبيانات القديمة =====
export function bm25(q,docs,k=4){
 const base=[...new Set(tok(q))],Q=expand(base);
 if(!Q.length||!docs.length)return[];
 const N=docs.length,avg=docs.reduce((a,d)=>a+d.w.length,0)/N||1,df={};
 for(const t of Q)df[t]=docs.reduce((a,d)=>a+(d.w.includes(t)?1:0),0);
 const ranked=docs.map(d=>{
  let score=0;
  for(const t of Q){if(!df[t])continue;const tf=d.w.filter(x=>x===t).length;if(tf)score+=Math.log(1+(N-df[t]+.5)/(df[t]+.5))*tf*2.1/(tf+1.2*(.3+.7*d.w.length/avg))}
  const meta=d.m||[];for(const t of Q)if(meta.includes(t))score+=.65;
  if(AR(d.t).includes(AR(q).trim())&&q.trim().length>5)score+=2.2;
  const coverage=base.length?base.filter(t=>d.w.includes(t)||meta.includes(t)||(SYN[t]||[]).some(x=>d.w.includes(x))).length/base.length:0;
  return{d,score,coverage};
 }).sort((a,b)=>b.score-a.score);
 const best=ranked[0]?.score||0,minScore=N<5?.15:1.05;
 if(best<minScore||ranked[0].coverage<.34)return[];
 return ranked.filter(x=>x.score>=Math.max(minScore,best*.34)&&x.coverage>=.25).slice(0,k).map(x=>({...x.d,_score:Number(x.score.toFixed(3)),_coverage:Number(x.coverage.toFixed(2))}));
}
const expand=base=>[...new Set(base.flatMap(t=>[t,...(SYN[t]||[])]))];
export async function loadBookChunks(env,g,s,semester='1'){
 semester=semNorm(semester)||'1';
 if(!env.KB||!GN[g]||!SCIENCE_SUBJECTS.has(s)||!semesterAllowed(g,semester))return[];
 try{
  let arr=await env.KB.get(`kb:${g}:${s}:${semKey(semester)}`,'json');
  if(!Array.isArray(arr)||arr.length===0)arr=await env.KB.get(`kb:${g}:${s}`,'json');
  if(!Array.isArray(arr))return[];
  return arr.filter(x=>x&&x.source==='عين'&&x.verifiedByAdmin===true&&x.stage==='ثانوي'&&String(x.grade)===String(g)&&x.subject===s&&semNorm(x.semester)===String(semester)&&typeof x.bookTitle==='string'&&x.bookTitle.trim()&&typeof x.t==='string')
   .slice(0,6000).map(x=>({...x,w:tok(x.t),m:tok([x.l,x.u,x.bookTitle].join(' '))}));
 }catch{return[]}
}

// ===== الاسترجاع الجديد: فهرس مقلوب مقسّم على شظايا KV =====
function validHeader(h,g,s,sem){return h&&h.v===2&&h.verifiedByAdmin===true&&h.source==='عين'&&h.stage==='ثانوي'&&String(h.grade)===String(g)&&h.subject===s&&semNorm(h.semester)===semNorm(sem)&&typeof h.ver==='string'&&Array.isArray(h.len)&&h.len.length===h.n&&h.nsh>=1&&h.ps>=1}
export async function retrieveV2(env,g,s,sem,q,k=4,limits={}){
 const base0=scopeKey(g,s,sem),h=await kvJSON(env.KB,base0+':h');
 if(!validHeader(h,g,s,sem))return null;
 const baseAll=[...new Set(tok(q))].sort((a,b)=>b.length-a.length).slice(0,limits.maxTerms||8);
 if(!baseAll.length)return[];
 const Q=expand(baseAll),need=[...new Set(Q.map(t=>shardOf(t,h.nsh)))];
 const shards=await Promise.all(need.map(i=>kvJSON(env.KB,`${base0}:${h.ver}:s:${i}`)));
 const sh=new Map(need.map((i,j)=>[i,shards[j]||{}]));
 const N=h.n,avg=h.avg||1,score=new Float64Array(N),cov=Array.from({length:N},()=>null);
 const hit=new Set();
 baseAll.forEach((bt,bi)=>{
  for(const t of expand([bt])){
   const S=sh.get(shardOf(t,h.nsh)),post=S&&S[t],meta=S&&S['~'+t];
   if(post){const df=post.length/2,idf=Math.log(1+(N-df+.5)/(df+.5));for(let i=0;i<post.length;i+=2){const d=post[i],tf=post[i+1];if(d>=N)continue;score[d]+=idf*tf*2.1/(tf+1.2*(.3+.7*h.len[d]/avg));(cov[d]||(cov[d]=new Set())).add(bi);hit.add(d)}}
   if(meta){for(let i=0;i<meta.length;i+=2){const d=meta[i];if(d>=N)continue;score[d]+=.65;(cov[d]||(cov[d]=new Set())).add(bi);hit.add(d)}}
  }
 });
 if(!hit.size)return[];
 const minScore=N<5?.15:1.05;
 const ranked=[...hit].map(d=>({d,score:score[d],coverage:cov[d].size/baseAll.length})).sort((a,b)=>b.score-a.score);
 const best=ranked[0].score;
 if(best<minScore||ranked[0].coverage<.34)return[];
 let cands=ranked.filter(x=>x.score>=Math.max(minScore,best*.34)&&x.coverage>=.25).slice(0,Math.max(k*2,8));
 // جلب صفحات المقاطع للمرشحين فقط
 const pageIds=[...new Set(cands.map(x=>Math.floor(x.d/h.ps)))];
 const pages=new Map(await Promise.all(pageIds.map(async i=>[i,await kvJSON(env.KB,`${base0}:${h.ver}:c:${i}`)])));
 const chunkAt=d=>{const pg=pages.get(Math.floor(d/h.ps));return pg&&pg[d%h.ps]};
 const qn=AR(q).trim(),phrase=q.trim().length>5;
 cands=cands.map(x=>{const c=chunkAt(x.d);if(!c||typeof c.t!=='string')return null;let sc=x.score;if(phrase&&AR(c.t).includes(qn))sc+=2.2;return{...x,c,score:sc}}).filter(Boolean).sort((a,b)=>b.score-a.score);
 if(env.RERANK==='1'&&env.AI&&cands.length>1)cands=await rerank(env,q,cands);
 const top=cands.slice(0,k),out=[],seen=new Set();
 const shape=x=>({source:'عين',verifiedByAdmin:true,stage:'ثانوي',grade:String(g),subject:s,bookTitle:x.c.b,semester:x.c.sem||h.semester,edition:x.c.e||'',u:x.c.u,l:x.c.l,p:x.c.p,t:x.c.t,_score:Number(x.score.toFixed(3)),_coverage:Number(x.coverage.toFixed(2)),_d:x.d});
 for(const x of top){out.push(shape(x));seen.add(x.d)}
 // مقطع الاستمرار: المقطع التالي مباشرة من نفس الدرس يكمل المثال أو الشرح غالبًا.
 if(out.length&&limits.neighbor!==false){const t0=top[0],nx=chunkAt(t0.d+1);if(nx&&!seen.has(t0.d+1)&&nx.l===t0.c.l&&nx.b===t0.c.b&&typeof nx.t==='string')out.push({...shape({c:nx,d:t0.d+1,score:0,coverage:0}),_neighbor:true})}
 return out;
}
async function rerank(env,q,cands){
 try{
  const r=await env.AI.run(RERANKER,{query:q.slice(0,300),contexts:cands.map(x=>({text:x.c.t.slice(0,900)})),top_k:cands.length});
  const arr=Array.isArray(r?.response)?r.response:Array.isArray(r?.result?.response)?r.result.response:null;
  if(!arr||arr.some(x=>!Number.isInteger(x?.id)||typeof x.score!=='number'||x.id<0||x.id>=cands.length))return cands;
  const order=[...arr].sort((a,b)=>b.score-a.score).map(x=>x.id);
  return [...new Set(order)].map(i=>cands[i]).concat(cands.filter((_,i)=>!order.includes(i)));
 }catch{return cands}
}

// نقطة الدخول الموحدة: تُرجع مقاطع موثقة أو [] (لا شيء ملائم). تستخدم الفهرس الجديد إن وُجد وإلا القديم.
export async function retrieve(env,g,s,sem,q,k=4){
 sem=semNorm(sem)||'1';
 if(!env.KB||!GN[g]||!SCIENCE_SUBJECTS.has(s)||!semesterAllowed(g,sem)||!q)return[];
 try{const v2=await retrieveV2(env,g,s,sem,q,k);if(v2)return v2}catch{}
 return bm25(q,await loadBookChunks(env,g,s,sem),k);
}


// ===== v2.34: اختيار مقاطع موزَّعة على الكتاب كله (للاختبار الشامل) وتوسيع الدرس بجيرانه =====
// يوزّع k مقطعًا على وحدات الكتاب بنسبة حجمها، وداخل كل وحدة بتباعد متساوٍ (فتتنوع الدروس).
export function spreadPick(items,k){
 const ok=items.filter(x=>x&&x.c&&typeof x.c.t==='string'&&AR(x.c.t).replace(/\s/g,'').length>=250&&!/المحتويات|الفهرس/.test(String(x.c.l||x.c.u||'')));
 if(!ok.length||k<1)return[];
 if(ok.length<=k)return ok;
 const groups=[],idx=new Map();
 for(const x of ok){const key=String(x.c.b||'')+'|'+String(x.c.u||'');if(!idx.has(key)){idx.set(key,groups.length);groups.push([])}groups[idx.get(key)].push(x)}
 const M=ok.length;let q=groups.map(g=>Math.max(1,Math.round(k*g.length/M)));
 let tot=q.reduce((a,b)=>a+b,0);
 while(tot>k){let m=-1;q.forEach((v,i)=>{if(v>1&&(m<0||v>q[m]))m=i});if(m<0)break;q[m]--;tot--}
 while(tot<k){let m=-1;q.forEach((v,i)=>{if(v<groups[i].length&&(m<0||groups[i].length-v>groups[m].length-q[m]))m=i});if(m<0)break;q[m]++;tot++}
 const out=[];groups.forEach((g,i)=>{for(let j=0;j<q[i]&&j<g.length;j++)out.push(g[Math.min(g.length-1,Math.floor((j+.5)*g.length/q[i]))])});
 return[...new Map(out.map(x=>[x.d,x])).values()].sort((a,b)=>a.d-b.d);
}
export async function retrieveSpread(env,g,s,sem,k=12){
 sem=semNorm(sem)||'1';
 if(!env.KB||!GN[g]||!SCIENCE_SUBJECTS.has(s)||!semesterAllowed(g,sem))return[];
 try{
  const base0=scopeKey(g,s,sem),h=await kvJSON(env.KB,base0+':h');
  if(validHeader(h,g,s,sem)){
   const np=Math.min(Math.ceil(h.n/h.ps),40),pages=await Promise.all(Array.from({length:np},(_,i)=>kvJSON(env.KB,`${base0}:${h.ver}:c:${i}`)));
   const all=[];pages.forEach((pg,i)=>{if(Array.isArray(pg))pg.forEach((c,j)=>all.push({d:i*h.ps+j,c}))});
   return spreadPick(all,k).map(x=>({source:'عين',verifiedByAdmin:true,stage:'ثانوي',grade:String(g),subject:s,bookTitle:x.c.b,semester:x.c.sem||h.semester,edition:x.c.e||'',u:x.c.u,l:x.c.l,p:x.c.p,t:x.c.t,_d:x.d}));
  }
 }catch{}
 const arr=await loadBookChunks(env,g,s,sem);
 return spreadPick(arr.map((c,d)=>({d,c:{b:c.bookTitle,u:c.u,l:c.l,p:c.p,t:c.t}})),k).map(x=>({...arr[x.d],_d:x.d}));
}
// يضيف مقاطع الدرس نفسه المجاورة للمقاطع الأعلى صلة حتى يبلغ العدد want (أسئلة أكثر من نفس الدرس بلا خروج عنه).
export async function expandHits(env,g,s,sem,hits,want){
 try{
  if(!hits||!hits.length||hits.length>=want||hits.some(x=>typeof x._d!=='number'))return hits||[];
  sem=semNorm(sem)||'1';const base0=scopeKey(g,s,sem),h=await kvJSON(env.KB,base0+':h');if(!validHeader(h,g,s,sem))return hits;
  const cache=new Map(),chunkAt=async d=>{const i=Math.floor(d/h.ps);if(d<0||d>=h.n)return null;if(!cache.has(i))cache.set(i,await kvJSON(env.KB,`${base0}:${h.ver}:c:${i}`));const pg=cache.get(i);return pg&&pg[d%h.ps]};
  const out=[...hits],seen=new Set(hits.map(x=>x._d));
  for(let r=1;r<=6&&out.length<want;r++){
   for(const t of hits){
    for(const d of [t._d+r,t._d-r]){
     if(out.length>=want)break;if(seen.has(d))continue;
     const c=await chunkAt(d);if(!c||typeof c.t!=='string'||c.b!==t.bookTitle||(t.l&&c.l!==t.l)||AR(c.t).replace(/\s/g,'').length<150)continue;
     seen.add(d);out.push({...t,u:c.u,l:c.l,p:c.p,t:c.t,_d:d,_score:0,_neighbor:true});
    }
   }
  }
  return out.sort((a,b)=>a._d-b._d);
 }catch{return hits}
}


// ===== v2.34: اختيار دروس بعينها («أول درسين»، «الوحدة 2»، «الدرس 3») من ترتيب الكتاب نفسه =====
const ORD0={'الاول':1,'الاولى':1,'الثاني':2,'الثانية':2,'الثالث':3,'الثالثة':3,'الرابع':4,'الرابعة':4,'الخامس':5,'الخامسة':5,'السادس':6,'السادسة':6,'السابع':7,'السابعة':7,'الثامن':8,'التاسع':9,'العاشر':10};
const ORD=Object.fromEntries(Object.entries(ORD0).map(([k,v])=>[AR(k),v]));
const NUMW={'درسين':2,'درسان':2,'ثلاثة':3,'ثلاث':3,'اربعة':4,'اربع':4,'خمسة':5,'خمس':5,'ستة':6,'ست':6};
const dig=x=>Number(String(x).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
// يحوّل عبارة الطالب إلى اختيار: {first:N} | {lesson:N} | {unit:N} | {label:'3-1'} أو null
export function parseLessonSel(topic){
 const t=AR(String(topic||'')),n=t.replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c));
 let m;
 // الأخير: «آخر وحدة / الوحدة الأخيرة» ثم «آخر درسين / الدرسين الأخيرين / الدرس الأخير»
 if(/(?:^|\s)(?:اخر|الاخير[هة]?)\s*(?:وحده|فصل|باب)|(?:وحده|فصل|باب)\s*(?:ال)?اخير/.test(n))return{unit:-1};
 if(/(?:^|\s)(?:اول|الاولي?)\s*(?:وحده|فصل|باب)(?!\s*\d)/.test(n)&&!/(?:وحده|فصل|باب)\s*(?:\d|ال)/.test(n))return{unit:1};
 if(m=n.match(/(?:^|\s)(?:اخر|الاخير[هة]?)\s*(\d+)?\s*(درسين|درسان|ثلاثه\s*دروس|ثلاث\s*دروس|اربعه\s*دروس|اربع\s*دروس|خمسه\s*دروس|خمس\s*دروس|دروس|درس)/)){
  const w=m[2].replace(/\s*دروس$/,'').replace(/ه$/,'');const N=m[1]?Number(m[1]):(NUMW[w]||NUMW[m[2]]||(m[2]==='درس'?1:0));if(N>=1&&N<=12)return{last:N}}
 if(m=n.match(/(درسين|درسان|الدرسين|الدروس|الدرس)\s*(?:ال)?(اخير(?:ين|ان|ه|ة)?)/)){const N=/درسين|درسان|الدرسين/.test(m[1])||/ين$|ان$/.test(m[2])?2:m[1]==='الدروس'?3:1;return{last:N}}
 if(m=n.match(/(?:^|\s)(?:اول|الاولي?)\s*(\d+)?\s*(درسين|درسان|ثلاثه\s*دروس|ثلاث\s*دروس|اربعه\s*دروس|اربع\s*دروس|خمسه\s*دروس|خمس\s*دروس|دروس|درس)/)){
  const w=m[2].replace(/\s*دروس$/,'').replace(/ه$/,'');const N=m[1]?Number(m[1]):(NUMW[w]||NUMW[m[2]]||(m[2]==='درس'?1:0));if(N>=1&&N<=12)return{first:N}}
 if(m=n.match(/(?:صفح[هة]|ص)\s*[:.]?\s*(\d{1,3})(?!\d)/))return{page:Number(m[1])};
 if(m=n.match(/(?:الدرس|درس)\s*(\d+)\s*[-–/]\s*(\d+)/))return{label:m[1]+'-'+m[2]};
 if(m=n.match(/(?:الوحده|الفصل|الباب)\s*(\d+|[ء-ي]+)/)){const v=/^\d+$/.test(m[1])?Number(m[1]):ORD[m[1]];if(v)return{unit:v}}
 if(m=n.match(/(?:الدرس|درس)\s*(\d+|[ء-ي]+)(?:\s*و\s*(\d+|[ء-ي]+))?/)){const f=x=>x&&(/^\d+$/.test(x)?Number(x):ORD[x]);const a=f(m[1]);if(a)return{lesson:[a,f(m[2])].filter(Boolean)}}
 return null;
}
// lessons: قائمة (كتاب، وحدة، درس) بترتيب الظهور في الكتاب.
const NOT_LESSON=/مسرد|ملحق|فهرس|المراجع|مراجعه|مراجعة|اختبار|تراكمي|المصطلحات|الجداول|المحتويات|مقدمة الكتاب/;
export function lessonsOf(all){
 const out=[],seen=new Set();
 for(const x of all){const c=x.c;if(!c||!c.l||NOT_LESSON.test(String(c.l)))continue;const k=String(c.b||'')+'|'+c.l;if(!seen.has(k)){seen.add(k);out.push({b:c.b,u:c.u,l:c.l,p:c.p})}}
 return out;
}
export function pickLessons(all,sel){
 const ls=lessonsOf(all);if(!sel||!ls.length)return[];
 if(sel.page){const r=lessonAtPage({all,lessons:ls},sel.page);return r?[ls[r.i-1]]:[]}
 if(sel.first)return ls.slice(0,sel.first);
 if(sel.last)return ls.slice(-sel.last);
 if(sel.lesson)return sel.lesson.map(i=>ls[i-1]).filter(Boolean);
 if(sel.label){const [a,b]=sel.label.split('-');return ls.filter(x=>new RegExp('(?:^|[^0-9])'+a+'\\s*[-–]\\s*'+b+'(?:[^0-9]|$)').test(D2A(x.l)))}
 if(sel.unit){const us=[...new Set(ls.map(x=>x.b+'|'+(x.u||'')))];const key=sel.unit<0?us[us.length-1]:us[sel.unit-1];return key?ls.filter(x=>x.b+'|'+(x.u||'')===key):[]}
 return[];
}
const D2A=s=>String(s).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c));
export async function loadAll(env,g,s,sem){
 const base0=scopeKey(g,s,sem),h=await kvJSON(env.KB,base0+':h');
 if(validHeader(h,g,s,sem)){
  const np=Math.min(Math.ceil(h.n/h.ps),40),pages=await Promise.all(Array.from({length:np},(_,i)=>kvJSON(env.KB,`${base0}:${h.ver}:c:${i}`)));
  const all=[];pages.forEach((pg,i)=>{if(Array.isArray(pg))pg.forEach((c,j)=>all.push({d:i*h.ps+j,c}))});
  return{all,shape:x=>({source:'عين',verifiedByAdmin:true,stage:'ثانوي',grade:String(g),subject:s,bookTitle:x.c.b,semester:x.c.sem||h.semester,edition:x.c.e||'',u:x.c.u,l:x.c.l,p:x.c.p,t:x.c.t,_d:x.d})};
 }
 const arr=await loadBookChunks(env,g,s,sem);
 return{all:arr.map((c,d)=>({d,c:{b:c.bookTitle,u:c.u,l:c.l,p:c.p,t:c.t}})),shape:x=>({...arr[x.d],_d:x.d})};
}
// مقاطع الدروس المختارة (موزعة بالتساوي إن كثرت). تُعيد {hits, lessons} أو null إن لم تُوجد.
export async function retrieveLessons(env,g,s,sem,sel,k=12){
 sem=semNorm(sem)||'1';
 if(!env.KB||!GN[g]||!SCIENCE_SUBJECTS.has(s)||!semesterAllowed(g,sem)||!sel)return null;
 try{
  const {all,shape}=await loadAll(env,g,s,sem),ls=pickLessons(all,sel);if(!ls.length)return null;
  const keys=new Set(ls.map(x=>x.b+'|'+x.l)),mine=all.filter(x=>x.c&&typeof x.c.t==='string'&&keys.has(x.c.b+'|'+x.c.l)&&AR(x.c.t).replace(/\s/g,'').length>=150);
  if(!mine.length)return null;
  const pick=mine.length<=k?mine:Array.from({length:k},(_,j)=>mine[Math.min(mine.length-1,Math.floor((j+.5)*mine.length/k))]);
  return{hits:[...new Map(pick.map(x=>[x.d,x])).values()].map(shape),lessons:ls.map(x=>x.l)};
 }catch{return null}
}


// الدرس الذي تقع فيه صفحة معيّنة (من صفحات بدايات الدروس الحقيقية). null إن كانت الصفحة خارج الكتاب.
export function lessonAtPage(cat,N){
 const num=v=>Number(String(v==null?'':v).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
 let max=0;for(const x of cat.all){const p=num(x.c&&x.c.p);if(p>max)max=p}
 if(!(N>=1&&N<=max))return null;
 let best=null;cat.lessons.forEach((x,i)=>{const pn=num(x.p);if(pn>0&&pn<=N&&(!best||pn>=best.p))best={i:i+1,l:x.l,u:x.u,b:x.b,p:pn}});
 return best;
}
// فهرس دروس الكتاب المرفوع (بالترتيب) مع مقاطعه، ليحدد الذكاء النطاق من الفهرس الحقيقي لا من تخمين.
export async function scopeCatalog(env,g,s,sem){
 sem=semNorm(sem)||'1';
 if(!env.KB||!GN[g]||!SCIENCE_SUBJECTS.has(s)||!semesterAllowed(g,sem))return null;
 try{const {all,shape}=await loadAll(env,g,s,sem),lessons=lessonsOf(all);return lessons.length?{all,shape,lessons}:null}catch{return null}
}
// idxs: أرقام دروس تبدأ من 1 كما في الفهرس المعروض للذكاء.
export function hitsForLessons(cat,idxs,k=12){
 const ls=[...new Set(idxs)].map(i=>cat.lessons[i-1]).filter(Boolean);if(!ls.length)return null;
 const keys=new Set(ls.map(x=>x.b+'|'+x.l)),mine=cat.all.filter(x=>x.c&&typeof x.c.t==='string'&&keys.has(x.c.b+'|'+x.c.l)&&AR(x.c.t).replace(/\s/g,'').length>=150);
 if(!mine.length)return null;
 const pick=mine.length<=k?mine:Array.from({length:k},(_,j)=>mine[Math.min(mine.length-1,Math.floor((j+.5)*mine.length/k))]);
 return{hits:[...new Map(pick.map(x=>[x.d,x])).values()].map(cat.shape),lessons:ls.map(x=>x.l)};
}

// ===== بحث علمي مفهرس (OpenAlex) =====
function abstractFromIndex(idx){if(!idx||typeof idx!=='object')return'';const a=[];for(const [word,positions] of Object.entries(idx))for(const p of positions||[])a[p]=word;return a.filter(Boolean).join(' ').slice(0,1100)}
export async function research(q){
 const url='https://api.openalex.org/works?search='+encodeURIComponent(q.slice(0,180))+'&filter=type:article|review,has_doi:true&per-page=12&select=title,publication_year,doi,authorships,abstract_inverted_index,primary_location,type';
 try{
  const r=await fetch(url,{headers:{'accept':'application/json'},signal:AbortSignal.timeout(6500)});
  if(!r.ok)return[];
  const j=await r.json();
  return(j.results||[]).filter(x=>x.doi&&/^https:\/\/doi\.org\//i.test(x.doi)&&x.primary_location?.source?.type==='journal'&&['article','review'].includes(x.type))
   .slice(0,3).map(x=>({title:String(x.title||'مصدر علمي').slice(0,240),year:x.publication_year||null,doi:x.doi,url:x.doi,abstract:abstractFromIndex(x.abstract_inverted_index),authors:(x.authorships||[]).slice(0,3).map(a=>a.author?.display_name).filter(Boolean).join('، '),journal:String(x.primary_location?.source?.display_name||'دورية علمية').slice(0,180)})).filter(x=>x.title);
 }catch{return[]}
}

export const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
export const TXT=(t,s=200)=>new Response(t,{status:s,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function sha(s){const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(s)));return[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('')}
