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
  const drawSpeed = estimateSpeedForDistance(CONFIG.SHEET.deliveryZ * 0.99, 1.0, phys.getLevelPhysics(0), CONFIG);

  const slowSim = phys.simulateShot({ id: 'slow', team: 'player', aimAngle: 0, speed: drawSpeed, spin: 0 });
  const medSim = phys.simulateShot({ id: 'med', team: 'player', aimAngle: 0, speed: drawSpeed + 1.45, spin: 0 });
  const fastSim = phys.simulateShot({ id: 'fast', team: 'player', aimAngle: 0, speed: 9.8, spin: 0 });

  assert.equal(slowSim.sunk, true);
  assert.equal(medSim.sunk, false);
  assert.equal(medSim.skimmed, true);
  assert.equal(fastSim.sunk, false);
  assert.equal(fastSim.skimmed, true);
  pass(
    `Sink gate`,
    `Draw sinks, medium and fast shots skim`,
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
  const phys = new CurlingPhysicsEngine(CONFIG);
  const rules = new MatchRulesController(CONFIG);
  rules.resetMatch({ levelIndex: 0, initialHammer: 'player' });
  phys.resetWorld(0, 0.0);

  rules.end.throwsTaken = { player: 8, ai: 8 };
  const tb1 = rules.onTurnSettled(phys.world);
  assert.equal(tb1.action, 'start-tiebreaker');
  assert.equal(tb1.round, 1);

  const firstShooter = tb1.nextTeam;
  phys.resetWorld(0, tb1.snowLevel);
  rules.registerThrowLaunched(firstShooter);
  phys.world.stones.push({ id: 'tb1-a', team: firstShooter, x: 1.0, z: 0.0, vx: 0, vz: 0, state: 'active' });
  const tb1Next = rules.onTurnSettled(phys.world);
  assert.equal(tb1Next.action, 'tiebreaker-next-shooter');

  phys.resetWorld(0, tb1Next.snowLevel);
  rules.registerThrowLaunched(tb1Next.nextTeam);
  phys.world.stones.push({ id: 'tb1-b', team: tb1Next.nextTeam, x: -1.0, z: 0.0, vx: 0, vz: 0, state: 'active' });
  const tb2 = rules.onTurnSettled(phys.world);
  assert.equal(tb2.action, 'start-tiebreaker');
  assert.equal(tb2.round, 2);
  assert.ok(tb2.snowLevel < tb1.snowLevel);

  phys.resetWorld(0, tb2.snowLevel);
  rules.registerThrowLaunched(tb2.nextTeam);
  phys.world.stones.push({ id: 'tb2-a', team: tb2.nextTeam, x: 0, z: tb2.nextTeam === 'player' ? 0.6 : 1.4, vx: 0, vz: 0, state: 'active' });
  const tb2Next = rules.onTurnSettled(phys.world);
  phys.resetWorld(0, tb2Next.snowLevel);
  rules.registerThrowLaunched(tb2Next.nextTeam);
  phys.world.stones.push({ id: 'tb2-b', team: tb2Next.nextTeam, x: 0, z: tb2Next.nextTeam === 'player' ? 0.6 : 1.4, vx: 0, vz: 0, state: 'active' });
  const settled = rules.onTurnSettled(phys.world);
  assert.equal(settled.action, 'end-settled');
  assert.equal(settled.summary.winner, 'player');
  pass(
    `Tiebreak`,
    `Equal distances force another round. Winner on ${Math.round(tb2.snowLevel * 100)}% snow is ${settled.summary.winner}`,
  );
}

{
  const phys = new CurlingPhysicsEngine(CONFIG);
  const rules = new MatchRulesController(CONFIG);

  rules.setRuleMode('points');
  rules.resetMatch({ levelIndex: 0, initialHammer: 'player' });
  phys.resetWorld(0, 1.0);
  const drawSpd = estimateSpeedForDistance(CONFIG.SHEET.deliveryZ * 0.99, 1.0, phys.getLevelPhysics(0), CONFIG);
  rules.registerThrowLaunched('ai');
  phys.launchStone({ id: 'p1', team: 'ai', aimAngle: 0, speed: drawSpd, spin: 0 });
  const ev1 = [];
  while (phys.isAnyStoneMoving()) ev1.push(...phys.stepFrame(1 / 60));
  rules.handlePhysicsEvents(ev1);
  const rPoints = rules.onTurnSettled(phys.world);
  assert.equal(rPoints.action, 'next-turn');
  assert.equal(rules.end.lockedSinkPoints.ai, 3);

  rules.setRuleMode('suddenSink');
  rules.resetMatch({ levelIndex: 0, initialHammer: 'player' });
  phys.resetWorld(0, 1.0);
  rules.registerThrowLaunched('ai');
  phys.launchStone({ id: 's1', team: 'ai', aimAngle: 0, speed: drawSpd, spin: 0 });
  const ev2 = [];
  while (phys.isAnyStoneMoving()) ev2.push(...phys.stepFrame(1 / 60));
  const sinkState = rules.handlePhysicsEvents(ev2);
  assert.equal(sinkState.suddenEndTriggered, true);
  const rSudden = rules.onTurnSettled(phys.world);
  assert.equal(rSudden.action, 'end-settled');
  assert.equal(rSudden.summary.winner, 'ai');
  pass('Rule modes', 'Points banks a sink. Sudden Sink ends play.');
}

{
  const phys = new CurlingPhysicsEngine(CONFIG);
  const ai = new CurlingAiSkip(phys, CONFIG);
  const rng = new SeededRng(42);

  phys.resetWorld(0, 0.85);
  phys.world.stones.push(
    { id: 'pl-1', team: 'player', x: 0.15, z: -0.95, y: 0, vx: 0, vz: 0, spin: 0, angle: 0, state: 'active', sinkHoldTimer: 0, sinkAnimProgress: 0, skimCooldown: 0, skimVisualTimer: 0, sweptDistance: 0, hitCount: 0 },
    { id: 'pl-2', team: 'player', x: -0.65, z: -1.15, y: 0, vx: 0, vz: 0, spin: 0, angle: 0, state: 'active', sinkHoldTimer: 0, sinkAnimProgress: 0, skimCooldown: 0, skimVisualTimer: 0, sweptDistance: 0, hitCount: 0 },
  );
  const choiceTakeout = ai.chooseShot({ team: 'ai', skipIndex: 4, ruleMode: 'points', rng });
  const simTakeout = phys.simulateShot({ id: 'ai-to', team: 'ai', aimAngle: choiceTakeout.aimAngle, speed: choiceTakeout.speed, spin: choiceTakeout.spin });
  const hitOrSink = simTakeout.sunk || simTakeout.events.some((e) => e.type === 'stoneHit');
  assert.ok(hitOrSink);

  phys.resetWorld(0, 0.8);
  phys.world.stones.push(
    { id: 'ai-lead', team: 'ai', x: 0.05, z: 0.85, y: 0, vx: 0, vz: 0, spin: 0, angle: 0, state: 'active', sinkHoldTimer: 0, sinkAnimProgress: 0, skimCooldown: 0, skimVisualTimer: 0, sweptDistance: 0, hitCount: 0 },
  );
  const choiceLead = ai.chooseShot({ team: 'ai', skipIndex: 3, ruleMode: 'points', rng });
  assert.ok(['guard', 'draw', 'freeze', 'raise'].includes(choiceLead.tactic));
  pass(
    `AI search`,
    `${choiceTakeout.tactic} under threat, ${choiceLead.tactic} when leading`,
  );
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
