/* Pure local interaction reducer. No DOM, network, model-provided deltas, or clocks. */
(function(g){'use strict';
  var Items=typeof module==='object'?require('./items.js'):g.CompanionItems;
  var adapters={}, QUOTAS={acquisitionReward:[3,0],equipReward:[3,300000],snack:[6,600000],mealReward:[6,0],petReward:[12,60000],petPlayAffection:[12,60000],manualPlayReward:[12,60000],propReward:[8,120000],talkReward:[6,120000],napReward:[6,600000],restReward:[3,600000],photoReward:[3,60000],sceneReward:[3,60000],actionReward:[3,300000],companionReward:[2,0],personalityReward:[2,0],ambientMood:[8,120000],interruptionPenalty:[2,600000]};
  var COUNTS='meals pets plays talks snacks photos looks scenes actions newItems naps rests'.split(' ');
  var TYPES='item-acquired snack-pack-added generation-added generation-used costume-equipped snack-given meal-fed pet-stroked toy-play-started toy-play-completed prop-use-completed conversation-completed nap-completed rest-started rest-completed photo-created scene-used scene-layout-applied pack-action-completed companion-used personality-used action-interrupted overstimulated'.split(' ');
  var copy=function(o){return JSON.parse(JSON.stringify(o));};
  function number(v,d,min,max){return Number.isFinite(v)?Math.max(min==null?0:min,Math.min(max==null?1e15:max,v)):d;}
  function integer(v,d,max){return Math.floor(number(v,d,0,max));}
  function round(v){return Math.round(v*1e4)/1e4;}
  function dayKey(now){var d=new Date(now);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
  function qualified(app,d){return app+':'+d.kind+':'+d.id;}
  function catalog(app){var S=g.CompanionStore;return (S?S.CATALOG.companions.concat(S.CATALOG.personalities,S.CATALOG.packs).filter(function(d){return d.app===app;}):[]).concat(Items.permanentItemsFor(app));}
  function definition(app,id){return catalog(app).find(function(d){return d.id===id;})||null;}
  function owns(app,s,id,preview){var free=app==='pet'?['cat','calm','playful','ball']:['mong','calm','cheerful','tea'];if(free.includes(id))return true;var d=definition(app,id);if(!d)return false;if(d.free)return true;if(preview&&s.demoUnlock)return true;return (s[d.kind==='companion'?'companions':d.kind==='personality'?'personalities':'packs']||[]).includes(id);}
  function collection(app,s){return 6+catalog(app).filter(function(d){return !d.free&&owns(app,s,d.id);}).length;}
  function defaultScene(app){var d=Items.sceneryFor(app)[0];return {version:1,background:'current',poseId:app==='pet'?'sit':'idle',expression:app==='pet'?'happy':'smile',subject:{x:.5,y:.875,zoom:1,facing:1},objects:[{instanceId:'scene-'+d.id,itemId:d.id,x:d.x,y:d.y,scale:1,layer:d.layer,order:0,supportId:null}],normalIds:[],nextOrder:1};}
  function defaults(app,now){var used={},counts={},byType={};Object.keys(QUOTAS).forEach(function(k){used[k]=0;});COUNTS.forEach(function(k){counts[k]=0;});Items.snacksFor(app).forEach(function(d){byType[d.id]=0;});return {version:1,pet:app==='pet'?{hunger:80,energy:80,affection:70,health:80,lastFedAt:0}:null,relationship:app==='character'?{affinity:25,calm:50,interest:50,activeSinceCareSec:0,affinityDecayToday:0,restUntil:0,overwhelmedUntil:0,pleasedUntil:0,curiousUntil:0,interruptionTimes:[],lastThoughtFacts:[],lastThoughtAt:0}:null,score:{points:0,counts:counts,seenOwned:[],firstUse:[app+':scenery:'+Items.sceneryFor(app)[0].id],recent:[],processedIds:[]},limits:{dayKey:dayKey(now),resetAt:now,lastWallAt:now,used:used,lastAt:{},snackByType:byType,lastSnackId:null,styleIds:[],photoKeys:[],affinityGainToday:0,talkHashes:[]},activeSec:0,presentation:{costumeId:null,companionId:app==='pet'?'cat':'mong',lang:'en',thoughtsEnabled:true},scene:defaultScene(app)};}
  function strings(a,max,valid){return Array.isArray(a)?Array.from(new Set(a.filter(function(v){return typeof v==='string'&&v.length<=180&&!['__proto__','constructor','prototype'].includes(v)&&(!valid||valid(v));}))).slice(-max):[];}
  function sanitize(app,s,now){
    Object.keys(s).forEach(function(k){if(!['schemaVersion','revision','companions','personalities','packs','generations','demoUnlock','snacks','experience'].includes(k))delete s[k];});
    var d=defaults(app,now), raw=s.experience||{}, q=raw.score||{}, l=raw.limits||{}, r=raw.relationship||{}, p=raw.pet||{};
    s.schemaVersion=2;s.revision=integer(s.revision,0);s.generations=integer(s.generations,0);s.demoUnlock=!!s.demoUnlock;
    ['companions','personalities','packs'].forEach(function(k){s[k]=strings(s[k],100,function(id){var def=definition(app,id);return !!def&&(k==='companions'?def.kind==='companion':k==='personalities'?def.kind==='personality':!['companion','personality'].includes(def.kind));});});
    var inv={};Items.snacksFor(app).forEach(function(x){inv[x.id]=integer((s.snacks||{})[x.id],0,999);});s.snacks=inv;
    if(app==='pet'){['hunger','energy','affection','health'].forEach(function(k){d.pet[k]=round(number(p[k],d.pet[k],0,100));});d.pet.lastFedAt=number(p.lastFedAt,0);}
    else{Object.keys(d.relationship).forEach(function(k){if(Array.isArray(d.relationship[k]))return;d.relationship[k]=round(number(r[k],d.relationship[k],0,['affinity','calm','interest'].includes(k)?100:k==='affinityDecayToday'?2:1e15));});['restUntil','overwhelmedUntil','pleasedUntil','curiousUntil'].forEach(function(k){if(d.relationship[k]<=now)d.relationship[k]=0;});d.relationship.lastThoughtFacts=strings(r.lastThoughtFacts,8);}
    var validQ=function(id){return catalog(app).some(function(x){return qualified(app,x)===id;});};
    d.activeSec=number(raw.activeSec,0);d.score.points=integer(q.points,0);COUNTS.forEach(function(k){d.score.counts[k]=integer((q.counts||{})[k],0);});
    d.score.seenOwned=strings(q.seenOwned,100,validQ);d.score.firstUse=strings(q.firstUse||d.score.firstUse,100,validQ);d.score.processedIds=strings(q.processedIds,128);
    d.score.recent=(Array.isArray(q.recent)?q.recent:[]).slice(0,20).filter(function(e){return e&&TYPES.includes(e.type)&&typeof e.id==='string'&&Number.isFinite(e.at);}).map(function(e){return {id:e.id.slice(0,180),type:e.type,itemId:definition(app,e.itemId)||Items.byId(e.itemId,app)?e.itemId:null,source:['user','autonomous','demo'].includes(e.source)?e.source:'user',at:number(e.at,now),activeAt:number(e.activeAt,0),deltas:cleanDeltas(e.deltas),fact:cleanFact(app,e.fact)};});
    d.limits.lastWallAt=Math.max(now,number(l.lastWallAt,now));d.limits.resetAt=number(l.resetAt,now);d.limits.dayKey=/^\d{4}-\d\d-\d\d$/.test(l.dayKey)?l.dayKey:d.limits.dayKey;
    Object.keys(QUOTAS).forEach(function(k){d.limits.used[k]=integer((l.used||{})[k],0,QUOTAS[k][0]);if(Number.isFinite((l.lastAt||{})[k])&&l.lastAt[k]>=0)d.limits.lastAt[k]=l.lastAt[k];});
    Items.snacksFor(app).forEach(function(x){d.limits.snackByType[x.id]=integer((l.snackByType||{})[x.id],0,2);});d.limits.lastSnackId=Items.snacksFor(app).some(function(x){return x.id===l.lastSnackId;})?l.lastSnackId:null;
    d.limits.styleIds=strings(l.styleIds,100,validQ);d.limits.photoKeys=strings(l.photoKeys,3);d.limits.affinityGainToday=number(l.affinityGainToday,0,0,15);
    d.limits.talkHashes=(Array.isArray(l.talkHashes)?l.talkHashes:[]).filter(function(h){return h&&/^[a-f0-9]{64}$/.test(h.hash)&&Number.isFinite(h.at)&&h.at>=0&&d.limits.lastWallAt-h.at<86400000;}).slice(-32).map(function(h){return {hash:h.hash,at:h.at};});
    var pr=raw.presentation||{};d.presentation.lang=pr.lang==='ja'?'ja':'en';d.presentation.thoughtsEnabled=pr.thoughtsEnabled!==false;
    if((pr.companionId===(app==='pet'?'cat':'mong')||definition(app,pr.companionId)&&definition(app,pr.companionId).kind==='companion')&&owns(app,s,pr.companionId))d.presentation.companionId=pr.companionId;
    var cd=Items.byId(pr.costumeId,app);if(cd&&cd.kind==='costume'&&owns(app,s,cd.id))d.presentation.costumeId=cd.id;
    s.experience=d;d.scene=g.PhotoScene?g.PhotoScene.validate(app,raw.scene||d.scene,function(id){return owns(app,s,id);}):defaultScene(app);
    return s;
  }
  function cleanDeltas(o){var r={points:0};'points health hunger energy affection affinity calm interest'.split(' ').forEach(function(k){if(o&&Number.isFinite(o[k]))r[k]=round(o[k]);});return r;}
  function cleanFact(app,f){if(!f||!['snack','costume','prop','photo','scenery','talk','rest','space','companion','personality'].includes(f.kind))return null;var r={kind:f.kind};if(f.itemId&&(definition(app,f.itemId)||Items.byId(f.itemId,app)))r.itemId=f.itemId;['turnCount','subjectX','x','y','count'].forEach(function(k){if(Number.isFinite(f[k]))r[k]=number(f[k],0);});if(typeof f.poseId==='string'&&/^[a-z-]{1,24}$/.test(f.poseId))r.poseId=f.poseId;return r;}
  function advanceClock(exp,wall){var l=exp.limits,now=Math.max(number(wall,0),l.lastWallAt);if(dayKey(now)!==l.dayKey&&now-l.resetAt>=72000000){l.dayKey=dayKey(now);l.resetAt=now;Object.keys(l.used).forEach(function(k){l.used[k]=0;});Object.keys(l.snackByType).forEach(function(k){l.snackByType[k]=0;});l.styleIds=[];l.photoKeys=[];l.affinityGainToday=0;if(exp.relationship)exp.relationship.affinityDecayToday=0;}l.lastWallAt=now;l.talkHashes=l.talkHashes.filter(function(h){return now-h.at<86400000;});return now;}
  function gate(l,key,now){var q=QUOTAS[key];if(l.used[key]>=q[0])return {code:'daily-limit',nextEligibleAt:null};if(l.lastAt[key]!=null&&now-l.lastAt[key]<q[1])return {code:'cooldown',nextEligibleAt:l.lastAt[key]+q[1]};return null;}
  function take(l,key,now){l.used[key]++;l.lastAt[key]=now;}
  function result(ok,code,event,deltas,next){return {ok:ok,code:code,eventId:event.id||'',deltas:deltas||{},nextEligibleAt:next==null?null:next,persisted:false};}
  function model(app,exp){var a=adapters[app];if(!a)throw new Error('App model adapter not registered');return app==='pet'?a.petStateFactory(exp.pet):a.relationshipFactory(exp.relationship);}
  function reduce(app,s,event,wall){
    var e=event||{};if(!TYPES.includes(e.type)||typeof e.id!=='string'||!e.id||e.id.length>160)return result(false,'unknown-item',e);
    var exp=s.experience,l=exp.limits,q=exp.score;
    if(q.processedIds.includes(e.id))return result(false,'duplicate',e);
    var now=advanceClock(exp,wall), m=model(app,exp), before=m.toJSON(), effects={},points=0,count=null,fact=null,code='ok',d=definition(app,e.itemId),qid=d?qualified(app,d):null;
    var blocked=function(b){return result(false,b.code,e,{},b.nextEligibleAt);};
    var own=function(){return d&&owns(app,s,d.id);};
    var budget=function(key){var b=gate(l,key,now);if(b)return false;take(l,key,now);return true;};
    var social=function(pet,char){effects=app==='pet'?pet:char;};
    var requireCompletion=function(){return e.completed===true&&Number.isFinite(e.activeDuration)&&e.activeDuration>=0;};
    if(e.type==='snack-given'){
      d=Items.byId(e.itemId);if(!d||d.kind!=='snack')return result(false,'unknown-item',e);if(d.app!==app)return result(false,'wrong-app',e);
      if(!s.snacks[d.id])return result(false,'empty',e);var b=gate(l,'snack',now);if(b)return blocked(b);
      if(l.snackByType[d.id]>=2)return result(false,'daily-limit',e);
      var factor=(l.used.snack>=3?.5:1)*(l.lastSnackId===d.id?.5:1);Object.keys(d.effects).forEach(function(k){effects[k]=d.effects[k]*factor;});
      points=l.used.snack<3?3:1;count='snacks';fact={kind:'snack',itemId:d.id};
    }else if(e.type==='meal-fed'){
      if(app!=='pet')return result(false,'wrong-app',e);var fed=m.feed(now);if(!fed.ok)return result(false,'cooldown',e,{},now+fed.waitMs);
      if(m.hunger>before.hunger||m.health>before.health){count='meals';if(budget('mealReward'))points=2;}
    }else if(e.type==='pet-stroked'){
      if(app!=='pet')return result(false,'wrong-app',e);var pg=gate(l,'petReward',now);if(pg)return blocked(pg);take(l,'petReward',now);m.pet();points=1;count='pets';
    }else if(e.type==='item-acquired'){
      if(!d||d.free||!own())return result(false,'not-owned',e);if(q.seenOwned.includes(qid))return result(false,'duplicate',e);
      q.seenOwned.push(qid);count='newItems';if(budget('acquisitionReward')){points=4;social({affection:1},{affinity:1,interest:3});}else code='visual-only';
    }else if(e.type==='costume-equipped'){
      if(!d||d.kind!=='costume')return result(false,'unknown-item',e);if(!own())return result(false,'not-owned',e);
      if(exp.presentation.costumeId===d.id)return result(false,'duplicate',e);exp.presentation.costumeId=d.id;fact={kind:'costume',itemId:d.id};
      if(!l.styleIds.includes(qid)&&budget('equipReward')){points=3;social({affection:1},{affinity:2,interest:4});l.styleIds.push(qid);count='looks';}else code='visual-only';
    }else if(e.type==='toy-play-started'){
      if(app!=='pet'||!d||d.kind!=='toy'||!own())return result(false,'not-owned',e);
      var inter=d.interactions.find(function(i){return i.id===e.interactionId;});if(!inter)return result(false,'unknown-item',e);m.applyPlayCost(inter.energy);
    }else if(e.type==='toy-play-completed'){
      if(app!=='pet'||!d||d.kind!=='toy'||!own()||!requireCompletion())return result(false,'not-owned',e);
      if(budget('petPlayAffection'))m.applyPlayAffection(2);
      if(e.source==='user'&&budget('manualPlayReward')){points=2;count='plays';fact={kind:'prop',itemId:d.id};}
    }else if(e.type==='prop-use-completed'){
      if(app!=='character'||!d||d.kind!=='prop'||!own()||!requireCompletion()||e.activeDuration<d.interactions[0].duration)return result(false,'not-owned',e);
      var calm=['tea','book'].includes(d.id), manual=e.source==='user', key=manual?'propReward':'ambientMood';var prg=gate(l,key,now);if(prg)return blocked(prg);take(l,key,now);
      effects=calm?{calm:manual?3:1}:{interest:manual?3:1};if(manual){effects.affinity=1;points=2;count='plays';fact={kind:'prop',itemId:d.id};m.pleasedUntil=now+20000;}
    }else if(e.type==='conversation-completed'){
      if(e.source!=='user'||!e.validReply||!e.qualifiedInput||!/^[a-f0-9]{64}$/.test(e.talkHash)||l.talkHashes.some(function(h){return h.hash===e.talkHash;}))return result(false,'duplicate',e);
      var tg=gate(l,'talkReward',now);if(tg)return blocked(tg);take(l,'talkReward',now);l.talkHashes.push({hash:e.talkHash,at:now});l.talkHashes=l.talkHashes.slice(-32);points=2;count='talks';social({affection:1},{affinity:2,calm:2});fact={kind:'talk',turnCount:q.counts.talks+1};
    }else if(e.type==='nap-completed'||e.type==='rest-completed'){
      var pet=e.type==='nap-completed';if((app==='pet')!==pet||!requireCompletion()||e.activeDuration<(pet?8:20))return result(false,'busy',e);
      if(!pet)m.activeSinceCareSec=0;var key=pet?'napReward':'restReward';if(budget(key)){points=1;count=pet?'naps':'rests';effects=pet?{health:1}:{affinity:1,calm:5};}else code='visual-only';fact={kind:'rest'};
    }else if(e.type==='rest-started'){
      if(app!=='character')return result(false,'wrong-app',e);m.restUntil=now+120000;fact={kind:'rest'};
    }else if(e.type==='photo-created'){
      if(!e.encoded||e.width!==1920||e.height!==1440||typeof e.sceneKey!=='string')return result(false,'busy',e);count='photos';fact={kind:'photo',poseId:e.poseId,subjectX:e.subjectX};
      if(!l.photoKeys.includes(e.sceneKey)&&budget('photoReward')){l.photoKeys.push(e.sceneKey);points=3;social({affection:1},{affinity:1,interest:2});}else code='visual-only';
    }else if(['scene-used','companion-used','personality-used'].includes(e.type)){
      var kind=e.type==='scene-used'?'scenery':e.type==='companion-used'?'companion':'personality';
      if(!d||d.kind!==kind||!own())return result(false,'not-owned',e);
      if(kind==='companion')exp.presentation.companionId=d.id;
      if(q.firstUse.includes(qid))return result(false,'duplicate',e);q.firstUse.push(qid);if(kind==='scenery')count='scenes';
      if(budget(kind==='scenery'?'sceneReward':kind==='companion'?'companionReward':'personalityReward')){points=kind==='scenery'?3:2;social({affection:1},kind==='scenery'?{affinity:1,interest:3}:{affinity:1});}else code='visual-only';fact={kind:kind,itemId:d.id};
    }else if(e.type==='pack-action-completed'){
      var A=g.ActionPacks, action=A&&A.byId(e.itemId,app);if(!action||!owns(app,s,action.pack)||e.source!=='user'||!requireCompletion()||e.activeDuration<action.rig.duration)return result(false,'not-owned',e);
      var ag=gate(l,'actionReward',now);if(ag)return blocked(ag);take(l,'actionReward',now);points=1;count='actions';social({affection:1},{affinity:1,interest:2});
    }else if(e.type==='action-interrupted'){
      if(app!=='character'||!e.replacedRequested||now<m.overwhelmedUntil)return result(false,'busy',e);
      m.interruptionTimes=m.interruptionTimes.filter(function(t){return now-t<=60000;}).concat(now).slice(-6);
      if(m.interruptionTimes.filter(function(t){return now-t<=10000;}).length>=3&&budget('interruptionPenalty')){effects={affinity:-1,calm:-8};m.overwhelmedUntil=now+30000;fact={kind:'space',count:3};}
    }else if(e.type==='overstimulated')return result(false,'busy',e);
    else if(e.type!=='scene-layout-applied')return result(false,'unknown-item',e);
    if(app==='pet')m.applyEffects(effects);else {var since=m.activeSinceCareSec;m.applyEffects(effects,l);if(e.source==='autonomous')m.activeSinceCareSec=since;}
    var after=m.toJSON(), deltas={points:points};(app==='pet'?['health','hunger','energy','affection']:['affinity','calm','interest']).forEach(function(k){var v=round(after[k]-before[k]);if(v)deltas[k]=v;});
    if(e.type==='snack-given'){
      if(!Object.keys(deltas).some(function(k){return k!=='points'&&deltas[k]>0;}))return result(false,'no-effect',e);
      s.snacks[d.id]--;take(l,'snack',now);l.snackByType[d.id]++;l.lastSnackId=d.id;
    }
    if(app==='character'){
      if(['snack-given','conversation-completed','photo-created'].includes(e.type)&&points>0)m.pleasedUntil=now+30000;
      if(['item-acquired','costume-equipped','scene-used'].includes(e.type))m.curiousUntil=now+45000;
    }
    exp[app==='pet'?'pet':'relationship']=m.toJSON();Object.keys(exp[app==='pet'?'pet':'relationship']).forEach(function(k){var rec=exp[app==='pet'?'pet':'relationship'];if(Number.isFinite(rec[k]))rec[k]=round(rec[k]);});
    q.points+=points;if(count)q.counts[count]++;q.processedIds.push(e.id);q.processedIds=q.processedIds.slice(-128);
    if(count||fact||Object.keys(deltas).length>1||points){q.recent.unshift({id:e.id,type:e.type,itemId:d?d.id:null,source:e.source==='autonomous'?'autonomous':e.source==='demo'?'demo':'user',at:now,activeAt:exp.activeSec,deltas:deltas,fact:cleanFact(app,fact)});q.recent=q.recent.slice(0,20);}
    return result(true,code,e,deltas);
  }
  function previewInteraction(app,s,e,now){var clone=copy(s),r=reduce(app,clone,e,now);r.remainingMs=r.nextEligibleAt==null?0:Math.max(0,r.nextEligibleAt-Math.max(now,s.experience.limits.lastWallAt));return r;}
  function rank(app,points){var thresholds=[0,40,120,260,500],i=0;thresholds.forEach(function(n,j){if(points>=n)i=j;});return {index:i,next:i===4?null:thresholds[i+1]-points};}
  function sceneHash(app,scene,appearance){var grid=function(v){return Math.round(v*20)/20;},s=scene.subject;return hashString(JSON.stringify({app:app,appearance:appearance,pose:scene.poseId,expression:scene.expression,background:scene.background,subject:[grid(s.x),grid(s.y),grid(s.zoom),s.facing],objects:scene.objects.slice().sort(function(a,b){return a.itemId.localeCompare(b.itemId);}).map(function(o){return [o.itemId,o.layer,o.order,grid(o.x),grid(o.y),grid(o.scale)];})}));}
  function hashString(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16);}
  function normalizeTalk(text){return String(text||'').normalize('NFKC').toLocaleLowerCase('en').replace(/[^\p{L}\p{N}\s]/gu,'').replace(/\s+/g,' ').trim();}
  async function talkHash(text){var s=normalizeTalk(text);if((s.match(/[\p{L}\p{N}]/gu)||[]).length<2)return null;if(typeof module==='object')return require('node:crypto').createHash('sha256').update(s).digest('hex');var bytes=await g.crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return Array.from(new Uint8Array(bytes)).map(function(b){return b.toString(16).padStart(2,'0');}).join('');}
  var seq=0,prefix=Math.random().toString(36).slice(2);function eventId(){return g.crypto&&g.crypto.randomUUID?g.crypto.randomUUID():prefix+'-'+(++seq);}
  var api={QUOTAS:QUOTAS,TYPES:TYPES,COUNTS:COUNTS,registerApp:function(app,a){adapters[app]=a;},defaults:defaults,sanitize:sanitize,defaultScene:defaultScene,advanceClock:advanceClock,dayKey:dayKey,reduce:reduce,previewInteraction:previewInteraction,owns:owns,definition:definition,qualified:qualified,collectionCount:collection,rank:rank,sceneHash:sceneHash,hashString:hashString,normalizeTalk:normalizeTalk,talkHash:talkHash,eventId:eventId,copy:copy};
  if(typeof module==='object')module.exports=api;g.CompanionExperience=api;
})(typeof window!=='undefined'?window:globalThis);
