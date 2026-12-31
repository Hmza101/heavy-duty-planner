// The Muscle groups page: a card for each muscle group, with its machines, pictures and instructions.
// Loaded before app.js. The names match the exercises in WORKOUTS there.
//
// Pictures are the owner's own drawings, in pictures/ as NAME-start.svg and NAME-finish.svg. NAME is the
// file given in pics. When adding one, add its name to PICTURES in sw.js too.
// soon: the drawings are not made yet, so an empty space is shown. Remove it once they are added.
// move: also has a moving picture. It takes turns between the start and finish drawings, or shows
// pictures/NAME.gif if the machine has gif:'NAME' (then add that file to FILES in sw.js).
const MUSCLES=[
  {name:'Chest',machines:[
    {name:'Pec Deck',
      pics:[{file:'pec-deck',start:'Arms open wide',finish:'Hands meet in front of the chest'}],
      setup:'Set the seat so the handles are at chest height. Sit with your back flat on the pad.',
      steps:['Hold the handles with your elbows slightly bent.','Bring the handles together in front of your chest.','Squeeze your chest for a second.','Open slowly until you feel a gentle stretch.'],
      mistake:'Letting the weight pull your arms far behind your shoulders.'},
    {name:'Incline Machine Press',
      pics:[{file:'incline-machine-press',start:'Handles at upper chest',finish:'Arms pressed up and forward'}],
      setup:'Set the seat so the handles are level with your upper chest. Keep your feet flat on the floor.',
      steps:['Pull your shoulder blades back against the pad.','Press up and forward until your arms are almost straight.','Lower slowly until the handles are close to your chest.'],
      mistake:'Lifting your shoulders towards your ears as you press.'},
    {name:'Flat Machine Chest Press',
      pics:[{file:'flat-machine-chest-press',start:'Handles beside mid chest',finish:'Arms pressed straight ahead'}],
      setup:'Set the seat so the handles are level with the middle of your chest. Keep your back on the pad.',
      steps:['Pull your shoulder blades back against the pad.','Press forward until your arms are almost straight.','Return slowly until you feel a gentle stretch in your chest.'],
      mistake:'Bouncing the weight at the bottom instead of controlling it.'},
    {name:'Incline Dumbbell Press',
      pics:[{file:'incline-dumbbell-press',start:'Dumbbells at upper chest',finish:'Arms straight above the shoulders'}],
      setup:'Set the bench to about 30 degrees. Sit with the dumbbells on your thighs, then lean back and bring them to your shoulders.',
      steps:['Start with the dumbbells beside your upper chest, palms facing forward.','Press up until your arms are almost straight.','Lower slowly to the start.'],
      mistake:'Setting the bench too steep, which moves the work to your shoulders.'}]},
  {name:'Back',machines:[
    {name:'Straight-Arm Pulldown',
      pics:[{file:'straight-arm-pulldown',start:'Arms forward at head height',finish:'Bar at the thighs'}],
      setup:'Fix a straight bar to the high pulley. Step back and lean forward a little from the hips.',
      steps:['Hold the bar at about shoulder width, arms almost straight.','Pull the bar down to your thighs in an arc.','Squeeze your back for a second.','Let the bar rise slowly to about head height.'],
      mistake:'Bending your elbows, which turns it into a triceps exercise.'},
    {name:'Lat Pulldown',
      pics:[{file:'lat-pulldown',start:'Arms reaching up',finish:'Bar at upper chest'}],
      setup:'Set the pad so it holds your thighs down. Hold the bar a little wider than your shoulders.',
      steps:['Sit tall and lean back slightly.','Pull the bar to your upper chest, moving your elbows down.','Squeeze your back for a second.','Let the bar rise slowly until your arms are almost straight.'],
      mistake:'Swinging your body back to move the weight.'},
    {name:'Seated Cable Row',
      pics:[{file:'seated-cable-row',start:'Arms reaching forward',finish:'Handle at the stomach'}],
      setup:'Put your feet on the plates with your knees slightly bent. Sit tall and hold the handle.',
      steps:['Start with your arms straight and your back flat.','Pull the handle to your stomach, keeping your elbows close.','Squeeze your shoulder blades together.','Return slowly until your arms are straight.'],
      mistake:'Rounding your back or rocking backwards and forwards.'},
    {name:'Palms-Up Pulldown',
      pics:[{file:'palms-up-pulldown',soon:true,start:'Arms reaching up, palms facing you',finish:'Bar at upper chest'}],
      setup:'Set the pad so it holds your thighs down. Hold the bar with your palms facing you, hands a little closer than your shoulders.',
      steps:['Sit tall and lean back slightly.','Pull the bar to your upper chest, moving your elbows down and back.','Squeeze your back for a second.','Let the bar rise slowly until your arms are almost straight.'],
      mistake:'Swinging your body back to move the weight.'},
    {name:'Deadlift',
      pics:[{file:'deadlift',soon:true,start:'Bar on the floor, back flat',finish:'Standing tall, bar at the thighs'}],
      setup:'Stand with your feet at hip width and the bar over the middle of your feet. Bend down and hold the bar just outside your legs.',
      steps:['Flatten your back, lift your chest and tighten your stomach.','Push the floor away and stand up, keeping the bar close to your legs.','Stand tall without leaning back.','Lower the bar slowly, hips going back first, with your back still flat.'],
      mistake:'Rounding your back. End the set when you can no longer keep it flat.'}]},
  {name:'Shoulders',machines:[
    {name:'Dumbbell Lateral Raise',move:true,
      pics:[{file:'dumbbell-lateral-raise',start:'Dumbbells by your sides',finish:'Arms level with the shoulders'}],
      setup:'Stand with your feet at hip width and a dumbbell at each side.',
      steps:['Keep a slight bend in your elbows.','Raise your arms out to the sides, up to shoulder height.','Lower slowly to your sides.'],
      mistake:'Swinging the dumbbells up with your body.'},
    {name:'Seated Dumbbell Shoulder Press',
      pics:[{file:'seated-dumbbell-shoulder-press',start:'Dumbbells at ear height',finish:'Arms overhead'}],
      setup:'Set the bench almost upright. Sit with your back on the pad and the dumbbells at shoulder height.',
      steps:['Start with your palms facing forward.','Press up until your arms are almost straight.','Lower slowly until the dumbbells are at about ear height.'],
      mistake:'Arching your lower back away from the pad.'},
    {name:'Reverse Pec Deck',
      pics:[{file:'reverse-pec-deck',start:'Hands together in front',finish:'Arms swept out wide'}],
      setup:'Sit facing the pad, with your chest against it. Set the seat so the handles are at shoulder height.',
      steps:['Hold the handles with your arms almost straight.','Open your arms out to the sides.','Squeeze the back of your shoulders for a second.','Return slowly.'],
      mistake:'Using too much weight and pulling with your whole back.'},
    {name:'Rear Delt Raise',move:true,
      pics:[{file:'rear-delt-raise',soon:true,start:'Bent over, dumbbells hanging down',finish:'Arms out wide, level with the shoulders'}],
      setup:'Hold a dumbbell in each hand. Bend forward from the hips until your chest is almost level with the floor, knees slightly bent.',
      steps:['Let the dumbbells hang under your shoulders, elbows slightly bent.','Raise your arms out to the sides, up to shoulder height.','Squeeze the back of your shoulders for a second.','Lower slowly.'],
      mistake:'Lifting your chest to swing the dumbbells up.'}]},
  {name:'Biceps',machines:[
    {name:'Dumbbell Curl',
      pics:[{file:'dumbbell-curl',start:'Arms hanging straight',finish:'Dumbbells near the shoulders'}],
      setup:'Stand tall with a dumbbell in each hand, palms facing forward.',
      steps:['Keep your elbows close to your sides.','Curl the dumbbells up towards your shoulders.','Squeeze your biceps for a second.','Lower slowly until your arms are straight.'],
      mistake:'Moving your elbows forward or swinging your back.'},
    {name:'Hammer Curl',
      pics:[{file:'hammer-curl',start:'Arms hanging straight',finish:'Dumbbells near the shoulders'}],
      setup:'Stand tall with a dumbbell in each hand, palms facing your body.',
      steps:['Keep your elbows close to your sides.','Curl the dumbbells up without turning your hands.','Lower slowly until your arms are straight.'],
      mistake:'Turning your palms up, which makes it a normal curl.'},
    {name:'Palms-Up Pulldown (biceps)',
      pics:[{file:'palms-up-pulldown-biceps',soon:true,start:'Arms reaching up, palms facing you',finish:'Bar at upper chest, elbows fully bent'}],
      setup:'Set the pad so it holds your thighs down. Hold the bar with your palms facing you, hands at about shoulder width.',
      steps:['Sit tall and keep your body still.','Pull the bar to your upper chest by bending your elbows.','Squeeze your biceps for a second.','Let the bar rise slowly until your arms are almost straight.'],
      mistake:'Leaning far back, which moves the work to your back.'}]},
  {name:'Triceps',machines:[
    {name:'Triceps Pushdown',
      pics:[{file:'triceps-pushdown',start:'Forearms up, elbows bent',finish:'Arms straight down'}],
      setup:'Fix a bar or rope to the high pulley. Stand close, with your elbows at your sides.',
      steps:['Start with your forearms just above level.','Push down until your arms are straight.','Squeeze your triceps for a second.','Let the handle rise slowly to the start.'],
      mistake:'Letting your elbows move away from your sides.'},
    {name:'Overhead Triceps Extension',
      pics:[{file:'overhead-triceps-extension',start:'Dumbbell behind the head',finish:'Arms straight overhead'}],
      setup:'Sit or stand tall. Hold one dumbbell with both hands above your head.',
      steps:['Point your elbows up and keep them close to your head.','Lower the dumbbell slowly behind your head.','Push it back up until your arms are straight.'],
      mistake:'Letting your elbows spread out wide.'},
    {name:'Dips',
      pics:[{file:'dips',soon:true,start:'Arms straight, body held up',finish:'Elbows bent, upper arms about level'}],
      setup:'Hold the parallel bars and push yourself up until your arms are straight. On an assisted machine, set the help and kneel on the pad.',
      steps:['Keep your body upright and your elbows close to your sides.','Lower slowly until your upper arms are about level with the floor.','Push back up until your arms are almost straight.'],
      mistake:'Dropping too low, which strains your shoulders.'}]},
  {name:'Quads and glutes',machines:[
    {name:'Leg Extension',
      pics:[{file:'leg-extension',start:'Knees bent',finish:'Legs straight'}],
      setup:"Set the back pad so your knees line up with the machine's pivot. The roller sits just above your feet.",
      steps:['Hold the side handles.','Straighten your legs.','Squeeze your thighs for a second.','Lower slowly.'],
      mistake:'Kicking the weight up and letting it drop.'},
    {name:'Leg Press',
      pics:[{file:'leg-press',start:'Knees bent deep',finish:'Legs almost straight'}],
      setup:'Sit with your back and hips flat on the pad. Put your feet at shoulder width in the middle of the plate.',
      steps:['Push the plate up a little and release the safety handles.','Lower slowly until your knees are at about 90 degrees.','Push through your whole foot until your legs are almost straight.','Lock the safety handles again when you finish.'],
      mistake:'Locking your knees hard, or letting your hips lift off the pad.'},
    {name:'Hack Squat (or Goblet Squat)',
      pics:[{file:'hack-squat',name:'Hack squat',start:'Bottom of the squat',finish:'Standing, knees soft'},
        {file:'goblet-squat',name:'Goblet squat',start:'Bottom of the squat',finish:'Standing tall'}],
      setup:'Put your back flat on the pad and your shoulders under the pads. Set your feet at shoulder width, a little forward.',
      steps:['Stand up and release the safety handles.','Bend your knees slowly until your thighs are about level with the plate.','Push through your whole foot to stand up.','For a goblet squat, hold one dumbbell at your chest and squat the same way.'],
      mistake:'Letting your heels lift or your knees fall inwards.'}]},
  {name:'Hamstrings and calves',machines:[
    {name:'Leg Curl',
      pics:[{file:'lying-leg-curl',start:'Legs straight',finish:'Heels toward your glutes'}],
      setup:"Line your knees up with the machine's pivot. The roller sits just above your heels.",
      steps:['Hold the handles and keep your hips on the pad.','Bend your knees and bring your heels towards you.','Squeeze for a second.','Return slowly until your legs are almost straight.'],
      mistake:'Lifting your hips to help move the weight.'},
    {name:'Standing Calf Raise',
      pics:[{file:'standing-calf-raise',start:'Heels low',finish:'Up on your toes'}],
      setup:'Put your shoulders under the pads and the front of your feet on the step, heels hanging off.',
      steps:['Stand tall with your knees almost straight.','Rise as high as you can on your toes.','Hold for a second.','Lower slowly until your heels are below the step.'],
      mistake:'Bouncing quickly instead of using the full movement.'}]},
  {name:'Abs',machines:[
    {name:'Cable Crunch',
      pics:[{file:'cable-crunch',start:'Torso upright, rope by the head',finish:'Elbows toward the knees'}],
      setup:'Fix a rope to the high pulley. Kneel facing the machine and hold the rope beside your head.',
      steps:['Keep your hips still.','Curl your chest down towards your knees.','Squeeze your abs for a second.','Rise slowly.'],
      mistake:'Sitting back with your hips or pulling with your arms.'},
    {name:'Sit-Up',
      pics:[{file:'sit-up',soon:true,start:'Lying down, knees bent',finish:'Chest up near the knees'}],
      setup:'Lie on your back with your knees bent and your feet flat on the floor or held under a pad. Cross your arms on your chest.',
      steps:['Tighten your stomach and curl your shoulders up first.','Keep going until your chest is near your knees.','Lower slowly until your shoulders touch the floor.'],
      mistake:'Pulling on your neck or throwing yourself up.'}]}
];
function renderMuscles(){
  const page=$('tab-muscles');
  if(page.innerHTML)return; // it never changes, and drawing it again would close the open cards
  const img=file=>`<img src="pictures/${file}" alt="" loading="lazy">`, soon=text=>`<div class="soon">${text}</div>`;
  const moving=m=>{
    const p=m.pics[0];
    return `<figure class="move">${m.gif?img(m.gif+'.gif'):p.soon?soon('Animation to come'):`<div class="loop">${img(p.file+'-start.svg')}${img(p.file+'-finish.svg')}</div>`}<figcaption><b>Start to finish</b></figcaption></figure>`;
  };
  const picture=(p,when,label)=>`<figure>${p.soon?soon('Drawing to come'):img(`${p.file}-${when}.svg`)}<figcaption><b>${label}</b> · ${esc(p[when])}</figcaption></figure>`;
  page.innerHTML=MUSCLES.map(g=>`<details class="card fold"><summary><b>${esc(g.name)}</b><small>${g.machines.length}</small></summary>
    ${g.machines.map(m=>`<details class="fold ex"><summary>${esc(m.name)}</summary>
      <div class="pics">${m.move?moving(m):''}${m.pics.map(p=>(p.name?`<b>${esc(p.name)}</b>`:'')+picture(p,'start','Start')+picture(p,'finish','Finish')).join('')}</div>
      <p><b>Set-up:</b> ${esc(m.setup)}</p>
      <ol>${m.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>
      <p><b>Mistake to avoid:</b> ${esc(m.mistake)}</p>
    </details>`).join('')}
  </details>`).join('');
}
