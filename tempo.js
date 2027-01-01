// The tempo counter: a full-screen page that counts each rep out loud, so there is no need to look at the phone.
// Opens from the Start button on each exercise in Train. Loaded after app.js.
// After a set it guides me to the next exercise: Go inside a superset, or a minute of rest first.
//
// 3, 2, 1, go, then every rep is 10 seconds: 4 up, 2 hold, 4 down. A beep every second, the phase's word at its
// start, and the rep's number on the last second of Down. The rep counts from the moment its number is spoken.
const PHASES=[{word:'Up',seconds:4},{word:'Hold',seconds:2},{word:'Down',seconds:4}];
const COUNTDOWN=[['3','Three'],['2','Two'],['1','One'],['Go','Go']]; // shown, spoken
const REP=PHASES.reduce((sum,p)=>sum+p.seconds,0);
const REST=60; // seconds of rest after a superset or a single exercise
// on: counting now. restEnds: when the rest is over, 0 when not resting. Also ex, n (the session), reps,
// from (when the count started), next (the exercise after this one, or null), up (the exercise that Start on the
// notification begins, or null), and timer and due (the next step).
const tempo={on:false,restEnds:0};

// What happens on second k, counted from 0 at the tap on Start.
function tempoStep(k){
  if(k<COUNTDOWN.length)return {big:COUNTDOWN[k][0],small:k<COUNTDOWN.length-1?'Get ready':'',say:COUNTDOWN[k][1],reps:0,beep:false};
  const i=k-COUNTDOWN.length, reps=Math.floor((i+1)/REP);
  let s=i%REP, p=0;
  while(s>=PHASES[p].seconds)s-=PHASES[p++].seconds;
  const last=i%REP===REP-1;
  return {big:PHASES[p].word,small:String(s+1),say:last?String(reps):s?'':PHASES[p].word,reps,beep:true};
}

// ---------- sound ----------
// The APK uses the phone's own voice, through an add-on, because Android gives apps no speech in their web page.
// The website uses the browser's voice.
const phoneVoice=IN_APK?Capacitor.registerPlugin('TextToSpeech'):null;
function noVoice(){if($('tempo').open)$('tempoVoice').classList.remove('hidden');}
function say(text){
  if(phoneVoice){phoneVoice.speak({text,lang:'en-US'}).catch(noVoice);return;}
  if(!window.speechSynthesis)return noVoice();
  const u=new SpeechSynthesisUtterance(text);u.lang='en-US';
  u.onerror=e=>{if(!['interrupted','canceled'].includes(e.error))noVoice();}; // those two: the next word cut it off
  speechSynthesis.cancel();speechSynthesis.speak(u);
}
function hush(){
  if(phoneVoice)phoneVoice.stop().catch(()=>{});
  else if(window.speechSynthesis)speechSynthesis.cancel();
}
let beeper;
function beep(){
  if(!beeper||beeper.state!=='running')return;
  const t=beeper.currentTime, tone=beeper.createOscillator(), level=beeper.createGain();
  tone.frequency.value=880;
  level.gain.setValueAtTime(0,t);level.gain.linearRampToValueAtTime(.15,t+.01);level.gain.linearRampToValueAtTime(0,t+.1);
  tone.connect(level).connect(beeper.destination);tone.start(t);tone.stop(t+.11);
}

// ---------- screen ----------
// Keeps the screen on while counting and resting. Without it the phone would lock in the middle of a set.
let awake;
async function stayAwake(){
  try{
    const lock=await navigator.wakeLock.request('screen');
    if((tempo.on||tempo.restEnds)&&!awake)awake=lock;else lock.release();
  }catch(e){} // not on this phone: the count still works
}
function letSleep(){if(awake)awake.release().catch(()=>{});awake=null;}

