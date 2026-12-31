// Headless regression checks for physics, match rules, opponents and the tournament.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const CONFIG = require('../game/js/config.js');
const { SeededRng } = require('../game/js/rng.js');
const { CurlingPhysicsEngine } = require('../game/js/physics.js');
const { MatchRulesController, TournamentBracket } = require('../game/js/rules.js');
const { CurlingAiSkip, estimateSpeedForDistance } = require('../game/js/ai.js');

const report = [];
function pass(name, detail) {
  report.push({ name, detail });
  console.log(`[PASS] ${name} — ${detail}`);
}

{
  const phys = new CurlingPhysicsEngine(CONFIG);
  phys.resetWorld(0, 1.0);
  const drawSpeed = new CurlingAiSkip(phys, CONFIG).suggestPresetAim('button','player',phys.world).speed;

  const slowSim = phys.simulateShot({ id: 'slow', team: 'player', aimAngle: 0, speed: drawSpeed, spin: 0 });
  const medSim = phys.simulateShot({ id: 'med', team: 'player', aimAngle: 0, speed: drawSpeed + 1.45, spin: 0 });
  const fastSim = phys.simulateShot({ id: 'fast', team: 'player', aimAngle: 0, speed: 13.6, spin: 0 });

  assert.equal(slowSim.sunk, true);
  assert.equal(slowSim.skimmed,false);
  phys.world=slowSim.world;
  const next=new CurlingAiSkip(phys,CONFIG).suggestPresetAim('button','ai',phys.world);
  const second=phys.simulateShot(next);
  assert.equal(second.sunk,false);
  assert.equal(second.world.sunkHistory.length,1);
  assert.ok(second.finalDist<CONFIG.PHYSICS.sinkRadius);
  assert.equal(medSim.sunk, false);
  assert.equal(medSim.skimmed, true);
  assert.equal(fastSim.sunk, false);
  assert.equal(fastSim.skimmed, true);
  pass(
    `Sink gate`,
    [slowSim,medSim,fastSim].map(sim=>{
      const ev=sim.events.find(e=>['sink','skimHole'].includes(e.type));
      return (ev.speedAtSink??ev.speedAtHole).toFixed(3)+' m/s '+ev.type;
    }).join(', '),
  );
}

{
  const phys = new CurlingPhysicsEngine(CONFIG);
  phys.resetWorld(0, 0.85);
  const shot = { id: 'curl-test', team: 'player', aimAngle: 0.03, speed: 6.1, spin: 0.85 };
  const noSweep = phys.simulateShot(shot, { sweepPlan: 'none' });
  const fullSweep = phys.simulateShot(shot, { sweepPlan: 'full' });

  const travelNoSweep = CONFIG.SHEET.deliveryZ - noSweep.stone.z;
  const travelFullSweep = CONFIG.SHEET.deliveryZ - fullSweep.stone.z;
  const lateralDiff = Math.abs(noSweep.stone.x - fullSweep.stone.x);

  assert.ok(travelFullSweep - travelNoSweep > 1.2);
  assert.ok(lateralDiff > 0.35);
  pass(
    `Sweeping`,
    `Travel ${travelNoSweep.toFixed(2)} m vs ${travelFullSweep.toFixed(2)} m, lateral difference ${lateralDiff.toFixed(2)} m`,
  );
}

{
  const phys = new CurlingPhysicsEngine(CONFIG);
  phys.resetWorld(0, 1.0);
  const fullSnowSim = phys.simulateShot({ id: 's1', team: 'player', aimAngle: 0.14, speed: 5.2, spin: 0.1 });
  phys.resetWorld(0, 0.0);
  const emptySnowSim = phys.simulateShot({ id: 's2', team: 'player', aimAngle: 0.14, speed: 5.2, spin: 0.1 });
  const emptyMaxSpeedSim = phys.simulateShot({ id: 's3', team: 'player', aimAngle: 0.16, speed: CONFIG.PHYSICS.maxLaunchSpeed, spin: 0.1 });

  const distFull = CONFIG.SHEET.deliveryZ - fullSnowSim.stone.z;
  const distEmpty = CONFIG.SHEET.deliveryZ - emptySnowSim.stone.z;
  assert.ok(distEmpty > distFull + 2.5);
  assert.equal(phys.isAnyStoneMoving(emptyMaxSpeedSim.world), false);
  pass(
    `Friction floor`,
    `Travel ${distFull.toFixed(2)} m vs ${distEmpty.toFixed(2)} m on bare ice`,
  );
}

