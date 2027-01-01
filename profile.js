// The Profile page: name and photo, body details, goals, and progress worked out from what is logged.
// Loaded after app.js. S.profile is {name, birth, height, target, hasPhoto, photo}; photo is a small
// square JPEG kept as text, so it also shows offline and goes into a backup.
const isPhoto=v=>typeof v==='string'&&v.length<1.3e6&&/^data:image\/jpeg;base64,[\w+/=]+$/.test(v);

// ---------- progress ----------
// The second set of each exercise (Working set, or Set 2 in the learning phase), oldest session first.
// Warm-up week sessions are left out: they were not Heavy Duty, so comparing them would mislead.
function lifts(){
  const all={};
  schedule().filter(it=>!isWarmUp(it.n)).forEach(it=>{
    const s=S.sessions[it.n];
    for(const [ex,v] of Object.entries(s&&s.sets||{})){
      const kg=+v['1-w'], reps=+v['1-r']||0;
      if(kg>0)(all[ex]=all[ex]||[]).push({kg,reps,date:s.doneOn||it.date});
    }
  });
  return all;
}
function improvement([ex,list]){
  const [before,now]=list.slice(-2);
  if(!now||!better(now,before))return '';
  return `<tr><td>${esc(ex)}</td><td>${now.kg>before.kg?`${before.kg} → ${now.kg} kg`:`${before.reps} → ${now.reps} reps at ${now.kg} kg`}</td></tr>`;
}
const weights=()=>Object.keys(S.recovery).sort().map(d=>+(S.recovery[d]||{}).weight).filter(kg=>kg>0);
function weightStats(){
  const all=weights(), first=all[0], latest=all[all.length-1], target=+S.profile.target;
  let left='–';
  if(latest&&target>0){
    const way=Math.sign(target-first), gap=latest-target;
    left=gap===0||(way&&way*gap>=0)?'Reached':Math.abs(gap).toFixed(1).replace('.0','')+' kg';
  }
  const stat=(label,v)=>`<div class="stat"><small>${label}</small><b>${v}</b></div>`;
  return stat('First weight',first?first+' kg':'–')+stat('Latest weight',latest?latest+' kg':'–')+stat('Left to target',left);
}

// ---------- page ----------
function renderProfile(){
  const p=S.profile, all=Object.entries(lifts()), better2=all.map(improvement).join('');
  const everDone=Object.values(S.sessions).filter(x=>x&&x.done).length, latest=weights().pop();
  const number=(k,label,step)=>`<label class="stat"><small>${label}</small><input type="number" min="0" step="${step}" data-p="${k}" value="${esc(p[k]??'')}" style="width:100%"></label>`;
  $('tab-profile').innerHTML=`
  <div class="card row">
    ${isPhoto(p.photo)?`<img class="face" src="${p.photo}" alt="Your photo">`:'<div class="face"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/></svg></div>'}
    <div style="flex:1;min-width:180px">
      <input data-p="name" maxlength="100" autocomplete="off" aria-label="Name" placeholder="Your name" value="${esc(p.name??'')}" style="width:100%">
      <div class="row" style="margin-top:10px">
        <label class="g">${p.hasPhoto?'Change photo':'Add photo'}<input type="file" id="photoFile" accept="image/*" hidden></label>
        ${p.hasPhoto?'<button class="g" id="photoRemove">Remove</button>':''}
      </div>
    </div>
  </div>
  <div class="card"><b>Body details</b><div class="grid" style="margin-top:10px">
    <div class="stat"><small>Date of birth</small><div style="margin-top:4px">${birthButton(p.birth)}</div></div>
    ${number('height','Height (cm)','0.5')}
    <label class="stat"><small>Current weight (kg)</small><input type="number" min="0" step="0.1" id="weightNow" value="${latest||''}" style="width:100%"></label>
  </div></div>
  <div class="card"><b>Goals</b><div class="grid" style="margin-top:10px">
    ${number('target','Target weight (kg)','0.1')}
  </div></div>
  <div class="card"><b>Weight towards target</b><div class="grid" id="weightStats" style="margin-top:10px">${weightStats()}</div></div>
  <div class="card"><b>Sessions completed</b><div class="grid" style="margin-top:10px">
    <div class="stat"><small>This plan</small><b>${doneCount()}</b></div>
    <div class="stat"><small>Total, with the previous plans</small><b>${everDone}</b></div>
  </div></div>
  <div class="card"><b>Recent improvements</b>${better2?`<table>${better2}</table>`:'<p class="muted" style="margin-bottom:0">Exercises where your latest Heavy Duty session beat the one before will show here.</p>'}</div>
  <div class="card"><b>Best lifts</b>${all.length?`<table>
    <tr><th>Exercise</th><th>Best</th><th>Date</th></tr>
    ${all.map(([ex,list])=>{const b=list.reduce((a,x)=>better(x,a)?x:a);
      return `<tr><td>${esc(ex)}</td><td>${b.kg} kg${b.reps?' × '+b.reps:''}</td><td>${showDate(b.date,DAY_MONTH_YEAR)}</td></tr>`;}).join('')}
  </table>`:'<p class="muted" style="margin-bottom:0">Your heaviest set for each exercise will show here, without warm-up week sessions.</p>'}</div>`;
}
$('tab-profile').addEventListener('input',e=>{
  if(e.target.id==='weightNow'){ // saved as today's body weight
    (S.recovery[today()]=S.recovery[today()]||{}).weight=e.target.value;save();
    $('weightStats').innerHTML=weightStats();
    return;
  }
  const k=e.target.dataset.p;if(!k)return;
  S.profile[k]=e.target.value;save();
  if(k==='target')$('weightStats').innerHTML=weightStats();
});
$('tab-profile').addEventListener('change',async e=>{
  if(e.target.id==='weightNow'&&!e.target.value)e.target.value=weights().pop()||''; // emptied: back to the one before
  if(e.target.id==='birthDay'){S.profile.birth=e.target.value;save();renderProfile();}
  if(e.target.id==='photoFile'&&e.target.files[0]){
    try{setPhoto(await shrink(e.target.files[0]));}
    catch(err){alert('That picture could not be opened. Try a JPEG or PNG.');}
    if(cur==='profile')renderProfile();
  }
});
$('tab-profile').addEventListener('click',e=>{
  if(e.target.id==='photoRemove'&&confirm('Remove your photo?')){setPhoto('');renderProfile();}
});
// Cuts the middle square out and draws it again at a small size. Drawing it again also leaves out
// everything hidden in the file, such as where it was taken.
async function shrink(file){
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;await img.decode();
    const side=Math.min(img.naturalWidth,img.naturalHeight), c=document.createElement('canvas');
    c.width=c.height=400;
    const pen=c.getContext('2d');
    pen.fillStyle='#fff';pen.fillRect(0,0,400,400); // behind a see-through picture
    pen.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,400,400);
    const photo=c.toDataURL('image/jpeg',.85);
    if(!isPhoto(photo))throw new Error('empty');
    return photo;
  }finally{URL.revokeObjectURL(url);}
}