function drawTempo(big,small,next=''){
  $('tempoBig').textContent=big;$('tempoSmall').textContent=small;$('tempoNext').textContent=next;$('tempoReps').textContent=tempo.reps;
}
// The parts of the page to show now. The others are hidden.
function showParts(...ids){
  for(const id of ['tempoInfo','tempoWeight','tempoStop','tempoGo','tempoSkip','tempoClose'])$(id).classList.toggle('hidden',!ids.includes(id));
}
function startTempo(ex){
  endRest();
  Object.assign(tempo,{on:true,ex,next:null,n:selN,reps:0,from:Date.now(),up:null});
  $('tempoName').textContent=ex;
  $('tempoTarget').textContent=`Target ${WORKOUTS[sessionAt(selN).workout].reps} reps`;
  $('tempoVoice').classList.add('hidden');
  showParts('tempoInfo','tempoStop');
  if(!beeper&&window.AudioContext)beeper=new AudioContext();
  if(beeper)beeper.resume().catch(()=>{});
  fitNote($('tempo'));if(!$('tempo').open)$('tempo').showModal();$('tempoStop').focus();
  stayAwake();
  tick(0);
}
// Runs a step at a set time. Android slows a hidden page's timers down, so there the notification's pulse calls runDue too.
function later(at,step){
  cancelLater();
  tempo.due={at,step};tempo.timer=setTimeout(runDue,at-Date.now());
}
function cancelLater(){clearTimeout(tempo.timer);tempo.due=null;}
function runDue(){
  const due=tempo.due;if(!due)return;
  if(Date.now()<due.at){later(due.at,due.step);return;}
  cancelLater();due.step();
}
// Each second is timed from the start, so small delays never add up.
function tick(k){
  const step=tempoStep(k), changed=!k||step.reps!==tempo.reps;tempo.reps=step.reps;
  if(changed)note(tempo.ex,'Reps done: '+tempo.reps,String(tempo.reps),'stop',true);
  if(step.beep)beep();
  if(step.say)say(step.say);
  drawTempo(step.big,step.small);
  later(tempo.from+(k+1)*1000,()=>tick(Math.max(k+1,Math.floor((Date.now()-tempo.from)/1000))));
}
// Stops the count, fills in the reps and goes on to what comes next. Returns false if it was not counting.
function stopTempo(){
  if(!tempo.on)return false;
  tempo.on=false;cancelLater();
  hush();letSleep();if(beeper)beeper.suspend().catch(()=>{});
  if(tempo.reps){logSet(tempo.ex,'1-r',String(tempo.reps));afterSet();}
  else{drawTempo('Stopped','');showParts('tempoInfo','tempoClose');tempo.up=tempo.ex;note('Stopped',tempo.ex,'','start');}
  return true;
}
// Saves the working set's reps ('1-r') or weight ('1-w') and shows it in Train, over anything already there.
function logSet(ex,key,value){
  const sets=sess(tempo.n).sets;
  (sets[ex]=sets[ex]||{})[key]=value;
  save();
  if(selN!==tempo.n)return;
  const box=[...document.querySelectorAll(`#tab-train [data-k="${key}"]`)].find(x=>x.dataset.ex===ex);
  if(box)box.value=value;
  drawWarmUp(ex);
}
// A weight box for each of these exercises. They can be left empty.
function askWeights(list){
  $('tempoWeight').innerHTML=list.map(ex=>{
    const last=lastFor(ex,tempo.n,'1-w');
    return `<label>${esc(ex)} <input type="number" min="0" step="0.5" data-weigh="${esc(ex)}" placeholder="${last!=null?'last '+esc(last):'kg'}" value="${esc(sess(tempo.n).sets[ex]['1-w']??'')}"> kg</label>`;
  }).join('');
}

