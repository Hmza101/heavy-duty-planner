const KEY='mentzer-planner-v1';
const FULL_A=['Leg Press','Incline Dumbbell Press','Lat Pulldown','Seated Dumbbell Shoulder Press','Leg Curl','Dumbbell Curl','Triceps Pushdown'];
const FULL_B=['Hack Squat (or Goblet Squat)','Flat Machine Chest Press','Seated Cable Row','Dumbbell Lateral Raise','Leg Extension','Hammer Curl','Overhead Triceps Extension'];
// The key is what the database's workout column says.
const WORKOUTS={
  A:{name:'Workout A',ex:FULL_A},
  B:{name:'Workout B',ex:FULL_B},
  'Full Body A':{name:'Full Body A',ex:FULL_A},
  'Full Body B':{name:'Full Body B',ex:FULL_B},
  Push:{name:'Push',ex:['Pec Deck','Incline Machine Press','Dumbbell Lateral Raise','Seated Dumbbell Shoulder Press','Triceps Pushdown']},
  Pull:{name:'Pull',ex:['Straight-Arm Pulldown','Lat Pulldown','Seated Cable Row','Reverse Pec Deck','Dumbbell Curl']},
  Legs:{name:'Legs',ex:['Leg Extension','Leg Press','Leg Curl','Standing Calf Raise','Cable Crunch']},
  // The current plan. reps: the target rep range of every exercise in the workout, shown in Train.
  // into: exercises that go straight into the one after them, with no rest.
  // warm: exercises that show warm-up weights: the first of each muscle group, and Deadlift.
  // The two palms-up pulldowns have their own names, so each keeps its own last weight and best lift.
  'Chest and back':{name:'Chest and back',reps:'6–10',ex:['Pec Deck','Incline Machine Press','Straight-Arm Pulldown','Palms-Up Pulldown','Deadlift'],into:['Pec Deck','Straight-Arm Pulldown'],warm:['Pec Deck','Straight-Arm Pulldown','Deadlift']},
  'Legs and abs':{name:'Legs and abs',reps:'12–20',ex:['Leg Extension','Leg Press','Standing Calf Raise','Sit-Up'],into:['Leg Extension'],warm:['Leg Extension','Standing Calf Raise','Sit-Up']},
  'Shoulders and arms':{name:'Shoulders and arms',reps:'6–10',ex:['Dumbbell Lateral Raise','Rear Delt Raise','Palms-Up Pulldown (biceps)','Triceps Pushdown','Dips'],into:['Triceps Pushdown'],warm:['Dumbbell Lateral Raise','Palms-Up Pulldown (biceps)','Triceps Pushdown']}
};
const SPLIT=['Chest and back','Legs and abs','Shoulders and arms'];
// True inside the Android app (the APK), false on the website.
const IN_APK=!!(window.Capacitor&&window.Capacitor.isNativePlatform());
const DAY=864e5;
const OLD=72;                   // sessions 0-71 are the two previous plans, kept as history
const PLAN_START='2026-12-28';  // the push, pull, legs plan's first day
const SPLIT_START='2027-01-04'; // the current plan's first day, until the owner changes it
const CHECK_IN=28;              // days until the Dashboard asks whether to go on with the plan
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function iso(d){const z=new Date(d.getTime()-d.getTimezoneOffset()*6e4);return z.toISOString().slice(0,10);}
const today=()=>iso(new Date());
function addDays(s,n){const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return iso(d);}
function diffDays(a,b){return Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/DAY);}

// ---------- state ----------
let S;
let cur='home', selN=null, restDate=today();
function blank(){
  const splitStart=nextGymDay(today()>SPLIT_START?today():SPLIT_START);
  return {start:today(),planStart:PLAN_START,splitStart,checkIn:addDays(splitStart,CHECK_IN),protein:150,sessions:{},food:{},recovery:{},profile:{},gymDays:{},foodChecks:{}};
}
function load(){try{S=JSON.parse(localStorage.getItem(KEY))||blank();}catch(e){S=blank();}
  S.planStart=S.planStart||PLAN_START;S.splitStart=S.splitStart||SPLIT_START;S.checkIn=S.checkIn||addDays(S.splitStart,CHECK_IN);S.sessions=S.sessions||{};S.food=S.food||{};S.recovery=S.recovery||{};S.profile=S.profile||{};S.gymDays=S.gymDays||{};S.foodChecks=S.foodChecks||{};}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}
  trackChanges();} // in sync.js: queues whatever changed for the database
function sess(n){if(!S.sessions[n])S.sessions[n]={sets:{},done:false,note:''};S.sessions[n].sets=S.sessions[n].sets||{};return S.sessions[n];}

// Every plan: 3 sessions a week, on days 0, 2 and 4 of each week (a rest day between each).
// Phase 1 = full body, learning. Phase 2 = Heavy Duty.
// First plan (n 0-35, 12 weeks): workouts A and B alternate, phase 1 is weeks 1-2.
// Second plan (n 36-71, 12 weeks): phase 1 is one full body week, then push, pull, legs.
// Current plan (n 72 and up, no end): chest and back, legs and abs, shoulders and arms.
// The date and week here are where the session would be with no skipping. They never change, so the
// records sent to the database do not either. schedule() has the real dates.
function sessionAt(n){ // session n, or null if there is no such session
  if(!Number.isInteger(n)||n<0||n>9999)return null;
  const from=n<36?0:n<OLD?36:OLD, i=n-from, w=Math.floor(i/3);
  const [start,learning,workout]=n<36?[S.start,2,i%2?'B':'A']
    :n<OLD?[S.planStart,1,i<3?(i%2?'Full Body B':'Full Body A'):['Push','Pull','Legs'][i%3]]
    :[S.splitStart,0,SPLIT[i%3]];
  return {n,no:i+1,week:w+1,phase:w<learning?1:2,date:addDays(start,w*7+[0,2,4][i%3]),workout};
}
// Warm-up week: a session that is not Heavy Duty. The owner's tick box in Train decides. Until it is used,
// every session done from WARM_FROM to WARM_TO is tagged (by its planned date if it was not marked done).
const WARM_FROM='2026-12-25', WARM_TO='2027-01-01';
function isWarmUp(n,s=S.sessions[n]||{}){
  if(typeof s.warmUp==='boolean')return s.warmUp;
  const day=s.doneOn||sessionAt(n).date;
  return day>=WARM_FROM&&day<=WARM_TO;
}
const warmTag=n=>isWarmUp(n)?' <span class="tag warn">Warm-up week</span>':'';
// ---------- gym days ----------
// The current plan is a loop on Monday, Wednesday and Friday. The next workout is always the first one not
// marked done. It stays next until it is done, so a skipped or forgotten day only moves it to the next gym day.
// S.gymDays keeps the answers from the pop-up: by date, {n: the session, choice: 'going' or 'skipping'}.
const isGymDay=d=>[1,3,5].includes(new Date(d+'T12:00:00').getDay());
const nextGymDay=d=>{while(!isGymDay(d))d=addDays(d,1);return d;}; // d itself, if it is one
const isDone=n=>!!(S.sessions[n]&&S.sessions[n].done);
const weekOf=d=>Math.max(1,Math.floor(diffDays(S.splitStart,d)/7)+1);
const answer=d=>(S.gymDays[d]||{}).choice;
function schedule(){ // the sessions of all plans, so schedule()[n] is session n
  const list=[...Array(OLD)].map((_,n)=>sessionAt(n)), t=today(), soon=addDays(t,7);
  // The current plan has no end. It is listed up to the next check-in, always with the coming week, the
  // next session and everything logged.
  const end=S.checkIn>soon?S.checkIn:soon, logged=Math.max(OLD-1,...Object.keys(S.sessions).map(Number).filter(sessionAt));
  const free=answer(t)==='skipping'||lastTrained()===t?addDays(t,1):t; // the first day a workout can still be on
  let day=nextGymDay(free>S.splitStart?free:S.splitStart), next=false;
  for(let n=OLD;n<=logged||!next||day<end;n++){
    const it=sessionAt(n);
    if(isDone(n))it.date=S.sessions[n].doneOn||it.date;
    else{it.date=day;day=nextGymDay(addDays(day,1));next=true;}
    it.week=weekOf(it.date);
    list.push(it);
  }
  return list;
}
const currentPlan=()=>schedule().slice(OLD);
// The last value logged for an exercise before session n. key: '1-w' is the working set's weight, '1-r' its reps.
// It looks past sessions where that box was left empty. Undefined if there is none.
function lastFor(ex,n,key){
  for(let k=n-1;k>=0;k--){const v=(((S.sessions[k]||{}).sets||{})[ex]||{})[key];if(v!=null&&v!=='')return v;}
}

