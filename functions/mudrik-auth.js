// مُدرك — التحقق من هوية الطالب (Firebase ID token) وتسجيل نشاطه لعرضه في لوحة الإدارة.
// الاسم والصف يُقرآن من ملف الطالب في Firestore بصلاحية الطالب نفسه، ولا يُصدَّق أي اسم يرسله المتصفح.
const PID=env=>env.FIREBASE_PROJECT||'madareksigningup';
let JWKS=null,JT=0;
const b64u=s=>Uint8Array.from(atob(String(s).replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(String(s).length/4)*4,'=')),c=>c.charCodeAt(0));
const dec=s=>JSON.parse(new TextDecoder().decode(b64u(s)));
async function keys(force){if(!force&&JWKS&&Date.now()-JT<3600e3)return JWKS;const r=await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');if(!r.ok)throw new Error('jwks');JWKS=(await r.json()).keys||[];JT=Date.now();return JWKS}
export async function verifyIdToken(env,header){
 try{
  const m=/^Bearer\s+([\w-]+\.[\w-]+\.[\w-]+)$/.exec(String(header||''));if(!m)return null;
  const [h,p,s]=m[1].split('.'),H=dec(h),P=dec(p),now=Math.floor(Date.now()/1000),pid=PID(env);
  if(H.alg!=='RS256'||!H.kid||P.aud!==pid||P.iss!=='https://securetoken.google.com/'+pid||!P.sub||P.exp<=now||P.iat>now+300)return null;
  let k=(await keys()).find(x=>x.kid===H.kid);if(!k)k=(await keys(true)).find(x=>x.kid===H.kid);if(!k)return null;
  const key=await crypto.subtle.importKey('jwk',k,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  const ok=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,b64u(s),new TextEncoder().encode(h+'.'+p));
  return ok?{uid:String(P.sub),email:String(P.email||''),name:String(P.name||''),token:m[1]}:null;
 }catch{return null}
}
const kvOf=env=>env.QUIZ||env.KB||null;
const SUBJ=new Set(['math','phys','chem','bio','envr','arab','eng','daily','qk','ql']);
const MEM=new Map();
async function profile(env,who){
 try{const r=await fetch('https://firestore.googleapis.com/v1/projects/'+PID(env)+'/databases/(default)/documents/users/'+encodeURIComponent(who.uid),{headers:{authorization:'Bearer '+who.token}});if(!r.ok)return null;const f=(await r.json()).fields||{};const g=k=>f[k]?.stringValue||'';return{name:g('fullName').slice(0,80),grade:g('grade').slice(0,30),cls:g('classSection').slice(0,20)}}catch{return null}
}
export async function trackStudent(env,who,meta){
 const kv=kvOf(env);if(!kv||!who)return;const now=Date.now();
 let m=MEM.get(who.uid);if(!m){if(MEM.size>3000)MEM.clear();m={n:0,t:0,s:{}};MEM.set(who.uid,m)}
 m.n++;const s=SUBJ.has(meta?.subject)?meta.subject:(['qk','ql'].includes(meta?.mode)?meta.mode:'daily');m.s[s]=(m.s[s]||0)+1;
 if(now-m.t<120000&&m.n<10)return;
 const n=m.n,subs=m.s;m.n=0;m.s={};m.t=now;
 try{
  const key='stu:'+who.uid;let r=(await kv.get(key,'json'))||{uid:who.uid,first:now,msgs:0,quizzes:0,subjects:{}};
  r.email=who.email||r.email||'';r.msgs=(r.msgs||0)+n;r.last=now;r.subjects=r.subjects||{};for(const [k,v] of Object.entries(subs))r.subjects[k]=(r.subjects[k]||0)+v;
  if(meta?.grade&&['1','2','3'].includes(String(meta.grade)))r.lastGrade=String(meta.grade);
  if(!r.name||now-(r.pt||0)>7*864e5){const p=await profile(env,who);if(p){Object.assign(r,p);r.pt=now}else{r.pt=now-6*864e5;if(!r.name)r.name=who.name||''}}
  await kv.put(key,JSON.stringify(r));
 }catch{}
}
export async function trackQuiz(env,who,d){
 const kv=kvOf(env);if(!kv||!who)return;
 try{const key='stu:'+who.uid;const r=(await kv.get(key,'json'))||{uid:who.uid,first:Date.now(),msgs:0,quizzes:0,subjects:{},email:who.email,name:who.name};r.quizzes=(r.quizzes||0)+1;r.lastScore=d.percent;r.lastTopic=String(d.topic||'').slice(0,60);r.last=Date.now();await kv.put(key,JSON.stringify(r))}catch{}
}
export async function listStudents(env){
 const kv=kvOf(env);if(!kv)return[];const out=[];let cursor;
 do{const l=await kv.list({prefix:'stu:',cursor,limit:200});for(const k of l.keys){if(out.length>=1500)break;const r=await kv.get(k.name,'json');if(r)out.push(r)}cursor=l.list_complete?undefined:l.cursor}while(cursor&&out.length<1500);
 return out.sort((a,b)=>(b.last||0)-(a.last||0));
}
