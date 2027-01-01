// Keeps the planner and the owner's Supabase database in step.
//
// 1. Every save() compares the planner with the last known copy of each record. Whatever changed
//    is stamped with the time and marked as waiting. This is kept on the device, so it survives
//    having no internet or closing the app.
// 2. When online, waiting records are sent to the database. When the app opens, the database is read too.
// 3. For each record, the newest change wins. The database enforces this as well (supabase/schema.sql).
//
// The project URL and public key are typed in by the owner and stored only on this device, with the
// sign-in pass Supabase gives back. The password is never stored.

const SYNC_KEY='mentzer-planner-sync-v1', CONN_KEY='mentzer-planner-connection-v1', PHOTO_KEY='mentzer-planner-photo-v1';
const NEVER='1970-01-01T00:00:00.000Z'; // stamp for start dates and protein target until the owner sets them
const PROJECT=/^https:\/\/[a-z0-9-]+\.supabase\.co$/;

// The columns of each database table, as in supabase/schema.sql.
const COLUMNS={
  settings:{setting:'text',value:'text'},
  sessions:{session:'number',week:'number',phase:'number',workout:'text',done:'yesno',done_on:'date',note:'text',warm_up:'maybe'},
  sets:{session:'number',exercise:'text',set_number:'number',set_label:'text',weight_kg:'number',reps:'number'},
  food:{id:'text',date:'text',meal:'text',name:'text',kcal:'number',protein_g:'number',deleted:'yesno'},
  recovery:{date:'text',sleep_hours:'number',water_litres:'number',soreness:'number',body_weight_kg:'number',notes:'text',freshness:'number'},
  gym_days:{date:'text',session:'number',choice:'text'},
  food_checks:{date:'text',meals:'number',ate_before:'maybe',session:'number'},
  profile:{name:'text',birth_date:'date',height_cm:'number',target_weight_kg:'number',has_photo:'yesno'} // one record
};
const UNIQUE={settings:['setting'],sessions:['session'],sets:['session','exercise','set_number'],food:['id'],recovery:['date'],gym_days:['date'],food_checks:['date'],profile:[]};
const rowKey=table=>['user_id',...UNIQUE[table]];

let known={};    // key -> {table, r: the record, at: when it changed, wait: 1 if the database does not have it yet}
let conn=null;   // {url, key, email, user, access, refresh, until}
let problem='';  // why the last sync failed
let renderLater=false, sendTimer, retryTimer, queue=Promise.resolve();

const isDate=v=>{if(!/^\d{4}-\d\d-\d\d$/.test(v))return false;const d=new Date(v+'T12:00:00');return !isNaN(d)&&iso(d)===v;}; // a real day: not 31 February
const keyOf=(table,r)=>JSON.stringify([table,...UNIQUE[table].map(c=>r[c])]);
const waiting=()=>Object.values(known).filter(k=>k.wait);