// The warm-up line of an exercise: about 70% of the working weight for 7-10 easy reps, then about 90% for 2-3,
// each to the nearest 2.5 kg. The working weight is today's, or the last one logged before session n.
// Empty if there is no weight yet. A set is left out when it rounds to nothing, to the next set or to the working weight.
function warmUpText(ex,n){
  const at=k=>+(((S.sessions[k]||{}).sets||{})[ex]||{})['1-w']||0;
  let work=at(n);
  for(let k=n-1;k>=0&&!(work>0);k--)work=at(k);
  const [easy,near]=[70,90].map(p=>Math.round(work*p/250)*2.5), sets=[];
  if(easy>0&&easy<near)sets.push(`${easy} kg × 7–10`);
  if(near>0&&near<work)sets.push(`${near} kg × 2–3`);
  return sets.length?'Warm-up: '+sets.join(', '):'';
}

// ---------- progression ----------
// Advice for an exercise of the current plan, from its sessions before session n that are marked done, have both
// weight and reps, and are not warm-up week. Null, or {up, text, short}: text is for Train, short for the Dashboard.
// A stall also has flat, the number of sessions in a row with no gain.
// Top of the rep range reached: 10% more weight, to the nearest 2.5 kg and at least one step up.
// No gain twice in a row: a stall, so more rest. Two more with no gain: negatives or forced reps, but not in the
// test month, the first 4 weeks of the plan. It is only text and changes nothing.
const better=(a,b)=>a.kg>b.kg||(a.kg===b.kg&&a.reps>b.reps);
function liftLogs(ex,n=Infinity){ // the sessions advice() looks at, oldest first: {n: the session, kg, reps}
  return Object.keys(S.sessions).map(Number).filter(k=>k>=OLD&&k<n&&isDone(k)&&!isWarmUp(k)).sort((a,b)=>a-b)
    .map(k=>{const v=(S.sessions[k].sets||{})[ex]||{};return {n:k,kg:+v['1-w']||0,reps:+v['1-r']||0};}).filter(x=>x.kg>0&&x.reps>0);
}
function advice(ex,n=Infinity){
  const logs=liftLogs(ex,n), last=logs[logs.length-1];
  if(!last)return null;
  const top=+WORKOUTS[SPLIT.find(w=>WORKOUTS[w].ex.includes(ex))].reps.split('–')[1];
  if(last.reps>=top){
    const kg=Math.max(Math.round(last.kg*110/250)*2.5,(Math.floor(last.kg/2.5)+1)*2.5);
    return {up:true,text:`↑ Last time ${last.kg} kg × ${last.reps}. Go up to ${kg} kg`,short:`↑ Go up to ${kg}\u00a0kg`};
  }
  let flat=0; // sessions in a row with no gain
  for(let i=logs.length-1;i>0&&!better(logs[i],logs[i-1]);i--)flat++;
  if(flat<2)return null;
  return flat>=4&&today()>=addDays(S.splitStart,CHECK_IN)
    ?{up:false,flat,text:'Still stalled. Try negatives or forced reps',short:'Still stalled: negatives or forced reps'}
    :{up:false,flat,text:'Stalled. Give this group more rest',short:'Stalled: more rest'};
}
function adviceLine(ex){
  const a=advice(ex,selN);
  return a?`<div class="${a.up?'goUp':'stall'}">${a.text}</div>${a.up?'':nightBox(ex,selN)+bodyWeightLine()}`:'';
}
function adviceCard(){
  const list=SPLIT.flatMap(w=>WORKOUTS[w].ex).map(ex=>[ex,advice(ex)]).filter(([,a])=>a);
  const rows=list.map(([ex,a])=>`<button type="button" class="advice" data-open="train"><span>${esc(ex)}</span><span class="${a.up?'goUp':'stall'}">${a.short}</span></button>${a.up?'':nightBox(ex)}`).join('');
  return rows?`<div class="card go" data-open="train"><small>Progression</small>${rows}${list.some(([,a])=>!a.up)?bodyWeightLine():''}</div>`:'';
}

// ---------- monthly body weight ----------
// A log only: nothing above reads it. A month's weight is the first one logged in Rest that month, up to today.
// month: 'YYYY-MM'.
const weighDays=()=>Object.keys(S.recovery).filter(d=>d<=today()&&+(S.recovery[d]||{}).weight>0).sort();
function monthWeight(month){
  const d=weighDays().find(d=>d.startsWith(month));
  return d?+S.recovery[d].weight:null;
}
// The line next to a stall: the last month with a weight, and the change from the month before it. Empty if there is none.
// changeOnly leaves out the weight, for the Recovery card.
function bodyWeightText(changeOnly){
  const month=(weighDays().pop()||'').slice(0,7);if(!month)return '';
  const before=addDays(month+'-01',-1), kg=monthWeight(month), old=monthWeight(before.slice(0,7));
  const change=Math.round((kg-old)*10)/10, name=showDate(before,{month:'long'});
  const text=old===null?`no weight for ${name}`:change?`${change>0?'+':'−'}${Math.abs(change)} kg from ${name}`:`no change from ${name}`;
  return changeOnly?text[0].toUpperCase()+text.slice(1):`Body weight ${kg} kg (${showDate(month+'-01',{month:'short'})}), ${text}`;
}
// Under "Latest body weight" in the Recovery card. day: when that weight was logged. If it is not the month's weight,
// because of a later weigh-in, the line names the month's weight too, so the change is never read as being about the other one.
function recoveryWeightLine(day){
  const last=weighDays().pop()||'', first=weighDays().find(d=>d.startsWith(last.slice(0,7)));
  const text=bodyWeightText(day===first);
  return text?`<div class="bodyWeight">${text}</div>`:'';
}
function bodyWeightLine(){const text=bodyWeightText();return text?`<div class="bodyWeight">${text}</div>`:'';}
// The Dashboard card that asks for this month's weight, from the 1st until there is one.
let weighTyped=''; // kept here, so a redraw does not empty the box
function weighCard(){
  const t=today();
  return monthWeight(t.slice(0,7))!==null?'':`<form class="card" id="weighIn">
    <small>Monthly weigh-in</small>
    <p style="margin:6px 0 12px">${showDate(t,{month:'long'})}: in the morning, before eating</p>
    <div class="row"><input type="number" id="weighKg" step="any" min="1" required placeholder="kg" aria-label="Body weight in kg" value="${esc(weighTyped)}"><button class="p">Save</button></div>
  </form>`;
}

