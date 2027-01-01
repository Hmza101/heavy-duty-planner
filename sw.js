// Keeps a copy of the app's own files on the phone, so it opens with no internet.
// The planner's records are not kept here. They are in localStorage (see app.js and sync.js).
//
// Change VERSION every time any file in FILES changes. That is how phones notice an update:
// the new files download in the background and are used after the app is fully closed and reopened.

const VERSION='21';
const PREFIX='heavy-duty-planner-', CACHE=PREFIX+VERSION;
const PICTURES=['pec-deck','incline-machine-press','flat-machine-chest-press','incline-dumbbell-press','straight-arm-pulldown','lat-pulldown','seated-cable-row','dumbbell-lateral-raise','seated-dumbbell-shoulder-press','reverse-pec-deck','dumbbell-curl','hammer-curl','triceps-pushdown','overhead-triceps-extension','leg-extension','leg-press','hack-squat','goblet-squat','lying-leg-curl','standing-calf-raise','cable-crunch',
  'palms-up-pulldown','palms-up-pulldown-biceps','deadlift','rear-delt-raise','dips','sit-up'];
const MOVING=['dumbbell-lateral-raise','rear-delt-raise'];
const FILES=['./','index.html','style.css','muscles.js','app.js','tempo.js','profile.js','sync.js','manifest.webmanifest','icons/icon.svg','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png',
  ...PICTURES.flatMap(p=>[`pictures/${p}-start.svg`,`pictures/${p}-finish.svg`]),
  ...MOVING.map(p=>`pictures/${p}-move.svg`)];

// All or nothing: if one file fails to download, the phone stays on the version it has.
self.addEventListener('install',e=>e.waitUntil(
  caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'}))))
));
// Runs once the old version is closed. Only this app's old copies are removed.
self.addEventListener('activate',e=>e.waitUntil(
  caches.keys().then(names=>Promise.all(names.filter(n=>n.startsWith(PREFIX)&&n!==CACHE).map(n=>caches.delete(n))))
));
self.addEventListener('fetch',e=>{
  // Anything that is not one of the app's files, such as the database, goes straight to the internet.
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true})).then(hit=>hit||fetch(e.request)));
});