// ---------- rest ----------
// After a set. First exercise of a superset: Go, straight to the second, and its weight is asked later. Otherwise the
// weight boxes, with a minute of rest before the next exercise. Nothing comes after the last one.
function afterSet(){
  const w=WORKOUTS[sessionAt(tempo.n).workout], into=w.into||[], i=w.ex.indexOf(tempo.ex), before=w.ex[i-1];
  tempo.next=w.ex[i+1]||null;
  if(into.includes(tempo.ex)){showNext();sayHere('Go');return;}
  const both=into.includes(before)&&(sess(tempo.n).sets[before]||{})['1-r'];
  askWeights(both?[before,tempo.ex]:[tempo.ex]);
  if(tempo.next)startRest();
  else{$('tempoName').textContent=w.name;drawTempo('','','Workout finished');showParts('tempoInfo','tempoWeight','tempoClose');endNote();}
}
// The next exercise, waiting for Start. After a rest the weight boxes stay, in case I am still typing.
function showNext(weights){
  $('tempoName').textContent='Next exercise';
  drawTempo('Go','',tempo.next);
  showParts('tempoGo',weights?'tempoWeight':'');
  tempo.up=tempo.next;note('Go',tempo.next,'Go','start');
}
// The website is silent while it is not on screen, because browsers do not let it keep time there.
function sayHere(text){if(IN_APK||!document.hidden)say(text);}
// In the APK, a notification keeps the app running while the phone is locked: apk/RestTimer.java and WorkoutService.java.
// button: 'stop', 'start' or none. busy: counting now, so the phone must not sleep.
const restNote=IN_APK?Capacitor.registerPlugin('RestTimer'):null;
function note(title,text,chip,button='',busy=false){if(restNote)restNote.show({title,text,chip,button,busy}).catch(()=>{});}
function endNote(){tempo.up=null;if(restNote)restNote.end().catch(()=>{});}
if(restNote){
  restNote.addListener('pulse',runDue);
  restNote.addListener('button',({name})=>{
    if(name==='stop')stopTempo();
    else if(name==='start'&&tempo.up&&!tempo.on&&$('tempo').open)startTempo(tempo.up);
  });
}
function startRest(){
  tempo.restEnds=Date.now()+REST*1000;
  $('tempoName').textContent='Rest';
  showParts('tempoInfo','tempoWeight','tempoSkip');
  stayAwake();
  restTick();
}
// The time left comes from the clock, so it stays right when the phone was locked.
function restTick(){
  cancelLater();
  const ms=tempo.restEnds-Date.now(), left=Math.ceil(ms/1000);
  if(left<=0){
    if(document.hidden&&!IN_APK)return; // the website moves on when I come back
    const late=left<-1;endRest();showNext(true);if(!late)sayHere('Go');
    return;
  }
  const time=`${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`;
  drawTempo(time,'','Next: '+tempo.next);
  note('Rest '+time,'Next: '+tempo.next,time,'',true);
  if(left<=3)sayHere(['One','Two','Three'][left-1]);
  later(tempo.restEnds-(left-1)*1000,restTick);
}
function endRest(){
  if(!tempo.restEnds)return;
  tempo.restEnds=0;cancelLater();letSleep();
}
// Back: the first one stops the count, the next one closes the page and ends the rest.
function backFromTempo(){if(!stopTempo())$('tempo').close();}

$('tab-train').addEventListener('click',e=>{
  const b=e.target.closest('[data-tempo]');if(b)askAte(selN,()=>startTempo(b.dataset.tempo)); // in app.js: asks about eating first, once a day
});
$('tempoWeight').addEventListener('input',e=>logSet(e.target.dataset.weigh,'1-w',e.target.value));
$('tempoGo').addEventListener('click',()=>startTempo(tempo.next));
$('tempoSkip').addEventListener('click',()=>{endRest();hush();showNext(true);});
$('tempoStop').addEventListener('click',stopTempo);
$('tempoBack').addEventListener('click',backFromTempo);
$('tempoClose').addEventListener('click',()=>$('tempo').close());
$('tempo').addEventListener('cancel',e=>{e.preventDefault();backFromTempo();}); // the Esc key
$('tempo').addEventListener('close',()=>{stopTempo();endRest();hush();endNote();renderWhenFree();}); // in sync.js: shows anything that arrived meanwhile
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(!IN_APK)stopTempo();return;} // the APK keeps counting
  if(tempo.on||tempo.restEnds){awake=null;stayAwake();} // the phone let go of the screen lock meanwhile
  if(tempo.restEnds)restTick();
});