// ---------- morning check-in ----------
// Hours slept and how fresh I feel, 1 to 5, kept with the day in S.recovery as sleep and fresh. Sleep is the same
// value as Sleep (hours) in Rest. advice() never reads them: they are only shown next to a stall.
const FULL_SLEEP=8, MAX_SLEEP=24; // hours: the circle is full at the first
const sleptOn=d=>+(S.recovery[d]||{}).sleep||0;  // 0: no answer
const freshOn=d=>+(S.recovery[d]||{}).fresh||0;  // 0: no answer
const ring=()=>{
  const h=sleptOn(today());
  return `<span class="ring"><svg viewBox="0 0 160 160" aria-hidden="true"><circle cx="80" cy="80" r="70"/><circle cx="80" cy="80" r="70" pathLength="100" data-to="${Math.min(1,h/FULL_SLEEP)*100}" stroke-dasharray="${ringAt} 100"/></svg><b>${h?h+' h':'–'}</b></span>`;
};
let ringAt=0; // like barAt: the circle is drawn as it was, then glides to the new hours
function moveRings(page){
  page.querySelectorAll('.ring [data-to]').forEach(c=>{
    c.getBoundingClientRect(); // makes the browser draw the old length first
    c.setAttribute('stroke-dasharray',(ringAt=+c.dataset.to)+' 100');
  });
}
// The Dashboard card. It asks until today is filled in, and opens the Sleep page.
function sleepCard(){
  const t=today(), f=freshOn(t);
  return `<button type="button" class="card go" id="sleepOpen"><span class="mealHead"><b>How did you sleep?</b></span>
    <span class="sleepRow">${ring()}<span>${sleptOn(t)||f
      ?`<span class="muted">${f?'How fresh':'How fresh? No answer yet'}</span><span class="dots" role="img" aria-label="${f?f+' of 5':'No answer'}">${[1,2,3,4,5].map(k=>`<i class="${k<=f?'on':''}">${k}</i>`).join('')}</span>`
      :'<span class="muted">Not filled in yet.<br>Tap to add it.</span>'}</span></span></button>`;
}
let sleepDay; // the day the Sleep page is showing, in case midnight passes
function drawSleep(){
  const t=sleepDay=today(), f=freshOn(t);
  const days=Object.keys(S.recovery).filter(d=>d<=t&&(sleptOn(d)||freshOn(d)));
  $('sleepBody').innerHTML=`<div class="card">
    <h2>How long did you sleep?</h2>
    <div class="sleepSet"><button type="button" class="g" data-sleep="-1" aria-label="Half an hour less">−</button><span role="status">${ring()}</span><button type="button" class="g" data-sleep="1" aria-label="Half an hour more">+</button></div>
    <div class="muted sleepHint">Half an hour each tap</div>
    <h2>How fresh do you feel?</h2>
    <div class="stops">${[1,2,3,4,5].map(k=>`<button type="button" data-fresh="${k}" class="${k<=f?'on':''}" aria-pressed="${k===f}" aria-label="Fresh ${k} of 5">${k}</button>`).join('')}</div>
    <div class="ends"><small>Worn out</small><small>Fresh</small></div>
  </div>`+weekCards(days,week=>`<div class="weekDays nights">${week.map(d=>{
    const h=sleptOn(d), k=freshOn(d);
    return `<div class="${d>t?'later':''}" role="img" aria-label="${showDate(d,LONG_DAY)}: ${d>t?'not yet':`${h?'slept '+h+' hours':'no sleep logged'}, ${k?'fresh '+k+' of 5':'no freshness logged'}`}">
      <b>${h||'–'}</b><div class="night"><i style="height:${Math.min(1,h/12)*100}%"></i></div>
      <small>${showDate(d,{weekday:'short'})}</small><span class="${trainedOn(d)?'gym':''}">${+d.slice(8)}</span><em>${k||'–'}</em></div>`;}).join('')}</div>`)
  +'<small>Top: hours slept. Orange number: how fresh, 1 to 5. A line under the date is a workout day.</small>';
  moveRings($('sleepBody'));
}
// The first tap on a day without hours starts at the last ones logged, or at 7. Below half an hour clears them.
function stepSleep(up){
  const t=today(), h=sleptOn(t);
  if(!h){
    const last=Object.keys(S.recovery).filter(d=>d<t&&sleptOn(d)).sort().pop();
    return last?sleptOn(last):7;
  }
  return Math.min(MAX_SLEEP,up?Math.floor(h*2+1)/2:Math.ceil(h*2-1)/2);
}
$('sleepBody').addEventListener('click',e=>{
  const b=e.target.closest('[data-sleep],[data-fresh]');if(!b)return;
  const t=today();
  if(sleepDay!==t){drawSleep();return;} // the page is from yesterday
  const r=S.recovery[t]=S.recovery[t]||{}, k=+b.dataset.fresh;
  if(k)r.fresh=k===freshOn(t)?null:k; // tapping the chosen one again clears it
  else r.sleep=String(stepSleep(b.dataset.sleep==='1')||'');
  save();drawSleep();
  $('sleepBody').querySelector(k?`[data-fresh="${k}"]`:`[data-sleep="${b.dataset.sleep}"]`).focus({preventScroll:true});
});
$('sleepBack').addEventListener('click',()=>$('sleep').close());
$('sleep').addEventListener('close',()=>{if(cur==='home')renderHome();renderWhenFree();});

// ---------- a stall next to sleep ----------
// The sessions of a stalled lift with no gain, and the ones in a row just before them where it went up. Each has the
// sleep and freshness of its morning: the day it was marked done. Null if the lift is not stalled.
function stallNights(ex,n){
  const a=advice(ex,n);if(!a||a.up)return null;
  const logs=liftLogs(ex,n).map(x=>{
    const day=S.sessions[x.n].doneOn||sessionAt(x.n).date;
    return {...x,day,sleep:sleptOn(day),fresh:freshOn(day)};
  });
  let i=logs.length-a.flat;const none=logs.slice(i), up=[];
  for(i--;i>0&&better(logs[i],logs[i-1]);i--)up.unshift(logs[i]);
  return {logs,none,up};
}
// Mornings without an answer are left out. Shown to one decimal. 0: no answer at all.
function average(list,key){
  const v=list.map(x=>x[key]).filter(x=>x>0);
  return v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length*10)/10:0;
}
function nightLines({none,up}){
  const line=(name,which,list,kind)=>{
    const h=average(list,'sleep'), f=average(list,'fresh');
    return `<span class="nightLine ${kind}"><span><b class="${kind?'accent':''}">${name}</b> <small>${which}</small></span>
      <span><small>Sleep</small> <span class="figure">${h?h+' h':'–'}</span><span class="nightBar"><i style="width:${Math.min(1,h/FULL_SLEEP)*100}%"></i></span></span>
      <span><small>Fresh</small> <span class="figure">${f?f+' of 5':'–'}</span><span class="nightBar"><i style="width:${f/5*100}%"></i></span></span></span>`;
  };
  return `<span class="nightHead">Your average on the mornings of this lift</span>${line('No gain',`last ${none.length} sessions`,none,'')}${line('Going up',up.length===1?'the session before':`the ${up.length} sessions before`,up,'up')}`;
}
// The box under a stall, in Train and on the Dashboard. Only there once both lines have an answer.
function nightBox(ex,n){
  const s=stallNights(ex,n), any=list=>list.some(x=>x.sleep||x.fresh);
  return s&&any(s.none)&&any(s.up)?`<button type="button" class="nightBox" data-lift="${esc(ex)}" ${n===undefined?'':`data-before="${n}"`}>${nightLines(s)}</button>`:'';
}
// The lift's own page: every session, newest first.
let liftShown={}; // {ex, n: only the sessions before this one}
function drawLift(){
  const s=stallNights(liftShown.ex,liftShown.n);
  if(!s){$('lift').close();return;} // no longer stalled, after a change on another device
  const gain=(x,before)=>!before?['First session','']:!better(x,before)?['No gain','']
    :[x.kg>before.kg?'More weight':`${x.reps-before.reps} more ${x.reps-before.reps===1?'rep':'reps'}`,'accent'];
  $('liftName').textContent=liftShown.ex;
  $('liftBody').innerHTML=`<div class="card">${nightLines(s)}</div>
  <div class="card"><div class="liftRow"><span>Date</span><span>Lift</span><span>Sleep</span><span>Fresh</span></div>${s.logs.map((x,i)=>{
    const [text,kind]=gain(x,s.logs[i-1]);
    return `<div class="liftRow"><span>${showDate(x.day,{month:'short',day:'numeric'})}</span><span><span class="figure">${x.kg} kg × ${x.reps}</span><small class="${kind}">${text}</small></span><b class="figure">${x.sleep?x.sleep+' h':'–'}</b><b class="figure">${x.fresh||'–'}</b></div>`;
  }).reverse().join('')}</div>
  <small>Sleep and how fresh you felt on the morning of each session. A dash means you gave no answer that day.</small>`;
}
function openLift(box){
  liftShown={ex:box.dataset.lift,n:box.dataset.before===undefined?undefined:+box.dataset.before};
  drawLift();$('lift').showModal();$('liftBody').scrollTop=0;
}
$('liftBack').addEventListener('click',()=>$('lift').close());
$('lift').addEventListener('close',()=>renderWhenFree());

