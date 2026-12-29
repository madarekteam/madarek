// مُدرك — تقييم الطالب لإجابة (👍/👎 مع السبب). يُحفظ 90 يومًا ويراه المشرف في صفحة الإدارة.
const J=(o,st=200)=>new Response(JSON.stringify(o),{status:st,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const RL=new Map(),WHY=new Set(['wrong','offbook','unclear','long','good']);
export const clean=(t,n)=>String(t==null?'':t).replace(/[\u0000-\u001f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
export function normalize(b){
 const v=b&&b.v===1?1:b&&b.v===-1?-1:0;if(!v)return null;
 const why=WHY.has(b.why)?b.why:(v===1?'good':'');
 const books=(Array.isArray(b.books)?b.books:[]).map(x=>clean(x,90)).filter(Boolean).slice(0,4);
 return{v,why,q:clean(b.q,300),a:clean(b.a,600),books,mode:clean(b.mode,16),nb:b.nb===true,at:Date.now()};
}
export async function onRequestPost({request,env}){
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return J({error:'الطلب من مصدر غير مسموح.'},403);
 if(!env.KB)return J({ok:true,stored:false});
 const ip=request.headers.get('cf-connecting-ip')||'x',now=Date.now(),r=RL.get(ip)||{n:0,t:now};if(now-r.t>600000){r.n=0;r.t=now}if(++r.n>20)return J({error:'تقييمات كثيرة، انتظر قليلًا.'},429);RL.set(ip,r);
 let b;try{const raw=await request.text();if(raw.length>6000)return J({error:'حجم الطلب كبير.'},413);b=JSON.parse(raw)}catch{return J({error:'صيغة غير صحيحة.'},400)}
 const rec=normalize(b);if(!rec)return J({error:'تقييم غير صالح.'},400);
 const key='fb:'+now.toString(36)+'-'+Math.random().toString(36).slice(2,7);
 try{await env.KB.put(key,JSON.stringify(rec),{expirationTtl:60*60*24*90})}catch{return J({ok:true,stored:false})}
 return J({ok:true,stored:true});
}
