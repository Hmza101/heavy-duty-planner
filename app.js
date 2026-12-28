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
  Legs:{name:'Legs',ex:['Leg Extension','Leg Press','Leg Curl','Standing Calf Raise','Cable Crunch']}
};
// Cardio after a session (optional). The key is what the database's cardio_machine column says.
const CARDIO={bike:'Stationary bike',treadmill:'Treadmill'};
const isMachine=m=>Object.prototype.hasOwnProperty.call(CARDIO,m);
// Cardio distance in km, added up over the given sessions.
const cardioKm=list=>list.reduce((a,it)=>{const c=S.sessions[it.n]&&S.sessions[it.n].cardio;return a+(c&&+c.km>0?+c.km:0);},0);
const km=n=>(Math.round(n*100)/100)+' km';
// True inside the Android app (the APK), false on the website.
const IN_APK=!!(window.Capacitor&&window.Capacitor.isNativePlatform());
const DAY=864e5;
const OLD=36;                  // sessions 0-35 are the previous plan, kept as history
const PLAN_START='2026-12-28'; // the current plan's first day, until the owner changes it
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function iso(d){const z=new Date(d.getTime()-d.getTimezoneOffset()*6e4);return z.toISOString().slice(0,10);}
const today=()=>iso(new Date());
function addDays(s,n){const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return iso(d);}
function diffDays(a,b){return Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/DAY);}

// ---------- state ----------
let S;
let cur='home', selN=null, eatDate=today(), restDate=today();
const blank=()=>({start:today(),planStart:today()>PLAN_START?today():PLAN_START,protein:150,sessions:{},food:{},recovery:{},profile:{}});
function load(){try{S=JSON.parse(localStorage.getItem(KEY))||blank();}catch(e){S=blank();}
  S.planStart=S.planStart||PLAN_START;S.sessions=S.sessions||{};S.food=S.food||{};S.recovery=S.recovery||{};S.profile=S.profile||{};}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}
  trackChanges();} // in sync.js: queues whatever changed for the database
function sess(n){if(!S.sessions[n])S.sessions[n]={sets:{},done:false,note:''};S.sessions[n].sets=S.sessions[n].sets||{};return S.sessions[n];}

// Both plans: 12 weeks, 3 sessions a week on days 0, 2, 4 of each week (a rest day between each).
// Phase 1 = full body, learning. Phase 2 = Heavy Duty.
// Previous plan (n 0-35): workouts A and B alternate, phase 1 is weeks 1-2.
// Current plan (n 36-71): phase 1 is one full body week, then push, pull, legs.
let made=[], madeFor='';
function schedule(){ // every session of both plans, so schedule()[n] is session n
  const key=S.start+' '+S.planStart;
  if(key===madeFor)return made;
  const plan=(from,start,learning,workout)=>[...Array(36)].map((_,i)=>{
    const w=Math.floor(i/3);
    return {n:from+i,no:i+1,week:w+1,phase:w<learning?1:2,date:addDays(start,w*7+[0,2,4][i%3]),workout:workout(i)};
  });
  made=[...plan(0,S.start,2,i=>i%2?'B':'A'),
    ...plan(OLD,S.planStart,1,i=>i<3?(i%2?'Full Body B':'Full Body A'):['Push','Pull','Legs'][i%3])];
  madeFor=key;
  return made;
}
const currentPlan=()=>schedule().slice(OLD);
function lastFor(ex,n){for(let k=n-1;k>=0;k--){const x=S.sessions[k];if(x&&x.sets&&x.sets[ex]&&Object.keys(x.sets[ex]).length)return x.sets[ex];}return null;}

// The latest day a session was actually marked done (not its planned date).
function lastTrained(){return Object.values(S.sessions).filter(x=>x&&x.done&&x.doneOn).map(x=>x.doneOn).sort().pop()||null;}

