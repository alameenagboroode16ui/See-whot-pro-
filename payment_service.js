/* ===================================================================================================
   payment_service.js  -  ALL See Whot Pro prices (in naira) live in THIS ONE FILE.
   The phone type (Android / iPhone) is detected automatically - nobody is asked to choose.
   iPhone users only ever see iPhone prices, Android users only ever see Android prices.
   Used by the page (index.html) AND by the server (server.js), so they can never disagree.
   Paystack is used for EVERYTHING for now (no transfer + receipt).
   // TODO Phase 2: Replace Paystack with RevenueCat + Apple IAP + Google Play Billing
   =================================================================================================== */
(function(root,make){if(typeof module==='object'&&module.exports)module.exports=make();else root.PAY=make()})(typeof self!=='undefined'?self:this,function(){
 const T={
  android:{
   hum:{weekly:800,monthly:4500,bi:8100,yearly:48100},           // Humanoid plans (Android): Weekly, Monthly, Yearly
   voice:{monthly:2000,yearly:21000},                    // Premium voices (Android)
   media:1000,                                           // one-time: pictures, videos (friends + Humanoid) + unlimited stories
   sound:{amt:100,days:30,per:'month'},                  // Sound Box: N100 every month
   pro:{monthly:10500,yearly:125000},                    // PRO  (product ids pro_monthly / pro_yearly)
   ultra:{monthly:19500,yearly:230000},                  // ULTRA (product ids ultra_monthly / ultra_yearly)
   edit:300},                                            // 1 extra AI photo edit - ANDROID ONLY
  ios:{
   hum:{weekly:1500,monthly:4900,bi:8500,yearly:49900},          // Humanoid plans (iPhone): Weekly, Monthly, Yearly
   voice:{monthly:2500,yearly:24900},                    // Premium voices (iPhone)
   media:1500,                                           // one-time: pictures, videos (friends + Humanoid) + unlimited stories
   sound:{amt:1500,days:365,per:'year'},                 // Sound Box: N1,500 for 1 year
   pro:{monthly:10900,yearly:129900},
   ultra:{monthly:19900,yearly:234900},
   edit:0}};                                             // iPhone: no extra-edit purchase (wait for Monday)
 const DAYS={weekly:7,monthly:30,bi:60,yearly:365},NAMES={weekly:'Weekly',monthly:'Monthly',bi:'2 Months',yearly:'Yearly'};
 const HUMID={humw:'weekly',humm:'monthly',hum2:'bi',humy:'yearly'}; // payment ids for the Humanoid plans
const TIERID={prom:['pro','monthly'],proy:['pro','yearly'],ultm:['ultra','monthly'],ulty:['ultra','yearly']}; // payment ids for PRO and ULTRA
const PRODUCT={prom:'pro_monthly',proy:'pro_yearly',ultm:'ultra_monthly',ulty:'ultra_yearly'}; // store product ids (same subscription group on Apple and Google)
const LIMITS={normal:{chats:20,edits:4},pro:{chats:40,edits:8},ultra:{chats:80,edits:15}}; // chats per day, photo edits per week
 function detect(){try{const n=typeof navigator!=='undefined'?navigator:{},ua=String(n.userAgent||'');if(/iPhone|iPad|iPod/i.test(ua)||(n.platform==='MacIntel'&&n.maxTouchPoints>1))return'ios'}catch(e){}return'android'}
 function platform(){const p=detect();try{if(typeof localStorage!=='undefined')localStorage.user_platform=p}catch(e){}return p} // saved as user_platform
 const table=p=>T[p==='ios'?'ios':'android'];
 function price(id,p){const t=table(p);if(TIERID[id])return t[TIERID[id][0]][TIERID[id][1]];if(HUMID[id])return t.hum[HUMID[id]];if(id==='media')return t.media;if(id==='monthly'||id==='yearly')return t.voice[id];if(id==='sound')return t.sound.amt;if(id==='edit1')return t.edit;return 0}
 function days(id,p){if(TIERID[id])return TIERID[id][1]==='yearly'?365:30;if(HUMID[id])return DAYS[HUMID[id]];if(id==='monthly')return 31;if(id==='yearly')return 365;if(id==='sound')return table(p).sound.days;return 0}
 const fmt=n=>'₦'+Number(n).toLocaleString('en-US');
 return{T,DAYS,NAMES,HUMID,TIERID,PRODUCT,LIMITS,detect,platform,price,days,fmt,table}});
