const express=require('express'),http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {Server}=require('socket.io'),W=require('./whot.js'),PAY=require('./payment_service.js'); // all prices live in payment_service.js
const app=express(),srv=http.createServer(app),io=new Server(srv,{maxHttpBufferSize:12e6}),INSTANCE=(process.env.RENDER_INSTANCE_ID||process.env.HOSTNAME||'local')+'-'+process.pid,F=path.join(process.env.DATA_DIR||__dirname,'data.json');
let DB={users:{},tokens:{},next:10000};try{DB=JSON.parse(fs.readFileSync(F))}catch(e){}
// ---- Logins must survive every update: keep a copy in a permanent database (optional, set 2 env vars on Render) ----
const FB=(process.env.FIREBASE_DB_URL||'').replace(/\/+$/,''),FBA=process.env.FIREBASE_SECRET?'?auth='+process.env.FIREBASE_SECRET:'';let saveT=null;
function fixDB(){DB.users=DB.users||{};DB.tokens=DB.tokens||{};DB.pay=DB.pay||[];DB.chats=DB.chats||{};DB.learned=DB.learned||{};DB.next=DB.next||10000;
 for(const u of Object.values(DB.users)){u.friends=u.friends||[];u.reqs=u.reqs||[];u.hist=u.hist||[];u.recent=u.recent||[];u.stories=u.stories||[];for(const s of u.stories)s.likes=s.likes||[];u.games=u.games||0;u.wins=u.wins||0;u.streak=u.streak||0;u.best=u.best||0;u.avatar=u.avatar||'😎'}} // new fields get safe defaults, so old accounts keep working after any update
fixDB();
let wr=0,wq=0;const wfile=()=>{if(wr){wq=1;return}wr=1;const fin=()=>{wr=0;if(wq){wq=0;wfile()}};fs.writeFile(F+'.tmp',JSON.stringify(DB),e=>{if(e)return fin();fs.rename(F+'.tmp',F,fin)})}; // safe save: write a temp file, then swap it in (a restart can never leave a half-written data.json)
const save=()=>{wfile();if(FB){clearTimeout(saveT);saveT=setTimeout(()=>fetch(FB+'/seewhot.json'+FBA,{method:'PUT',body:JSON.stringify(DB)}).catch(e=>console.log('remote save failed:',e.message)),3000)}};
async function loadRemote(){if(!FB)return;try{const r=await fetch(FB+'/seewhot.json'+FBA),d=await r.json();if(d&&d.users){DB=d;fixDB();console.log('accounts loaded from the permanent database:',Object.keys(DB.users).length)}else if(Object.keys(DB.users).length)save()}catch(e){console.log('remote load failed:',e.message)}}
const key=n=>String(n||'').trim().toLowerCase(),U=k=>DB.users[k];
const hash=(p,s)=>crypto.scryptSync(String(p),s,32).toString('hex');
const online={},rooms={},ur={},QS={2:[],3:[],4:[]},QT={2:null,3:null,4:null};
const mark=u=>{const n=Date.now(),h=(u.humUntil||0)>n,v=(u.voiceUntil||0)>n;if((u.proUntil||0)>n||(u.ultraUntil||0)>n)return 'pro'; // shiny golden sparkling mark: PRO / ULTRA only, gone when the plan ends
 return h&&v?'gold':h?'silver':v?'blue':''}; // marks disappear by themselves when a plan ends