// ---------- planner <-> records ----------
function clean(table,raw){
  const out={};
  for(const [name,type] of Object.entries(COLUMNS[table])){
    const v=raw[name];
    if(type==='yesno')out[name]=v===true;
    else if(type==='maybe')out[name]=typeof v==='boolean'?v:null; // null: not saved yet
    else if(type==='number')out[name]=v===''||v==null||!Number.isFinite(+v)?null:+v;
    else out[name]=v==null||(type==='date'&&!isDate(v))?'':String(v).slice(0,10000);
  }
  return out;
}
const isAnswer=(n,choice)=>n>=OLD&&!!sessionAt(n)&&(choice==='going'||choice==='skipping');
const isMeals=v=>[1,2,3,4].includes(v);
const isFresh=v=>[1,2,3,4,5].includes(v);
function recordsOf(state){
  const out={}, add=(table,raw)=>{const r=clean(table,raw);out[keyOf(table,r)]={table,r};};
  const at=(o)=>Object.entries(o||{}).filter(([,v])=>v&&typeof v==='object');
  if(isDate(state.start))add('settings',{setting:'start_date',value:state.start});
  if(isDate(state.planStart))add('settings',{setting:'plan_start_date',value:state.planStart});
  if(isDate(state.splitStart))add('settings',{setting:'split_start_date',value:state.splitStart});
  if(isDate(state.checkIn))add('settings',{setting:'check_in_date',value:state.checkIn});
  if(Number.isFinite(+state.protein))add('settings',{setting:'protein_target_g',value:+state.protein});
  for(const [key,s] of at(state.sessions)){
    const it=sessionAt(+key);if(!it)continue;
    add('sessions',{session:it.n+1,week:it.week,phase:it.phase,workout:it.workout,done:!!s.done,done_on:s.doneOn,note:s.note,warm_up:isWarmUp(it.n,s)});
    for(const [exercise,v] of at(s.sets))for(const i of [0,1]){
      if(v[i+'-w']===undefined&&v[i+'-r']===undefined)continue;
      add('sets',{session:it.n+1,exercise,set_number:i+1,set_label:(it.phase===1?['Set 1','Set 2']:['Warm-up','Working set'])[i],weight_kg:v[i+'-w'],reps:v[i+'-r']});
    }
  }
  for(const [date,list] of at(state.food))if(isDate(date)&&Array.isArray(list))for(const f of list)
    if(f&&f.id)add('food',{id:f.id,date,meal:f.meal,name:f.name,kcal:f.kcal,protein_g:f.protein,deleted:false});
  for(const [date,r] of at(state.recovery))if(isDate(date))
    add('recovery',{date,sleep_hours:r.sleep,water_litres:r.water,soreness:r.sore,body_weight_kg:r.weight,notes:r.notes,freshness:isFresh(r.fresh)?r.fresh:null});
  for(const [date,g] of at(state.gymDays))if(isDate(date)&&isAnswer(g.n,g.choice))
    add('gym_days',{date,session:g.n+1,choice:g.choice});
  for(const [date,c] of at(state.foodChecks))if(isDate(date)) // a cleared day is sent too, with empty answers
    add('food_checks',{date,meals:isMeals(c.meals)?c.meals:null,ate_before:c.ate,session:Number.isInteger(c.n)&&sessionAt(c.n)?c.n+1:null});
  const p=state.profile;
  if(p&&typeof p==='object'&&Object.keys(p).length) // an untouched profile must not overwrite the database's
    add('profile',{name:String(p.name??'').slice(0,100),birth_date:p.birth,height_cm:p.height,target_weight_kg:p.target,has_photo:!!p.hasPhoto});
  return out;
}
// Foods logged before syncing existed have no id. The same food always gets the same one,
// so importing an old backup twice does not log it twice.
function giveIds(food){
  for(const [date,list] of Object.entries(food||{}))if(Array.isArray(list))
    list.forEach((f,i)=>{if(f&&!f.id)f.id=`old-${date}-${i}-${f.name}`.slice(0,80);});
}
// Puts one record into the planner. Returns false if it makes no sense there.
function putRecord(table,r){
  const text=v=>v==null?'':String(v);
  if(table==='settings'){
    if(r.setting==='start_date'&&isDate(r.value)){if(S.start!==r.value){S.start=r.value;selN=null;}return true;}
    if(r.setting==='plan_start_date'&&isDate(r.value)){if(S.planStart!==r.value){S.planStart=r.value;selN=null;}return true;}
    if(r.setting==='split_start_date'&&isDate(r.value)){if(S.splitStart!==r.value){S.splitStart=r.value;selN=null;}return true;}
    if(r.setting==='check_in_date'&&isDate(r.value)){S.checkIn=r.value;return true;}
    if(r.setting==='protein_target_g'&&r.value!==''&&+r.value>=0){S.protein=+r.value;return true;}
    return false;
  }
  if((table==='sessions'||table==='sets')&&!sessionAt(r.session-1))return false;
  if(table==='sessions'){
    const s=Object.assign(sess(r.session-1),{done:r.done,doneOn:r.done_on||null,note:r.note});
    if(r.warm_up===null)delete s.warmUp;else s.warmUp=r.warm_up;
  }
  if(table==='sets'){
    if(r.set_number!==1&&r.set_number!==2)return false;
    const sets=sess(r.session-1).sets, v=sets[r.exercise]=sets[r.exercise]||{}, i=r.set_number-1;
    for(const [k,n] of [[i+'-w',r.weight_kg],[i+'-r',r.reps]])if(n==null)delete v[k];else v[k]=text(n);
    if(!Object.keys(v).length)delete sets[r.exercise];
  }
  if(table==='food'){
    if(!isDate(r.date))return false;
    const list=S.food[r.date]=S.food[r.date]||[], i=list.findIndex(f=>f.id===r.id);
    const f={id:r.id,meal:r.meal,name:r.name,kcal:r.kcal||0,protein:r.protein_g||0};
    if(r.deleted){if(i>=0)list.splice(i,1);}else if(i>=0)list[i]=f;else list.push(f);
    if(!list.length)delete S.food[r.date];
  }
  if(table==='recovery'){
    if(!isDate(r.date))return false;
    S.recovery[r.date]={sleep:text(r.sleep_hours),water:text(r.water_litres),sore:text(r.soreness),weight:text(r.body_weight_kg),notes:r.notes,fresh:isFresh(r.freshness)?r.freshness:null};
  }
  if(table==='gym_days'){
    if(!isDate(r.date)||!isAnswer(r.session-1,r.choice))return false;
    S.gymDays[r.date]={n:r.session-1,choice:r.choice};
  }
  if(table==='food_checks'){
    if(!isDate(r.date)||(r.meals!==null&&!isMeals(r.meals)))return false;
    S.foodChecks[r.date]={meals:r.meals,ate:r.ate_before,n:r.session===null?null:r.session-1};
  }
  if(table==='profile'){
    Object.assign(S.profile,{name:r.name,birth:r.birth_date,height:text(r.height_cm),target:text(r.target_weight_kg),hasPhoto:r.has_photo});
    if(!r.has_photo)S.profile.photo='';
  }
  return true;
}
// A record that is gone from the database goes from the planner too.
function dropRecord(table,r){
  if(table==='profile'){S.profile={};photoTodo('');}
  if(table==='recovery')delete S.recovery[r.date];
  if(table==='gym_days')delete S.gymDays[r.date];
  if(table==='food_checks')delete S.foodChecks[r.date];
  if(table==='food')putRecord(table,{...r,deleted:true});
  if(table==='sets')putRecord(table,{...r,weight_kg:null,reps:null});
  if(table==='sessions')putRecord(table,{...r,done:false,done_on:'',note:'',warm_up:null});
  const s=S.sessions[r.session-1];
  if(s&&!s.done&&!s.note&&!Object.keys(s.sets).length)delete S.sessions[r.session-1];
}

