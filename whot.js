(function(root){
const SH=['circle','triangle','cross','square','star'],NUM=[1,2,3,4,5,7,8,10,11,12,13,14],SP=[1,2,5,8,14,20],W={SH};
function deck(){const d=[];let i=0;SH.forEach(s=>NUM.forEach(n=>d.push({id:i++,s,n})));for(let k=0;k<5;k++)d.push({id:i++,s:'whot',n:20});return d}
function shuf(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
W.top=g=>g.discard[g.discard.length-1];
W.newGame=(n=2)=>{const base=deck();let pool=[];const mk=n===4?50:40,need=n*10+mk+1;while(pool.length<need)pool=pool.concat(base.map(c=>({s:c.s,n:c.n})));pool=shuf(pool.slice(0,need)).map((c,i)=>({id:i,s:c.s,n:c.n}));const t=pool.splice(pool.findIndex(c=>!SP.includes(c.n)),1)[0],h=[];for(let i=0;i<n;i++)h.push(pool.splice(0,10));return{n,hands:h,draw:pool,discard:[t],shape:t.s,turn:0,pending:0,winner:null,msg:''}}; // 10 cards each, 40 in the market
W.can=(g,c)=>{const t=W.top(g);if(g.pending)return c.n===t.n&&(c.n===2||c.n===5);return c.n===20||c.s===g.shape||c.n===t.n};
function take(g,p,k){for(let i=0;i<k;i++){if(g.draw.length)g.hands[p].push(g.draw.pop())}}
W.total=h=>h.reduce((a,c)=>a+c.n,0); // 1..14 count as their number, WHOT (20) counts as 20
W.rank=g=>g.hands.map((h,p)=>({p,n:W.total(h),c:h.length,nums:h.map(c=>c.n).sort((a,b)=>b-a)})).sort((a,b)=>(a.p===g.winner?-1:b.p===g.winner?1:a.n-b.n)||a.p-b.p); // 1st = winner, then lowest total ... highest total = last
function chk(g){if(g.winner!==null||g.draw.length)return;const r=g.hands.map((h,p)=>({p,n:W.total(h)})).sort((a,b)=>a.n-b.n||a.p-b.p);g.winner=r[0].p;g.byCount=true;g.msg='Market finished'}
W.play=(g,p,id,shape)=>{if(g.winner!==null||g.turn!==p)return false;const h=g.hands[p],i=h.findIndex(c=>c.id===id);if(i<0)return false;const c=h[i];if(!W.can(g,c)||(c.n===20&&!SH.includes(shape)))return false;
h.splice(i,1);g.discard.push(c);g.shape=c.n===20?shape:c.s;g.msg='';const nx=(p+1)%g.n;
if(!h.length){g.winner=p;return true}
if(c.n===2){g.pending+=2;g.turn=nx}else if(c.n===5){g.pending+=3;g.turn=nx}else if(c.n===1)g.msg='Hold On!';else if(c.n===8){g.msg='Suspension!';g.turn=(p+2)%g.n}
else if(c.n===14){g.hands.forEach((_,q)=>q!==p&&take(g,q,1));g.msg='General Market!'}else g.turn=nx;chk(g);return true};
W.drawCard=(g,p)=>{if(g.winner!==null||g.turn!==p)return false;take(g,p,g.pending||1);g.pending=0;g.turn=(p+1)%g.n;g.msg='';chk(g);return true};
// AI levels: easy (random) < medium < hard < extreme (threat-aware, saves WHOT, counts played cards)
W.ai=(g,lv)=>{const p=g.turn,h=g.hands[p],ok=h.filter(c=>W.can(g,c));if(!ok.length)return{draw:1};
const th=Math.min(...g.hands.map((x,i)=>i===p?99:x.length)),ex=lv==='extreme',cnt=s=>h.filter(x=>x.s===s).length;let c;
if(lv==='easy')c=ok[Math.floor(Math.random()*ok.length)];
else{const sc=x=>{let v=1;
 if(x.n===20)v=ex?(h.length<=2||ok.length===1?60:-50):-5;
 else if(x.n===2||x.n===5)v=lv==='medium'?6:(th<=2||g.pending?9:3);
 else if(x.n===14)v=lv==='medium'?5:(th<=3?8:2);
 else if(x.n===1||x.n===8)v=lv==='medium'?4:(h.some(y=>y!==x&&(y.s===x.s||y.n===x.n))||h.length<=2?7:-3);
 else v=4+(ex?cnt(x.s)*.5:0);
 return v+(lv==='medium'?Math.random():0)};
 ok.sort((a,b)=>sc(b)-sc(a));c=ok[0]}
const rest=h.filter(x=>x!==c&&x.s!=='whot');
const best=SH.slice().sort((a,b)=>{const f=s=>rest.filter(x=>x.s===s).length*2+(ex?g.discard.filter(x=>x.s===s).length*.3:0);return f(b)-f(a)})[0];
return{id:c.id,shape:best}};
if(typeof module!=='undefined')module.exports=W;else root.W=W;
})(this);