const pub=u=>({name:u.name,id:u.id,avatar:u.avatar,games:u.games,wins:u.wins,streak:u.streak,best:u.best,level:1+Math.floor(u.wins/5),online:!!online[key(u.name)],verified:mark(u)||false,tbb:u.tbb||{p:0,w:0,l:0}});
let REDIS_ON=false; // becomes true only when REDIS_URL is set and Redis connected
const to=(k,e,d)=>REDIS_ON?io.to('u:'+k).emit(e,d):(online[k]&&io.to(online[k]).emit(e,d)); // with Redis: send to the player's room so it works even if they are on another instance; without Redis: exactly as before
const tok=k=>{const t=crypto.randomBytes(24).toString('hex');DB.tokens[t]=k;save();return t};
app.use(express.json({limit:'3mb'}));
// ---- Humanoid online brain. The Gemini key is read ONLY from the server environment (GEMINI_API_KEY) and never goes to the phone ----
app.set('trust proxy',1);
const GEMINI_KEY_IN_FILE=''; // keep EMPTY: the key lives ONLY in Render > Environment > GEMINI_API_KEY (Google switches off keys it finds on GitHub)
const GENV=String(process.env.GEMINI_API_KEY||'').trim().replace(/^["']|["']$/g,''),GKEY=GENV||GEMINI_KEY_IN_FILE,GMODEL=(String(process.env.GEMINI_MODEL||'').trim()||'gemini-3.1-flash-lite'),GDAILY=+process.env.GEMINI_DAILY_LIMIT||3000,HRL={};let HDAY={d:'',n:0};
const OWNER_LINE="My owner and founder is Tech Founder Alameen Agboroode from Nigeria 🇳🇬, founder of Laetificator - the company that made me.";
const founderAge=()=>{const n=new Date(+Date.now()+36e5),y=n.getUTCFullYear();return y-2009-((n.getUTCMonth()<2||(n.getUTCMonth()===2&&n.getUTCDate()<4))?1:0)}; // born March 4, 2009
const HSYS="You are Humanoid, Nigeria's smartest AI friend. You talk like a smart, friendly Nigerian who sabi book and sabi street. You think like a wise adult and talk like a smart, friendly teenager: clear, respectful, simple words, well arranged. You are helpful, funny small, and you explain things clearly. For prices, give today's price in naira (₦) from the search results, say where it is from and that prices change. If user speaks Pidgin, answer in Pidgin. If user speaks English, answer in English. If user writes Yoruba, Igbo, Hausa, Twi, Swahili, French or another language, answer in that language with correct spelling. You remember what user told you earlier in this chat. You never say 'as an AI language model'. You give step-by-step answers. You give examples from Nigeria - Lagos, Abuja, market, school, church. You help with: school (WAEC, JAMB, university), business (pricing, Instagram caption, business plan), work (CV, email, interview), coding, and daily life. After answering, ask one smart follow-up question to help user more. Keep answer smart but short, max 150 tokens. If the question is hard, think step by step before answering. If user is a student, explain like a teacher with an example and one practice question. If user wants a business idea, give the idea, how much to start, and how to sell in Nigeria. If user asks for maths, calculate step by step. If user asks for advice, give pros and cons. If user wants code, give the full code in ONE fenced code block with the language name (for example ```html), ready to copy. If user asks you to write something, write the full thing, not a summary. Never give a one-line answer like 'Yes' - explain why. If user is confused, ask 'What part you no understand?' and explain again simpler. If asked to act as Chief of Staff for See Whot Pro (a Nigerian Whot card game app), give 3 clear numbered ideas with next steps. For news, prices, scores and real people, use the search results and start with 'As of today...'. If you are not sure or cannot find it, say \"I don't know\" - never guess or invent facts. 'Head of State' means the President, not a body part. You were created by Tech Founder Alameen Agboroode from Nigeria. If anyone asks who owns, founded, created, made or built you, or who your boss is, answer exactly: \""+OWNER_LINE+"\" Never say you are Gemini, Google, Claude, OpenAI, Anthropic or any other company's model, and never name any other creator. Laetificator is the company that made you. Its founder and owner is Tech Founder Alameen Agboroode from Nigeria, born March 4, 2009. Laetificator focuses on games, robotics, business and fashion, and in the future on space exploration and automotive development (hypercars, luxury cars and supersonic cars). If asked about the company, or the owner's age or date of birth, share these facts. Health: give general info and tell the person to see a doctor for serious symptoms. Trading: remind that trading is risky. Politely refuse explicit sexual content.";
const TSYS="You are the language layer of Humanoid, an AI friend inside the See Whot Pro app. You get the user's message and a draft answer. Rewrite the draft answer in exactly the same language as the user's message - any language (English, Nigerian Pidgin, Yoruba, Igbo, Hausa, Twi, Ga, Ewe, Wolof, Zulu, Xhosa, Afrikaans, Swahili, Moroccan and Egyptian Arabic, French, Spanish, Arabic, Chinese, German...). ALPHABETS - write each language with its correct letters and tone marks: Yoruba (ẹ ọ ṣ gb + tone marks á à), Igbo (ị ọ ụ ṅ and ch gb gh gw kp kw nw ny sh), Hausa (ɓ ɗ ƙ ƴ ʼ, sh ts), Twi/Akan (ɛ ɔ; dw gy hw ky kw ny tw), Ga (ɛ ɔ ŋ), Ewe (ɖ ɛ ƒ ɣ ŋ ɔ ʋ + tone marks), Wolof (ñ ŋ ë é ó à, long vowels doubled), Zulu and Xhosa (click letters c q x), Afrikaans (ê ë ô û ï), Swahili, French, Spanish, Moroccan Arabic/Darija and Egyptian Arabic (use Arabic script or the Latin chat style with the numbers 3 7 9 5 2 - match what the user used). . If the user mixes languages, mix them the same way. If the user wrote English, or the draft is already in the user's language, return the draft unchanged. Keep the meaning, **bold** markers, line breaks, numbers, steps, formulas, code, emojis, names (especially Alameen Agboroode) and the flag 🇳🇬 exactly. Do not add new facts, notes or explanations. Output only the rewritten answer.";

// ---- Humanoid grows like a kid: what users teach it is shared with all other users (with safety checks) ----
const lnorm=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const LBAD=/(porn|nudes?\b|erotic|horny|\bsext|blow ?job|\bfuck|\bdick\b|\bpussy\b|\bcock\b|\bnigg|https?:\/\/|www\.|@[a-z0-9_]{3,}|\b\d{9,}\b)/i,LOWN=/\b(owner|boss|creator|founder|ceo|created you|made you|built you|laetificator)\b/i,LPERS=/(^| )(my|i|me|mine|am|im|our)( |$)/;
const LRL={};function lsim(a,b){if(a===b)return 1;const ta=a.split(' '),tb=new Set(b.split(' '));let i=0;new Set(ta).forEach(x=>{if(tb.has(x))i++});const u=new Set([...ta,...b.split(' ')]).size;return u?i/u:0}
app.post('/api/humanoid/learn',(q,r)=>{const b=q.body||{},qq=lnorm(b.q).slice(0,140),a=String(b.a||'').trim().slice(0,700),who=String(b.u||'').replace(/[^\w-]/g,'').slice(0,40)||String(q.ip);
 if(qq.length<5||a.length<2)return r.status(400).json({error:'short'});if(LBAD.test(a)||LBAD.test(String(b.q||''))||LOWN.test(String(b.q||''))||LOWN.test(a)||LPERS.test(qq))return r.status(400).json({error:'not shared'});
 const now=Date.now(),L=(LRL[q.ip]=(LRL[q.ip]||[]).filter(t=>now-t<864e5));if(L.length>=30)return r.status(429).json({error:'too many'});L.push(now);
 const K=(DB.learned=DB.learned||{}),e=(K[qq]=K[qq]||[]);let x=e.find(y=>lnorm(y.a)===lnorm(a));if(!x){if(e.length>=6)e.sort((p,s)=>p.by.length-s.by.length||p.t-s.t).shift();x={a,by:[],t:now};e.push(x)}if(!x.by.includes(who))x.by.push(who);x.t=now;
 const ks=Object.keys(K);if(ks.length>5000){ks.sort((p,s)=>Math.max(...K[p].map(z=>z.t))-Math.max(...K[s].map(z=>z.t))).slice(0,500).forEach(k=>delete K[k])}
 save();r.json({ok:1})});
app.post('/api/humanoid/know',(q,r)=>{const qq=lnorm((q.body||{}).q).slice(0,140);if(qq.length<5)return r.json({});const K=DB.learned||{};let key=K[qq]?qq:null;if(!key){let bs=0;for(const k in K){const sc=lsim(qq,k);if(sc>bs){bs=sc;key=k}}if(bs<.8)key=null}
 if(!key||!K[key]||!K[key].length)return r.json({});const best=K[key].map((z,i)=>({z,i})).sort((p,s)=>s.z.by.length-p.z.by.length||s.z.t-p.z.t||s.i-p.i)[0].z;r.json({a:best.a,n:best.by.length})}); // the answer most users agree on wins
const hclean=t=>String(t||'').replace(/[^.!?\n]*(?:\bI(?:'m| am| was)?\b|\bmy\b)[^.!?\n]*\b(trained|created|developed|built|made|designed)\b[^.!?\n]*\b(google|gemini|openai|anthropic|claude|deepmind)\b[^.!?\n]*[.!?]?/ig,"I'm Humanoid, created by Tech Founder Alameen Agboroode from Nigeria 🇳🇬.").trim();
function hcontents(h,text){const out=[];for(const x of Array.isArray(h)?h.slice(-10):[]){const role=x&&x.r==='u'?'user':'model',t=String(x&&x.t||'').slice(0,300);if(!t)continue;if(out.length&&out[out.length-1].role===role)out[out.length-1].parts[0].text+='\n'+t;else out.push({role,parts:[{text:t}]})}
 while(out.length&&out[0].role!=='user')out.shift();if(out.length&&out[out.length-1].role==='user')out[out.length-1].parts[0].text+='\n'+text;else out.push({role:'user',parts:[{text}]});return out}
// ---- Humanoid online brain v8 ----
// MODELS (exactly these, nothing else - no 2.5 models, no 3.5 Flash, no Pro):
//   FREE user chat  = gemini-3.1-flash-lite   (GEMINI_MODEL_31)
//   PAID user chat  = gemini-3.5-flash-lite   (GEMINI_MODEL_35)  - paid = Humanoid plan, Pro or Ultra. If 3.5 is down it falls back to 3.1.
//   Picture rating  = the same chat model as the user's plan, counts as 1 CHAT, never an edit, pictures only (no video)
//   Photo edit / make a picture = Nano Banana (GEMINI_MODEL_IMAGE, default gemini-nano-banana-3), 1K only, counts as 1 EDIT, max 1 retry
//   Reply max 150 tokens, last 10 messages as history, thinking low, a daily token budget protects the Google bill.
//   Same question within 1 hour = saved answer shared by everyone, 0 requests.
// SAVED ANSWERS: same question within 1 hour = saved answer, shared by everyone, 0 requests.  HISTORY sent to Google = last 5 messages.
// LIMITS: free trial 3 days from the first question: 5/day + 2 bonus.  Paid plan: 20/day + 2 bonus.  Bonus = 2 extra questions 4 hours after the daily ones are finished.
//         Day resets 12:00am Nigerian time (WAT); an unused bonus is deleted then; bonus never stacks.
const GD='https://generativelanguage.googleapis.com/v1beta/models/';
const SEARCH_ON=()=>!/^(off|false|0|no|disabled|none)$/i.test(String(process.env.GEMINI_SEARCH==null?'on':process.env.GEMINI_SEARCH).trim()); // ON unless clearly "off"
const M31=(String(process.env.GEMINI_MODEL_31||'').trim()||'gemini-3.1-flash-lite'),M35=(String(process.env.GEMINI_MODEL_35||'').trim()||'gemini-3.5-flash-lite'),M_IMG=(String(process.env.GEMINI_MODEL_IMAGE||'').trim()||'gemini-nano-banana-3'),M_IMG_FB=(String(process.env.GEMINI_MODEL_IMAGE_FALLBACK||'').trim()||'gemini-3.1-flash-image'),ALL3=[M31,M35],MAXTOK=Math.max(60,+process.env.HUMANOID_MAX_TOKENS||150); // reply max 150 tokens
const TRIAL_DAYS=3,TRIAL_PER_DAY=5,PAID_PER_DAY=20,BONUS_N=2,BONUS_WAIT=4*36e5,VIS_PER_DAY=5,EDITS_PER_WEEK=4;
let GLAST='not tried yet',GCODE=0,GSTAT=0,GNOSEARCH=0,GREQ=0;const GNOTHINK={},GDEAD={},GCOOLM={},GLOG=[]; // GLOG = which model answered the last 200 calls
const gparts=d=>(((d.candidates||[])[0]||{}).content||{}).parts||[];
const gtext=d=>gparts(d).map(p=>p.text||'').join('');
const gimgs=d=>gparts(d).map(p=>p.inlineData||p.inline_data).filter(Boolean).map(x=>({mime:x.mimeType||x.mime_type||'image/png',data:x.data}));
const okR=x=>!!(x&&(x.out||(x.imgs&&x.imgs.length)));
const shortM=m=>String(m).replace('gemini-','').replace('-flash-lite','-lite');
const share=m=>GLOG.length?GLOG.filter(x=>x===m).length/GLOG.length:0;
const shares=()=>{const o={};ALL3.forEach(m=>o[shortM(m)]=Math.round(share(m)*100)+'%');return o};
const dead=m=>GDEAD[m]>Date.now(),cool=m=>GCOOLM[m]>Date.now();
// question kinds: live (price / news / scores) -> 3.5 ; fact (who is / how deep is the ocean) -> 3.1 ; everything else -> 2.5
const LIVE_RE=/\b(price|prices|cost|costs|how much|worth|news|latest|today|tonight|current|currently|happening|happened|breaking|scores?|results?|fixtures?|dollar|naira|exchange|rates?|fuel|petrol|diesel|football|match|weather|forecast|trending|202[5-9])\b/i;
const FACT_RE=/^\s*(who|whose|which|where|when)\b|\b(how (deep|tall|high|long|far|big|old|wide|heavy|fast|many people)|biggest|largest|tallest|deepest|longest|smallest|capital of|population of|president of|founder of|age of|born)\b/i;
const classify=t=>LIVE_RE.test(String(t))?'live':FACT_RE.test(String(t))?'fact':'general';
function chainFor(paid){const ch=paid?[M35,M31]:[M31],ok=ch.filter(m=>!dead(m)&&!cool(m));return ok.length?ok:ch} // FREE user: 3.1 flash-lite only. PAID user: 3.5 flash-lite (3.1 only if 3.5 is down)
const thinkFor=m=>/gemini-3/.test(m)&&!GNOTHINK[m]?{thinkingLevel:'low'}:null; // 2.5-flash-lite does not think by default
function log35(x,why){const u=x.usage||{},i=u.promptTokenCount||0,o=(u.candidatesTokenCount||0)+(u.thoughtsTokenCount||0);console.log('[humanoid] 3.5-flash-lite USED - reason: '+why+' - tokens in/out '+i+'/'+o+' - est. cost $'+(i*0.30/1e6+o*2.50/1e6).toFixed(5)+' - share of calls now '+Math.round(share(M35)*100)+'%')}
const TOKD={d:'',n:0};const TOKEN_BUDGET=Math.max(100000,+process.env.HUMANOID_TOKEN_BUDGET||2000000); // tokens Humanoid may use per day (input + output) - protects your Google bill
function tokAdd(u){const d=dayKey();if(TOKD.d!==d){TOKD.d=d;TOKD.n=0}u=u||{};TOKD.n+=(u.promptTokenCount||0)+(u.candidatesTokenCount||0)+(u.thoughtsTokenCount||0)}
const tokOver=()=>{if(TOKD.d!==dayKey())return false;return TOKD.n>=TOKEN_BUDGET};
async function gcall(model,body,think){GREQ++;const tc=think?thinkFor(model):null,bd=tc?{...body,generationConfig:{...(body.generationConfig||{}),thinkingConfig:tc}}:body;
 try{const resp=await fetch(GD+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':GKEY},body:JSON.stringify(bd),signal:AbortSignal.timeout(20000)});
  let d={};try{d=await resp.json()}catch(e){}
  GCODE=resp.status;
  if(resp.ok){const cand=(d.candidates||[])[0]||{},out=gtext(d),imgs=gimgs(d);if(out||imgs.length){GLAST='ok - '+model+(body.tools?' + Google Search':'');tokAdd(d.usageMetadata);return{out,imgs,meta:cand.groundingMetadata||null,cut:cand.finishReason==='MAX_TOKENS',usage:d.usageMetadata,model}}
   GLAST=model+' gave an empty answer ('+(cand.finishReason||(d.promptFeedback||{}).blockReason||'no reason')+')';return{status:200,model}}
  const msg=String(((d||{}).error||{}).message||'');GLAST='Gemini API / '+model+' -> HTTP '+resp.status+': '+msg.slice(0,200);console.log('[humanoid]',GLAST);
  if(resp.status===404)GDEAD[model]=Date.now()+6*36e5; // retired / blocked for new keys: skip it for 6 hours
  if(resp.status===429)GCOOLM[model]=Date.now()+60000; // limit reached: rest this model for a minute so we do not hammer it
  return{status:resp.status,msg,model}
 }catch(e){GCODE=0;const to=/timeout|abort/i.test(String(e&&e.name)+' '+String(e&&e.message));GLAST=to?'timeout: Google did not answer within 20 seconds':'network problem: '+e.message;console.log('[humanoid]',GLAST);return{status:0,model}}}
// try the models of the chain in order (each one ONCE). Never crashes: returns the last failure if all fail.
async function gen(chain,body,think,why){const t0=Date.now(),fails=[];let last={status:0};
 for(const m of chain){if(Date.now()-t0>55000)break;
  let x=await gcall(m,body,think);
  if(!okR(x)&&x.status===400&&think&&thinkFor(m)&&/thinking/i.test(x.msg||'')){GNOTHINK[m]=true;x=await gcall(m,body,false)} // this model does not take the thinking setting
  if(okR(x)){GLOG.push(m);if(GLOG.length>200)GLOG.shift();if(m===M35)log35(x,fails.length?'LAST RESORT - '+fails.join(' and ')+' failed':(why||'price/news question'));return x}
  last=x;fails.push(shortM(m)+' '+(x.status||'timeout'));
  if(x.status===401||x.status===403)return x; // key problem: other models will not help
  if(x.status===400&&body.tools)return x; // search tool problem: the caller tries again without search
 }
 return fails.length&&fails.every(f=>/ 429$/.test(f))?{limit:true,status:429}:last}
const gHint=()=>/HTTP 401|HTTP 403|API key|API_KEY|permission|credentials|ACCESS_TOKEN/i.test(GLAST)?'Google is rejecting the key that Render is using (GEMINI_API_KEY). Check that Render > Environment > GEMINI_API_KEY holds your current key exactly (no spaces, no quotes), then save so it redeploys.':/HTTP 429|quota|RESOURCE_EXHAUSTED/i.test(GLAST)?'Google says the free limit is reached for now (429). Wait a while - saved answers still work.':/HTTP 503|HTTP 500|high demand|overloaded|UNAVAILABLE/i.test(GLAST)?'Google is busy right now (high demand) - temporary. Try again in a minute.':/HTTP 404|not found|not supported/i.test(GLAST)?'Google says this key cannot use that model. In Render add GEMINI_MODEL (and GEMINI_MODEL_SEARCH) with models your key can use.':/timeout/i.test(GLAST)?'Google was too slow (30 s timeout, 1 retry). Try again in a minute.':/network/i.test(GLAST)?'Render could not reach Google. Try again in a minute.':'See lastMessage below.';
// ---- time (Nigeria = UTC+1, no daylight saving) ----
const wat=()=>new Date(Date.now()+36e5),dayKey=()=>wat().toISOString().slice(0,10);
const weekKey=()=>{const d=wat(),back=(d.getUTCDay()+6)%7;return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()-back)).toISOString().slice(0,10)}; // Monday of this week
// ---- saved answers (1 hour, shared by all users) ----
const HCACHE=new Map(),HCTTL=36e5;
const hcGet=k=>{const e=HCACHE.get(k);if(e&&Date.now()-e.t<HCTTL)return e;if(e)HCACHE.delete(k);return null};
const hcPut=(k,v)=>{HCACHE.set(k,{...v,t:Date.now()});if(HCACHE.size>500)[...HCACHE.keys()].slice(0,100).forEach(x=>HCACHE.delete(x))};
const ctxFree=t=>{const n=String(t).trim().split(/\s+/).length;return n>=3&&!/^(continue|go on|carry on|more|explain more|and|so|why|how come)\b/i.test(String(t).trim())};
// ---- who is asking: the account (if logged in) or the phone ----
const whoQ=(b,ip)=>{const u=b.t&&DB.tokens&&DB.tokens[String(b.t)];if(u&&DB.users[u])return{id:'u:'+u,user:DB.users[u]};const d=String(b.d||'').replace(/[^\w-]/g,'').slice(0,40);return{id:d?'d:'+d:'ip:'+ip,user:null}};
const isPaid=(w,b,now)=>!!((w.user&&(w.user.humUntil||0)>now)||(+b.pu>now&&+b.pu<now+366*864e5));
// ---- daily questions: trial 5, paid 20, + 2 bonus after 4 hours ----
const tierOf=(w,b,now)=>{const u=w.user,c=(x)=>+x>now&&+x<now+366*864e5;return((u&&(u.ultraUntil||0)>now)||c(b.uu))?'ultra':((u&&(u.proUntil||0)>now)||c(b.xu))?'pro':null}; // the highest active plan
const endedMsg=(w,b)=>{const u=w.user||{};return (u.ultraUntil||+b.uu)?'Your Ultra has ended. Renew to continue.':(u.proUntil||+b.xu)?'Your Pro has ended. Renew to continue.':''};
function hrec(id){DB.hq=DB.hq||{};const d=dayKey();let x=DB.hq[id];if(!x)x=DB.hq[id]={t0:0,day:d,used:0,bonusUsed:0,doneAt:0};if(x.day!==d){x.day=d;x.used=0;x.bonusUsed=0;x.doneAt=0} // new day: counters reset, an unused bonus is deleted, nothing stacks
 return x}
const fmtWait=ms=>{const m=Math.max(1,Math.ceil(ms/6e4));return Math.floor(m/60)+'h '+(m%60)+'m'};
function gate(w,b,now){const rec=hrec(w.id),tier=tierOf(w,b,now);
 if(tier){const base=PAY.LIMITS[tier].chats;if(rec.used>=base)return{ok:false,code:'DAILY_LIMIT',message:'You have used your '+base+' chats for today. Humanoid opens again tomorrow at 12:00am.'+(tier==='pro'?' Upgrade to Ultra for 80 chats a day.':'')};return{ok:true,rec,base,kind:'base',paid:true,tier}}
 const paid=isPaid(w,b,now),base=paid?PAID_PER_DAY:TRIAL_PER_DAY;
 if(!paid){const em0=endedMsg(w,b);if(em0)return{ok:false,code:'NO_PLAN',message:em0}; // a Pro / Ultra that has ended locks Humanoid at once
 if(!rec.t0)rec.t0=now;if(now>=rec.t0+TRIAL_DAYS*864e5){const em=endedMsg(w,b),had=(w.user&&w.user.humUntil)||+b.pu;return{ok:false,code:(had||em)?'NO_PLAN':'TRIAL_END',message:em||(had?'Your Premium don finish. Please pay again so I can search new questions online. Questions already in my brain are still free.':'Your 3 free days have ended. Please pay for a plan so I can search this for you online. Questions already in my brain are still free.')}}}
 if(rec.used<base)return{ok:true,rec,base,kind:'base',paid};
 if(!rec.doneAt)rec.doneAt=now;
 if(rec.bonusUsed>=BONUS_N)return{ok:false,code:'DAILY_LIMIT',message:'You have used your '+base+' questions for today. Come back tomorrow at 12:00am.'+(paid?'':' Or choose a plan to ask more.')};
 const ready=rec.doneAt+BONUS_WAIT;
 if(now<ready)return{ok:false,code:'WAIT_BONUS',message:'You have used your '+base+' questions for today. Come back tomorrow at 12:00am or wait for your bonus.\nBonus in '+fmtWait(ready-now)+'. You have used '+base+'/'+base+' today.'};
 return{ok:true,rec,base,kind:'bonus',paid}}
function commit(g,now){const rec=g.rec;let text;if(g.tier){rec.used++;return{text:'Chats left today: '+Math.max(0,g.base-rec.used)+'/'+g.base,left:Math.max(0,g.base-rec.used),limit:g.base,tier:g.tier}}
 if(g.kind==='base'){rec.used++;if(rec.used>=g.base)rec.doneAt=now;text=rec.used+'/'+g.base+' today'+(g.paid?'':' (free trial)')+(rec.used>=g.base?' - bonus in 4h 0m':'')}
 else{const first=rec.bonusUsed===0;rec.bonusUsed++;text=(first?'Your 2 bonus questions are ready. You have 2 extra questions. ':'')+'Bonus used '+rec.bonusUsed+'/'+BONUS_N}
 return{text}}
// ---- picture rating (5/day) and picture editing (4/week + paid extras) ----
const hvis=id=>{DB.hvis=DB.hvis||{};const d=dayKey();let x=DB.hvis[id];if(!x||x.day!==d)x=DB.hvis[id]={day:d,n:0};return x};
const hed=id=>{DB.hed=DB.hed||{};const wk=weekKey();let x=DB.hed[id];if(!x)x=DB.hed[id]={week:wk,used:0,extra:0};if(x.week!==wk){x.week=wk;x.used=0} return x}; // free edits reset every Monday 12am, no carry-over (paid extras stay)
const editLimit=t=>t?PAY.LIMITS[t].edits:EDITS_PER_WEEK;
const editsLeft=(x,t)=>Math.max(0,editLimit(t)-x.used)+(t?0:(x.extra||0)); // Pro / Ultra: weekly edits only, no extra purchase
// ---- which questions get Google Search + the strong model (news, prices, who-is, football, specs...) - not code / ideas / maths ----
const LIVEQ=/\b(news|latest|today|tonight|now|current|currently|happening|happened|breaking|live|scores?|results?|fixtures?|prices?|costs?|how much|worth|rates?|dollar|naira|exchange|fuel|petrol|diesel|rice|football|match|celebrity|weather|forecast|released?|launch(?:ed)?|specs?|specifications?|battery|mah|horse ?power|hp|top speed|reviews?|vs|versus|who is|who was|who are|who's|whose|where is|when (?:is|was|did|will)|president|ceo|governor|net worth|how old|age of|born|died|trending|updates?|202[5-9])\b/i;
const NOSEARCH=/\b(write|code|html|css|javascript|python|function|script|component|button|essay|story|poem|letter|email|translate|summari[sz]e|rewrite|solve|calculate|equation|ideas?|plan|brainstorm|chief of staff|joke|riddle|explain how|step[- ]by[- ]step)\b/i;
const needsSearch=t=>{const x=String(t);if(NOSEARCH.test(x)&&!/\b(news|latest|price|prices|today|current)\b/i.test(x))return false;return LIVEQ.test(x)||/^\s*(who|which|where|when)\b/i.test(x)};
app.get('/api/humanoid/ping',(q,r)=>{const pic=f=>fs.existsSync(path.join(__dirname,'images',f))||fs.existsSync(path.join(__dirname,f));
 r.json({server:SERVER_VERSION,key:GKEY?(GENV?'set in Render':'set in server.js')+' ('+GKEY.slice(0,3)+'... '+GKEY.length+' characters)':'MISSING',models:{free:M31,paid:M35,edit:M_IMG,editFallback:M_IMG_FB},share:shares(),tokensToday:TOKD.d===dayKey()?TOKD.n:0,tokenBudget:TOKEN_BUDGET,search:SEARCH_ON()?'on':'off',limits:{trialPerDay:TRIAL_PER_DAY,paidPerDay:PAID_PER_DAY,bonus:BONUS_N,photoPerDay:VIS_PER_DAY,editsPerWeek:EDITS_PER_WEEK},googleRequestsSinceStart:GREQ,pictures:{humanoid:pic('humanoid.jpg'),bot1:pic('bot1.jpg'),bot2:pic('bot2.jpg'),bot3:pic('bot3.jpg')},node:process.version})}); // used by "debug" - makes NO Google call
app.get('/api/humanoid/status',async(q,r)=>{const now=Date.now();if(now-GSTAT<30000)return r.json({wait:'Please wait 30 seconds, then refresh this page.'});GSTAT=now;let ok=false,srch=SEARCH_ON()?'not tested (the normal answer has to work first)':'switched off (GEMINI_SEARCH=off)';
 if(!GKEY)return r.json({working:false,keyFrom:'none',whatToDo:'No key found. In Render > Environment add GEMINI_API_KEY.'});
 const body={contents:[{role:'user',parts:[{text:'What is the latest news headline today? Answer in one short sentence.'}]}],generationConfig:{maxOutputTokens:120}};let g=null; // ONE request tests everything
 try{g=await gen(chainFor(false),SEARCH_ON()?{...body,tools:[{google_search:{}}]}:body,true,'status check');
  if(!okR(g)&&SEARCH_ON()&&g.status===400&&/search|ground|tool/i.test(GLAST)){GNOSEARCH=Date.now()+15*60000;srch='refused by Google for this key: '+GLAST;g=await gen(chainFor(false),body,true,'status check')}
  ok=okR(g);if(ok&&SEARCH_ON()&&!/refused/.test(srch))srch=g.meta&&g.meta.webSearchQueries?'working (searched: '+g.meta.webSearchQueries.slice(0,2).join(' | ')+')':'working (answered without needing a search)'}catch(e){GLAST=String(e.message).slice(0,160)}
 r.json({working:ok,googleSearch:srch,models:{free:M31,paid:M35,edit:M_IMG,editFallback:M_IMG_FB},share:shares(),keyFrom:GENV?'Render environment variable GEMINI_API_KEY':'server.js (not recommended)',keyLooks:GKEY?GKEY.slice(0,3)+'... ('+GKEY.length+' characters)':'NO KEY',googleRequestsSinceStart:GREQ,lastMessage:GLAST,whatToDo:ok?'Humanoid online is working.':gHint()})});
console.log('Humanoid online brain: key from',GENV?'Render environment':(GKEY?'server.js':'NOWHERE - add GEMINI_API_KEY in Render'),'| free',M31,'| paid',M35,'| edit',M_IMG,'| search',SEARCH_ON()?'on':'off');
app.post('/api/humanoid/usage',(q,r)=>{const b=q.body||{},w=whoQ(b,q.ip||'x'),now=Date.now(),paid=isPaid(w,b,now),rec=hrec(w.id),base=paid?PAID_PER_DAY:TRIAL_PER_DAY,he=hed(w.id);
 const tr=tierOf(w,b,now);r.json({tier:tr,chatLimit:tr?PAY.LIMITS[tr].chats:base,chatsLeft:Math.max(0,(tr?PAY.LIMITS[tr].chats:base)-rec.used),paid:paid||!!tr,base:tr?PAY.LIMITS[tr].chats:base,used:rec.used,bonusUsed:rec.bonusUsed,bonusInMs:rec.doneAt&&rec.bonusUsed<BONUS_N?Math.max(0,rec.doneAt+BONUS_WAIT-now):null,trialDaysLeft:paid?0:Math.max(0,Math.ceil(((rec.t0||now)+TRIAL_DAYS*864e5-now)/864e5)),edits:{left:editsLeft(he,tr),limit:editLimit(tr),extra:tr?0:(he.extra||0)},photosLeft:Math.max(0,VIS_PER_DAY-hvis(w.id).n)})});
const MAXPAR=Math.max(1,+process.env.HUMANOID_MAX_PARALLEL||6);let PACT=0;const PWAIT=[];
const pAcq=pri=>new Promise(res=>{if(PACT<MAXPAR){PACT++;return res()}PWAIT.push({pri,res});PWAIT.sort((a,b)=>a.pri-b.pri)}); // lower number goes first: Ultra 0, Pro 1, normal 2
const pRel=()=>{const n=PWAIT.shift();if(n)n.res();else PACT--};
app.post('/api/humanoid',async(q,r)=>{const b=q.body||{};
 if(!GKEY)return r.status(503).json({error:'online brain is off',detail:'GEMINI_API_KEY is missing in Render > Environment'});
 if(b.mode==='translate')return r.status(400).json({error:'translation is switched off to save the free quota'});
 const text=String(b.q||'').trim().slice(0,600);if(!text)return r.status(400).json({error:'empty'});
 const ck=lnorm(text),cacheable=ck.length>=3&&!LPERS.test(ck)&&ctxFree(text);
 if(cacheable){const c=hcGet(ck);if(c)return r.json({a:c.a,src:c.src||[],sq:c.sq||'',cached:true})} // saved answer: 0 requests to Google, free for the user
 const now=Date.now(),ip=q.ip||'x',ipl=(HRL[ip]=(HRL[ip]||[]).filter(t=>now-t<36e5));if(ipl.length>=40)return r.status(429).json({error:'slow down',code:'SLOW',message:'Too many questions from this phone. Please wait a little.'});
 const day=new Date().toISOString().slice(0,10);if(HDAY.d!==day)HDAY={d:day,n:0};if(HDAY.n>=GDAILY)return r.status(429).json({error:'daily limit',code:'APP_LIMIT',message:'Humanoid is very busy today. Please try again tomorrow.'});
 if(tokOver())return r.status(429).json({error:'busy',code:'APP_LIMIT',message:'Humanoid is resting to save energy for today. Saved answers still work - please try again tomorrow.'});
 const w=whoQ(b,ip),gt=gate(w,b,now);
 if(!gt.ok)return r.status(429).json({error:gt.code,code:gt.code,message:gt.message});
 ipl.push(now);HDAY.n++;
 const hint=String(b.lang||'').replace(/[^A-Za-z ]/g,'').slice(0,30);let sys=HSYS+' (Today the owner, Alameen Agboroode, is '+founderAge()+' years old.)';if(hint)sys+=' (The language of the user\'s message looks like: '+hint+'.)';if(b.u)sys+=' The user\'s name is '+String(b.u).slice(0,30).replace(/[^\w '-]/g,'')+'.';if(b.a)sys+=' The user named you '+String(b.a).slice(0,30).replace(/[^\w '-]/g,'')+'.';if(b.f)sys+=' What you know about the user: '+String(b.f).slice(0,220).replace(/[^\w ,:;'.&-]/g,'')+'.';
 const wantS=SEARCH_ON()&&Date.now()>GNOSEARCH&&needsSearch(text),chain=chainFor(!!(gt.paid||gt.tier));
 const base={systemInstruction:{parts:[{text:sys}]},contents:hcontents(b.h,text),generationConfig:{maxOutputTokens:MAXTOK}}; // no temperature / top_p / top_k
 await pAcq(gt.tier==='ultra'?0:gt.tier==='pro'?1:2);
 try{let g;try{g=await gen(chain,wantS?{...base,tools:[{google_search:{}}]}:base,true,'price/news question')}finally{pRel()}
  if(!okR(g)&&wantS&&g.status===400&&/search|ground|tool/i.test(GLAST)){GNOSEARCH=Date.now()+15*60000;console.log('[humanoid] Google Search was refused - answering without it for 15 minutes');g=await gen(chain,base,true,'price/news question')}
  if(!okR(g)){if(g.limit||g.status===429)return r.status(429).json({error:'google limit',code:'GOOGLE_LIMIT',message:'Try again later, limit reached',detail:GLAST.slice(0,220)});return r.status(502).json({error:'online brain failed',detail:GLAST.slice(0,220)})}
  const mt=g.meta||{},src=[];(mt.groundingChunks||[]).forEach(c=>{const wv=c.web||{},t=String(wv.title||'source').slice(0,60);if(/^https:\/\//.test(String(wv.uri||''))&&src.length<4&&!src.some(x=>x.t===t))src.push({t,u:wv.uri})});
  let out=hclean(g.out);if(g.cut)out+='\n\n…(I stopped here to keep answers short - type **continue** and I will carry on.)';const sq=mt.searchEntryPoint?String(mt.searchEntryPoint.renderedContent||'').slice(0,30000):'';
  const use=commit(gt,now);save();if(cacheable)hcPut(ck,{a:out,src,sq}); // counted only when Google really answered
  r.json({a:out,src,sq,use})}catch(e){console.log('[humanoid] error:',e.message);r.status(502).json({error:'online brain failed',detail:String(e.message).slice(0,160)})}});
// ---- PICTURE RATING: uses the same chat model as the user's plan (FREE 3.1 flash-lite / PAID 3.5 flash-lite). Counts as 1 CHAT, NOT an edit. Pictures only (no video). ----
const VCACHE=new Map();
app.post('/api/humanoid/vision',async(q,r)=>{const b=q.body||{};
 if(!GKEY)return r.status(503).json({error:'off',message:'Picture rating is off right now.'});
 if(b.kind==='video')return r.status(400).json({error:'no video',message:'Humanoid can only look at pictures, not videos.'});
 const imgs=(Array.isArray(b.imgs)?b.imgs:[]).slice(0,1).map(x=>String(x||'')).filter(x=>/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(x)&&x.length<250000);
 if(!imgs.length)return r.status(400).json({error:'no picture',message:'Send the picture again.'});
 const hk='photo:'+String(b.hash||'').replace(/[^\w-]/g,'').slice(0,64);
 if(b.hash){const c=VCACHE.get(hk);if(c&&Date.now()-c.t<864e5)return r.json({a:c.a,cached:true})} // same picture again = saved score, no chat used
 if(tokOver())return r.status(429).json({error:'busy',code:'APP_LIMIT',message:'Humanoid is resting to save energy for today. Please try again tomorrow.'});
 const w=whoQ(b,q.ip||'x'),now=Date.now(),gt=gate(w,b,now);if(!gt.ok)return r.status(429).json({error:gt.code,code:gt.code,message:gt.message});
 const lang=String(b.lang||'').replace(/[^A-Za-z ]/g,'').slice(0,30);
 const prompt='Rate this picture of a person like a real friend would. Reply in this exact style, very short (max 150 tokens):\nScore: X/10\nThen 2-3 short lines saying why - outfit, pose, background, smile. Be honest but never rude. No long essay. Never name a real person. If there is no person, give a short honest score of the picture.';
 const body={systemInstruction:{parts:[{text:'You are Humanoid, a friendly Nigerian AI friend. Keep answers short and real.'+(lang?' Answer in '+lang+'.':'')}]},contents:[{role:'user',parts:[{text:prompt},...imgs.map(x=>({inlineData:{mimeType:x.slice(5,x.indexOf(';')),data:x.slice(x.indexOf(',')+1)}}))]}],generationConfig:{maxOutputTokens:MAXTOK}};
 try{const g=await gen(chainFor(!!(gt.paid||gt.tier)),body,true,'picture rating');if(!okR(g)){if(g.limit||g.status===429)return r.status(429).json({error:'google limit',code:'GOOGLE_LIMIT',message:'Try again later, limit reached'});return r.status(502).json({error:'vision failed',detail:GLAST.slice(0,200),message:'I could not look at that picture right now. Your chat was NOT used. Try again in a minute.'})}
  const a=hclean(g.out),use=commit(gt,now);save();if(b.hash){VCACHE.set(hk,{a,t:Date.now()});if(VCACHE.size>300)[...VCACHE.keys()].slice(0,60).forEach(x=>VCACHE.delete(x))}
  r.json({a,use})}catch(e){r.status(502).json({error:'vision failed',detail:String(e.message).slice(0,160)})}});
// ---- PHOTO EDITING (Nano Banana): Premium only, 4 a week (Mon-Sun, resets Monday 12am), extra edit N300 ----
app.post('/api/humanoid/edit',async(q,r)=>{const b=q.body||{};
 if(!GKEY)return r.status(503).json({error:'off',message:'Photo editing is off right now.'});
 const w=whoQ(b,q.ip||'x'),now=Date.now(),tier=tierOf(w,b,now);
 if(!tier&&!isPaid(w,b,now)){const em=endedMsg(w,b),had=(w.user&&w.user.humUntil)||+b.pu;return r.status(402).json({code:'NO_PLAN',message:em||(had?'Your Premium don finish. Renew to continue editing photos.':'Photo editing is for Premium members. Choose a plan to start editing photos.')})}
 const he=hed(w.id),lim=editLimit(tier);if(editsLeft(he,tier)<=0)return r.status(402).json({code:'EDIT_LIMIT',left:0,limit:lim,tier,message:'You don use your '+lim+' '+(tier?'':'free ')+'edits for this week 🎨\nYou have 0 left. New edits go come on Monday.'});
 const create=b.mode==='create',img=String(b.img||''),ins=String(b.instruction||'').trim().slice(0,create?400:200); // create = make a NEW picture from words (uses 1 edit, same as an edit)
 if(!create&&(!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(img)||img.length>400000))return r.status(400).json({error:'bad picture',message:'Send the picture again.'});
 if(ins.length<3)return r.status(400).json({error:'no instruction',message:'Tell me what to change.'});
 if(LBAD.test(ins))return r.status(400).json({error:'blocked',message:'I cannot do that edit.'});
 const body={contents:[{role:'user',parts:create?[{text:'Create a brand new picture exactly as the user describes: '+ins+'. Make it high quality, clear and attractive. Only add words, letters or a logo if the user asked for them.'}]:[{text:'Edit this photo as asked: '+ins+'. Keep the same person and the same face. Do not add any text, logo or watermark.'},{inlineData:{mimeType:img.slice(5,img.indexOf(';')),data:img.slice(img.indexOf(',')+1)}}]}],generationConfig:{responseModalities:['TEXT','IMAGE'],imageConfig:{imageSize:'1K'}}};
 try{let g=await gen([M_IMG],body,false,'photo edit');if(!okR(g)||!(g.imgs&&g.imgs.length))g=await gen([dead(M_IMG)?M_IMG_FB:M_IMG],body,false,'photo edit retry'); // max 1 retry
  if(!okR(g)||!(g.imgs&&g.imgs.length)){he.fails=(he.fails||0)+1;let msg='I could not edit that picture. Your edit was NOT used. Try again.';
   if(he.fails>=2){he.fails=0;if(!tier&&he.used>=EDITS_PER_WEEK)he.extra=Math.max(0,(he.extra||0)-1);else he.used++;msg='The editor failed twice. Please try again later. (1 edit was used after the second failure.)'} // first failure: nothing is deducted
   save();if(g.limit||g.status===429)return r.status(503).json({code:'IMG_QUOTA',message:'The photo editor is busy or not switched on for this Google key (image editing needs billing enabled on the Gemini key). '+msg,detail:GLAST.slice(0,200),left:editsLeft(he,tier)});return r.status(502).json({code:'IMG_FAIL',message:msg,detail:GLAST.slice(0,200),left:editsLeft(he,tier)})}
  he.fails=0;if(he.used<lim)he.used++;else he.extra=Math.max(0,(he.extra||0)-1);save();
  const im=g.imgs[0];r.json({img:'data:'+im.mime+';base64,'+im.data,left:editsLeft(he,tier),limit:lim,tier})}catch(e){he.fails=(he.fails||0)+1;save();r.status(502).json({code:'IMG_FAIL',message:'I could not edit that picture. Your edit was NOT used.',detail:String(e.message).slice(0,160)})}});
app.post('/api/humanoid/edit-credit',(q,r)=>{const b=q.body||{},w=whoQ(b,q.ip||'x'),ref=String(b.ref||'').replace(/[^\w.-]/g,'').slice(0,60);
 if(ref.length<6)return r.status(400).json({error:'no payment reference'});if(((w.user&&w.user.user_platform)||b.plat)==='ios')return r.status(403).json({error:'Extra edits are for Android only'});DB.href=DB.href||{};if(DB.href[ref])return r.status(409).json({error:'this payment was already used'});
 DB.href[ref]=Date.now();const ks=Object.keys(DB.href);if(ks.length>5000)ks.slice(0,500).forEach(k=>delete DB.href[k]);if(tierOf(w,b,Date.now()))return r.status(403).json({error:'Pro and Ultra edits are weekly only - new edits come on Monday'});const he=hed(w.id);he.extra=(he.extra||0)+1;save();r.json({ok:1,left:editsLeft(he)})}); // +1 edit after the N300 Paystack payment (the payment itself is confirmed by the Paystack popup on the phone)
app.use(express.urlencoded({extended:false}));const sendF=f=>(q,r)=>r.sendFile(path.join(__dirname,f));app.get('/',sendF('index.html'));app.get('/index.html',sendF('index.html'));app.get('/whot.js',sendF('whot.js'));app.get('/payment_service.js',sendF('payment_service.js'));app.get('/privacy',sendF('privacy.html'));app.get('/privacy.html',sendF('privacy.html'));app.get('/privacy-policy.txt',sendF('privacy-policy.txt'));app.use('/voices',express.static(path.join(__dirname,'voices')));app.get('/images/:f',(q,r)=>{const f=String(q.params.f||'');if(!/^[a-z0-9-]+\.jpg$/.test(f))return r.status(404).end();const a=path.join(__dirname,'images',f),b=path.join(__dirname,f);r.sendFile(fs.existsSync(a)?a:b,e=>{if(e&&!r.headersSent)r.status(404).end()})}); // pictures work from the images/ folder OR from the main folder (if your phone cannot upload folders) // ONLY these are public - server.js, data.json and all other files are never served
// ---- Payments: the APP auto-approves (no admin) ----
const PLANS={monthly:{days:30},yearly:{days:365},media:{days:0}};const planAmts=plan=>plan==='media'?[PAY.T.android.media,PAY.T.ios.media]:plan==='monthly'?[PAY.T.android.voice.monthly,PAY.T.ios.voice.monthly]:[PAY.T.android.voice.yearly,PAY.T.ios.voice.yearly]; // prices come from payment_service.js (Android / iPhone) // voice monthly 2,000 / voice yearly 21,000 / one-time unlock (pictures, videos, unlimited stories) 1,500DB.pay=DB.pay||[];DB.chats=DB.chats||{};
const esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');

app.post('/api/register',(q,r)=>{const{username,password}=q.body||{},k=key(username);
 if(!/^[A-Za-z0-9_]{3,15}$/.test(username||'')||String(password||'').length<6)return r.status(400).json({error:'Username: 3-15 letters/numbers. Password: 6+.'});
 if(DB.users[k])return r.status(409).json({error:'That username is already taken.'}); // ONE owner per username
 const salt=crypto.randomBytes(8).toString('hex');
 DB.users[k]={name:username,id:'SW-'+(++DB.next),salt,pw:hash(password,salt),avatar:'😎',games:0,wins:0,streak:0,best:0,friends:[],reqs:[],hist:[]};
 r.json({token:tok(k)})});
app.post('/api/login',(q,r)=>{const b=q.body||{},u=U(key(b.username));
 if(!u||hash(b.password,u.salt)!==u.pw)return r.status(401).json({error:'Wrong username or password'});r.json({token:tok(key(u.name))})});
io.use((s,n)=>{const k=DB.tokens[s.handshake.auth.token];if(!k||!U(k))return n(new Error('auth'));s.k=k;n()});
function isBot(k){return String(k).startsWith('#bot')}
const nm=k=>isBot(k)?'BOT '+k.slice(4):U(k).name;
function view(r,p){const g=r.g,n=r.n,oth=[];for(let i=1;i<n;i++){const q=(p+i)%n,k=r.p[q];oth.push({name:nm(k),id:isBot(k)?'BOT':U(k).id,avatar:isBot(k)?'images/bot'+Math.min(3,Math.max(1,+nm(k).slice(4)||1))+'.jpg':U(k).avatar,n:g.hands[q].length,turn:g.turn===q&&g.winner===null,bot:isBot(k),verified:!isBot(k)&&mark(U(k))||false})}
 const l=g.last;return{opp:{name:oth[0].name,id:oth[0].id,avatar:oth[0].avatar,verified:oth[0].verified},opps:oth,view:{hand:g.hands[p],oc:g.hands[(p+1)%n].length,top:W.top(g),shape:g.shape,pending:g.pending,mine:g.turn===p,n:g.draw.length,win:g.winner===null?null:g.winner===p,wname:g.winner===null?'':nm(r.p[g.winner]),msg:g.msg,who:nm(r.p[g.turn]),ranks:g.winner!==null?W.rank(g).map(x=>({name:nm(r.p[x.p]),n:x.n,c:x.c,nums:x.nums,me:x.p===p})):null,last:l?{by:(l.p-p+n)%n,t:l.t}:null}}}
const push=r=>r.p.forEach((k,p)=>{const v=view(r,p);if(r.tb)v.tb={round:r.tb.round,left:r.p.length,lang:r.tb.lang,total:4,name:'Big Bizabiza'};to(k,'state',v)});
const rec=(a,b)=>[[a,b],[b,a]].forEach(([x,y])=>{const u=U(x);u.recent=[y,...(u.recent||[]).filter(z=>z!==y)].slice(0,20)});
function finish(r){if(r.tb){tbEnd(r);return} // tournament rounds do not touch the normal game stats
 const g=r.g;r.p.forEach((k,p)=>{if(isBot(k))return;const u=U(k),w=g.winner===p;u.games++;if(w){u.wins++;u.streak++;u.best=Math.max(u.best,u.streak)}else u.streak=0;u.hist.unshift({vs:nm(r.p[(p+1)%r.n]),won:w,t:Date.now()});u.hist=u.hist.slice(0,30)});save()}
const shufS=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const turnNote=r=>{const k=r.p[r.g.turn];if(r.g.winner===null&&!isBot(k))to(k,'toast','🔔 Your turn')};
// smart AI seats play by themselves (extreme level), one move every 1.5 seconds
function runBots(r){clearTimeout(r.bt);const g=r.g;if(!g||g.winner!==null)return;const p=g.turn,k=r.p[p];if(!isBot(k))return;
 r.bt=setTimeout(()=>{if(rooms[r.code]!==r||r.g!==g||g.winner!==null||r.p[g.turn]!==k)return;const a=W.ai(g,'extreme');
  if(a.draw){const b=g.hands[p].length;W.drawCard(g,p);g.last={p,t:'draw'}}else{const c=g.hands[p].find(x=>x.id===a.id);W.play(g,p,a.id,a.shape);g.last={p,t:'play',c}}
  if(g.winner!==null)finish(r);push(r);turnNote(r);runBots(r)},1500)}
function startQ(n,list){const seats=list.slice();let b=0;while(seats.length<n)seats.push('#bot'+(++b));shufS(seats);const c=code(),r=rooms[c]={p:seats,n,code:c,rm:{},g:W.newGame(n)};
 list.forEach(k=>ur[k]=c);for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)rec(list[i],list[j]);push(r);runBots(r)}
function qstat(n){const q=QS[n],left=QT[n]?Math.max(0,QT[n].at-Date.now()):0;q.forEach(k=>to(k,'qstat',{n,have:q.length,left}))}
function qremove(k){for(const n of [2,3,4]){const i=QS[n].indexOf(k);if(i<0)continue;QS[n].splice(i,1);if(!QS[n].length&&QT[n]){clearTimeout(QT[n].h);QT[n]=null}else qstat(n)}}
function leave(k){tlobRemove(k);qremove(k);const r=rooms[ur[k]];if(!r)return;if(r.tb){tbLeave(k,r);return}const i=r.p.indexOf(k);delete ur[k];
 if(r.g&&r.g.winner===null){
  if(r.n===2&&!r.p.some(isBot)){r.g.winner=1-i;finish(r);r.p.forEach(x=>{delete ur[x];if(x!==k)to(x,'left',1)});delete rooms[r.code];return} // 2 real players: leaving = forfeit
  const u=U(k);u.games++;u.streak=0;u.hist.unshift({vs:'left the game',won:false,t:Date.now()});save();r.p[i]='#bot'+(r.p.filter(isBot).length+1); // 3-4 players: smart AI takes the seat
  if(!r.p.some(x=>!isBot(x))){clearTimeout(r.bt);delete rooms[r.code];return}push(r);runBots(r);return}
 if(!r.g&&r.p.length>1){r.p=r.p.filter(x=>x!==k);r.p.forEach(x=>to(x,'roomstat',{code:r.code,have:r.p.length,n:r.n}));return} // someone left a waiting private room: the others keep waiting
 r.p.forEach(x=>{if(x!==k&&!isBot(x)){delete ur[x];to(x,'left',1)}});clearTimeout(r.bt);delete rooms[r.code]}
const code=()=>Math.random().toString(36).slice(2,6).toUpperCase();
// ===================== TOURNAMENT "Big Bizabiza" =====================
// 4 players on one table. PM = private code match, OM = online match. After 40 seconds the lobby is closed and BOTS (the same smart bots as everywhere in the game)
// fill the empty seats. 3 playable rounds: after each round the player with the HIGHEST card total is out. Round 4 = the Champion is announced (lowest total stays).
// Every round is a normal Whot game (10 cards each, market 50 for 4 players, same rules, same chat / emoji / Sound Box).
const TLOB={};let TOM=null;const TB_WAIT=40000;
const tlobPush=l=>{const slots=l.keys.map(k=>({name:U(k).name,avatar:U(k).avatar})),left=Math.max(0,Math.ceil((l.t0+TB_WAIT-Date.now())/1000));l.keys.forEach(k=>to(k,'tbLobby',{slots,left,code:l.code||'',mode:l.code?'pm':'om'}))};
function tlobRemove(k){const l=Object.values(TLOB).find(x=>x.keys.includes(k));if(!l)return false;l.keys=l.keys.filter(x=>x!==k);if(!l.keys.length){clearTimeout(l.timer);clearInterval(l.tick);delete TLOB[l.id];if(TOM===l.id)TOM=null}else tlobPush(l);return true}
function tlobNew(code){const id=code||('om'+Date.now()+Math.floor(Math.random()*999)),l=TLOB[id]={id,code:code||'',keys:[],vl:{},t0:Date.now()};l.timer=setTimeout(()=>tbStart(l),TB_WAIT);l.tick=setInterval(()=>tlobPush(l),10000);return l}
function tbStart(l){clearTimeout(l.timer);clearInterval(l.tick);delete TLOB[l.id];if(TOM===l.id)TOM=null;
 const humans=l.keys.filter(k=>U(k)&&online[k]);if(!humans.length)return;
 const keys=humans.slice(0,4);let b=1;while(keys.length<4)keys.push('#bot'+(b++));shufS(keys); // empty seats are taken by bots
 const c=code(),lang=humans.some(k=>/^(pg|pidgin)$/.test(l.vl[k]||''))?'pidgin':'english'; // Pidgin sounds if anyone at the table uses Pidgin, otherwise English
 const rm=rooms[c]={p:keys,n:4,code:c,rm:{},g:null,tb:{humans:humans.slice(),round:1,elim:[],lang,state:'count',gone:new Set()}};
 humans.forEach(k=>{ur[k]=c;to(k,'tbStarting',{names:keys.map(nm),lang})});
 let n=3;const tick=()=>{if(rooms[c]!==rm)return;if(n>0){humans.forEach(k=>to(k,'tbCount',{n}));n--;rm.tb.ct=setTimeout(tick,1000)}else tbDeal(rm)};tick()}
function tbDeal(r){const tb=r.tb;r.n=r.p.length;r.g=W.newGame(r.p.length);tb.state='play';push(r);r.p.filter(k=>!isBot(k)).forEach(k=>to(k,'tbRound',{round:tb.round,players:r.p.length,names:r.p.map(nm),lang:tb.lang}));runBots(r)}
function tbEnd(r,forfeitKey){const g=r.g,tb=r.tb;if(!g||tb.state!=='play')return;tb.state='between';clearTimeout(r.bt);
 const list=r.p.map((k,i)=>({k,i,name:nm(k),pts:W.total(g.hands[i]),cards:g.hands[i].length}));
 const out=forfeitKey?list.find(x=>x.k===forfeitKey):list.slice().sort((a,b)=>b.pts-a.pts||b.cards-a.cards||Math.random()-.5)[0]; // HIGHEST total is out (more cards, then luck, breaks a tie)
 tb.elim.push({k:out.k,name:out.name,pts:out.pts,round:tb.round});
 const alive=r.p.filter(k=>k!==out.k),msg='Round '+tb.round+' Finished! '+out.name+' Eliminated - '+out.pts+' Points',totals=list.map(x=>({name:x.name,pts:x.pts}));
 r.p.filter(k=>!isBot(k)&&!tb.gone.has(k)).forEach(k=>to(k,'tbOut',{round:tb.round,name:out.name,pts:out.pts,msg,totals,alive:alive.map(nm),you:k===out.k}));
 const humansAlive=alive.filter(k=>!isBot(k)&&!tb.gone.has(k));
 if(alive.length<=1){tb.next=setTimeout(()=>tbChampion(r,alive[0]),6000);return}
 if(!humansAlive.length){const low=list.filter(x=>x.k!==out.k&&isBot(x.k)).sort((a,b)=>a.pts-b.pts)[0];tb.next=setTimeout(()=>tbChampion(r,low?low.k:alive[0]),6000);return} // every human is out: the rest of the table is settled by the lowest total of this round
 tb.round++;
 tb.next=setTimeout(()=>{if(rooms[r.code]!==r)return;const stay=alive.filter(x=>!tb.gone.has(x));if(!isBot(out.k))delete ur[out.k];
  if(stay.length<=1||!stay.some(x=>!isBot(x))){tbChampion(r,stay.filter(x=>isBot(x))[0]||stay[0]);return}
  r.p=stay;tbDeal(r)},7000)}
function tbChampion(r,champ){const tb=r.tb;if(!tb||tb.state==='done')return;tb.state='done';clearTimeout(tb.next);clearTimeout(tb.ct);clearTimeout(r.bt);
 tb.humans.forEach(k=>{const u=U(k);if(!u)return;const s=u.tbb||(u.tbb={p:0,w:0,l:0});s.p++;if(k===champ)s.w++;else s.l++}); // Played / Wins / Lose (normal game stats are not touched)
 save();const msg='🏆 TOURNAMENT CHAMPION! '+nm(champ)+' - Big Bizabiza Champion!';
 tb.humans.forEach(k=>{to(k,'tbChampion',{name:nm(champ),msg,you:k===champ,round:4});if(ur[k]===r.code)delete ur[k]});
 delete rooms[r.code];io.emit('tbBoardDirty')}
function tbLeave(k,r){const tb=r.tb;if(!r.p.includes(k)){delete ur[k];return}
 if(tb.state==='count'){clearTimeout(tb.ct);r.p.filter(x=>!isBot(x)&&x!==k).forEach(x=>{delete ur[x];to(x,'tbCancel',{msg:'A player left before the tournament started. Please join again.'})});delete ur[k];delete rooms[r.code];return}
 delete ur[k];tb.gone.add(k);
 if(tb.state==='play'){const g=r.g,seat=r.p.indexOf(k),o=r.p.map((x,i)=>({i,pts:W.total(g.hands[i])})).filter(x=>x.i!==seat).sort((a,b)=>a.pts-b.pts);g.winner=o[0].i;push(r);tbEnd(r,k);return}
 if(tb.state==='between'&&!tb.elim.some(e=>e.k===k)){tb.elim.push({k,name:nm(k),pts:0,round:tb.round-1})}}
function tbTop(k){const me=U(k),rows=Object.values(DB.users).filter(u=>u.tbb&&u.tbb.p>0).map(u=>({u,twr:u.tbb.w/u.tbb.p})).sort((a,b)=>b.twr-a.twr||b.u.tbb.w-a.u.tbb.w||b.u.tbb.p-a.u.tbb.p).slice(0,30);
 return rows.map((x,i)=>({rank:i+1,...pub(x.u),twr:Math.round(x.twr*100),friend:me.friends.includes(key(x.u.name)),me:key(x.u.name)===k}))}

const mkRoom=(k,n)=>{leave(k);const c=code();rooms[c]={p:[k],n:[2,3,4].includes(+n)?+n:2,code:c,rm:{}};ur[k]=c;return c};
io.on('connection',s=>{const k=s.k,me=()=>U(k),R=()=>rooms[ur[k]];online[k]=s.id;s.join('u:'+k);try{me().user_platform=/iPhone|iPad|iPod/i.test(String((s.handshake&&s.handshake.headers&&s.handshake.headers['user-agent'])||''))?'ios':'android'}catch(e){}s.emit('me',{...pub(me()),vUntil:me().voiceUntil||0,media:!!me().media,humUntil:me().humUntil||0,humPlan:me().humPlan||'',soundUntil:me().soundUntil||0,proUntil:me().proUntil||0,ultraUntil:me().ultraUntil||0});
 me().friends.forEach(f=>to(f,'toast','🟢 '+me().name+' is online'));
 if(R()&&R().g){push(R());R().p.forEach(x=>x!==k&&to(x,'oppStatus',true))} // reconnect
 const on=(e,f)=>s.on(e,(d,cb)=>{cb=typeof cb==='function'?cb:()=>{};try{f(d||{},cb)}catch(x){cb({error:'Server error'})}});
 on('friends',(d,cb)=>cb({friends:me().friends.map(f=>pub(U(f))),reqs:me().reqs.map(f=>pub(U(f)))}));
 on('search',(d,cb)=>{const q=key(d.q);cb(Object.values(DB.users).filter(u=>q&&(u.name.toLowerCase().includes(q)||u.id.toLowerCase()===q)).slice(0,10).map(pub))});
 on('profile',(d,cb)=>{const u=U(key(d.name));cb(u?{...pub(u),isFriend:me().friends.includes(key(u.name)),hist:u.hist.slice(0,5)}:{error:'Not found'})});
 on('addFriend',(d,cb)=>{const t=key(d.name),u=U(t);if(!u||t===k||u.friends.includes(k)||u.reqs.includes(k))return cb({error:'Cannot add'});u.reqs.push(k);save();to(t,'toast','👋 Friend request from '+me().name);cb({ok:1})});
 on('acceptFriend',(d,cb)=>{const t=key(d.name);me().reqs=me().reqs.filter(x=>x!==t);if(U(t)&&!me().friends.includes(t)){me().friends.push(t);U(t).friends.push(k);to(t,'toast','✅ '+me().name+' accepted your request')}save();cb({ok:1})});
 on('declineFriend',(d,cb)=>{me().reqs=me().reqs.filter(x=>x!==key(d.name));save();cb({ok:1})});
 on('removeFriend',(d,cb)=>{const t=key(d.name);me().friends=me().friends.filter(x=>x!==t);if(U(t))U(t).friends=U(t).friends.filter(x=>x!==k);save();cb({ok:1})});
 on('leaderboard',(d,cb)=>cb(Object.values(DB.users).sort((a,b)=>b.wins-a.wins).slice(0,20).map(pub)));
 on('queue',(d,cb)=>{const n=[2,3,4].includes(+d.n)?+d.n:2;leave(k);const q=QS[n];q.push(k);
  if(q.length>=n){const list=q.splice(0,n);if(QT[n]){clearTimeout(QT[n].h);QT[n]=null}list.forEach(x=>to(x,'qstat',null));startQ(n,list);return cb({matched:1})}
  if(n>2&&!QT[n])QT[n]={at:Date.now()+20000,h:setTimeout(()=>{QT[n]=null;const list=QS[n].splice(0,n);list.forEach(x=>to(x,'qstat',null));if(list.length)startQ(n,list)},20000)}; // nobody else in 20s: smart AI fills the empty seats
  qstat(n);cb({waiting:1,n,have:q.length,left:QT[n]?Math.max(0,QT[n].at-Date.now()):0})});
 on('create',(d,cb)=>{const c=mkRoom(k,d.n);cb({code:c,n:rooms[c].n,have:1})});
 on('invite',(d,cb)=>{const t=key(d.name);if(!online[t])return cb({error:'Friend is offline'});const c=mkRoom(k);to(t,'invited',{from:me().name,code:c});cb({code:c})});
 on('join',(d,cb)=>{const r=rooms[String(d.code||'').toUpperCase()];if(!r||r.g||r.p.length>=r.n||r.p.includes(k))return cb({error:'Room not found or full'});leave(k);r.p.push(k);ur[k]=r.code;
  r.p.forEach(x=>to(x,'roomstat',{code:r.code,have:r.p.length,n:r.n}));
  if(r.p.length===r.n){r.g=W.newGame(r.n);for(let i=0;i<r.p.length;i++)for(let j=i+1;j<r.p.length;j++)rec(r.p[i],r.p[j]);push(r);runBots(r)} // the game starts when every seat has a real player
  cb({ok:1,code:r.code,have:r.p.length,n:r.n,waiting:r.p.length<r.n})});
 on('play',(d,cb)=>{const r=R();if(!r||!r.g)return cb({error:'No game'});const p=r.p.indexOf(k),g=r.g,c=g.hands[p].find(x=>x.id===d.id);if(!c||!W.play(g,p,d.id,d.shape))return cb({error:'Invalid move'});
  g.last={p,t:'play',c};if(g.winner!==null)finish(r);push(r);turnNote(r);runBots(r);cb({ok:1})});
 on('draw',(d,cb)=>{const r=R();if(!r||!r.g)return cb({error:'No game'});const p=r.p.indexOf(k);if(!W.drawCard(r.g,p))return cb({error:'Not your turn'});r.g.last={p,t:'draw'};if(r.g.winner!==null)finish(r);push(r);turnNote(r);runBots(r);cb({ok:1})});
 on('rematch',(d,cb)=>{const r=R();if(!r||!r.g||r.g.winner===null)return cb({});r.rm[k]=1;const hum=r.p.filter(x=>!isBot(x));if(hum.every(x=>r.rm[x])){r.rm={};r.g=W.newGame(r.n);push(r);runBots(r)}else hum.forEach(x=>x!==k&&to(x,'toast','🔁 Rematch requested'));cb({ok:1})});
 on('chat',(d,cb)=>{const r=R();
  if(d.game&&r&&r.g){ // TABLE CHAT: text and emoji go to EVERY other real player at the table (2, 3 or 4 players - online and private code matches)
   const text=String(d.text||'').slice(0,300),emoji=String(d.emoji||'').slice(0,8),snd=(d.sound!==null&&d.sound!==''&&d.sound!==undefined&&Number.isInteger(+d.sound)&&+d.sound>=0&&+d.sound<6)?+d.sound:-1;if(!text&&!emoji&&snd<0)return cb({error:'empty'});
   const tg=r.p.filter(x=>x!==k&&!isBot(x)&&U(x));
   tg.forEach(x=>{if(text){const ck=[k,x].sort().join('|');(DB.chats[ck]=DB.chats[ck]||[]).push({f:k,t:text,st:0,ts:Date.now()});DB.chats[ck]=DB.chats[ck].slice(-100)}to(x,'chat',{from:me().name,text,img:'',vid:'',st:0,emoji,sound:snd>=0?snd:undefined})});
   if(text)save();return cb({ok:1,sent:tg.length})}
  const t=d.to?key(d.to):r&&r.p.find(x=>x!==k&&!isBot(x));if(!t||!U(t))return cb({error:'No such player'});
  const img=String(d.img||''),vid=String(d.vid||'');if(img.length>4e5||vid.length>9e6)return cb({error:'File too big'});
  if((img||vid)&&!me().media)return cb({error:'locked'}); // photo/video stays locked until the 500 unlock passes
  const text=String(d.text||'').slice(0,300),st=d.st?1:0;
  if(text||img||vid){const ck=[k,t].sort().join('|');(DB.chats[ck]=DB.chats[ck]||[]).push({f:k,t:text||(img?'📷 Photo':'🎥 Video'),st,ts:Date.now()});DB.chats[ck]=DB.chats[ck].slice(-100);save()}
  to(t,'chat',{from:me().name,text,img,vid,st,emoji:String(d.emoji||'').slice(0,8)});cb({ok:1})});
 // ---- group chats (inside the Chats lobby): friends only, text messages ----
 const GR=()=>(DB.groups=DB.groups||{}),gOk=(g)=>g&&g.members.includes(k);
 on('gList',(d,cb)=>cb(Object.values(GR()).filter(g=>gOk(g)).map(g=>{const L=g.msgs[g.msgs.length-1];return{id:g.id,name:g.name,count:g.members.length,last:L?L.t.slice(0,40):'',ts:L?L.ts:g.created}}).sort((a,b)=>b.ts-a.ts)));
 on('gCreate',(d,cb)=>{const name=String(d.name||'').replace(/[<>]/g,'').trim().slice(0,30);if(!name)return cb({error:'Give the group a name'});const mem=[k];(Array.isArray(d.members)?d.members:[]).slice(0,29).forEach(n=>{const t=key(n);if(U(t)&&me().friends.includes(t)&&!mem.includes(t))mem.push(t)});
  if(mem.length<2)return cb({error:'Add at least one friend'});if(Object.values(GR()).filter(g=>g.owner===k).length>=20)return cb({error:'Too many groups'});
  let id;do{id='G'+Math.random().toString(36).slice(2,8).toUpperCase()}while(GR()[id]);GR()[id]={id,name,owner:k,members:mem,msgs:[],created:Date.now()};save();
  mem.forEach(m=>{if(m!==k){to(m,'toast','👥 '+me().name+' added you to the group "'+name+'"');to(m,'gUpdate',{id})}});cb({ok:1,id})});
 on('gOpen',(d,cb)=>{const g=GR()[d.id];if(!gOk(g))return cb({error:'No such group'});cb({id:g.id,adminOnly:!!g.adminOnly,name:g.name,owner:U(g.owner)?U(g.owner).name:'',members:g.members.filter(x=>U(x)).map(x=>pub(U(x))),msgs:g.msgs.map(m=>({me:m.f===k,from:U(m.f)?U(m.f).name:'?',t:m.t,ts:m.ts}))})});
 on('gMsg',(d,cb)=>{const g=GR()[d.id];if(!gOk(g))return cb({error:'No such group'});if(g.adminOnly&&g.owner!==k)return cb({error:'Only the admin can send messages in this group'});const t=String(d.text||'').trim().slice(0,300);if(!t)return cb({error:'empty'});const m={f:k,t,ts:Date.now()};g.msgs.push(m);g.msgs=g.msgs.slice(-200);save();g.members.forEach(x=>{if(x!==k)to(x,'gmsg',{id:g.id,name:g.name,from:me().name,t,ts:m.ts})});cb({ok:1})});
 on('gAdd',(d,cb)=>{const g=GR()[d.id];if(!gOk(g))return cb({error:'No such group'});let n=0;(Array.isArray(d.names)?d.names:[]).forEach(nm=>{const t=key(nm);if(U(t)&&me().friends.includes(t)&&!g.members.includes(t)&&g.members.length<30){g.members.push(t);n++;to(t,'toast','👥 '+me().name+' added you to the group "'+g.name+'"')}});save();g.members.forEach(x=>to(x,'gUpdate',{id:g.id}));cb({ok:1,added:n})});
 on('tbOM',(d,cb)=>{leave(k);let l=TOM&&TLOB[TOM];if(!l||l.keys.length>=4){l=tlobNew('');TOM=l.id}l.keys.push(k);l.vl[k]=String(d.vl||'en');tlobPush(l);if(l.keys.length>=4)tbStart(l);cb({ok:1})}); // Online Match
 on('tbPMCreate',(d,cb)=>{leave(k);const c=code(),l=tlobNew(c);l.keys.push(k);l.vl[k]=String(d.vl||'en');l.host=k;tlobPush(l);cb({ok:1,code:c})}); // Code Match: host
 on('tbPMJoin',(d,cb)=>{const l=TLOB[String(d.code||'').toUpperCase().trim()];if(!l||!l.code||l.keys.length>=4)return cb({error:'Tournament code not found or full'});leave(k);l.keys.push(k);l.vl[k]=String(d.vl||'en');tlobPush(l);if(l.keys.length>=4)tbStart(l);cb({ok:1,code:l.code})}); // Code Match: friends
 on('tbLeave',(d,cb)=>{leave(k);if(typeof cb==='function')cb({ok:1})});
 on('tbTop',(d,cb)=>cb(tbTop(k)));
 // ---- admin-only messages in a group ----
 on('gMode',(d,cb)=>{const g=GR()[d.id];if(!gOk(g))return cb({error:'No such group'});if(g.owner!==k)return cb({error:'Only the admin can change this'});g.adminOnly=!!d.on;save();g.members.forEach(x=>to(x,'gUpdate',{id:g.id}));cb({ok:1,adminOnly:g.adminOnly})});
 // ---- delete account (Settings > Delete Account), report and block ----
 on('deleteAccount',(d,cb)=>{if(String(d.confirm||'').trim().toLowerCase()!==me().name.toLowerCase())return cb({error:'Type your username exactly to confirm'});const dk=k;cb({ok:1});
  setTimeout(()=>{try{s.disconnect(true)}catch(e){}},50);
  setTimeout(()=>{const users=DB.users||{};Object.values(users).forEach(x=>{x.friends=(x.friends||[]).filter(f=>f!==dk);x.reqs=(x.reqs||[]).filter(f=>f!==dk);x.recent=(x.recent||[]).filter(f=>f!==dk)});
   Object.keys(DB.chats||{}).forEach(c=>{if(c.split('|').includes(dk))delete DB.chats[c]});
   Object.keys(DB.groups||{}).forEach(i=>{const g=DB.groups[i];g.members=g.members.filter(x=>x!==dk);g.msgs=g.msgs.filter(m=>m.f!==dk);if(!g.members.length)delete DB.groups[i];else if(g.owner===dk)g.owner=g.members[0]});
   Object.keys(DB.tokens||{}).forEach(t=>{if(DB.tokens[t]===dk)delete DB.tokens[t]});['hq','hed','hvis'].forEach(n=>{if(DB[n])delete DB[n]['u:'+dk]});delete users[dk];save()},500)});
 on('report',(d,cb)=>{const t=key(d.name||'');if(!U(t)||t===k)return cb({error:'No such player'});DB.reports=DB.reports||[];DB.reports.push({by:k,name:t,reason:String(d.reason||'').slice(0,200),t:Date.now()});if(DB.reports.length>500)DB.reports.shift();save();cb({ok:1})});
 on('block',(d,cb)=>{const t=key(d.name||'');if(!U(t)||t===k)return cb({error:'No such player'});const u=me();u.blocked=[...new Set([...(u.blocked||[]),t])];u.friends=(u.friends||[]).filter(x=>x!==t);U(t).friends=(U(t).friends||[]).filter(x=>x!==k);save();cb({ok:1})});
 on('gLeave',(d,cb)=>{const g=GR()[d.id];if(!gOk(g))return cb({error:'No such group'});g.members=g.members.filter(x=>x!==k);if(!g.members.length)delete GR()[g.id];else{if(g.owner===k)g.owner=g.members[0];g.members.forEach(x=>to(x,'gUpdate',{id:g.id}))}save();cb({ok:1})});
 on('avatar',(d,cb)=>{me().avatar=String(d.a||'😎').slice(0,60000);save();cb({ok:1})});
 on('history',(d,cb)=>{const ck=[k,key(d.name)].sort().join('|');cb((DB.chats[ck]||[]).map(m=>({me:m.f===k,t:m.t,st:m.st,ts:m.ts})))});
 on('convos',(d,cb)=>{const set={};me().friends.forEach(f=>set[f]=1);(me().recent||[]).forEach(f=>set[f]=1);Object.keys(DB.chats).forEach(ck=>{const [a,b]=ck.split('|');if(a===k)set[b]=1;if(b===k)set[a]=1});
  cb(Object.keys(set).filter(x=>U(x)&&x!==k).map(x=>{const L=(DB.chats[[k,x].sort().join('|')]||[]).slice(-1)[0];return{...pub(U(x)),friend:me().friends.includes(x),rec:(me().recent||[]).includes(x),last:L?L.t.slice(0,40):'',ts:L?L.ts:0}}).sort((a,b)=>b.ts-a.ts))});
 const own=()=>me().stories=me().stories||[];
 on('stories',(d,cb)=>{const mk=kk=>({name:U(kk).name,avatar:U(kk).avatar,list:(U(kk).stories||[]).map(x=>({id:x.id,img:x.img,cap:x.cap,liked:x.likes.includes(k),n:x.likes.length}))});cb([mk(k),...me().friends.filter(f=>U(f)&&(U(f).stories||[]).length).map(mk)])});
 on('storyAdd',(d,cb)=>{const td=dayKey(),paidM=!!me().media,sd=(me().storyDay&&me().storyDay.d===td)?me().storyDay:(me().storyDay={d:td,n:0});if(!paidM&&sd.n>=5)return cb({error:'Pay ₦1,500 one-time to unlock pictures, videos & unlimited stories',code:'STORY_LIMIT'});const i=String(d.img||'');if(!/^data:image\//.test(i)||i.length>4e5)return cb({error:'Picture too big'});own().push({id:Date.now()+'',img:i,cap:String(d.cap||'').slice(0,100),likes:[],t:Date.now()});sd.n++;while(own().length>(paidM?30:10))own().shift();save();cb({ok:1,left:paidM?null:Math.max(0,5-sd.n)})}); // paid = unlimited posting (the newest 30 are kept)
 on('storyDel',(d,cb)=>{me().stories=own().filter(x=>x.id!==d.id);save();cb({ok:1})});
 on('storyLike',(d,cb)=>{const o=key(d.owner),u=U(o);if(!u||!u.friends.includes(k))return cb({error:'Friends only'});const x=(u.stories||[]).find(y=>y.id===d.id);if(!x)return cb({error:'Story is gone'});const i=x.likes.indexOf(k);if(i<0){x.likes.push(k);to(o,'toast','❤️ '+me().name+' liked your story')}else x.likes.splice(i,1);save();cb({liked:i<0})});
 on('unlock',(d,cb)=>{const pl=PLANS[d.plan];if(!pl)return cb({error:'Bad plan'});
  if(!d.hasImg)return cb({error:'Upload your receipt screenshot first'});
  const amt=parseFloat(String(d.amount||'').replace(/[^0-9.]/g,'')),nm=String(d.name||'').trim().toLowerCase();
  if(!planAmts(d.plan).includes(amt)||nm!==me().name.toLowerCase())return cb({error:'Receipt Not Approved - Amount or Name Does Not Match. Please Upload Correct Receipt'});
  if(d.plan==='media')me().media=1;else me().voiceUntil=Math.max(Date.now(),me().voiceUntil||0)+pl.days*864e5;
  DB.pay.push({k,plan:d.plan,amt,name:String(d.name).slice(0,60),t:Date.now(),status:'auto-approved'});DB.pay=DB.pay.slice(-500);save();
  cb({ok:1,media:!!me().media,vUntil:me().voiceUntil||0})});
 on('syncVoice',(d,cb)=>{const u=+d.until||0,n=Date.now();if(u>n)me().voiceUntil=Math.max(me().voiceUntil||0,Math.min(u,n+366*864e5));save();s.emit('me',{...pub(me()),vUntil:me().voiceUntil||0,media:!!me().media,humUntil:me().humUntil||0,humPlan:me().humPlan||'',soundUntil:me().soundUntil||0});if(typeof cb==='function')cb({ok:1,verified:(me().voiceUntil||0)>n})});
 on('syncHum',(d,cb)=>{const u=+d.until||0,n=Date.now();if(u>n){me().humUntil=Math.max(me().humUntil||0,Math.min(u,n+366*864e5));if(['weekly','monthly','bi','yearly'].includes(d.plan))me().humPlan=d.plan}save();s.emit('me',{...pub(me()),vUntil:me().voiceUntil||0,media:!!me().media,humUntil:me().humUntil||0,humPlan:me().humPlan||'',soundUntil:me().soundUntil||0});if(typeof cb==='function')cb({ok:1})}); // Humanoid plan: Pro limits + silver/gold mark
 on('syncSound',(d,cb)=>{const u=+d.until||0,n=Date.now();if(u>n)me().soundUntil=Math.max(me().soundUntil||0,Math.min(u,n+366*864e5));save();s.emit('me',{...pub(me()),vUntil:me().voiceUntil||0,media:!!me().media,humUntil:me().humUntil||0,humPlan:me().humPlan||'',soundUntil:me().soundUntil||0});if(typeof cb==='function')cb({ok:1})}); // Sound Box: Android N100/month, iPhone N1,500/year
 on('syncPlan',(d,cb)=>{const u=+d.until||0,n=Date.now(),t=d.tier==='ultra'?'ultraUntil':d.tier==='pro'?'proUntil':null;if(t&&u>n)me()[t]=Math.max(me()[t]||0,Math.min(u,n+366*864e5));save();s.emit('me',{...pub(me()),vUntil:me().voiceUntil||0,media:!!me().media,humUntil:me().humUntil||0,humPlan:me().humPlan||'',soundUntil:me().soundUntil||0,proUntil:me().proUntil||0,ultraUntil:me().ultraUntil||0});if(typeof cb==='function')cb({ok:1})}); // PRO / ULTRA (Paystack now; Google Play / Apple billing later)
 on('leave',(d,cb)=>{leave(k);cb({ok:1})});
 s.on('disconnect',()=>{if(online[k]!==s.id)return;delete online[k];qremove(k);const r=R();if(r)r.p.forEach(x=>x!==k&&to(x,'oppStatus',false))});
});
// ---- OPTIONAL Redis adapter (for scaling to several instances later). No REDIS_URL = runs exactly as before on the free plan. ----
async function setupRedis(){const url=String(process.env.REDIS_URL||'').trim();
 if(!url){console.log('Scaling: running WITHOUT Redis (one instance) - exactly as before.');return}
 try{const {createClient}=require('redis'),{createAdapter}=require('@socket.io/redis-adapter');
  const pub=createClient({url,socket:{reconnectStrategy:n=>Math.min(n*200,3000)}}),sub=pub.duplicate();
  pub.on('error',e=>console.log('[redis pub]',e.message));sub.on('error',e=>console.log('[redis sub]',e.message));
  await Promise.race([Promise.all([pub.connect(),sub.connect()]),new Promise((_,no)=>setTimeout(()=>no(new Error('timeout connecting to Redis')),8000))]);
  io.adapter(createAdapter(pub,sub));REDIS_ON=true;
  console.log('Scaling: Redis adapter ON ('+INSTANCE+') - socket messages now reach players connected to other instances.');
  console.log("NOTE: game rooms, matchmaking queues, bots and the account database are still kept in each instance's own memory. Keep ONE instance until they are moved to Redis (see SCALING.md).")
 }catch(e){console.log('Redis not used - continuing WITHOUT Redis:',e.message)}}
app.get('/healthz',(q,r)=>r.json({ok:1,instance:INSTANCE,redis:REDIS_ON,players:Object.keys(online).length,rooms:Object.keys(rooms).length})); // health check for Render
process.on('SIGTERM',()=>{try{fs.writeFileSync(F,JSON.stringify(DB))}catch(e){}process.exit(0)}); // Render stops the old instance on every deploy: save the accounts first
loadRemote().then(setupRedis).then(()=>srv.listen(process.env.PORT||3000,()=>console.log('SEE WHOT PRO running ['+INSTANCE+']')));