// ---------- noticing changes ----------
function mark(key,table,r,at){known[key]={table,r,at,wait:1};}
// Always later than the record's previous stamp, even if this phone's clock is behind.
const stamp=before=>new Date(Math.max(Date.now(),before?Date.parse(before)+1:0)).toISOString();
function trackChanges(){
  const now=recordsOf(S);
  for(const [key,{table,r}] of Object.entries(now)){
    const k=known[key];
    if(!k)mark(key,table,r,table==='settings'?NEVER:stamp());
    else if(JSON.stringify(k.r)!==JSON.stringify(r))mark(key,table,r,stamp(k.at));
  }
  for(const [key,k] of Object.entries(known))
    if(k.table==='food'&&!k.r.deleted&&!now[key])mark(key,'food',{...k.r,deleted:true},stamp(k.at));
  store();showStatus();
  clearTimeout(sendTimer);
  if(waiting().length)sendTimer=setTimeout(()=>sync(false),3000); // wait for a pause in typing
}
function store(){try{localStorage.setItem(SYNC_KEY,JSON.stringify(known));}catch(e){}}

// ---------- talking to the database ----------
const inTurn=job=>queue=queue.then(job,job); // one job at a time
const PAUSED='If your internet works, the project may be paused: sign in at supabase.com and press Resume project.';
async function request(to,path,{method='GET',headers,body,file}={}){
  let res, reply=null;
  try{
    res=await fetch(to.url+path,{method,cache:'no-store',signal:AbortSignal.timeout(60000),
      headers:{apikey:to.key,...(body?{'Content-Type':'application/json'}:{}),...headers},body:file||(body&&JSON.stringify(body))});
    if(res.ok&&(res.headers.get('Content-Type')||'').startsWith('image/'))return await res.blob();
    const text=await res.text();
    if(text)reply=JSON.parse(text);
  }catch(e){
    if(e.name==='TimeoutError')throw new Error('Too slow: the database did not answer within 60 seconds. It will be tried again.');
    if(e.name!=='SyntaxError')throw new Error(`No connection: could not reach the database. Check your internet and the project URL. ${PAUSED} (${e.message})`);
    if(res.ok)throw new Error('Wrong kind of answer: something replied, but not the database. Check the project URL.');
  }
  if(res.ok)return reply;
  const said=reply&&(reply.msg||reply.message||reply.error_description);
  const error=new Error(res.status===540?'The database is paused. Sign in at supabase.com and press Resume project.':
    `The database reported a problem: ${said||'no details'} (code ${res.status})`);
  error.status=res.status;error.code=reply&&(reply.error_code||String(reply.statusCode));
  throw error;
}
// Signing in gives a pass that works for about an hour, and a second one that renews it.
const passes=t=>({user:t.user.id,access:t.access_token,refresh:t.refresh_token,until:Date.now()+(t.expires_in-60)*1000});
const alone=job=>navigator.locks?navigator.locks.request('mentzer-planner-sign-in',job):job();
function renew(old){
  return alone(async()=>{ // each renewal works once, so two open tabs must not both use it
    conn=readConn();
    if(!conn)throw new Error('You are signed out. Sign in again in Settings.');
    if(conn.access!==old)return; // already renewed
    try{
      const t=await request(conn,'/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:conn.refresh}});
      conn={...conn,...passes(t)};
      localStorage.setItem(CONN_KEY,JSON.stringify(conn));
    }catch(e){
      throw e.status===400||e.status===403?new Error('Your sign-in has ended. Sign in again in Settings. Your records are safe on this device.'):e;
    }
  });
}
const ask=(path,options)=>signedIn('/rest/v1/'+path,options);
async function signedIn(path,options={}){
  const go=()=>request(conn,path,{...options,headers:{...options.headers,Authorization:'Bearer '+conn.access}});
  if(Date.now()>conn.until)await renew(conn.access);
  const used=conn.access;
  try{return await go();}
  catch(e){
    if(e.status!==401)throw e;
    await renew(used); // the pass was refused, for example because this phone's clock is wrong
    return go();
  }
}
// Reads a whole table. It comes in pages, and only an empty page means the end:
// stopping early would look like records had been deleted.
async function readTable(table){
  const rows=[], columns=[...Object.keys(COLUMNS[table]),'updated_at'];
  for(;;){
    const page=await ask(`${table}?select=${columns}&order=${rowKey(table)}&limit=1000&offset=${rows.length}`);
    if(!Array.isArray(page))throw new Error('Wrong kind of answer: the database did not send a list.');
    if(!page.length)return rows;
    rows.push(...page);
  }
}
async function pull(){
  const tables=Object.keys(COLUMNS), data=await Promise.all(tables.map(readTable));
  const before=JSON.stringify(S), seen=new Set();
  for(const [i,table] of tables.entries())for(const raw of data[i]){
    const r=clean(table,raw), key=keyOf(table,r), k=known[key], at=new Date(raw.updated_at).toISOString();
    seen.add(key);
    if(k&&k.wait&&k.at!==NEVER&&k.at>=at)continue;            // this phone has something newer to send
    if(table==='profile'&&(!k||k.at!==at))photoTodo(r.has_photo?'get':''); // it may have a new photo
    if(k&&JSON.stringify(k.r)===JSON.stringify(r)){known[key]={table,r,at};continue;}
    if(putRecord(table,r))known[key]={table,r,at};
    else if(k)k.wait=1;                                       // unusable in the database: put ours back
  }
  for(const [key,k] of Object.entries(known))if(!k.wait&&!seen.has(key)){
    if(k.table==='settings'){k.wait=1;continue;}               // the planner always needs these
    delete known[key];dropRecord(k.table,k.r);
  }
  store();
  // Sessions saved before the warm-up week tag existed: send their tag, now that the newest copy is here.
  if(Object.values(known).some(k=>k.table==='sessions'&&k.r.warm_up===null))trackChanges();
  if(JSON.stringify(S)!==before){
    try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}
    renderLater=true;renderWhenFree();
  }
}
// The database keeps an empty date as nothing at all.
function toRow({table,r,at}){
  const row={...r,updated_at:at};
  for(const [name,type] of Object.entries(COLUMNS[table]))if(type==='date'&&!row[name])row[name]=null;
  return row;
}
async function push(){
  let skipped=0;
  for(const table of Object.keys(COLUMNS)){ // the profile is last, so a photo that fails never holds up the rest
    if(table==='profile')await sendPhoto();
    const all=Object.entries(known).filter(([,k])=>k.wait&&k.table===table);
    for(let i=0;i<all.length;i+=200){
      const batch=all.slice(i,i+200);
      const saved=await ask(`${table}?on_conflict=${rowKey(table)}&select=${rowKey(table)}`,
        {method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:batch.map(([,k])=>toRow(k))});
      skipped+=batch.length-saved.length; // the database leaves out the ones it has a newer copy of
      for(const [key,k] of batch)if(known[key]===k)delete k.wait; // unless it changed again meanwhile
      store();
    }
  }
  return skipped;
}
// ---------- the photo ----------
// It is a file in private storage, not a record. What is left to do is kept on the device: 'send' or 'get'.
// Its changes count as changes to the profile, so the newest one wins there too.
const photoPath=()=>`/storage/v1/object/profile/${conn.user}/photo.jpg`;
const photoTodo=v=>v===undefined?localStorage.getItem(PHOTO_KEY)||'':v?localStorage.setItem(PHOTO_KEY,v):localStorage.removeItem(PHOTO_KEY);
const notThere=e=>e.status===404||e.code==='404';
function setPhoto(photo){
  S.profile.photo=photo;S.profile.hasPhoto=!!photo;photoTodo('send');
  const [key,{r}]=Object.entries(recordsOf(S)).find(([,x])=>x.table==='profile'), k=known[key];
  mark(key,'profile',r,stamp(k&&k.at)); // swapping one photo for another changes nothing else
  save();
}
async function deletePhoto(){
  try{await signedIn(photoPath(),{method:'DELETE'});}catch(e){if(!notThere(e))throw e;}
}
// Goes before the profile record, so the other devices never look for a photo that is not there yet.
async function sendPhoto(){
  if(photoTodo()!=='send')return;
  const photo=S.profile.photo;
  if(isPhoto(photo)){
    const file=new Blob([Uint8Array.from(atob(photo.split(',')[1]),c=>c.charCodeAt(0))],{type:'image/jpeg'});
    await signedIn(photoPath(),{method:'POST',file,headers:{'Content-Type':'image/jpeg','x-upsert':'true','cache-control':'max-age=0'}});
  }else await deletePhoto();
  if(S.profile.photo===photo)photoTodo(''); // unless it changed again meanwhile
}
async function getPhoto(){
  if(photoTodo()!=='get')return;
  let photo='';
  try{
    const file=await signedIn(photoPath().replace('/object/','/object/authenticated/')+'?v='+Date.now());
    photo=await new Promise((done,failed)=>{const f=new FileReader();f.onload=()=>done(f.result);f.onerror=()=>failed(f.error);f.readAsDataURL(file);});
  }catch(e){if(!notThere(e))throw e;}
  if(photoTodo()!=='get')return; // a new one was chosen meanwhile
  S.profile.photo=isPhoto(photo)?photo:'';photoTodo('');
  try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}
  renderLater=true;renderWhenFree();
}
function sync(readFirst){
  return inTurn(async()=>{
    clearTimeout(retryTimer);
    if(conn&&navigator.onLine){
      try{
        if(readFirst)await pull();
        if(await push())await pull(); // the database had something newer
        await getPhoto();
        problem='';
      }catch(e){
        problem=e.message;
        retryTimer=setTimeout(()=>sync(true),60000);
      }
    }
    showStatus();
  });
}
// Never redraw under the owner's fingers.
function renderWhenFree(){
  refreshAsk(); // in app.js: the going or skipping pop-up
  const busy=document.activeElement&&document.activeElement.closest('main input,main select,#noteBox');
  if(renderLater&&$('meals').open)drawMeals();
  if(renderLater&&$('sleep').open)drawSleep();
  if(renderLater&&$('lift').open)drawLift();
  if(renderLater&&!busy&&cur!=='settings'){renderLater=false;renderCurrent();}
}

