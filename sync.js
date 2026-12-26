// Keeps the planner and the Google Sheet in step.
//
// 1. Every save() compares the planner with the last known copy of each record. Whatever changed
//    is stamped with the time and marked as waiting. This is kept on the device, so it survives
//    having no internet or closing the app.
// 2. When online, waiting records are sent to the Sheet. When the app opens, the Sheet is read too.
// 3. For each record, the newest change wins.
//
// The web app URL and token are typed in by the owner and stored only on this device.

const SYNC_KEY='mentzer-planner-sync-v1', CONN_KEY='mentzer-planner-connection-v1';
const NEVER='1970-01-01T00:00:00.000Z'; // stamp for start dates and protein target until the owner sets them
const WEB_APP=/^https:\/\/script\.google\.com\/(a\/)?macros\/([\w.-]+\/)?s\/[\w-]+\/exec$/;

// The columns of each Sheet tab, in the same terms as apps-script/Code.gs.
const COLUMNS={
  settings:{setting:'text',value:'text'},
  sessions:{session:'number',week:'number',phase:'number',workout:'text',done:'yesno',done_on:'date',note:'text'},
  sets:{session:'number',exercise:'text',set_number:'number',set_label:'text',weight_kg:'number',reps:'number'},
  food:{id:'text',date:'text',meal:'text',name:'text',kcal:'number',protein_g:'number',deleted:'yesno'},
  recovery:{date:'text',sleep_hours:'number',water_litres:'number',soreness:'number',body_weight_kg:'number',notes:'text'}
};
const UNIQUE={settings:['setting'],sessions:['session'],sets:['session','exercise','set_number'],food:['id'],recovery:['date']};

let known={};    // key -> {table, r: the record, at: when it changed, wait: 1 if the Sheet does not have it yet}
let conn=null;   // {url, token}
let problem='';  // why the last sync failed
let renderLater=false, sendTimer, retryTimer, queue=Promise.resolve();

const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const isDate=v=>/^\d{4}-\d\d-\d\d$/.test(v)&&!isNaN(new Date(v+'T12:00:00'));
const keyOf=(table,r)=>JSON.stringify([table,...UNIQUE[table].map(c=>r[c])]);
const waiting=()=>Object.values(known).filter(k=>k.wait);

