// The Muscle groups page: a card for each muscle group, with its machines, pictures and instructions.
// Loaded before app.js. The names match the exercises in WORKOUTS there.
//
// To add pictures: put the files in pictures/, list them in that machine's pics (start position first,
// then end position), and add them to FILES in sw.js. This repo is public, so only use pictures
// whose licence allows it.
const MUSCLES=[
  {name:'Chest',machines:[
    {name:'Pec Deck',pics:[],
      setup:'Set the seat so the handles are at chest height. Sit with your back flat on the pad.',
      steps:['Hold the handles with your elbows slightly bent.','Bring the handles together in front of your chest.','Squeeze your chest for a second.','Open slowly until you feel a gentle stretch.'],
      mistake:'Letting the weight pull your arms far behind your shoulders.'},
    {name:'Incline Machine Press',pics:[],
      setup:'Set the seat so the handles are level with your upper chest. Keep your feet flat on the floor.',
      steps:['Pull your shoulder blades back against the pad.','Press up and forward until your arms are almost straight.','Lower slowly until the handles are close to your chest.'],
      mistake:'Lifting your shoulders towards your ears as you press.'},
    {name:'Flat Machine Chest Press',pics:[],
      setup:'Set the seat so the handles are level with the middle of your chest. Keep your back on the pad.',
      steps:['Pull your shoulder blades back against the pad.','Press forward until your arms are almost straight.','Return slowly until you feel a gentle stretch in your chest.'],
      mistake:'Bouncing the weight at the bottom instead of controlling it.'},
    {name:'Incline Dumbbell Press',pics:[],
      setup:'Set the bench to about 30 degrees. Sit with the dumbbells on your thighs, then lean back and bring them to your shoulders.',
      steps:['Start with the dumbbells beside your upper chest, palms facing forward.','Press up until your arms are almost straight.','Lower slowly to the start.'],
      mistake:'Setting the bench too steep, which moves the work to your shoulders.'}]},
  {name:'Back',machines:[
    {name:'Straight-Arm Pulldown',pics:[],
      setup:'Fix a straight bar to the high pulley. Step back and lean forward a little from the hips.',
      steps:['Hold the bar at about shoulder width, arms almost straight.','Pull the bar down to your thighs in an arc.','Squeeze your back for a second.','Let the bar rise slowly to about head height.'],
      mistake:'Bending your elbows, which turns it into a triceps exercise.'},
    {name:'Lat Pulldown',pics:[],
      setup:'Set the pad so it holds your thighs down. Hold the bar a little wider than your shoulders.',
      steps:['Sit tall and lean back slightly.','Pull the bar to your upper chest, moving your elbows down.','Squeeze your back for a second.','Let the bar rise slowly until your arms are almost straight.'],
      mistake:'Swinging your body back to move the weight.'},
    {name:'Seated Cable Row',pics:[],
      setup:'Put your feet on the plates with your knees slightly bent. Sit tall and hold the handle.',
      steps:['Start with your arms straight and your back flat.','Pull the handle to your stomach, keeping your elbows close.','Squeeze your shoulder blades together.','Return slowly until your arms are straight.'],
      mistake:'Rounding your back or rocking backwards and forwards.'}]},
  {name:'Shoulders',machines:[
    {name:'Dumbbell Lateral Raise',pics:[],
      setup:'Stand with your feet at hip width and a dumbbell at each side.',
      steps:['Keep a slight bend in your elbows.','Raise your arms out to the sides, up to shoulder height.','Lower slowly to your sides.'],
      mistake:'Swinging the dumbbells up with your body.'},
    {name:'Seated Dumbbell Shoulder Press',pics:[],
      setup:'Set the bench almost upright. Sit with your back on the pad and the dumbbells at shoulder height.',
      steps:['Start with your palms facing forward.','Press up until your arms are almost straight.','Lower slowly until the dumbbells are at about ear height.'],
      mistake:'Arching your lower back away from the pad.'},
    {name:'Reverse Pec Deck',pics:[],
      setup:'Sit facing the pad, with your chest against it. Set the seat so the handles are at shoulder height.',
      steps:['Hold the handles with your arms almost straight.','Open your arms out to the sides.','Squeeze the back of your shoulders for a second.','Return slowly.'],
      mistake:'Using too much weight and pulling with your whole back.'}]},
  {name:'Biceps',machines:[
    {name:'Dumbbell Curl',pics:[],
      setup:'Stand tall with a dumbbell in each hand, palms facing forward.',
      steps:['Keep your elbows close to your sides.','Curl the dumbbells up towards your shoulders.','Squeeze your biceps for a second.','Lower slowly until your arms are straight.'],
      mistake:'Moving your elbows forward or swinging your back.'},
    {name:'Hammer Curl',pics:[],
      setup:'Stand tall with a dumbbell in each hand, palms facing your body.',
      steps:['Keep your elbows close to your sides.','Curl the dumbbells up without turning your hands.','Lower slowly until your arms are straight.'],
      mistake:'Turning your palms up, which makes it a normal curl.'}]},
  {name:'Triceps',machines:[
    {name:'Triceps Pushdown',pics:[],
      setup:'Fix a bar or rope to the high pulley. Stand close, with your elbows at your sides.',
      steps:['Start with your forearms just above level.','Push down until your arms are straight.','Squeeze your triceps for a second.','Let the handle rise slowly to the start.'],
      mistake:'Letting your elbows move away from your sides.'},
    {name:'Overhead Triceps Extension',pics:[],
      setup:'Sit or stand tall. Hold one dumbbell with both hands above your head.',
      steps:['Point your elbows up and keep them close to your head.','Lower the dumbbell slowly behind your head.','Push it back up until your arms are straight.'],
      mistake:'Letting your elbows spread out wide.'}]},
  {name:'Quads and glutes',machines:[
    {name:'Leg Extension',pics:[],
      setup:"Set the back pad so your knees line up with the machine's pivot. The roller sits just above your feet.",
      steps:['Hold the side handles.','Straighten your legs.','Squeeze your thighs for a second.','Lower slowly.'],
      mistake:'Kicking the weight up and letting it drop.'},
    {name:'Leg Press',pics:[],
      setup:'Sit with your back and hips flat on the pad. Put your feet at shoulder width in the middle of the plate.',
      steps:['Push the plate up a little and release the safety handles.','Lower slowly until your knees are at about 90 degrees.','Push through your whole foot until your legs are almost straight.','Lock the safety handles again when you finish.'],
      mistake:'Locking your knees hard, or letting your hips lift off the pad.'},
    {name:'Hack Squat (or Goblet Squat)',pics:[],
      setup:'Put your back flat on the pad and your shoulders under the pads. Set your feet at shoulder width, a little forward.',
      steps:['Stand up and release the safety handles.','Bend your knees slowly until your thighs are about level with the plate.','Push through your whole foot to stand up.','For a goblet squat, hold one dumbbell at your chest and squat the same way.'],
      mistake:'Letting your heels lift or your knees fall inwards.'}]},
  {name:'Hamstrings and calves',machines:[
    {name:'Leg Curl',pics:[],
      setup:"Line your knees up with the machine's pivot. The roller sits just above your heels.",
      steps:['Hold the handles and keep your hips on the pad.','Bend your knees and bring your heels towards you.','Squeeze for a second.','Return slowly until your legs are almost straight.'],
      mistake:'Lifting your hips to help move the weight.'},
    {name:'Standing Calf Raise',pics:[],
      setup:'Put your shoulders under the pads and the front of your feet on the step, heels hanging off.',
      steps:['Stand tall with your knees almost straight.','Rise as high as you can on your toes.','Hold for a second.','Lower slowly until your heels are below the step.'],
      mistake:'Bouncing quickly instead of using the full movement.'}]},
  {name:'Abs',machines:[
    {name:'Cable Crunch',pics:[],
      setup:'Fix a rope to the high pulley. Kneel facing the machine and hold the rope beside your head.',
      steps:['Keep your hips still.','Curl your chest down towards your knees.','Squeeze your abs for a second.','Rise slowly.'],
      mistake:'Sitting back with your hips or pulling with your arms.'}]}
];
function renderMuscles(){
  const page=$('tab-muscles');
  if(page.innerHTML)return; // it never changes, and drawing it again would close the open cards
  const picture=(m,i)=>m.pics[i]?`<img src="pictures/${esc(m.pics[i])}" alt="${esc(m.name)}, ${i?'end':'start'} position" loading="lazy">`:'<span>Picture coming</span>';
  page.innerHTML=MUSCLES.map(g=>`<details class="card fold"><summary><b>${esc(g.name)}</b><small>${g.machines.length}</small></summary>
    ${g.machines.map(m=>`<details class="fold ex"><summary>${esc(m.name)}</summary>
      <div class="pics">${['Start','End'].map((lb,i)=>`<figure><div>${picture(m,i)}</div><figcaption>${lb}</figcaption></figure>`).join('')}</div>
      <p><b>Set-up:</b> ${esc(m.setup)}</p>
      <ol>${m.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>
      <p><b>Mistake to avoid:</b> ${esc(m.mistake)}</p>
    </details>`).join('')}
  </details>`).join('');
}