// ---------- status ----------
function showStatus(){
  const n=waiting().length;
  const [text,kind]=!conn?['Not connected','']:problem&&navigator.onLine?['Failed','bad']:n?[n+' waiting','warn']:['Synced','done'];
  $('syncTag').textContent=text;$('syncTag').className='tag '+kind;
}
$('syncTag').addEventListener('click',async()=>{
  if(!conn)return document.querySelector('nav [data-tab=settings]').click();
  await sync(true);
  if(problem&&navigator.onLine)alert(problem);
});

// ---------- settings screen ----------
function renderSettings(){
  const box=(id,label,attrs)=>`<p><label class="muted" for="${id}">${label}</label><br>
      <input id="${id}" autocapitalize="off" spellcheck="false" ${attrs} style="width:100%;margin-top:6px"></p>`;
  $('tab-settings').innerHTML=`
  <form class="card" id="connForm">
    <b>Database</b>
    ${box('connUrl','Project URL','type="url" autocomplete="off" placeholder="https://….supabase.co"')}
    ${box('connKey','Public key','type="text" autocomplete="off" placeholder="sb_publishable_…"')}
    ${box('connEmail','Email','type="email" autocomplete="username"')}
    <p><label class="muted" for="connPass">Password</label><br>
      <span class="row" style="flex-wrap:nowrap;margin-top:6px"><input id="connPass" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" style="flex:1;min-width:0">
      <button type="button" class="g" id="showPass">Show</button></span></p>
    <div class="row"><button class="p" id="connSave">Sign in</button>${conn?'<button type="button" class="g" id="signOut">Sign out</button>':''}<span id="connMsg" class="muted" role="status">${conn?'Signed in.':''}</span></div>
  </form>`;
  if(conn){$('connUrl').value=conn.url;$('connKey').value=conn.key;$('connEmail').value=conn.email;}
}
const sayConn=t=>{if($('connMsg'))$('connMsg').textContent=t;};
// The secret key opens everything, for everyone. It must never be typed into the app.
function isSecretKey(key){
  if(key.startsWith('sb_secret_'))return true;
  try{return JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role!=='anon';}catch(e){return false;}
}
$('tab-settings').addEventListener('click',async e=>{
  if(e.target.id==='showPass'){
    const hidden=$('connPass').type==='password';
    $('connPass').type=hidden?'text':'password';e.target.textContent=hidden?'Hide':'Show';
  }
  if(e.target.id==='signOut'){
    e.target.disabled=true;
    await inTurn(async()=>{
      const was=conn;
      conn=null;problem='';localStorage.removeItem(CONN_KEY);
      // Also ends the sign-in at Supabase. Offline, it is only forgotten here.
      if(was)await request(was,'/auth/v1/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+was.access}}).catch(()=>{});
    });
    showStatus();renderSettings();sayConn('Signed out. Your records stay on this device.');
  }
});
$('tab-settings').addEventListener('submit',async e=>{
  e.preventDefault();
  const url=$('connUrl').value.trim().replace(/\/+$/,'').replace(/\/rest\/v1$/,''), key=$('connKey').value.trim();
  const email=$('connEmail').value.trim(), password=$('connPass').value;
  if(!PROJECT.test(url))return sayConn('That is not a project URL. It starts with https:// and ends with .supabase.co.');
  if(isSecretKey(key)){$('connKey').value='';return sayConn('That is a secret key. Never use it in the app. Use the public one, which starts with sb_publishable_.');}
  if(!/^[\w.-]+$/.test(key))return sayConn('Enter the public key. It starts with sb_publishable_.');
  if(!email||!password)return sayConn('Enter your email and password.');
  if(!navigator.onLine)return sayConn('You are offline. Connect to the internet to sign in.');
  $('connSave').disabled=true;sayConn('Signing in…');
  try{
    const t=await request({url,key},'/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
    await inTurn(()=>{
      // A different database or account may be empty: send it everything rather than emptying the planner.
      if(!conn||conn.url!==url||conn.user!==t.user.id){
        Object.values(known).forEach(k=>{k.wait=1;});
        if(S.profile.photo)photoTodo('send');
      }
      conn={url,key,email,...passes(t)};store();
      localStorage.setItem(CONN_KEY,JSON.stringify(conn));
    });
  }catch(err){
    if($('connSave'))$('connSave').disabled=false;
    return sayConn(err.code==='invalid_credentials'?'The email or password is wrong.':err.message);
  }
  if($('connPass'))$('connPass').value='';
  sayConn('Signed in. Syncing…');
  await sync(true);
  if(cur==='settings')renderSettings();
  sayConn(problem||'Signed in and synced.');
});

// ---------- import and reset ----------
function importBackup(backup){
  giveIds(backup.food);
  const p=Object.keys(Object(backup.profile)).length?backup.profile:null; // an empty one changes nothing
  if(p)p.hasPhoto=isPhoto(p.photo);
  const records=recordsOf(backup);
  if(!Object.keys(records).length)throw new Error('empty');
  if(!conn){S=blank();known={};} // no database to merge with: the backup replaces what is here
  for(const [key,{table,r}] of Object.entries(records))
    if(putRecord(table,r))mark(key,table,r,stamp(known[key]&&known[key].at));
  if(p)setPhoto(p.hasPhoto?p.photo:'');
  selN=null;save();
}
async function resetAll(){
  if(conn&&!navigator.onLine)return alert('You are offline. Connect to the internet to reset, so your phone and database are wiped together. Nothing was deleted.');
  if(!confirm(conn?'Delete all sessions, food, recovery and profile data, here and in your database? This cannot be undone.':'Delete all sessions, food, recovery and profile data?'))return;
  const button=$('reset');button.disabled=true;
  await inTurn(async()=>{
    try{if(conn)await deletePhoto();if(conn)for(const table of Object.keys(COLUMNS))await ask(`${table}?user_id=eq.${conn.user}`,{method:'DELETE'});}
    catch(e){return alert(e.message+' The reset did not finish. Some records may already be deleted from the database. Press Reset again to finish.');}
    S=blank();known={};photoTodo('');selN=null;save();
  });
  button.disabled=false;
  if(cur!=='settings')renderCurrent();
}

// ---------- start ----------
// A connection to the old Google Sheet has no sign-in, so it counts as not connected.
function readConn(){
  try{const c=JSON.parse(localStorage.getItem(CONN_KEY));return c&&c.refresh?c:null;}catch(e){return null;}
}
function loadSync(){
  try{known=JSON.parse(localStorage.getItem(SYNC_KEY))||{};}catch(e){known={};}
  // Records kept from before the warm-up week tag, or before freshness. Without this, every one would look just changed
  // and could overwrite a newer copy in the database. pull() sends the tags instead; an old day has no freshness to send.
  for(const k of Object.values(known))if(k.table==='sessions'&&!('warm_up' in k.r))k.r.warm_up=isWarmUp(k.r.session-1);
  for(const k of Object.values(known))if(k.table==='recovery'&&!('freshness' in k.r))k.r.freshness=null;
  conn=readConn();
}
loadSync();
if(localStorage.getItem(KEY)){giveIds(S.food);save();} // also catches a change the app was closed on
showStatus();
sync(true);
addEventListener('online',()=>sync(true));
addEventListener('offline',showStatus);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync(true);else if(waiting().length)sync(false);});
document.addEventListener('focusout',()=>setTimeout(renderWhenFree));
addEventListener('storage',e=>{ // the planner is also open in another tab
  if(![KEY,SYNC_KEY,CONN_KEY].includes(e.key))return;
  load();loadSync();showStatus();renderLater=true;renderWhenFree();
});
