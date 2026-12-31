import assert from 'node:assert/strict';
import cfg from '../game/js/config.js';
import { CurlingPhysicsEngine } from '../game/js/physics.js';
import { MatchRulesController } from '../game/js/rules.js';
import { CurlingAiSkip } from '../game/js/ai.js';
import { SeededRng } from '../game/js/rng.js';

const engine = new CurlingPhysicsEngine(cfg);
const rules = new MatchRulesController(cfg);
const skip = new CurlingAiSkip(engine,cfg);
const rng = new SeededRng(20261231);
rules.resetMatch({totalEnds:8});
const calls = {};
let total = 0, sinks = 0, attempts = 0, successes = 0;
for (let e=0; !rules.match.matchWinner; e++) {
  assert.ok(e<32);
  engine.resetWorld(e%8,1);
  let hits=0, takes=0;
  const world = engine.world;
  while (rules.end.status==='playing') {
    const team = rules.getCurrentTurnTeam();
    const decision = skip.chooseShot({team, rng, skipIndex: team==='player'?3: e%5,
      endState:rules.end,score:rules.match.matchScore});
    const {tactic,targetId} = decision;
    calls[tactic]=(calls[tactic]||0)+1;
    const target = world.stones.find(s=>s.id===targetId);
    rules.registerThrowLaunched(team);
    const stone = engine.launchStone({...decision,team,id:String(++total)});
    assert.ok(stone.vz<0);
    let frames=0;
    while(engine.isAnyStoneMoving()) {
      assert.ok(++frames<1800);
      engine.setSweepActive(decision.sweepDecider(stone));
      rules.handlePhysicsEvents(engine.stepFrame(1/60));
    }
    if (tactic==='takeout') {
      takes++;
      if (target.state==='out' || (target.state==='active' &&
          Math.hypot(target.x,target.z)>cfg.SHEET.outerRingRadius+cfg.SHEET.stoneRadius)) hits++;
    }
    rules.onTurnSettled(world);
    assert.ok(world.sunkHistory.length<=1);
  }
  const s=rules.end.summary;
  if(world.stones.length<16) assert.ok(world.snowLevel===0 && s.lastPairUsed);
  assert.equal(s.throwsTaken.player,s.throwsTaken.ai);
  assert.equal(world.stones.at(-1).team,rules.end.hammer);
  assert.ok(!s.awarded.player || !s.awarded.ai);
  sinks+=world.sunkHistory.length;
  attempts+=takes;
  successes+=hits;
  console.log(e+1,world.stones.length,s.awarded,'lock',world.sunkHistory[0]?.team||'-','takeouts',hits,takes);
  if (!rules.match.matchWinner) rules.advanceToNextEnd((e+1)%8);
}
assert.ok(attempts && successes && successes<attempts);
assert.ok(rules.match.endHistory.length>=8);
console.log(rules.match.matchScore,{total,sinks,attempts,successes,calls});
