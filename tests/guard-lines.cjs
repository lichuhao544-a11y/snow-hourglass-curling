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
  assert(stone.z>rink.outerRingRadius);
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
console.log('PASS: both teams and a simulated AI guard across the take-out lane.');

engine.resetWorld(0,1);
play('ai',skip.suggestPresetAim('guard','ai',engine.world));
const run=id=>engine.simulateShot(skip.suggestPresetAim(id,'player',engine.world));
const draw=run('draw');
assert.ok(draw.finalDist<.6 && !draw.events.some(e=>e.type==='stoneHit'));
const peel=run('peel');
assert.ok(peel.world.stones.every(s=>s.state==='out'));
console.log('PASS: draw around a live guard and peel both stones off the sheet.');

const {MatchRulesController}=require('../game/js/rules.js');
const rules=new MatchRulesController(cfg);
function deliver(preset,extraSpeed=0){
  const team=rules.getCurrentTurnTeam();
  const w=engine.world;
  const aim=skip.suggestPresetAim(preset,team,w);
  aim.speed+=extraSpeed;
  rules.registerThrowLaunched(team);
  const rock=engine.launchStone({...aim,team,id:team+preset});
  assert.equal(rock.z,rink.deliveryZ);
  assert.ok(rock.vz<0);
  const events=[];
  let closest=Infinity;
  for(let frame=0;engine.isAnyStoneMoving();frame++){
    assert.ok(frame<2400);
    const batch=engine.stepFrame(1/120);
    events.push(...batch);
    rules.handlePhysicsEvents(batch);
    closest=Math.min(closest,Math.hypot(rock.x,rock.z));
  }
  assert.equal(rules.onTurnSettled(w).action,'next-turn');
  return {rock,events,closest};
}
for(const tactic of ['freeze','takeout','button']){
  engine.resetWorld(0,1);
  rules.resetMatch();
  const target=deliver(tactic==='button'?'button':'draw').rock;
  const {rock,events,closest}=deliver(tactic,tactic==='button'?.02:0);
  if(tactic==='button'){
    assert.equal(target.state,'sunk');
    assert.ok(closest<cfg.PHYSICS.sinkRadius);
    assert.equal(rock.state,'active');
    assert.equal(engine.world.sunkHistory.length,1);
    assert.equal(rules.end.lockedTeam,'ai');
    assert.ok(!events.some(e=>e.type==='sink'));
    assert.ok(rock.z<0 && Math.hypot(rock.x,rock.z)<cfg.PHYSICS.sinkRadius);
    console.log('Second stone crossed center and stopped at z',rock.z.toFixed(3));
  }else{
    assert.ok(events.some(e=>e.type==='stoneHit'));
    if(tactic==='freeze'){
      const gap=Math.hypot(target.x-rock.x,target.z-rock.z)-2*rink.stoneRadius;
      console.log('Freeze gap',gap);
      assert.ok(gap>=-.002 && gap<.06);
      assert.equal(rock.state,'active');
      assert.equal(target.state,'active');
    }else assert.equal(target.state,'out');
  }
  console.log('PASS: same hack',tactic);
}

engine.resetWorld(0,1);
const errors=[];
for(let skipIndex=0;skipIndex<5;skipIndex++){
  let sum=0;
  for(let seed=1;seed<=32;seed++){
    const shot=skip.chooseShot({skipIndex,rng:new SeededRng(seed),score:{ai:0,player:1}});
    assert.equal(shot.tactic,'draw');
    const sim=engine.simulateShot({...shot,team:'ai'});
    sum+=sim.sunk?0:sim.finalDist;
  }
  errors.push(sum/32);
}
console.log('Five tiers, mean draw distance (m)',errors.map(d=>d.toFixed(3)));
assert.equal(new Set(errors.map(d=>d.toFixed(2))).size,5);
assert.ok(errors[0]>errors[4]);