// The latest day a session was actually marked done (not its planned date).
function lastTrained(){return Object.values(S.sessions).filter(x=>x&&x.done&&x.doneOn).map(x=>x.doneOn).sort().pop()||null;}

// ---------- Dashboard ----------
const nextSession=()=>currentPlan().find(x=>!isDone(x.n));
const doneCount=()=>currentPlan().filter(x=>isDone(x.n)&&!isWarmUp(x.n)).length;
function avgSleep(){
  const sl=[...Array(7)].map((_,i)=>S.recovery[addDays(today(),-i)]).filter(x=>x&&x.sleep).map(x=>+x.sleep);
  return sl.length?(sl.reduce((a,b)=>a+b,0)/sl.length).toFixed(1):'–';
}
// Pages are redrawn from scratch, so each bar is drawn at its last length and then glides to the new one.
const barAt={};
function moveBars(){
  document.querySelectorAll('main section:not(.hidden) [data-bar]').forEach(b=>{
    b.offsetWidth; // makes the browser draw the old length first
    b.style.width=(barAt[b.dataset.bar]=b.dataset.to)+'%';
  });
}
// The check-in card. There is no other plan in the app yet, so switching only says what to do next.
const SWITCH_TEXT='Tell Claude your new plan. This one keeps running until the new one is in the app.';
let switching=false;
function renderHome(){
  const t=today(), done=doneCount(), next=nextSession();
  const day=diffDays(S.splitStart,t), going=answer(t)==='going'&&S.gymDays[t].n===next.n&&next.date===t;
  const avg=avgSleep(), last=lastTrained();
  const weighed=Object.keys(S.recovery).filter(d=>S.recovery[d]&&S.recovery[d].weight).sort().pop();
  const when=next.date===t?'Today':next.date===addDays(t,1)?'Tomorrow':showDate(next.date,LONG_DAY);
  $('tab-home').innerHTML=`
  ${t>=S.checkIn?`<div class="card">
    <small>Check-in</small>
    <h2 style="font-size:20px;margin:6px 0 4px">Continue this plan?</h2>
    <div class="row" style="margin-top:12px"><button class="p" id="planGoOn">Continue the plan</button><button class="g" id="planSwitch">Switch to a new one</button></div>
    <p class="muted" id="switchMsg" role="status" style="margin-bottom:0" ${switching?'':'hidden'}>${SWITCH_TEXT}</p>
  </div>`:''}
  ${weighCard()}
  ${sleepCard()}
  <div class="card go" data-open="train">
    <small>${going?"You're going today":'Next session'}</small>
    <h2>${when} · ${WORKOUTS[next.workout].name}</h2>
    <div class="muted">Session ${next.no} · Week ${next.week}</div>
    <button class="p" style="margin-top:12px">${going?'Back to the session':'Open in Train'}</button>
  </div>
  ${adviceCard()}
  <button class="card go" data-open="plan">
    <small>Programme progress</small>
    <div class="grid">
      <div class="stat"><small>Sessions done</small><b>${done}</b></div>
      <div class="stat"><small>${day<0?'Starts':'Week'}</small><b>${day<0?showDate(S.splitStart,{day:'numeric',month:'short'}):weekOf(t)}</b></div>
    </div>
  </button>
  <div class="card" id="mealCard">${mealCard()}</div>
  <button class="card go" data-open="rest">
    <small>Recovery</small>
    <div class="grid">
      <div class="stat"><small>Days since last completed session</small><b>${last?diffDays(last,t):'–'}</b></div>
      <div class="stat"><small>Avg sleep, last 7 days</small><b>${avg}${avg!=='–'?' h':''}</b></div>
      <div class="stat"><small>Latest body weight</small><b>${weighed?esc(S.recovery[weighed].weight)+' kg':'–'}</b>${recoveryWeightLine(weighed)}</div>
    </div>
  </button>`;
  moveBars();moveRings($('tab-home'));
}
$('tab-home').addEventListener('click',e=>{
  if(e.target.id==='planGoOn'){S.checkIn=addDays(today(),CHECK_IN);switching=false;save();renderHome();return;}
  if(e.target.id==='planSwitch'){switching=true;$('switchMsg').hidden=false;return;}
  if(e.target.closest('#mealsOpen')){drawMeals();$('meals').showModal();$('mealsBody').scrollTop=0;return;}
  if(e.target.closest('#sleepOpen')){drawSleep();$('sleep').showModal();$('sleepBody').scrollTop=0;return;}
  const box=e.target.closest('[data-lift]');if(box){openLift(box);return;}
  const stop=e.target.closest('[data-meals]');if(stop){tapMeals(stop);return;}
  const card=e.target.closest('[data-open]');if(!card)return;
  const tab=card.dataset.open;
  if(tab==='train')selN=nextSession().n;
  if(tab==='rest')restDate=today();
  document.querySelector(`nav [data-tab=${tab}]`).click();
  scrollTo(0,0);
});
$('tab-home').addEventListener('input',e=>{if(e.target.id==='weighKg')weighTyped=e.target.value;});
$('tab-home').addEventListener('submit',e=>{ // the monthly weigh-in: saved as today's body weight in Rest
  e.preventDefault();
  const t=today();
  (S.recovery[t]=S.recovery[t]||{}).weight=$('weighKg').value;
  weighTyped='';save();renderHome();
});
// The app may have been left open since yesterday.
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(cur==='home')renderHome();if($('sleep').open)drawSleep();askToday();});