// ---------- planner <-> records ----------
function clean(table,raw){
  const out={};
  for(const [name,type] of Object.entries(COLUMNS[table])){
    const v=raw[name];
    if(type==='yesno')out[name]=v===true;
    else if(type==='number')out[name]=v===''||v==null||!Number.isFinite(+v)?null:+v;
    else out[name]=v==null||(type==='date'&&!isDate(v))?'':String(v).slice(0,10000);
  }
  return out;
}
function recordsOf(state){
  const out={}, add=(table,raw)=>{const r=clean(table,raw);out[keyOf(table,r)]={table,r};};
  const at=(o)=>Object.entries(o||{}).filter(([,v])=>v&&typeof v==='object');
  if(isDate(state.start))add('settings',{setting:'start_date',value:state.start});
  if(isDate(state.planStart))add('settings',{setting:'plan_start_date',value:state.planStart});
  if(Number.isFinite(+state.protein))add('settings',{setting:'protein_target_g',value:+state.protein});
  for(const [key,s] of at(state.sessions)){
    const it=schedule()[key];if(!it)continue;
    add('sessions',{session:it.n+1,week:it.week,phase:it.phase,workout:it.workout,done:!!s.done,done_on:s.doneOn,note:s.note});
    for(const [exercise,v] of at(s.sets))for(const i of [0,1]){
      if(v[i+'-w']===undefined&&v[i+'-r']===undefined)continue;
      add('sets',{session:it.n+1,exercise,set_number:i+1,set_label:(it.phase===1?['Set 1','Set 2']:['Warm-up','Working set'])[i],weight_kg:v[i+'-w'],reps:v[i+'-r']});
    }
  }
  for(const [date,list] of at(state.food))if(Array.isArray(list))for(const f of list)
    if(f&&f.id)add('food',{id:f.id,date,meal:f.meal,name:f.name,kcal:f.kcal,protein_g:f.protein,deleted:false});
  for(const [date,r] of at(state.recovery))
    add('recovery',{date,sleep_hours:r.sleep,water_litres:r.water,soreness:r.sore,body_weight_kg:r.weight,notes:r.notes});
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
    if(r.setting==='protein_target_g'&&r.value!==''&&+r.value>=0){S.protein=+r.value;return true;}
    return false;
  }
  if((table==='sessions'||table==='sets')&&!schedule()[r.session-1])return false;
  if(table==='sessions')Object.assign(sess(r.session-1),{done:r.done,doneOn:r.done_on||null,note:r.note});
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
    S.recovery[r.date]={sleep:text(r.sleep_hours),water:text(r.water_litres),sore:text(r.soreness),weight:text(r.body_weight_kg),notes:r.notes};
  }
  return true;
}
// A record that is gone from the Sheet goes from the planner too.
function dropRecord(table,r){
  if(table==='recovery')delete S.recovery[r.date];
  if(table==='food')putRecord(table,{...r,deleted:true});
  if(table==='sets')putRecord(table,{...r,weight_kg:null,reps:null});
  if(table==='sessions')putRecord(table,{...r,done:false,done_on:'',note:''});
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

// ---------- talking to the Sheet ----------
const inTurn=job=>queue=queue.then(job,job); // one job at a time
// Says which problem stopped a request. res is the answer, if one came that the app may read.
async function whyFailed(e,res){
  if(e.name==='TimeoutError')return 'Too slow: the Sheet did not answer within 60 seconds. It will be tried again.';
  if(e.name==='SyntaxError')return `Wrong kind of answer: something replied (code ${res.status}), but not the planner's script. Check the web app URL.`;
  // The browser hides why a request failed. A plain visit, whose answer it also hides, shows if Google can be reached at all.
  try{await fetch(conn.url,{mode:'no-cors',cache:'no-store',signal:AbortSignal.timeout(15000)});}
  catch(_){return `No connection: could not reach Google. Check your internet. (${e.message})`;}
  return `Blocked answer: Google was reached, but the app was not allowed to read the reply. Usually this is a Google sign-in page, a wrong web app URL or a script that crashed. Check that the web app allows access to "Anyone", not "Anyone with Google account". (${e.message})`;
}
async function ask(action,extra){
  let reply, res;
  try{
    // Sent as plain text on purpose: Apps Script cannot answer the browser's permission check for JSON.
    res=await fetch(conn.url,{method:'POST',body:JSON.stringify({token:conn.token,action,...extra}),signal:AbortSignal.timeout(60000)});
    reply=await res.json();
    if(!reply||typeof reply!=='object')throw new SyntaxError('not a reply');
  }catch(e){throw new Error(await whyFailed(e,res));}
  if(reply.ok)return reply;
  throw new Error({bad_token:'The Sheet refused the token. Check it in Settings.',busy:'The Sheet is busy. It will be tried again.'}[reply.error]||'The Sheet reported a problem: '+(reply.message||reply.error));
}
async function pull(){
  const {data}=await ask('read');
  const before=JSON.stringify(S), seen=new Set();
  for(const table of Object.keys(COLUMNS))for(const raw of data[table]||[]){
    const r=clean(table,raw), key=keyOf(table,r), k=known[key], at=raw.updated_at||NEVER;
    seen.add(key);
    if(k&&k.wait&&k.at!==NEVER&&k.at>=at)continue;            // this phone has something newer to send
    if(k&&JSON.stringify(k.r)===JSON.stringify(r)){known[key]={table,r,at};continue;}
    if(putRecord(table,r))known[key]={table,r,at};
    else if(k)k.wait=1;                                       // unusable in the Sheet: put ours back
  }
  for(const [key,k] of Object.entries(known))if(!k.wait&&!seen.has(key)){
    if(k.table==='settings'){k.wait=1;continue;}               // the planner always needs these
    delete known[key];dropRecord(k.table,k.r);
  }
  store();
  if(JSON.stringify(S)!==before){
    try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}
    renderLater=true;renderWhenFree();
  }
}
async function push(){
  let skipped=0;
  for(let all=Object.entries(known).filter(([,k])=>k.wait);all.length;all=all.slice(200)){
    const batch=all.slice(0,200), records={};
    for(const [,k] of batch)(records[k.table]=records[k.table]||[]).push({...k.r,updated_at:k.at});
    skipped+=(await ask('save',{records})).skipped;
    for(const [key,k] of batch)if(known[key]===k)delete k.wait; // unless it changed again meanwhile
    store();
  }
  return skipped;
}
function sync(readFirst){
  return inTurn(async()=>{
    clearTimeout(retryTimer);
    if(conn&&navigator.onLine){
      try{
        if(readFirst)await pull();
        if(await push())await pull(); // the Sheet had something newer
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
  const busy=document.activeElement&&document.activeElement.closest('main input,main select,main textarea');
  const halfTyped=cur==='eat'&&['fName','fKcal','fProt'].some(id=>$(id)&&$(id).value);
  if(renderLater&&!busy&&!halfTyped&&cur!=='settings'){renderLater=false;renderCurrent();}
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
  $('tab-settings').innerHTML=`
  <form class="card" id="connForm">
    <b>Google Sheet</b>
    <p><label class="muted" for="connUrl">Web app URL</label><br>
      <input id="connUrl" type="url" autocomplete="off" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec" style="width:100%;margin-top:6px"></p>
    <p><label class="muted" for="connToken">Token</label><br>
      <span class="row" style="flex-wrap:nowrap;margin-top:6px"><input id="connToken" type="password" autocomplete="off" spellcheck="false" style="flex:1;min-width:0">
      <button type="button" class="g" id="showToken">Show</button></span></p>
    <div class="row"><button class="p" id="connSave">Save and connect</button><span id="connMsg" class="muted" role="status"></span></div>
  </form>`;
  $('connUrl').value=conn?conn.url:'';$('connToken').value=conn?conn.token:'';
}
$('tab-settings').addEventListener('click',e=>{
  if(e.target.id!=='showToken')return;
  const hidden=$('connToken').type==='password';
  $('connToken').type=hidden?'text':'password';e.target.textContent=hidden?'Hide':'Show';
});
$('tab-settings').addEventListener('submit',async e=>{
  e.preventDefault();
  const url=$('connUrl').value.trim(), token=$('connToken').value.trim();
  const say=t=>{if($('connMsg'))$('connMsg').textContent=t;};
  if(!url&&!token){
    await inTurn(()=>{conn=null;problem='';localStorage.removeItem(CONN_KEY);});
    showStatus();return say('Disconnected. Your records stay on this device.');
  }
  if(!WEB_APP.test(url))return say('That is not a web app URL. It starts with https://script.google.com/ and ends with /exec.');
  if(!token)return say('Enter the token.');
  $('connSave').disabled=true;say('Connecting…');
  await inTurn(()=>{
    // A different address may be a different, empty Sheet: send it everything rather than emptying the planner.
    if(!conn||conn.url!==url)Object.values(known).forEach(k=>{k.wait=1;});
    conn={url,token};store();
    localStorage.setItem(CONN_KEY,JSON.stringify(conn));
  });
  await sync(true);
  if($('connSave'))$('connSave').disabled=false;
  say(!navigator.onLine?'Saved. It will connect when you are online.':problem||'Connected and synced.');
});

// ---------- import and reset ----------
function importBackup(backup){
  giveIds(backup.food);
  const records=recordsOf(backup);
  if(!Object.keys(records).length)throw new Error('empty');
  if(!conn){S=blank();known={};} // no Sheet to merge with: the backup replaces what is here
  for(const [key,{table,r}] of Object.entries(records))
    if(putRecord(table,r))mark(key,table,r,stamp(known[key]&&known[key].at));
  selN=null;save();
}
async function resetAll(){
  if(conn&&!navigator.onLine)return alert('You are offline. Connect to the internet to reset, so your phone and Google Sheet are wiped together. Nothing was deleted.');
  if(!confirm(conn?'Delete all sessions, food and recovery data, here and in your Google Sheet? This cannot be undone.':'Delete all sessions, food and recovery data?'))return;
  const button=$('reset');button.disabled=true;
  await inTurn(async()=>{
    try{if(conn)await ask('reset');}
    catch(e){return alert(e.message+' Nothing was deleted on this device.');}
    S=blank();known={};selN=null;save();
  });
  button.disabled=false;
  if(cur!=='settings')renderCurrent();
}

// ---------- start ----------
function loadSync(){
  try{known=JSON.parse(localStorage.getItem(SYNC_KEY))||{};}catch(e){known={};}
  try{conn=JSON.parse(localStorage.getItem(CONN_KEY));}catch(e){conn=null;}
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
