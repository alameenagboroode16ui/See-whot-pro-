const express=require('express'),http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {Server}=require('socket.io'),W=require('./whot.js');
const app=express(),srv=http.createServer(app),io=new Server(srv,{maxHttpBufferSize:12e6}),F=path.join(__dirname,'data.json');
let DB={users:{},tokens:{},next:10000};try{DB=JSON.parse(fs.readFileSync(F))}catch(e){}
const save=()=>fs.writeFile(F,JSON.stringify(DB),()=>{});
const key=n=>String(n||'').trim().toLowerCase(),U=k=>DB.users[k];
const hash=(p,s)=>crypto.scryptSync(String(p),s,32).toString('hex');
const online={},rooms={},ur={},QS={2:[],3:[],4:[]},QT={2:null,3:null,4:null};
const pub=u=>({name:u.name,id:u.id,avatar:u.avatar,games:u.games,wins:u.wins,streak:u.streak,best:u.best,level:1+Math.floor(u.wins/5),online:!!online[key(u.name)]});
const to=(k,e,d)=>online[k]&&io.to(online[k]).emit(e,d);
const tok=k=>{const t=crypto.randomBytes(24).toString('hex');DB.tokens[t]=k;save();return t};
app.use(express.json({limit:'3mb'}));app.use(express.urlencoded({extended:false}));app.use(express.static(__dirname));app.get('/',(req,res)=>{res.sendFile(path.join(__dirname,'index.html'));});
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
function view(r,p){const g=r.g,n=r.n,oth=[];for(let i=1;i<n;i++){const q=(p+i)%n,k=r.p[q];oth.push({name:nm(k),id:isBot(k)?'BOT':U(k).id,avatar:isBot(k)?'🤖':U(k).avatar,n:g.hands[q].length,turn:g.turn===q&&g.winner===null,bot:isBot(k)})}
 const l=g.last;return{opp:{name:oth[0].name,id:oth[0].id,avatar:oth[0].avatar},opps:oth,view:{hand:g.hands[p],oc:g.hands[(p+1)%n].length,top:W.top(g),shape:g.shape,pending:g.pending,mine:g.turn===p,n:g.draw.length,win:g.winner===null?null:g.winner===p,wname:g.winner===null?'':nm(r.p[g.winner]),msg:g.msg,who:nm(r.p[g.turn]),ranks:g.winner!==null?W.rank(g).map(x=>({name:nm(r.p[x.p]),n:x.n,me:x.p===p})):null,last:l?{by:(l.p-p+n)%n,t:l.t}:null}}}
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
 r.p.forEach(x=>{if(x!==k&&!isBot(x)){delete ur[x];to(x,'left',1)}});clearTimeout(r.bt);delete rooms[r.code]}
const code=()=>Math.random().toString(36).slice(2,6).toUpperCase();
const mkRoom=k=>{leave(k);const c=code();rooms[c]={p:[k],n:2,code:c,rm:{}};ur[k]=c;return c};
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
 on('create',(d,cb)=>cb({code:mkRoom(k)}));
 on('invite',(d,cb)=>{const t=key(d.name);if(!online[t])return cb({error:'Friend is offline'});const c=mkRoom(k);to(t,'invited',{from:me().name,code:c});cb({code:c})});
 on('join',(d,cb)=>{const r=rooms[String(d.code||'').toUpperCase()];if(!r||r.p.length!==1||r.p[0]===k)return cb({error:'Room not found or full'});leave(k);r.p.push(k);r.g=W.newGame();ur[k]=r.code;rec(r.p[0],k);push(r);cb({ok:1})});
 on('play',(d,cb)=>{const r=R();if(!r||!r.g)return cb({error:'No game'});const p=r.p.indexOf(k),g=r.g,c=g.hands[p].find(x=>x.id===d.id);if(!c||!W.play(g,p,d.id,d.shape))return cb({error:'Invalid move'});
  g.last={p,t:'play',c};if(g.winner!==null)finish(r);push(r);turnNote(r);runBots(r);cb({ok:1})});
 on('draw',(d,cb)=>{const r=R();if(!r||!r.g)return cb({error:'No game'});const p=r.p.indexOf(k);if(!W.drawCard(r.g,p))return cb({error:'Not your turn'});r.g.last={p,t:'draw'};if(r.g.winner!==null)finish(r);push(r);turnNote(r);runBots(r);cb({ok:1})});
 on('rematch',(d,cb)=>{const r=R();if(!r||!r.g||r.g.winner===null)return cb({});r.rm[k]=1;const hum=r.p.filter(x=>!isBot(x));if(hum.every(x=>r.rm[x])){r.rm={};r.g=W.newGame(r.n);push(r);runBots(r)}else hum.forEach(x=>x!==k&&to(x,'toast','🔁 Rematch requested'));cb({ok:1})});
 on('chat',(d,cb)=>{const r=R(),t=d.to?key(d.to):r&&r.p.find(x=>x!==k&&!isBot(x));if(!t||!U(t))return cb({error:'No such player'});
  const img=String(d.img||''),vid=String(d.vid||'');if(img.length>4e5||vid.length>9e6)return cb({error:'File too big'});
  if((img||vid)&&!me().media)return cb({error:'locked'}); // photo/video stays locked until the 500 unlock passes
  const text=String(d.text||'').slice(0,300),st=d.st?1:0;
  if(text||img||vid){const ck=[k,t].sort().join('|');(DB.chats[ck]=DB.chats[ck]||[]).push({f:k,t:text||(img?'📷 Photo':'🎥 Video'),st,ts:Date.now()});DB.chats[ck]=DB.chats[ck].slice(-100);save()}
  to(t,'chat',{from:me().name,text,img,vid,st,emoji:String(d.emoji||'').slice(0,8)});cb({ok:1})});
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
 on('leave',(d,cb)=>{leave(k);cb({ok:1})});
 s.on('disconnect',()=>{if(online[k]!==s.id)return;delete online[k];qremove(k);const r=R();if(r)r.p.forEach(x=>x!==k&&to(x,'oppStatus',false))});
});
srv.listen(process.env.PORT||3000,()=>console.log('SEE WHOT PRO running'));