// ---------- food check-ins ----------
// Two answers a day, tapped and never worked out into anything: how many real meals, and whether I ate in the
// two hours before the workout. S.foodChecks is by date: {meals: 1 to 4, ate: true or false, n: the session it was asked for}.
const TICK='<svg class="check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const mealsOn=d=>(S.foodChecks[d]||{}).meals||0; // 0: no answer
const ateOn=d=>(S.foodChecks[d]||{}).ate;        // undefined or null: no answer
function setCheck(d,values){S.foodChecks[d]={...S.foodChecks[d],...values};save();}
// The Dashboard card: four stops on a line that fills.
function mealCard(){
  const t=today(), n=mealsOn(t), full=n===4;
  return `<button type="button" class="mealHead" id="mealsOpen" aria-label="How many real meals today? Open the history"><b>How many real meals today?</b></button>
  <div class="stops">
    <div class="stopLine"><div data-bar="meals" data-to="${Math.max(0,n-1)/3*100}" style="width:${barAt.meals||0}%"></div></div>
    ${[1,2,3,4].map(k=>`<button type="button" data-meals="${k}" data-day="${t}" class="${k<=n?'on':''}" aria-pressed="${k===n}" aria-label="${k} ${k===1?'meal':'meals'}">${full&&k===4?TICK:k}</button>`).join('')}
  </div>
  <div class="mealText${full?' full':''}" role="status">${full?TICK:''}${n?n+' of 4 meals eaten':'No answer yet'}</div>`;
}
function tapMeals(stop){
  const t=today(), k=+stop.dataset.meals;
  if(stop.dataset.day!==t){renderHome();return;} // the card is from yesterday
  setCheck(t,{meals:k===mealsOn(t)?null:k}); // tapping the chosen stop again clears the day
  $('mealCard').innerHTML=mealCard();moveBars();
  document.querySelector(`#mealCard [data-meals="${k}"]`).focus({preventScroll:true});
}
// The history page: one card a week, from Monday, newest first.
function trainedOn(d){ // the session done on day d, or today's that was only asked about so far. null: none
  const done=Object.keys(S.sessions).find(n=>isDone(n)&&S.sessions[n].doneOn===d);
  const n=done!==undefined?+done:d===today()&&typeof ateOn(d)==='boolean'?S.foodChecks[d].n:null;
  return n==null?null:sessionAt(n);
}
// The cards themselves, for the meals and the sleep history: back to the first of these days or the first workout.
// inside gets the seven days of a week and gives what goes under its heading.
function weekCards(answered,inside){
  const t=today(), monday=d=>addDays(d,-((new Date(d+'T12:00:00').getDay()+6)%7)), short={month:'short',day:'numeric'};
  const trained=Object.keys(S.sessions).filter(n=>n>=OLD&&isDone(n)&&S.sessions[n].doneOn).map(n=>S.sessions[n].doneOn);
  const first=monday([...answered,...trained,t].sort()[0]);
  let html='';
  for(let w=monday(t);w>=first;w=addDays(w,-7)){
    const days=[0,1,2,3,4,5,6].map(i=>addDays(w,i));
    html+=`<div class="card week"><b>${w===monday(t)?'This week':`${showDate(w,short)} to ${showDate(days[6],short)}`}</b>
    ${inside(days)}
    </div>`;
  }
  return html;
}
function drawMeals(){
  const t=today(), answered=Object.keys(S.foodChecks).filter(d=>mealsOn(d)||typeof ateOn(d)==='boolean');
  $('mealsBody').innerHTML=weekCards(answered,days=>`<div class="weekDays">${days.map(d=>{
      const n=mealsOn(d);
      return `<div class="${d>t?'later':''}" role="img" aria-label="${showDate(d,LONG_DAY)}: ${d>t?'not yet':n?n+' of 4 meals eaten':'no answer'}">
        <div class="weekTick">${n===4?TICK:''}</div>
        <div class="blocks">${[4,3,2,1].map(k=>`<i class="${k<=n?'on':''}"></i>`).join('')}</div>
        <small>${showDate(d,{weekday:'short'})}</small><span class="${trainedOn(d)?'gym':''}">${+d.slice(8)}</span></div>`;}).join('')}</div>
    ${days.map(d=>{
      const x=trainedOn(d), ate=ateOn(d);if(!x)return '';
      const text=`<b class="${ate===true?'accent':ate===false?'':'muted'}">${ate===true?'Yes':ate===false?'No':'No answer'}</b>`;
      return `<div class="weekRow"><span>${showDate(d,{weekday:'short'})} · ${WORKOUTS[x.workout].name}</span><span class="muted">Ate before: ${d===t&&typeof ate==='boolean'?`<button type="button" class="g" data-ate="${d}" aria-label="Ate before: ${ate?'Yes':'No'}. Tap to change">${text}</button>`:text}</span></div>`;}).join('')}`)
    +'<small>Each block is one meal. A line under the date is a workout day.</small>';
}
$('mealsBack').addEventListener('click',()=>$('meals').close());
$('meals').addEventListener('close',()=>renderWhenFree());
$('mealsBody').addEventListener('click',e=>{ // today's Yes or No can be switched until midnight
  const b=e.target.closest('[data-ate]');if(!b)return;
  const d=b.dataset.ate;
  if(d===today())setCheck(d,{ate:!ateOn(d)});
  drawMeals();
  const again=$('mealsBody').querySelector('[data-ate]');if(again)again.focus({preventScroll:true});
});

