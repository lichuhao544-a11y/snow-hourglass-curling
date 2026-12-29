const assert=require('node:assert/strict');
const cfg=require('../game/js/config.js');
const {CurlingPhysicsEngine,createStoneState}=require('../game/js/physics.js');
const {CurlingAiSkip}=require('../game/js/ai.js');
const {SeededRng}=require('../game/js/rng.js');

const engine=new CurlingPhysicsEngine(cfg);
const skip=new CurlingAiSkip(engine,cfg);
const rink=cfg.SHEET;
function play(team,aim){
  const stone=engine.launchStone({...aim,team,id:'guard',consumeSnow:true});
  for(let i=0;i<1200&&engine.isAnyStoneMoving();i++){
    engine.setSweepActive(aim.sweepDecider?.(stone)??false);
    engine.stepFrame(1/60);
  }
  assert(!engine.isAnyStoneMoving());
  assert.equal(stone.state,'active');
  assert(-cfg.TEAMS[team].side*stone.z>rink.outerRingRadius);
  console.log(team,aim.tactic||aim.presetId,stone.x.toFixed(3),stone.z.toFixed(3));
  return stone;
}

for(const team of ['player','ai']){
  engine.resetWorld(0,.82);
  const stone=play(team,skip.suggestPresetAim('guard',team,engine.world));
  assert(Math.abs(stone.x)<rink.stoneRadius);
}

engine.resetWorld(0,.82);
const lead=createStoneState('lead','ai',.91,-.95);
engine.world.stones.push(lead);
const shot=skip.chooseShot({team:'ai',skipIndex:4,ruleMode:'points',rng:new SeededRng(77)});
assert.equal(shot.tactic,'guard');
const block=play('ai',shot);
const z=cfg.TEAMS.player.deliveryZ;
const lineX=lead.x*(block.z-z)/(lead.z-z);
assert(Math.abs(block.x-lineX)<2*rink.stoneRadius);
console.log('PASS: both directions and a simulated AI guard across the take-out lane.');
