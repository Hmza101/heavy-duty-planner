// The tempo counter: a full-screen page that counts each rep out loud, so there is no need to look at the phone.
// Opens from the Start button on each exercise in Train. Loaded after app.js.
//
// 3, 2, 1, go, then every rep is 10 seconds: 4 up, 2 hold, 4 down. A beep every second, the phase's word at its
// start, and the rep's number on the last second of Down. The rep counts from the moment its number is spoken.
const PHASES=[{word:'Up',seconds:4},{word:'Hold',seconds:2},{word:'Down',seconds:4}];
const COUNTDOWN=[['3','Three'],['2','Two'],['1','One'],['Go','Go']]; // shown, spoken
const REP=PHASES.reduce((sum,p)=>sum+p.seconds,0);
const tempo={on:false}; // on: counting now. Also ex, n (the session), target, reps, from (when it started), timer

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
// Keeps the screen on while counting. Without it the phone would lock in the middle of a set.
let awake;
async function stayAwake(){
  try{
    const lock=await navigator.wakeLock.request('screen');
    if(tempo.on&&!awake)awake=lock;else lock.release();
  }catch(e){} // not on this phone: the count still works
}
function letSleep(){if(awake)awake.release().catch(()=>{});awake=null;}

function drawTempo(big,small){
  $('tempoBig').textContent=big;$('tempoSmall').textContent=small;$('tempoReps').textContent=tempo.reps;
}
function startTempo(ex){
  Object.assign(tempo,{on:true,ex,n:selN,reps:0,from:performance.now()});
  $('tempoName').textContent=ex;
  $('tempoTarget').textContent=`Target ${WORKOUTS[sessionAt(selN).workout].reps} reps`;
  $('tempoVoice').classList.add('hidden');
  $('tempoStop').classList.remove('hidden');$('tempoClose').classList.add('hidden');$('tempoWeight').classList.add('hidden');
  if(!beeper&&window.AudioContext)beeper=new AudioContext();
  if(beeper)beeper.resume().catch(()=>{});
  fitNote($('tempo'));$('tempo').showModal();$('tempoStop').focus();
  stayAwake();
  tick(0);
}
// Each second is timed from the start, so small delays never add up.
function tick(k){
  const step=tempoStep(k);tempo.reps=step.reps;
  if(step.beep)beep();
  if(step.say)say(step.say);
  drawTempo(step.big,step.small);
  tempo.timer=setTimeout(()=>tick(Math.max(k+1,Math.floor((performance.now()-tempo.from)/1000))),tempo.from+(k+1)*1000-performance.now());
}
// Stops the count, shows the result and fills in the reps. Returns false if it was not counting.
function stopTempo(){
  if(!tempo.on)return false;
  tempo.on=false;clearTimeout(tempo.timer);
  hush();letSleep();if(beeper)beeper.suspend().catch(()=>{});
  drawTempo('Stopped','');
  $('tempoStop').classList.add('hidden');$('tempoClose').classList.remove('hidden');
  if(tempo.reps){logSet('1-r',String(tempo.reps));askWeight();}
  return true;
}
// Saves the working set's reps ('1-r') or weight ('1-w') and shows it in Train, over anything already there.
function logSet(key,value){
  const sets=sess(tempo.n).sets;
  (sets[tempo.ex]=sets[tempo.ex]||{})[key]=value;
  save();
  if(selN!==tempo.n)return;
  const box=[...document.querySelectorAll(`#tab-train [data-k="${key}"]`)].find(x=>x.dataset.ex===tempo.ex);
  if(box)box.value=value;
  drawWarmUp(tempo.ex);
}
// Asks for the weight while it is still on the machine. It can be left empty.
function askWeight(){
  const last=lastFor(tempo.ex,tempo.n,'1-w');
  $('tempoKg').value=sess(tempo.n).sets[tempo.ex]['1-w']??'';
  $('tempoKg').placeholder=last!=null?'last '+last:'kg';
  $('tempoWeight').classList.remove('hidden');
}
// Back: the first one stops the count, the next one closes the page.
function backFromTempo(){if(!stopTempo())$('tempo').close();}

$('tab-train').addEventListener('click',e=>{
  const b=e.target.closest('[data-tempo]');if(b)startTempo(b.dataset.tempo);
});
$('tempoKg').addEventListener('input',e=>logSet('1-w',e.target.value));
$('tempoStop').addEventListener('click',stopTempo);
$('tempoBack').addEventListener('click',backFromTempo);
$('tempoClose').addEventListener('click',()=>$('tempo').close());
$('tempo').addEventListener('cancel',e=>{e.preventDefault();backFromTempo();}); // the Esc key
$('tempo').addEventListener('close',()=>{stopTempo();renderWhenFree();}); // in sync.js: shows anything that arrived meanwhile
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopTempo();});