// ---------- Train ----------
function renderTrain(){
  const sch=currentPlan(),t=today();
  if(selN===null)selN=(sch.find(x=>isDone(x.n)&&x.date===t)||nextSession()).n; // the one done today, or the next
  const it=schedule()[selN]||sessionAt(selN), old=selN<OLD, s=S.sessions[selN]||{sets:{},done:false,note:''};
  const w=WORKOUTS[it.workout], into=w.into||[];
  // [which set in the data, its label]. The current plan logs only the working set, which is the second one.
  const rows=!old?[[1,'Working set']]:it.phase===1?[[0,'Set 1'],[1,'Set 2']]:[[0,'Warm-up'],[1,'Working set']];
  const last=lastTrained();
  const gap=last?diffDays(last,t):null;
  const warn=(gap!==null&&gap<2&&!s.done)?`<span class="tag warn">Only ${gap} day(s) since your last completed session. Rest longer if you're still sore.</span>`:'';
  const rx=!old
    ?'Heavy Duty: 1 working set per exercise, taken to momentary muscle failure. Use a weight you can control on every rep.'
    :it.phase===1
    ?'Learning phase: 2 working sets per exercise, 8–10 reps, stopping about 2 reps short of failure. Priority is form and full range of motion.'
    :'Heavy Duty phase: 1 warm-up set, then 1 working set per exercise taken to momentary muscle failure. Use a weight you can control on every rep.';
  const stalled=ex=>{const a=advice(ex,selN);return !!a&&!a.up;}; // only advice: the button does the same
  const exercise=ex=>{
    const v=s.sets[ex]||{}, hint=(key,none)=>{const x=lastFor(ex,selN,key);return x!=null?'last '+esc(x):none;};
    return `<div class="ex">${old?`<b>${esc(ex)}</b>`:`<div class="exHead"><span><b>${esc(ex)}</b> <span class="muted">· ${w.reps} reps</span></span>
      <button type="button" class="g" data-tempo="${esc(ex)}" aria-label="${stalled(ex)?'Train anyway: start':'Start'} the tempo counter for ${esc(ex)}">${stalled(ex)?'Train anyway':'Start'}</button></div>${adviceLine(ex)}${(w.warm||[]).includes(ex)?`<div class="muted" data-warm="${esc(ex)}">${warmUpText(ex,selN)}</div>`:''}`}
      <div class="row" style="margin-top:8px">${rows.map(([i,lb])=>`<div class="set">
        <span class="muted" style="width:82px">${lb}</span>
        <input type="number" min="0" step="0.5" placeholder="${hint(i+'-w','kg')}" value="${esc(v[i+'-w']??'')}" data-ex="${esc(ex)}" data-k="${i}-w" style="width:110px">
        <input type="number" min="0" placeholder="${hint(i+'-r','reps')}" value="${esc(v[i+'-r']??'')}" data-ex="${esc(ex)}" data-k="${i}-r" style="width:110px">
        <span class="gap" style="width:12px"></span></div>`).join('')}
      </div></div>`;
  };
  const body=w.ex.map((ex,i)=>into.includes(ex)
    ?`<div class="pair">${exercise(ex)}<div class="then">↓ Straight into, no rest</div>`
    :exercise(ex)+(into.includes(w.ex[i-1])?'</div>':'')).join('');
  $('tab-train').innerHTML=`
  <div class="card">
    <div class="row" style="justify-content:space-between">
      <div>${old?'<span class="tag warn">Previous plan</span> ':''}<b>Session ${it.no}${old?' of 36':''}</b> · ${it.date} · ${WORKOUTS[it.workout].name} · Week ${it.week}${old?', Phase '+it.phase:''}${warmTag(selN)}</div>
      ${s.done?'<span class="tag done">Completed</span>':''}
    </div>
    <div class="row" style="margin-top:10px">
      <label class="muted">Choose session</label>
      <select id="pick">${(old?[it,...sch]:sch).map(x=>`<option value="${x.n}" ${x.n===selN?'selected':''}>${x.n<OLD?'Previous plan · ':''}${x.no} · ${x.date} · ${WORKOUTS[x.workout].name}${S.sessions[x.n]&&S.sessions[x.n].done?' ✓':''}</option>`).join('')}</select>
      ${warn}
    </div>
  </div>
  <div class="card">
    ${old?'':'<p style="margin-top:0"><b>Warm-up:</b> 5 easy minutes on the bike or treadmill.</p>'}
    <p class="muted" style="margin-top:0">${rx}</p>
    ${body}
    <div style="margin-top:12px">${noteButton('train',s.note)}</div>
    <label class="tick"><input type="checkbox" id="warmUp" ${isWarmUp(selN)?'checked':''}>Warm-up week, not Heavy Duty</label>
    <div class="row" style="margin-top:12px"><button class="p" id="doneBtn">${s.done?'Mark as not done':'Save and mark session done'}</button></div>
  </div>`;
}
// Updates an exercise's warm-up line after its weight changed.
function drawWarmUp(ex){
  const line=[...document.querySelectorAll('#tab-train [data-warm]')].find(x=>x.dataset.warm===ex);
  if(line)line.textContent=warmUpText(ex,selN);
}
$('tab-train').addEventListener('input',e=>{
  const el=e.target;
  if(el.dataset.ex){const s=sess(selN);s.sets[el.dataset.ex]=s.sets[el.dataset.ex]||{};s.sets[el.dataset.ex][el.dataset.k]=el.value;save();drawWarmUp(el.dataset.ex);}
});
$('tab-train').addEventListener('change',e=>{
  if(e.target.id==='pick'){selN=+e.target.value;renderTrain();}
  if(e.target.id==='warmUp'){sess(selN).warmUp=e.target.checked;save();renderTrain();$('warmUp').focus({preventScroll:true});}
});
$('tab-train').addEventListener('click',e=>{
  const box=e.target.closest('[data-lift]');if(box){openLift(box);return;}
  if(e.target.id==='doneBtn'){const s=sess(selN);s.done=!s.done;s.doneOn=s.done?today():null;save();renderTrain();}
});

// ---------- Rest ----------
function renderRest(){
  const r=S.recovery[restDate]||{};
  const avg=avgSleep();
  const last=lastTrained();
  const since=last?diffDays(last,today()):null;
  $('tab-rest').innerHTML=`
  <div class="card row"><label class="muted">Day</label>${dateButton('restDay',restDate,'Day')}</div>
  <div class="card"><div class="grid">
    <label class="stat"><small>Sleep (hours)</small><input type="number" step="0.5" min="0" data-r="sleep" value="${esc(r.sleep??'')}" style="width:100%"></label>
    <label class="stat"><small>Water (litres)</small><input type="number" step="0.1" min="0" data-r="water" value="${esc(r.water??'')}" style="width:100%"></label>
    <label class="stat"><small>Soreness (0 = none, 5 = severe)</small><input type="number" min="0" max="5" data-r="sore" value="${esc(r.sore??'')}" style="width:100%"></label>
    <label class="stat"><small>Body weight (kg)</small><input type="number" step="0.1" min="0" data-r="weight" value="${esc(r.weight??'')}" style="width:100%"></label>
  </div>
  <div style="margin-top:12px">${noteButton('rest',r.notes)}</div>
  </div>
  <div class="card"><div class="grid">
    <div class="stat"><small>Days since last completed session</small><b>${since??'–'}</b></div>
    <div class="stat"><small>Avg sleep, last 7 days</small><b>${avg}${avg!=='–'?' h':''}</b></div>
    <div class="stat"><small>Rest between sessions in plan</small><b>2+ days</b></div>
  </div></div>`;
}
$('tab-rest').addEventListener('change',e=>{if(e.target.id==='restDay'){restDate=e.target.value||today();renderRest();}});
$('tab-rest').addEventListener('input',e=>{
  const k=e.target.dataset.r;if(!k)return;
  S.recovery[restDate]=S.recovery[restDate]||{};S.recovery[restDate][k]=e.target.value;save();
});