// ---------- Dashboard ----------
const nextSession=()=>currentPlan().find(x=>x.date>=today()&&!(S.sessions[x.n]&&S.sessions[x.n].done))||null;
const doneCount=()=>currentPlan().filter(x=>S.sessions[x.n]&&S.sessions[x.n].done).length;
function avgSleep(){
  const sl=[...Array(7)].map((_,i)=>S.recovery[addDays(today(),-i)]).filter(x=>x&&x.sleep).map(x=>+x.sleep);
  return sl.length?(sl.reduce((a,b)=>a+b,0)/sl.length).toFixed(1):'–';
}
function foodTotals(date){
  const list=S.food[date]||[], sum=k=>list.reduce((a,x)=>a+(+x[k]||0),0), tp=sum('protein');
  return {tk:sum('kcal'),tp,pct:Math.min(100,Math.round(tp/(S.protein||1)*100))};
}
// Pages are redrawn from scratch, so each bar is drawn at its last length and then glides to the new one.
const barAt={};
const bar=(id,p)=>`<div class="bar"><div data-bar="${id}" data-to="${p}" style="width:${barAt[id]||0}%"></div></div>`;
function moveBars(){
  document.querySelectorAll('main section:not(.hidden) [data-bar]').forEach(b=>{
    b.offsetWidth; // makes the browser draw the old length first
    b.style.width=(barAt[b.dataset.bar]=b.dataset.to)+'%';
  });
}
function renderHome(){
  const t=today(), total=currentPlan().length, done=doneCount(), next=nextSession();
  const day=diffDays(S.planStart,t), week=Math.min(12,Math.floor(day/7)+1);
  const {tk,tp,pct}=foodTotals(t), avg=avgSleep(), last=lastTrained();
  const weighed=Object.keys(S.recovery).filter(d=>S.recovery[d]&&S.recovery[d].weight).sort().pop();
  const when=next&&(next.date===t?'Today':next.date===addDays(t,1)?'Tomorrow':showDate(next.date,{weekday:'long',day:'numeric',month:'short'}));
  $('tab-home').innerHTML=`
  <div class="card go" data-open="${next?'train':'plan'}">
    <small>Next session</small>
    ${next?`<h2>${when} · ${WORKOUTS[next.workout].name}</h2>
    <div class="muted">Session ${next.no} of ${total} · Week ${next.week}, Phase ${next.phase}</div>
    <button class="p" style="margin-top:12px">Open in Train</button>`
    :`<h2>${done===total?'All sessions done':'No sessions left in the plan'}</h2>
    <button class="p" style="margin-top:12px">Open Plan</button>`}
  </div>
  <button class="card go" data-open="plan">
    <small>Programme progress</small>
    <div class="grid">
      <div class="stat"><small>Sessions done</small><b>${done} / ${total}</b>${bar('sessions',done/total*100)}</div>
      <div class="stat"><small>${day<0?'Starts':'Week'}</small><b>${day<0?showDate(S.planStart,{day:'numeric',month:'short'}):week+' / 12'}</b></div>
    </div>
  </button>
  <button class="card go" data-open="train">
    <small>Cardio</small>
    <div class="grid">
      <div class="stat"><small>Distance this week</small><b>${day<0?'–':km(cardioKm(currentPlan().filter(x=>x.week===week)))}</b></div>
    </div>
  </button>
  <button class="card go" data-open="eat">
    <small>Today's food</small>
    <div class="grid">
      <div class="stat"><small>Calories</small><b>${tk}</b></div>
      <div class="stat"><small>Protein</small><b>${tp} / ${S.protein} g</b>${bar('protein',pct)}</div>
    </div>
  </button>
  <button class="card go" data-open="rest">
    <small>Recovery</small>
    <div class="grid">
      <div class="stat"><small>Days since last completed session</small><b>${last?diffDays(last,t):'–'}</b></div>
      <div class="stat"><small>Avg sleep, last 7 days</small><b>${avg}${avg!=='–'?' h':''}</b></div>
      <div class="stat"><small>Latest body weight</small><b>${weighed?esc(S.recovery[weighed].weight)+' kg':'–'}</b></div>
    </div>
  </button>`;
  moveBars();
}
$('tab-home').addEventListener('click',e=>{
  const card=e.target.closest('[data-open]');if(!card)return;
  const next=nextSession(), tab=card.dataset.open;
  if(tab==='train'&&next)selN=next.n;
  if(tab==='eat')eatDate=today();
  if(tab==='rest')restDate=today();
  document.querySelector(`nav [data-tab=${tab}]`).click();
  scrollTo(0,0);
});
// The app may have been left open since yesterday.
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&cur==='home')renderHome();});

