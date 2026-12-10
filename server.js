const express=require('express'),http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {Server}=require('socket.io'),W=require('./whot.js');
const app=express(),srv=http.createServer(app),io=new Server(srv,{maxHttpBufferSize:12e6}),F=path.join(process.env.DATA_DIR||__dirname,'data.json');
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
const pub=u=>({name:u.name,id:u.id,avatar:u.avatar,games:u.games,wins:u.wins,streak:u.streak,best:u.best,level:1+Math.floor(u.wins/5),online:!!online[key(u.name)],verified:(u.voiceUntil||0)>Date.now()}); // verified = premium voice is active; ends by itself when the subscription ends
const to=(k,e,d)=>online[k]&&io.to(online[k]).emit(e,d);
const tok=k=>{const t=crypto.randomBytes(24).toString('hex');DB.tokens[t]=k;save();return t};
app.use(express.json({limit:'3mb'}));
// ---- Humanoid online brain. The Gemini key is read ONLY from the server environment (GEMINI_API_KEY) and never goes to the phone ----
app.set('trust proxy',1);
const GEMINI_KEY_IN_FILE=''; // keep EMPTY: the key lives ONLY in Render > Environment > GEMINI_API_KEY (Google switches off keys it finds on GitHub)
const GENV=String(process.env.GEMINI_API_KEY||'').trim().replace(/^["']|["']$/g,''),GKEY=GENV||GEMINI_KEY_IN_FILE,GMODEL=process.env.GEMINI_MODEL||'gemini-flash-latest',GDAILY=+process.env.GEMINI_DAILY_LIMIT||3000,HRL={};let HDAY={d:'',n:0};
const OWNER_LINE="My owner and founder is Tech Founder Alameen Agboroode from Nigeria 🇳🇬. He created me.";
const HSYS="You are Humanoid (also called Brandon), a friendly AI friend inside the See Whot Pro game app. You were created by Tech Founder Alameen Agboroode from Nigeria. If anyone asks who owns, founded, created, made or built you, or who your boss is, answer exactly: \""+OWNER_LINE+"\" Never say you are Gemini, Google, Claude, OpenAI, Anthropic or any other company's model, and never name any other creator. Reply like a friendly WhatsApp friend: short, simple and fun (under about 150 words unless asked for more). SEARCH: you can search the web. For anything current (news, events, scores, prices, weather, today's date), for who-is questions about real people, companies and places, and whenever you are not sure, search and answer with the current facts. LANGUAGE RULE: detect the language of the user's LAST message and reply in that exact same language - English, Nigerian Pidgin, Yoruba, Igbo, Hausa, Twi, Ga, Ewe, Wolof, Zulu, Xhosa, Afrikaans, Swahili, Moroccan Arabic, Egyptian Arabic, French, Spanish, or any other language. If the user mixes languages, mix them the same way. Never force English and never switch the user to another language. ALPHABETS - write each language with its correct letters and tone marks: Yoruba (ẹ ọ ṣ gb + tone marks á à), Igbo (ị ọ ụ ṅ and ch gb gh gw kp kw nw ny sh), Hausa (ɓ ɗ ƙ ƴ ʼ, sh ts), Twi/Akan (ɛ ɔ; dw gy hw ky kw ny tw), Ga (ɛ ɔ ŋ), Ewe (ɖ ɛ ƒ ɣ ŋ ɔ ʋ + tone marks), Wolof (ñ ŋ ë é ó à, long vowels doubled), Zulu and Xhosa (click letters c q x), Afrikaans (ê ë ô û ï), Swahili, French, Spanish, Moroccan Arabic/Darija and Egyptian Arabic (use Arabic script or the Latin chat style with the numbers 3 7 9 5 2 - match what the user used).  Be honest - if you are not sure, say so briefly instead of inventing facts. For health questions give simple educational advice and tell the user to see a doctor for serious signs. For trading or investing add a short risk warning. Keep any topic about the body or sex clean, educational and respectful, and politely refuse explicit content.";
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
function hcontents(h,text){const out=[];for(const x of Array.isArray(h)?h.slice(-8):[]){const role=x&&x.r==='u'?'user':'model',t=String(x&&x.t||'').slice(0,300);if(!t)continue;if(out.length&&out[out.length-1].role===role)out[out.length-1].parts[0].text+='\n'+t;else out.push({role,parts:[{text:t}]})}
 while(out.length&&out[0].role!=='user')out.shift();if(out.length&&out[out.length-1].role==='user')out[out.length-1].parts[0].text+='\n'+text;else out.push({role:'user',parts:[{text}]});return out}
// ---- Gemini connector: NATIVE Gemini Developer API only -> https://generativelanguage.googleapis.com/v1beta  +  header x-goog-api-key.
//      No Vertex AI, no "Authorization: Bearer", no /openai/ endpoint.
//      Busy (503) / limited (429) / retired (404) model -> it just tries the next model; the user sees the "could not find" message only when ALL fail.
//      The real reason goes to Render's Logs and to the "debug" command / /api/humanoid/status. ----
const SERVER_VERSION='v6 - Gemini multi-model + Google Search + Wikipedia fallback';
const GD='https://generativelanguage.googleapis.com/v1beta/models/';
// Google search is ON unless the value is clearly "off" (spaces, new lines, capital letters, "true", "yes", anything else = ON)
const SEARCH_ON=()=>!/^(off|false|0|no|disabled|none)$/i.test(String(process.env.GEMINI_SEARCH==null?'on':process.env.GEMINI_SEARCH).trim());
let GOK=null,GLAST='not tried yet',GCODE=0,GSTAT=0,GNOSEARCH=0,GTRY=[];const GDEAD={}; // GDEAD[model]=time until we skip a model Google says does not exist
// order: the one you set in Render (GEMINI_MODEL), then models that are served today. gemini-2.0-flash and gemini-1.5-flash are kept as last resorts (Google has retired them), newest models are discovered automatically.
const MODELS=()=>[...new Set([String(process.env.GEMINI_MODEL||'').trim(),'gemini-2.5-flash','gemini-3.5-flash','gemini-flash-latest','gemini-2.0-flash','gemini-1.5-flash'].filter(Boolean))];
const gtext=d=>((((d.candidates||[])[0]||{}).content||{}).parts||[]).map(p=>p.text||'').join('');
const BUSY=[0,429,500,502,503,504];
async function gone(model,body,ms){try{const resp=await fetch(GD+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':GKEY},body:JSON.stringify(body),signal:AbortSignal.timeout(Math.max(3000,ms||15000))});
  let d={};try{d=await resp.json()}catch(e){}
  GCODE=resp.status;GTRY.push(model+' -> '+resp.status);
  if(resp.ok){const cand=(d.candidates||[])[0]||{},out=gtext(d);if(out){GOK=model;GLAST='ok - Gemini API / '+model+(body.tools?' + Google Search':'');return{out,meta:cand.groundingMetadata||null}}
   GLAST=model+' gave an empty answer ('+(cand.finishReason||(d.promptFeedback||{}).blockReason||'no reason')+')';return{status:200}}
  GLAST='Gemini API / '+model+' -> HTTP '+resp.status+': '+String(((d||{}).error||{}).message||'').slice(0,200);console.log('[humanoid]',GLAST);
  if(resp.status===404)GDEAD[model]=Date.now()+6*3600*1000;
  return{status:resp.status,fatal:resp.status===401||resp.status===403}}catch(e){GCODE=0;GTRY.push(model+' -> network');GLAST='network problem: '+e.message;console.log('[humanoid]',GLAST);return{status:0}}}
async function gFlash(){try{const resp=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',{headers:{'x-goog-api-key':GKEY},signal:AbortSignal.timeout(10000)});const d=await resp.json();if(!resp.ok)return[];
  const ver=n=>+((n.match(/gemini-(\d+(?:\.\d+)?)/)||[])[1]||0);
  return(d.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>String(m.name).replace('models/','')).filter(n=>/flash/.test(n)&&!/(lite|image|tts|audio|live|embed|think|exp|robot|computer|vision|omni)/.test(n)).sort((a,b)=>ver(b)-ver(a)).slice(0,4)}catch(e){return[]}}
// try every model in turn (busy ones get a second chance after a short wait). Returns {out,meta} or null.
async function gen(body,dl){dl=dl||Date.now()+28000;GTRY=[];const left=()=>dl-Date.now();
 const list=MODELS().filter(x=>!(GDEAD[x]>Date.now()));if(GOK&&!(GDEAD[GOK]>Date.now())){const i=list.indexOf(GOK);if(i>=0)list.splice(i,1);list.unshift(GOK)}
 let again=[],disc=false;
 for(let pass=0;pass<2;pass++){const todo=pass===0?list:again;again=[];
  for(const m of todo){if(left()<2500)return null;const r=await gone(m,body,Math.min(15000,left()));if(r.out)return r;if(r.fatal)return null;if(BUSY.includes(r.status))again.push(m)}
  if(pass===0&&!disc){disc=true;for(const m of (await gFlash()).filter(x=>!list.includes(x)&&!(GDEAD[x]>Date.now()))){if(left()<2500)return null;const r=await gone(m,body,Math.min(15000,left()));if(r.out)return r;if(r.fatal)return null;if(BUSY.includes(r.status))again.push(m)}}
  if(!again.length)break;if(pass===0)await new Promise(r=>setTimeout(r,1200))} // everything busy: wait a moment, go round once more
 return null}
const gHint=()=>/HTTP 401|HTTP 403|API key|API_KEY|permission|credentials|ACCESS_TOKEN/i.test(GLAST)?'Google is rejecting the key that Render is using (GEMINI_API_KEY). Check that Render > Environment > GEMINI_API_KEY holds your current key exactly (no spaces, no quotes), then save so it redeploys.':/HTTP 503|HTTP 500|high demand|overloaded|UNAVAILABLE/i.test(GLAST)?'Google is busy right now (high demand). I already try several models and retry once - this is temporary, try again in a minute.':/HTTP 429|quota|RESOURCE_EXHAUSTED/i.test(GLAST)?'The key works but its free quota is used up for now. Wait a little, or enable billing for the key in Google AI Studio.':/HTTP 404|not found|not supported/i.test(GLAST)?'Google says these models are not available to this key. In Render add GEMINI_MODEL with a model your key can use (for example gemini-2.5-flash or gemini-3.5-flash).':/network/i.test(GLAST)?'Render could not reach Google. Try again in a minute.':'See lastMessage below.';
app.get('/api/humanoid/ping',(q,r)=>{const pic=f=>fs.existsSync(path.join(__dirname,'images',f))||fs.existsSync(path.join(__dirname,f));
 r.json({server:SERVER_VERSION,key:GKEY?(GENV?'set in Render':'set in server.js')+' ('+GKEY.slice(0,3)+'... '+GKEY.length+' characters)':'MISSING',search:SEARCH_ON()?'on':'off',models:MODELS(),pictures:{humanoid:pic('humanoid.jpg'),bot1:pic('bot1.jpg'),bot2:pic('bot2.jpg'),bot3:pic('bot3.jpg')},node:process.version})}); // quick check used by "debug" in the Humanoid chat - makes NO Google call
app.get('/api/humanoid/status',async(q,r)=>{const now=Date.now();if(now-GSTAT<30000)return r.json({wait:'Please wait 30 seconds, then refresh this page.'});GSTAT=now;let ok=false,srch=SEARCH_ON()?'not tested (the normal answer has to work first)':'switched off (GEMINI_SEARCH=off)';
 if(!GKEY)return r.json({working:false,keyFrom:'none',whatToDo:'No key found. In Render > Environment add GEMINI_API_KEY.'});
 try{ok=!!(await gen({contents:[{role:'user',parts:[{text:'Reply with the single word: OK'}]}],generationConfig:{maxOutputTokens:20,temperature:0}}))}catch(e){GLAST=String(e.message).slice(0,160)}
 const plain=GLAST,tried=GTRY.slice();
 if(ok&&SEARCH_ON()){try{const g=await gen({contents:[{role:'user',parts:[{text:'What is the latest news headline today? One short sentence.'}]}],tools:[{google_search:{}}],generationConfig:{maxOutputTokens:120,temperature:1}},Date.now()+15000);srch=g?(g.meta&&g.meta.webSearchQueries?'working (searched: '+g.meta.webSearchQueries.slice(0,2).join(' | ')+')':'working (answered without needing a search)'):'refused: '+GLAST}catch(e){srch='error: '+e.message}}
 r.json({working:ok,googleSearch:srch,keyFrom:GENV?'Render environment variable GEMINI_API_KEY':'server.js (not recommended)',keyLooks:GKEY?GKEY.slice(0,3)+'... ('+GKEY.length+' characters)':'NO KEY',model:GOK,tried,lastMessage:ok?plain:GLAST,whatToDo:ok?'Humanoid online is working.':gHint()})});
console.log('Humanoid online brain: key from',GENV?'Render environment':(GKEY?'server.js':'NOWHERE - add GEMINI_API_KEY in Render'),'| native Gemini API | search',SEARCH_ON()?'on':'off','| models',MODELS().join(', '));
app.post('/api/humanoid',async(q,r)=>{if(!GKEY)return r.status(503).json({error:'online brain is off'});const b=q.body||{},tr=b.mode==='translate',text=String(tr?b.ref:b.q||'').trim().slice(0,600),draft=tr?String(b.text||'').slice(0,6000):'';if(!text||(tr&&!draft))return r.status(400).json({error:'empty'});
 const now=Date.now(),ip=q.ip||'x',a=(HRL[ip]=(HRL[ip]||[]).filter(t=>now-t<36e5));if(a.length>=40)return r.status(429).json({error:'slow down'});
 const day=new Date().toISOString().slice(0,10);if(HDAY.d!==day)HDAY={d:day,n:0};if(HDAY.n>=GDAILY)return r.status(429).json({error:'daily limit'});a.push(now);HDAY.n++;
 const hint=String(b.lang||'').replace(/[^A-Za-z ]/g,'').slice(0,30);let sys=tr?TSYS:HSYS;if(hint)sys+=' (The language of the user\'s message looks like: '+hint+'.)';if(!tr&&b.u)sys+=' The user\'s name is '+String(b.u).slice(0,30).replace(/[^\w '-]/g,'')+'.';if(!tr&&b.a)sys+=' The user named you '+String(b.a).slice(0,30).replace(/[^\w '-]/g,'')+'.';
 const base={systemInstruction:{parts:[{text:sys}]},contents:tr?[{role:'user',parts:[{text:"User's message:\n"+text+"\n\nDraft answer:\n"+draft}]}]:hcontents(b.h,text),generationConfig:{maxOutputTokens:tr?2000:800,temperature:tr?.2:.7}};
 try{const dl=Date.now()+30000;let g=null,fatal=false;
  if(!tr&&SEARCH_ON()&&Date.now()>GNOSEARCH){ // Google Search for live / who-is / news questions (Gemini decides when it needs to search)
   g=await gen({...base,tools:[{google_search:{}}],generationConfig:{maxOutputTokens:1200,temperature:1}},Math.min(dl,Date.now()+14000));
   if(!g){fatal=GCODE===401||GCODE===403;if(GTRY.length&&GTRY.every(x=>/-> 400$/.test(x))&&/search|ground|tool/i.test(GLAST)){GNOSEARCH=Date.now()+15*60000;console.log('[humanoid] Google Search was refused - answering without it for 15 minutes')}}}
  if(!g&&!fatal)g=await gen(base,dl);
  if(!g)return r.status(502).json({error:'online brain failed',detail:GLAST.slice(0,220)});
  const mt=g.meta||{},src=[];(mt.groundingChunks||[]).forEach(c=>{const w=c.web||{},t=String(w.title||'source').slice(0,60);if(/^https:\/\//.test(String(w.uri||''))&&src.length<4&&!src.some(x=>x.t===t))src.push({t,u:w.uri})});
  r.json({a:hclean(g.out),src,sq:mt.searchEntryPoint?String(mt.searchEntryPoint.renderedContent||'').slice(0,30000):''})}catch(e){console.log('[humanoid] error:',e.message);r.status(502).json({error:'online brain failed',detail:String(e.message).slice(0,160)})}});
app.use(express.urlencoded({extended:false}));const sendF=f=>(q,r)=>r.sendFile(path.join(__dirname,f));app.get('/',sendF('index.html'));app.get('/index.html',sendF('index.html'));app.get('/whot.js',sendF('whot.js'));app.use('/voices',express.static(path.join(__dirname,'voices')));app.get('/images/:f',(q,r)=>{const f=String(q.params.f||'');if(!/^[a-z0-9-]+\.jpg$/.test(f))return r.status(404).end();const a=path.join(__dirname,'images',f),b=path.join(__dirname,f);r.sendFile(fs.existsSync(a)?a:b,e=>{if(e&&!r.headersSent)r.status(404).end()})}); // pictures work from the images/ folder OR from the main folder (if your phone cannot upload folders) // ONLY these are public - server.js, data.json and all other files are never served
// ---- Payments: the APP auto-approves (no admin) ----
const PLANS={monthly:{amt:2000,days:30},yearly:{amt:35000,days:365},media:{amt:500,days:0}};DB.pay=DB.pay||[];DB.chats=DB.chats||{};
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
function view(r,p){const g=r.g,n=r.n,oth=[];for(let i=1;i<n;i++){const q=(p+i)%n,k=r.p[q];oth.push({name:nm(k),id:isBot(k)?'BOT':U(k).id,avatar:isBot(k)?'images/bot'+Math.min(3,Math.max(1,+nm(k).slice(4)||1))+'.jpg':U(k).avatar,n:g.hands[q].length,turn:g.turn===q&&g.winner===null,bot:isBot(k),verified:!isBot(k)&&(U(k).voiceUntil||0)>Date.now()})}
 const l=g.last;return{opp:{name:oth[0].name,id:oth[0].id,avatar:oth[0].avatar,verified:oth[0].verified},opps:oth,view:{hand:g.hands[p],oc:g.hands[(p+1)%n].length,top:W.top(g),shape:g.shape,pending:g.pending,mine:g.turn===p,n:g.draw.length,win:g.winner===null?null:g.winner===p,wname:g.winner===null?'':nm(r.p[g.winner]),msg:g.msg,who:nm(r.p[g.turn]),ranks:g.winner!==null?W.rank(g).map(x=>({name:nm(r.p[x.p]),n:x.n,c:x.c,nums:x.nums,me:x.p===p})):null,last:l?{by:(l.p-p+n)%n,t:l.t}:null}}}
const push=r=>r.p.forEach((k,p)=>to(k,'state',view(r,p)));
const rec=(a,b)=>[[a,b],[b,a]].forEach(([x,y])=>{const u=U(x);u.recent=[y,...(u.recent||[]).filter(z=>z!==y)].slice(0,20)});
function finish(r){const g=r.g;r.p.forEach((k,p)=>{if(isBot(k))return;const u=U(k),w=g.winner===p;u.games++;if(w){u.wins++;u.streak++;u.best=Math.max(u.best,u.streak)}else u.streak=0;u.hist.unshift({vs:nm(r.p[(p+1)%r.n]),won:w,t:Date.now()});u.hist=u.hist.slice(0,30)});save()}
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
function leave(k){qremove(k);const r=rooms[ur[k]];if(!r)return;const i=r.p.indexOf(k);delete ur[k];
 if(r.g&&r.g.winner===null){
  if(r.n===2&&!r.p.some(isBot)){r.g.winner=1-i;finish(r);r.p.forEach(x=>{delete ur[x];if(x!==k)to(x,'left',1)});delete rooms[r.code];return} // 2 real players: leaving = forfeit
  const u=U(k);u.games++;u.streak=0;u.hist.unshift({vs:'left the game',won:false,t:Date.now()});save();r.p[i]='#bot'+(r.p.filter(isBot).length+1); // 3-4 players: smart AI takes the seat
  if(!r.p.some(x=>!isBot(x))){clearTimeout(r.bt);delete rooms[r.code];return}push(r);runBots(r);return}
 if(!r.g&&r.p.length>1){r.p=r.p.filter(x=>x!==k);r.p.forEach(x=>to(x,'roomstat',{code:r.code,have:r.p.length,n:r.n}));return} // someone left a waiting private room: the others keep waiting
 r.p.forEach(x=>{if(x!==k&&!isBot(x)){delete ur[x];to(x,'left',1)}});clearTimeout(r.bt);delete rooms[r.code]}
const code=()=>Math.random().toString(36).slice(2,6).toUpperCase();
const mkRoom=(k,n)=>{leave(k);const c=code();rooms[c]={p:[k],n:[2,3,4].includes(+n)?+n:2,code:c,rm:{}};ur[k]=c;return c};
io.on('connection',s=>{const k=s.k,me=()=>U(k),R=()=>rooms[ur[k]];online[k]=s.id;s.emit('me',{...pub(me()),vUntil:me().voiceUntil||0,media:!!me().media});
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
   const text=String(d.text||'').slice(0,300),emoji=String(d.emoji||'').slice(0,8);if(!text&&!emoji)return cb({error:'empty'});
   const tg=r.p.filter(x=>x!==k&&!isBot(x)&&U(x));
   tg.forEach(x=>{if(text){const ck=[k,x].sort().join('|');(DB.chats[ck]=DB.chats[ck]||[]).push({f:k,t:text,st:0,ts:Date.now()});DB.chats[ck]=DB.chats[ck].slice(-100)}to(x,'chat',{from:me().name,text,img:'',vid:'',st:0,emoji})});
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
 on('gOpen',(d,cb)=>{const g=GR()[d.id];if(!gOk(g))return cb({error:'No such group'});cb({id:g.id,name:g.name,owner:U(g.owner)?U(g.owner).name:'',members:g.members.filter(x=>U(x)).map(x=>pub(U(x))),msgs:g.msgs.map(m=>({me:m.f===k,from:U(m.f)?U(m.f).name:'?',t:m.t,ts:m.ts}))})});
 on('gMsg',(d,cb)=>{const g=GR()[d.id];if(!gOk(g))return cb({error:'No such group'});const t=String(d.text||'').trim().slice(0,300);if(!t)return cb({error:'empty'});const m={f:k,t,ts:Date.now()};g.msgs.push(m);g.msgs=g.msgs.slice(-200);save();g.members.forEach(x=>{if(x!==k)to(x,'gmsg',{id:g.id,name:g.name,from:me().name,t,ts:m.ts})});cb({ok:1})});
 on('gAdd',(d,cb)=>{const g=GR()[d.id];if(!gOk(g))return cb({error:'No such group'});let n=0;(Array.isArray(d.names)?d.names:[]).forEach(nm=>{const t=key(nm);if(U(t)&&me().friends.includes(t)&&!g.members.includes(t)&&g.members.length<30){g.members.push(t);n++;to(t,'toast','👥 '+me().name+' added you to the group "'+g.name+'"')}});save();g.members.forEach(x=>to(x,'gUpdate',{id:g.id}));cb({ok:1,added:n})});
 on('gLeave',(d,cb)=>{const g=GR()[d.id];if(!gOk(g))return cb({error:'No such group'});g.members=g.members.filter(x=>x!==k);if(!g.members.length)delete GR()[g.id];else{if(g.owner===k)g.owner=g.members[0];g.members.forEach(x=>to(x,'gUpdate',{id:g.id}))}save();cb({ok:1})});
 on('avatar',(d,cb)=>{me().avatar=String(d.a||'😎').slice(0,60000);save();cb({ok:1})});
 on('history',(d,cb)=>{const ck=[k,key(d.name)].sort().join('|');cb((DB.chats[ck]||[]).map(m=>({me:m.f===k,t:m.t,st:m.st,ts:m.ts})))});
 on('convos',(d,cb)=>{const set={};me().friends.forEach(f=>set[f]=1);(me().recent||[]).forEach(f=>set[f]=1);Object.keys(DB.chats).forEach(ck=>{const [a,b]=ck.split('|');if(a===k)set[b]=1;if(b===k)set[a]=1});
  cb(Object.keys(set).filter(x=>U(x)&&x!==k).map(x=>{const L=(DB.chats[[k,x].sort().join('|')]||[]).slice(-1)[0];return{...pub(U(x)),friend:me().friends.includes(x),rec:(me().recent||[]).includes(x),last:L?L.t.slice(0,40):'',ts:L?L.ts:0}}).sort((a,b)=>b.ts-a.ts))});
 const own=()=>me().stories=me().stories||[];
 on('stories',(d,cb)=>{const mk=kk=>({name:U(kk).name,avatar:U(kk).avatar,list:(U(kk).stories||[]).map(x=>({id:x.id,img:x.img,cap:x.cap,liked:x.likes.includes(k),n:x.likes.length}))});cb([mk(k),...me().friends.filter(f=>U(f)&&(U(f).stories||[]).length).map(mk)])});
 on('storyAdd',(d,cb)=>{if(own().length>=5)return cb({error:'Maximum 5 stories. Delete one first.'});const i=String(d.img||'');if(!/^data:image\//.test(i)||i.length>4e5)return cb({error:'Picture too big'});own().push({id:Date.now()+'',img:i,cap:String(d.cap||'').slice(0,100),likes:[],t:Date.now()});save();cb({ok:1})});
 on('storyDel',(d,cb)=>{me().stories=own().filter(x=>x.id!==d.id);save();cb({ok:1})});
 on('storyLike',(d,cb)=>{const o=key(d.owner),u=U(o);if(!u||!u.friends.includes(k))return cb({error:'Friends only'});const x=(u.stories||[]).find(y=>y.id===d.id);if(!x)return cb({error:'Story is gone'});const i=x.likes.indexOf(k);if(i<0){x.likes.push(k);to(o,'toast','❤️ '+me().name+' liked your story')}else x.likes.splice(i,1);save();cb({liked:i<0})});
 on('unlock',(d,cb)=>{const pl=PLANS[d.plan];if(!pl)return cb({error:'Bad plan'});
  if(!d.hasImg)return cb({error:'Upload your receipt screenshot first'});
  const amt=parseFloat(String(d.amount||'').replace(/[^0-9.]/g,'')),nm=String(d.name||'').trim().toLowerCase();
  if(amt!==pl.amt||nm!==me().name.toLowerCase())return cb({error:'Receipt Not Approved - Amount or Name Does Not Match. Please Upload Correct Receipt'});
  if(d.plan==='media')me().media=1;else me().voiceUntil=Math.max(Date.now(),me().voiceUntil||0)+pl.days*864e5;
  DB.pay.push({k,plan:d.plan,amt,name:String(d.name).slice(0,60),t:Date.now(),status:'auto-approved'});DB.pay=DB.pay.slice(-500);save();
  cb({ok:1,media:!!me().media,vUntil:me().voiceUntil||0})});
 on('syncVoice',(d,cb)=>{const u=+d.until||0,n=Date.now();if(u>n)me().voiceUntil=Math.max(me().voiceUntil||0,Math.min(u,n+366*864e5));save();s.emit('me',{...pub(me()),vUntil:me().voiceUntil||0,media:!!me().media});if(typeof cb==='function')cb({ok:1,verified:(me().voiceUntil||0)>n})});
 on('leave',(d,cb)=>{leave(k);cb({ok:1})});
 s.on('disconnect',()=>{if(online[k]!==s.id)return;delete online[k];qremove(k);const r=R();if(r)r.p.forEach(x=>x!==k&&to(x,'oppStatus',false))});
});
loadRemote().then(()=>srv.listen(process.env.PORT||3000,()=>console.log('SEE WHOT PRO running')));