// ---------- Plan ----------
function renderPlan(){
  const sch=currentPlan(),t=today();
  const logged=schedule().slice(0,OLD).filter(x=>{const s=S.sessions[x.n];return s&&(s.done||s.note||Object.keys(s.sets||{}).length);});
  const done=doneCount(), next=nextSession();
  const rows=sch.map(x=>({date:x.date,row:`<tr data-go="${x.n}" style="cursor:pointer"><td>${x.no}</td><td>${x.date}</td><td>${x.week}</td><td>${WORKOUTS[x.workout].name}</td><td>${isDone(x.n)?'<span class="tag done">Done</span>':'<span class="tag">Upcoming</span>'}${S.sessions[x.n]?warmTag(x.n):''}</td></tr>`}));
  // A skipped day, unless a workout was done that day after all.
  for(const [d,g] of Object.entries(S.gymDays))if(g.choice==='skipping'&&!Object.values(S.sessions).some(s=>s.done&&s.doneOn===d))
    rows.push({date:d,row:`<tr><td>–</td><td>${d}</td><td>${weekOf(d)}</td><td>${WORKOUTS[sessionAt(g.n).workout].name}</td><td><span class="tag warn">Skipped</span></td></tr>`});
  rows.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
  $('tab-plan').innerHTML=`
  <div class="card row">
    <label class="muted">Plan start date</label>${dateButton('startDay',S.splitStart,'Plan start date')}
    <span class="muted">The plan starts on the first Mon, Wed or Fri from this day. Changing it moves the workouts you have not done yet.</span>
  </div>
  <div class="card"><div class="grid">
    <div class="stat"><small>Sessions done</small><b>${done}</b></div>
    <div class="stat"><small>Next session</small><b>${next.date}</b></div>
    <div class="stat"><small>Next check-in</small><b>${S.checkIn}</b></div>
  </div></div>
  <div class="card"><table>
    <tr><th>#</th><th>Date</th><th>Week</th><th>Workout</th><th>Status</th></tr>
    ${rows.map(x=>x.row).join('')}
  </table></div>
  ${logged.length?`<details class="card"><summary>Previous plans</summary><table>
    <tr><th>#</th><th>Date</th><th>Workout</th><th>Status</th></tr>
    ${logged.map(x=>{const s=S.sessions[x.n];
      return `<tr data-go="${x.n}" style="cursor:pointer"><td>${x.no}</td><td>${s.doneOn||x.date}</td><td>${WORKOUTS[x.workout].name}</td><td>${s.done?'<span class="tag done">Done</span>':'<span class="tag">Not finished</span>'}${warmTag(x.n)}</td></tr>`;}).join('')}
  </table></details>`:''}
  <div class="card row">
    ${IN_APK?'':'<button class="g" id="exp">Export backup (JSON)</button>'}
    <label class="g">Import backup<input type="file" id="imp" accept="application/json" hidden></label>
    <button class="g" id="reset" style="margin-left:auto;color:var(--acc)">Reset all data</button>
  </div>`;
}
$('tab-plan').addEventListener('change',e=>{
  if(e.target.id==='startDay'&&e.target.value){S.splitStart=nextGymDay(e.target.value);S.checkIn=addDays(S.splitStart,CHECK_IN);selN=null;save();renderPlan();}
  if(e.target.id==='imp'&&e.target.files[0]){
    const rd=new FileReader();
    rd.onload=()=>{try{const d=JSON.parse(rd.result);if(!d||typeof d!=='object'||Array.isArray(d))throw 0;
      importBackup(d);renderPlan();}catch(err){alert('That file is not a valid backup.');}};
    rd.readAsText(e.target.files[0]);
  }
});
$('tab-plan').addEventListener('click',e=>{
  const tr=e.target.closest('tr[data-go]');
  if(tr){selN=+tr.dataset.go;document.querySelector('nav [data-tab=train]').click();return;}
  if(e.target.id==='exp'){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(S,null,2)],{type:'application/json'}));
    a.download='mentzer-planner-backup.json';a.click();
  }
  if(e.target.id==='reset')resetAll();
});

// ---------- calendar ----------
// A date button works like a date box: it has a value, and sends "change" when a day is picked.
const showDate=(s,o)=>new Date(s+'T12:00:00').toLocaleDateString(undefined,o);
const DAY_MONTH_YEAR={day:'numeric',month:'short',year:'numeric'}, LONG_DAY={weekday:'long',day:'numeric',month:'short'};
function dateButton(id,value,label){return `<button type="button" class="date" id="${id}" value="${esc(value)}" aria-label="${label}, ${showDate(value,DAY_MONTH_YEAR)}">${showDate(value,DAY_MONTH_YEAR)}</button>`;}
// The date of birth may be empty, and its calendar has lists to jump to a month and year.
const birthButton=v=>`<button type="button" class="date" id="birthDay" value="${esc(v||'')}" aria-label="Date of birth">${v?showDate(v,DAY_MONTH_YEAR):'Choose'}</button>`;
// The week starts on the day the phone's language uses, or Monday if it does not say.
const WEEK_START=(()=>{try{const l=new Intl.Locale(navigator.language);return (l.getWeekInfo?l.getWeekInfo():l.weekInfo).firstDay%7;}catch(e){return 1;}})();
let calFor, calPicked, calDay; // the button's id, its date, and the day the calendar is on
function renderCal(focus){
  const first=calDay.slice(0,8)+'01', next=addDays(first,31).slice(0,8)+'01';
  const blanks=(new Date(first+'T12:00:00').getDay()-WEEK_START+7)%7;
  const sunday='2023-01-01'; // any Sunday, to name the weekdays
  const birth=calFor==='birthDay', options=(list,on)=>list.map(([v,t])=>`<option value="${v}" ${v===on?'selected':''}>${t}</option>`).join('');
  if(birth){
    const year=+today().slice(0,4), two=n=>String(n).padStart(2,'0');
    $('calMonth').innerHTML=`<select id="calM" aria-label="Month">${options([...Array(12)].map((_,i)=>[two(i+1),showDate(`2023-${two(i+1)}-01`,{month:'short'})]),first.slice(5,7))}</select>
      <select id="calY" aria-label="Year">${options([...Array(110)].map((_,i)=>[String(year-i),year-i]),first.slice(0,4))}</select>`;
  }else $('calMonth').textContent=showDate(first,{month:'long',year:'numeric'});
  $('calToday').textContent=birth?'Clear':'Today';
  $('calDays').innerHTML=[...Array(7)].map((_,i)=>`<small>${showDate(addDays(sunday,WEEK_START+i),{weekday:'short'})}</small>`).join('')
    +'<span></span>'.repeat(blanks)
    +[...Array(diffDays(first,next))].map((_,i)=>{const d=addDays(first,i);
      return `<button data-day="${d}" ${birth&&d>today()?'disabled':''} class="${d===calPicked?'on':''} ${d===today()?'now':''}" aria-pressed="${d===calPicked}" aria-label="${showDate(d,{weekday:'long',...DAY_MONTH_YEAR})}">${i+1}</button>`;}).join('');
  if(focus)$('calDays').querySelector(`[data-day="${calDay}"]`).focus();
}
function pickDay(d){
  $('cal').close();
  const b=$(calFor);if(!b)return;
  b.value=d;b.dispatchEvent(new Event('change',{bubbles:true}));
}
document.querySelector('main').addEventListener('click',e=>{
  const b=e.target.closest('button.date');if(!b)return;
  calFor=b.id;calPicked=b.value;calDay=b.value||'2000-01-01';
  $('cal').showModal();renderCal(true);
});
$('cal').addEventListener('click',e=>{
  const {day,move}=e.target.dataset;
  if(day)pickDay(day);
  else if(move){calDay=addDays(calDay.slice(0,8)+'01',move>0?31:-1).slice(0,8)+'01';renderCal();}
  else if(e.target.id==='calToday')pickDay(calFor==='birthDay'?'':today());
  else if(e.target.id==='calClose')$('cal').close();
  else if(e.target===$('cal')){ // a tap outside the calendar, not on its edge
    const r=$('cal').getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('cal').close();
  }
});
$('cal').addEventListener('change',e=>{
  const id=e.target.id;calDay=`${$('calY').value}-${$('calM').value}-01`;
  renderCal();$(id).focus();
});
$('cal').addEventListener('keydown',e=>{
  const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
  if(!step||!e.target.dataset.day)return;
  e.preventDefault();calDay=addDays(e.target.dataset.day,step);renderCal(true);
});