// ---------- Train ----------
function renderTrain(){
  const sch=currentPlan(),t=today();
  if(selN===null){const d=sch.find(s=>s.date===t)||sch.find(s=>s.date>t)||sch[sch.length-1];selN=d.n;}
  const it=schedule()[selN], old=selN<OLD, s=S.sessions[selN]||{sets:{},done:false,note:''}, c=s.cardio||{};
  const labels=it.phase===1?['Set 1','Set 2']:['Warm-up','Working set'];
  const last=lastTrained();
  const gap=last?diffDays(last,t):null;
  const warn=(gap!==null&&gap<2&&!s.done)?`<span class="tag warn">Only ${gap} day(s) since your last completed session. Rest longer if you're still sore.</span>`:'';
  const rx=it.phase===1
    ?'Learning phase: 2 working sets per exercise, 8–10 reps, stopping about 2 reps short of failure. Priority is form and full range of motion.'
    :'Heavy Duty phase: 1 warm-up set, then 1 working set per exercise taken to momentary muscle failure. Use a weight you can control on every rep.';
  const body=WORKOUTS[it.workout].ex.map(ex=>{
    const v=s.sets[ex]||{}, pv=lastFor(ex,selN)||{};
    return `<div class="ex"><b>${esc(ex)}</b>
      <div class="row" style="margin-top:8px">${labels.map((lb,i)=>`<div class="set">
        <span class="muted" style="width:82px">${lb}</span>
        <input type="number" min="0" step="0.5" placeholder="${pv[i+'-w']!=null?'last '+esc(pv[i+'-w']):'kg'}" value="${esc(v[i+'-w']??'')}" data-ex="${esc(ex)}" data-k="${i}-w" style="width:110px">
        <input type="number" min="0" placeholder="${pv[i+'-r']!=null?'last '+esc(pv[i+'-r']):'reps'}" value="${esc(v[i+'-r']??'')}" data-ex="${esc(ex)}" data-k="${i}-r" style="width:110px">
        <span class="gap" style="width:12px"></span></div>`).join('')}
      </div></div>`;
  }).join('');
  $('tab-train').innerHTML=`
  <div class="card">
    <div class="row" style="justify-content:space-between">
      <div>${old?'<span class="tag warn">Previous plan</span> ':''}<b>Session ${it.no} of ${sch.length}</b> · ${it.date} · ${WORKOUTS[it.workout].name} · Week ${it.week}, Phase ${it.phase}</div>
      ${s.done?'<span class="tag done">Completed</span>':''}
    </div>
    <div class="row" style="margin-top:10px">
      <label class="muted">Choose session</label>
      <select id="pick">${(old?[it,...sch]:sch).map(x=>`<option value="${x.n}" ${x.n===selN?'selected':''}>${x.n<OLD?'Previous plan · ':''}${x.no} · ${x.date} · ${WORKOUTS[x.workout].name}${S.sessions[x.n]&&S.sessions[x.n].done?' ✓':''}</option>`).join('')}</select>
      ${warn}
    </div>
  </div>
  <div class="card">
    <p class="muted" style="margin-top:0">${rx}</p>
    ${body}
    <div class="ex"><b>Cardio</b> <span class="muted">· optional</span>
      <div class="row" style="margin-top:8px">
        <select data-c="machine" aria-label="Cardio machine">
          <option value="" ${!isMachine(c.machine)?'selected':''}>Machine</option>
          ${Object.entries(CARDIO).map(([k,name])=>`<option value="${k}" ${c.machine===k?'selected':''}>${name}</option>`).join('')}
        </select>
        <input type="number" min="0" placeholder="minutes" aria-label="Cardio minutes" value="${esc(c.minutes??'')}" data-c="minutes" style="width:110px">
        <input type="number" min="0" step="0.01" placeholder="km" aria-label="Cardio distance in km" value="${esc(c.km??'')}" data-c="km" style="width:110px">
      </div>
    </div>
    <div style="margin-top:12px">${noteButton('train',s.note)}</div>
    <div class="row" style="margin-top:12px"><button class="p" id="doneBtn">${s.done?'Mark as not done':'Save and mark session done'}</button></div>
  </div>`;
}
$('tab-train').addEventListener('input',e=>{
  const el=e.target;
  if(el.dataset.ex){const s=sess(selN);s.sets[el.dataset.ex]=s.sets[el.dataset.ex]||{};s.sets[el.dataset.ex][el.dataset.k]=el.value;save();}
  if(el.dataset.c){ // cardio: kept only while something in it is filled in
    const s=sess(selN), c=s.cardio=s.cardio||{machine:'',minutes:'',km:''};
    c[el.dataset.c]=el.value;
    if(!c.machine&&!c.minutes&&!c.km)delete s.cardio;
    save();
  }
});
$('tab-train').addEventListener('change',e=>{if(e.target.id==='pick'){selN=+e.target.value;renderTrain();}});
$('tab-train').addEventListener('click',e=>{
  if(e.target.id==='doneBtn'){const s=sess(selN);s.done=!s.done;s.doneOn=s.done?today():null;save();renderTrain();}
});