{
  const phys = new CurlingPhysicsEngine(CONFIG);
  const rules = new MatchRulesController(CONFIG);
  rules.resetMatch({ levelIndex: 0, initialHammer: 'player' });
  phys.resetWorld(0, 0.03);

  const firstTeam = rules.getCurrentTurnTeam();
  assert.equal(firstTeam, 'ai');
  rules.registerThrowLaunched('ai');
  phys.launchStone({ id: 't1', team: 'ai', aimAngle: 0.18, speed: 4.5, spin: 0.1 });
  while (phys.isAnyStoneMoving()) phys.stepFrame(1 / 60);
  assert.equal(phys.world.snowLevel, 0);

  const resAfterAi = rules.onTurnSettled(phys.world);
  assert.equal(resAfterAi.action, 'next-turn');
  assert.equal(resAfterAi.nextTeam, 'player');
  assert.equal(resAfterAi.lastPairEqualizer, true);

  const drawSpd = estimateSpeedForDistance(CONFIG.SHEET.deliveryZ * 0.99, 0.0, phys.getLevelPhysics(0), CONFIG);
  rules.registerThrowLaunched('player');
  phys.launchStone({ id: 't2', team: 'player', aimAngle: 0, speed: drawSpd, spin: 0 });
  const events = [];
  while (phys.isAnyStoneMoving()) events.push(...phys.stepFrame(1 / 60));
  rules.handlePhysicsEvents(events);

  const resAfterPlayer = rules.onTurnSettled(phys.world);
  assert.equal(resAfterPlayer.action, 'end-settled');
  assert.equal(resAfterPlayer.summary.throwsTaken.player, resAfterPlayer.summary.throwsTaken.ai);
  assert.equal(resAfterPlayer.summary.throwsTaken.player, 1);
  pass(
    `Last pair`,
    `Equal throws after snow depletion`,
  );
}

{
  const rules = new MatchRulesController(CONFIG);
  rules.resetMatch({totalEnds: 1});
  const rock = (team,x) => ({team,x,z:0,state:'active'});
  const board = {stones:[], sunkHistory:[]};
  const blank = rules.finalizeEnd(board);
  assert.equal(blank.nextHammer,'player');
  assert.equal(rules.match.totalEnds,2);
  rules.advanceToNextEnd(1);
  board.stones.push(rock('player',.4),rock('player',1.2),rock('ai',2),rock('player',3));
  const score = () => require('../game/js/rules.js').evaluateBoardScores(board,{},CONFIG);
  assert.equal(score().player.total,2);
  board.sunkHistory.push({team:'ai'},{team:'player'});
  assert.equal(score().ai.total,1);
  assert.equal(score().player.total,0);
  assert.equal(rules.finalizeEnd(board).matchWinner,'ai');
  pass('Scoring','Blank retains hammer, extra end and first lock');
}

{
  const phys = new CurlingPhysicsEngine(CONFIG);

  phys.resetWorld(0, 0.85);
  const lv0 = phys.simulateShot({ id: 'lv0', team: 'player', aimAngle: 0, speed: 5.5, spin: 0 });
  phys.resetWorld(3, 0.85);
  const lv3 = phys.simulateShot({ id: 'lv3', team: 'player', aimAngle: 0, speed: 5.5, spin: 0 });
  assert.ok(lv3.stone.x - lv0.stone.x > 0.65);

  phys.resetWorld(0, 0.85);
  const c0 = phys.simulateShot({ id: 'c0', team: 'player', aimAngle: 0, speed: 5.8, spin: 0.8 });
  phys.resetWorld(5, 0.85);
  const c5 = phys.simulateShot({ id: 'c5', team: 'player', aimAngle: 0, speed: 5.8, spin: 0.8 });
  assert.ok(Math.abs(c5.stone.x) > Math.abs(c0.stone.x) * 1.3);

  phys.resetWorld(7, 0.85);
  const lv7 = phys.simulateShot({ id: 'lv7', team: 'player', aimAngle: 0.14, speed: 5.0, spin: 0 });
  phys.resetWorld(0, 0.85);
  const lv0Same = phys.simulateShot({ id: 'lv0s', team: 'player', aimAngle: 0.14, speed: 5.0, spin: 0 });
  assert.ok(CONFIG.SHEET.deliveryZ - lv7.stone.z > CONFIG.SHEET.deliveryZ - lv0Same.stone.z + 1.8);

  const bracket = new TournamentBracket(CONFIG, new SeededRng(99));
  assert.equal(bracket.playIn.length, 4);
  assert.equal(bracket.quarterfinals.length, 4);
  let next = bracket.getPlayerNextMatch();
  assert.equal(next.stage, 'qf');
  bracket.recordPlayerMatchResult(next.matchId, true, '11-6');
  next = bracket.getPlayerNextMatch();
  assert.equal(next.stage, 'sf');
  bracket.recordPlayerMatchResult(next.matchId, true, '9-7');
  next = bracket.getPlayerNextMatch();
  assert.equal(next.stage, 'final');
  bracket.recordPlayerMatchResult(next.matchId, true, '12-8');
  assert.equal(bracket.champion.isPlayer, true);
  pass(
    `Venue modifiers and 12-team cup`,
    `Coastal drift +${(lv3.stone.x-lv0.stone.x).toFixed(2)} m, increased curl, faster palace ice and a complete bracket`,
  );
}

console.log(`\nALL ${report.length} CORE VERIFICATION CHECKS PASSED!`);