// ---------- notes ----------
// The page shows the start of the note. Tapping it opens the note on its own screen, which saves as you type.
const NOTE_HINT={train:'How did it feel? Notes',rest:'Notes (joints, energy, mood, injuries)'};
const noteText=(kind,text)=>text?`<span>${esc(text)}</span>`:`<span class="muted">${NOTE_HINT[kind]}</span>`;
const noteButton=(kind,text)=>`<button type="button" class="note" data-note="${kind}">${noteText(kind,text)}</button>`;
let noteKind, noteFor; // 'train' or 'rest', and the session number or date the open note belongs to
document.querySelector('main').addEventListener('click',e=>{
  const b=e.target.closest('[data-note]');if(!b)return;
  noteKind=b.dataset.note;noteFor=noteKind==='train'?selN:restDate;
  const box=$('noteText'), r=(noteKind==='train'?S.sessions:S.recovery)[noteFor]||{};
  box.value=(noteKind==='train'?r.note:r.notes)||'';box.placeholder=NOTE_HINT[noteKind];
  fitNote();$('noteBox').showModal();
  box.focus();box.setSelectionRange(box.value.length,box.value.length);
});
$('noteText').addEventListener('input',e=>{
  if(noteKind==='train')sess(noteFor).note=e.target.value;
  else (S.recovery[noteFor]=S.recovery[noteFor]||{}).notes=e.target.value;
  save();
});
$('noteBack').addEventListener('click',()=>$('noteBox').close());
$('noteBox').addEventListener('close',()=>{
  const b=document.querySelector(`[data-note=${noteKind}]`);
  if(b)b.innerHTML=noteText(noteKind,$('noteText').value);
  renderWhenFree(); // in sync.js: shows anything that arrived from the database meanwhile
});
// Keeps the note, or the tempo counter's weight box, above the phone's keyboard.
function fitNote(box=$('noteBox')){
  const v=window.visualViewport;if(!v)return;
  box.style.height=v.height+'px';box.style.top=v.offsetTop+'px';
}
if(window.visualViewport)for(const e of ['resize','scroll'])visualViewport.addEventListener(e,()=>{for(const id of ['noteBox','tempo'])if($(id).open)fitNote($(id));});

// ---------- today's workout ----------
// On a gym day, opening the app asks: going or skipping? Closing it without an answer asks again next time.
let askN; // the session the open pop-up is about
let askingAte=false; // true while the pop-up asks about eating instead
function askable(){ // today's workout, or null if there is nothing to ask
  const t=today(), next=nextSession();
  return next.date===t&&!answer(t)?next:null;
}
// The lifts that make the pop-up offer one more rest day: those in session x that have just stalled.
// Once per stall: not after this session was already moved, and not again while the same stall goes on.
function restFor(x){
  if(Object.values(S.gymDays).some(g=>g.n===x.n&&g.choice==='skipping'))return [];
  return WORKOUTS[x.workout].ex.filter(ex=>(advice(ex,x.n)||{}).flat===2);
}
function drawAsk(skip){
  const x=askable(), name=WORKOUTS[x.workout].name;askN=x.n;askingAte=false;$('askHead').textContent="Today's workout";
  const stalled=restFor(x), rest=stalled.length>0, moved=nextGymDay(addDays(today(),1)), REST='Rest one more day';
  const names=stalled.length>1?stalled.slice(0,-1).join(', ')+' and '+stalled[stalled.length-1]:stalled[0];
  $('askBody').innerHTML=skip
    ?`<h2>${rest?REST:'Skip today'}?</h2><p class="muted">${name} moves to ${showDate(moved,LONG_DAY)}. You can't undo this.</p>
      <div class="row"><button class="p" data-ask="skipping">${rest?REST:'Skip today'}</button><button class="g" data-ask="back">Back</button></div>`
    :`<h2>${name}</h2><p class="muted">Session ${x.no} · Week ${x.week}</p>
      ${rest?`<p class="stall">${esc(names)} ${stalled.length>1?'have':'has'} stalled. One more rest day moves this workout to ${showDate(moved,{weekday:'long'})}.</p>${bodyWeightLine()}`:''}
      <div class="row"><button class="p" data-ask="going">Going</button><button class="g" data-ask="skip">${rest?REST:'Skipping'}</button></div>`;
}
function askToday(){
  refreshAsk();
  if(document.querySelector('dialog[open]')||!askable())return;
  drawAsk();$('ask').showModal();
}
// The answer may arrive from another device, or the day may end, while the pop-up is open.
function refreshAsk(){
  if(!$('ask').open||askingAte)return;
  const x=askable();
  if(!x)$('ask').close();else if(x.n!==askN)drawAsk();
}
$('ask').addEventListener('click',e=>{
  const choice=e.target.dataset.ask, x=askable();
  if(e.target===$('ask')||e.target.id==='askClose')return closeAsk(); // the ✕, or a tap outside
  if(!choice)return;
  if(askingAte){setCheck(today(),{ate:choice==='ate',n:askN});closeAsk();return;}
  if(!x||x.n!==askN)return refreshAsk();
  if(choice==='skip'||choice==='back'){drawAsk(choice==='skip');return;}
  S.gymDays[today()]={n:x.n,choice};save();
  if(choice==='going'){ // Train opens behind the question about eating
    selN=x.n;document.querySelector('nav [data-tab=train]').click();scrollTo(0,0);
    if(typeof ateOn(today())==='boolean')$('ask').close();else drawAte(x.n);
    return;
  }
  $('ask').close();
  renderLater=true;renderWhenFree(); // in sync.js: shows the new dates
});
// "Did you eat in the last two hours?" comes after Going, or else at the first Start in Train.
function drawAte(n){
  askN=n;askingAte=true;
  $('askHead').textContent=WORKOUTS[sessionAt(n).workout].name;
  $('askBody').innerHTML=`<h2 class="ate">Did you eat in the last two hours?</h2>
    <div class="row"><button class="p" data-ask="ate">Yes</button><button class="g" data-ask="notAte">No</button></div>`;
}
let ateThen=null, ateAsked=''; // what to do after the question, and the day Start last asked it
function askAte(n,then){
  const t=today();
  if(isDone(n)||typeof ateOn(t)==='boolean'||ateAsked===t)return then();
  ateAsked=t;ateThen=then;
  drawAte(n);$('ask').showModal();
}
// Closing it without an answer goes on too, and saves nothing.
function closeAsk(){$('ask').close();afterAsk();}
function afterAsk(){askingAte=false;const then=ateThen;ateThen=null;if(then)then();}
$('ask').addEventListener('close',()=>{if(!$('ask').open)afterAsk();}); // closed with the phone's Back button or Esc

// ---------- nav ----------
$('menuBtn').addEventListener('click',()=>$('menu').showModal());
$('menu').addEventListener('click',e=>{if(e.target===$('menu'))$('menu').close();}); // a tap outside the panel
$('nav').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  $('menu').close();
  if(cur==='train'&&selN<OLD)selN=null; // so Train never reopens on a session of a previous plan
  cur=b.dataset.tab;
  document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x===b));
  ['home','train','muscles','rest','plan','profile','settings'].forEach(t=>$('tab-'+t).classList.toggle('hidden',t!==cur));
  renderCurrent();
});
function renderCurrent(){({home:renderHome,train:renderTrain,muscles:renderMuscles,rest:renderRest,plan:renderPlan,profile:renderProfile,settings:renderSettings})[cur]();}

load();
renderHome();
askToday();

// ---------- installed app ----------
// sw.js keeps a copy of the website on the device, so it opens with no internet. The APK has its files built in.
if(!IN_APK&&'serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{}); // without it, the app still works online
// The phone's Back button: stop the tempo counter or the rest, close the menu, calendar, note or pop-up, then go to the Dashboard, then leave the app.
if(IN_APK){
  const phone=Capacitor.registerPlugin('App');
  phone.addListener('backButton',()=>{
    const open=document.querySelector('dialog[open]');
    if(open&&open.id==='tempo')backFromTempo(); // in tempo.js: stops the count first, then closes and ends the rest
    else if(open)open.close();
    else if(cur!=='home'){document.querySelector('nav [data-tab=home]').click();scrollTo(0,0);}
    else phone.minimizeApp();
  });
}