// ---------- Eat ----------
function renderEat(){
  const list=S.food[eatDate]||[];
  const {tk,tp,pct}=foodTotals(eatDate);
  $('tab-eat').innerHTML=`
  <div class="card row">
    <label class="muted">Day</label>${dateButton('eatDay',eatDate,'Day')}
    <label class="muted" style="margin-left:auto">Protein target (g)</label><input type="number" id="protT" value="${S.protein}" style="width:100px">
  </div>
  <div class="card"><div class="grid">
    <div class="stat"><small>Calories logged</small><b>${tk}</b></div>
    <div class="stat"><small>Protein logged</small><b>${tp} g</b></div>
    <div class="stat"><small>Protein vs your target</small><b>${pct}%</b>${bar('protein',pct)}</div>
  </div></div>
  <div class="card row">
    <select id="meal"><option>Breakfast</option><option>Lunch</option><option>Dinner</option><option>Snack</option></select>
    <input id="fName" placeholder="Food (e.g. chicken and rice)" style="flex:1;min-width:160px">
    <input id="fKcal" type="number" min="0" placeholder="kcal" style="width:90px">
    <input id="fProt" type="number" min="0" placeholder="protein g" style="width:110px">
    <button class="p" id="addFood">Add</button>
  </div>
  <div class="card">${list.length?`<table>${list.map((x,i)=>`<tr><td>${esc(x.meal)}</td><td>${esc(x.name)}</td><td>${x.kcal||0} kcal</td><td>${x.protein||0} g protein</td><td><button class="g" data-del="${i}">✕</button></td></tr>`).join('')}</table>`:'<span class="muted">Nothing logged for this day yet.</span>'}</div>`;
  moveBars();
}
$('tab-eat').addEventListener('change',e=>{
  if(e.target.id==='eatDay'){eatDate=e.target.value||today();renderEat();}
  if(e.target.id==='protT'){S.protein=+e.target.value||0;save();renderEat();}
});
$('tab-eat').addEventListener('click',e=>{
  if(e.target.id==='addFood'){
    const name=$('fName').value.trim();if(!name)return;
    (S.food[eatDate]=S.food[eatDate]||[]).push({id:newId(),meal:$('meal').value,name,kcal:+$('fKcal').value||0,protein:+$('fProt').value||0});
    save();renderEat();
  }
  if(e.target.dataset.del!==undefined){S.food[eatDate].splice(+e.target.dataset.del,1);save();renderEat();}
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
  const logged=schedule().slice(0,OLD).filter(x=>{const s=S.sessions[x.n];return s&&(s.done||s.note||s.cardio||Object.keys(s.sets||{}).length);});
  const done=doneCount(), next=nextSession();
  $('tab-plan').innerHTML=`
  <div class="card row">
    <label class="muted">Plan start date</label>${dateButton('startDay',S.planStart,'Plan start date')}
    <span class="muted">Changing this shifts all dates. Logged data stays with each session number.</span>
  </div>
  <div class="card"><div class="grid">
    <div class="stat"><small>Sessions done</small><b>${done} / ${sch.length}</b></div>
    <div class="stat"><small>Next session</small><b>${next?next.date:'–'}</b></div>
    <div class="stat"><small>Current phase</small><b>${next?(next.phase===1?'1: Full body':'2: Heavy Duty'):'–'}</b></div>
  </div></div>
  <div class="card"><table>
    <tr><th>#</th><th>Date</th><th>Week</th><th>Phase</th><th>Workout</th><th>Status</th></tr>
    ${sch.map(x=>{const s=S.sessions[x.n];const st=s&&s.done?'<span class="tag done">Done</span>':x.date<t?'<span class="tag warn">Missed?</span>':'<span class="tag">Upcoming</span>';
      return `<tr data-go="${x.n}" style="cursor:pointer"><td>${x.no}</td><td>${x.date}</td><td>${x.week}</td><td>${x.phase}</td><td>${WORKOUTS[x.workout].name}</td><td>${st}</td></tr>`;}).join('')}
  </table></div>
  ${logged.length?`<details class="card"><summary>Previous plan</summary><table>
    <tr><th>#</th><th>Date</th><th>Workout</th><th>Status</th></tr>
    ${logged.map(x=>{const s=S.sessions[x.n];
      return `<tr data-go="${x.n}" style="cursor:pointer"><td>${x.no}</td><td>${s.doneOn||x.date}</td><td>${WORKOUTS[x.workout].name}</td><td>${s.done?'<span class="tag done">Done</span>':'<span class="tag">Not finished</span>'}</td></tr>`;}).join('')}
  </table></details>`:''}
  <div class="card row">
    ${IN_APK?'':'<button class="g" id="exp">Export backup (JSON)</button>'}
    <label class="g">Import backup<input type="file" id="imp" accept="application/json" hidden></label>
    <button class="g" id="reset" style="margin-left:auto;color:var(--acc)">Reset all data</button>
  </div>`;
}
$('tab-plan').addEventListener('change',e=>{
  if(e.target.id==='startDay'&&e.target.value){S.planStart=e.target.value;selN=null;save();renderPlan();}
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
const DAY_MONTH_YEAR={day:'numeric',month:'short',year:'numeric'};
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
// Keeps the note above the phone's keyboard.
function fitNote(){
  const v=window.visualViewport;if(!v)return;
  $('noteBox').style.height=v.height+'px';$('noteBox').style.top=v.offsetTop+'px';
}
if(window.visualViewport)for(const e of ['resize','scroll'])visualViewport.addEventListener(e,()=>{if($('noteBox').open)fitNote();});

// ---------- nav ----------
$('menuBtn').addEventListener('click',()=>$('menu').showModal());
$('menu').addEventListener('click',e=>{if(e.target===$('menu'))$('menu').close();}); // a tap outside the panel
$('nav').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  $('menu').close();
  if(cur==='train'&&selN<OLD)selN=null; // so Train never reopens on a session of the previous plan
  cur=b.dataset.tab;
  document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x===b));
  ['home','train','muscles','eat','rest','plan','profile','settings'].forEach(t=>$('tab-'+t).classList.toggle('hidden',t!==cur));
  renderCurrent();
});
function renderCurrent(){({home:renderHome,train:renderTrain,muscles:renderMuscles,eat:renderEat,rest:renderRest,plan:renderPlan,profile:renderProfile,settings:renderSettings})[cur]();}

load();
renderHome();

// ---------- installed app ----------
// sw.js keeps a copy of the website on the device, so it opens with no internet. The APK has its files built in.
if(!IN_APK&&'serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{}); // without it, the app still works online
// The phone's Back button: close the menu, calendar or note, then go to the Dashboard, then leave the app.
if(IN_APK){
  const phone=Capacitor.registerPlugin('App');
  phone.addListener('backButton',()=>{
    const open=document.querySelector('dialog[open]');
    if(open)open.close();
    else if(cur!=='home'){document.querySelector('nav [data-tab=home]').click();scrollTo(0,0);}
    else phone.minimizeApp();
  });
}
