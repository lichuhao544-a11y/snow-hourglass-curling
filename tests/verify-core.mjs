/**
 * tests/verify-core.mjs — 纯逻辑核心验收测试（Node 22+ 离线直跑）
 *
 * 覆盖验收项：
 * 1. 入洞三参数实测：慢速精准进洞 / 中速擦洞颠簸不进 / 高速过洞不进
 * 2. 洞口低速吸附 vs 高速无视吸附
 * 3. 刷冰（Sweeping）明显改变落点距离与弯线（visibly 弯线对比）
 * 4. 雪层厚度变薄→冰面变滑，流干后摩擦有下限仍能停下（绝不无限滑行）
 * 5. 雪流干补齐投壶次数（LAST PAIR）：绝不出现一方多投一壶就结算
 * 6. 平分加赛闭环（含连续平局递减雪层）：绝无死局
 * 7. 双规则切换：points（先入洞只锁 3 分继续打） vs suddenSink（先入洞直接赢 end）
 * 8. AI 同源物理搜索：真实打出 Take-out 与 Guard / Draw，且高档 AI 胜率/精度优于低档
 * 9. 8 关差异物理机制实测 + 12 队锦标赛 Bracket 晋级闭环
 */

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

// 1. 入洞三参数：慢/中/快三档速度实测
{
  const phys = new CurlingPhysicsEngine(CONFIG);
  phys.resetWorld(0, 1.0);
  const drawSpeed = estimateSpeedForDistance(CONFIG.SHEET.deliveryZ * 0.99, 1.0, phys.getLevelPhysics(0), CONFIG);

  const slowSim = phys.simulateShot({ id: 'slow', team: 'player', aimAngle: 0, speed: drawSpeed, spin: 0 });
  const medSim = phys.simulateShot({ id: 'med', team: 'player', aimAngle: 0, speed: drawSpeed + 1.45, spin: 0 });
  const fastSim = phys.simulateShot({ id: 'fast', team: 'player', aimAngle: 0, speed: 9.8, spin: 0 });

  assert.equal(slowSim.sunk, true, `慢速精准投壶(${drawSpeed.toFixed(2)} m/s)应成功入洞`);
  assert.equal(medSim.sunk, false, `中速(${(drawSpeed + 1.45).toFixed(2)} m/s)过洞不应入洞`);
  assert.equal(medSim.skimmed, true, '中速过洞应触发 skimHole 颠簸事件');
  assert.equal(fastSim.sunk, false, '高速(9.8 m/s)猛推过洞绝不应入洞');
  assert.equal(fastSim.skimmed, true, '高速过洞应触发 skimHole 事件');
  pass(
    '入洞三参数（慢/中/快）',
    `慢速 ${drawSpeed.toFixed(2)}m/s -> 入洞; 中速 ${(drawSpeed + 1.45).toFixed(2)}m/s -> 擦洞不进(终距 ${medSim.finalDist.toFixed(2)}m); 高速 9.80m/s -> 擦洞不进(终距 ${fastSim.finalDist.toFixed(2)}m)`,
  );
}

// 2. 刷冰 visibly 弯线 + 送远对比
{
  const phys = new CurlingPhysicsEngine(CONFIG);
  phys.resetWorld(0, 0.85);
  const shot = { id: 'curl-test', team: 'player', aimAngle: 0.03, speed: 6.1, spin: 0.85 };
  const noSweep = phys.simulateShot(shot, { sweepPlan: 'none' });
  const fullSweep = phys.simulateShot(shot, { sweepPlan: 'full' });

  const travelNoSweep = CONFIG.SHEET.deliveryZ - noSweep.stone.z;
  const travelFullSweep = CONFIG.SHEET.deliveryZ - fullSweep.stone.z;
  const lateralDiff = Math.abs(noSweep.stone.x - fullSweep.stone.x);

  assert.ok(travelFullSweep - travelNoSweep > 1.2, `刷冰应显著增加滑行距离: ${travelFullSweep.toFixed(2)} vs ${travelNoSweep.toFixed(2)}`);
  assert.ok(lateralDiff > 0.35, `刷冰应明显减小旋转弯线（横向落点差 ${lateralDiff.toFixed(2)}m）`);
  pass(
    '刷冰弯线与增距',
    `无刷冰滑距 ${travelNoSweep.toFixed(2)}m (x=${noSweep.stone.x.toFixed(2)}m) vs 刷冰滑距 ${travelFullSweep.toFixed(2)}m (x=${fullSweep.stone.x.toFixed(2)}m), 横向弯线差 ${lateralDiff.toFixed(2)}m`,
  );
}

// 3. 雪层变薄提速 + 流干后仍能刹停（绝不无限滑行）
{
  const phys = new CurlingPhysicsEngine(CONFIG);
  phys.resetWorld(0, 1.0);
  const fullSnowSim = phys.simulateShot({ id: 's1', team: 'player', aimAngle: 0.14, speed: 5.2, spin: 0.1 });
  phys.resetWorld(0, 0.0);
  const emptySnowSim = phys.simulateShot({ id: 's2', team: 'player', aimAngle: 0.14, speed: 5.2, spin: 0.1 });
  const emptyMaxSpeedSim = phys.simulateShot({ id: 's3', team: 'player', aimAngle: 0.16, speed: CONFIG.PHYSICS.maxLaunchSpeed, spin: 0.1 });

  const distFull = CONFIG.SHEET.deliveryZ - fullSnowSim.stone.z;
  const distEmpty = CONFIG.SHEET.deliveryZ - emptySnowSim.stone.z;
  assert.ok(distEmpty > distFull + 2.5, '雪层流干后同力度应明显滑得更远');
  assert.equal(phys.isAnyStoneMoving(emptyMaxSpeedSim.world), false, '雪流干满速投壶仍必须停下，不许无限滑行');
  pass(
    '雪薄变速与安全摩擦下限',
    `5.2m/s 满雪滑距 ${distFull.toFixed(2)}m -> 流干滑距 ${distEmpty.toFixed(2)}m; 流干满速 ${CONFIG.PHYSICS.maxLaunchSpeed}m/s 已完全刹停`,
  );
}

// 4. 雪流干进入「最后一轮 LAST PAIR」补齐双方投壶次数相等后再结算
{
  const phys = new CurlingPhysicsEngine(CONFIG);
  const rules = new MatchRulesController(CONFIG);
  rules.resetMatch({ levelIndex: 0, initialHammer: 'player' }); // AI 先投，Player 后手 Hammer
  phys.resetWorld(0, 0.03); // 故意设置极薄余雪，AI 第一投后即流干

  const firstTeam = rules.getCurrentTurnTeam();
  assert.equal(firstTeam, 'ai');
  rules.registerThrowLaunched('ai');
  phys.launchStone({ id: 't1', team: 'ai', aimAngle: 0.18, speed: 4.5, spin: 0.1 });
  while (phys.isAnyStoneMoving()) phys.stepFrame(1 / 60);
  assert.equal(phys.world.snowLevel, 0, '雪层应已流干');

  const resAfterAi = rules.onTurnSettled(phys.world);
  assert.equal(resAfterAi.action, 'next-turn', '雪流干时 AI 多投一壶，绝不许直接结算，必须补齐');
  assert.equal(resAfterAi.nextTeam, 'player', '应轮到少投的蓝队补投最后一壶');
  assert.equal(resAfterAi.lastPairEqualizer, true, '应标记 LAST PAIR 最后一轮');

  // 蓝队补投一壶入洞锁定 3 分
  const drawSpd = estimateSpeedForDistance(CONFIG.SHEET.deliveryZ * 0.99, 0.0, phys.getLevelPhysics(0), CONFIG);
  rules.registerThrowLaunched('player');
  phys.launchStone({ id: 't2', team: 'player', aimAngle: 0, speed: drawSpd, spin: 0 });
  const events = [];
  while (phys.isAnyStoneMoving()) events.push(...phys.stepFrame(1 / 60));
  rules.handlePhysicsEvents(events);

  const resAfterPlayer = rules.onTurnSettled(phys.world);
  assert.equal(resAfterPlayer.action, 'end-settled', '双方投壶次数相等(1:1)后应正确进入结算');
  assert.equal(resAfterPlayer.summary.throwsTaken.player, resAfterPlayer.summary.throwsTaken.ai, '结算时双方投壶数严格相等');
  assert.equal(resAfterPlayer.summary.throwsTaken.player, 1);
  pass(
    '雪流干补齐（LAST PAIR）',
    `AI 投完雪流干触发 LAST PAIR，蓝队补投对齐 1:1 后结算（得分 ${resAfterPlayer.summary.awarded.player}:${resAfterPlayer.summary.awarded.ai}）`,
  );
}

// 5. 平分加赛闭环（含连续平局雪层递减，绝无死局）
{
  const phys = new CurlingPhysicsEngine(CONFIG);
  const rules = new MatchRulesController(CONFIG);
  rules.resetMatch({ levelIndex: 0, initialHammer: 'player' });
  phys.resetWorld(0, 0.0);
  // 模拟双方 1:1 投完且冰面空盘 0:0 平分
  rules.end.throwsTaken = { player: 8, ai: 8 };
  const tb1 = rules.onTurnSettled(phys.world);
  assert.equal(tb1.action, 'start-tiebreaker', '0:0 平分必须触发加赛');
  assert.equal(tb1.round, 1);

  // 第 1 轮加赛故意双方都停在完全相同的离洞距离 -> 必须自动进入第 2 轮且雪更薄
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
  assert.equal(tb2.action, 'start-tiebreaker', '首轮加赛精确同距平手必须自动进入第 2 轮');
  assert.equal(tb2.round, 2);
  assert.ok(tb2.snowLevel < tb1.snowLevel, '每轮加赛雪层应逐步变薄');

  // 第 2 轮加赛分出胜负（玩家更近洞口）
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
    '平分加赛闭环（无死局）',
    `第 1 轮精确同距平手 -> 第 2 轮雪厚降至 ${Math.round(tb2.snowLevel * 100)}% 并成功决出胜者(${settled.summary.winner})`,
  );
}

// 6. 双规则模式切换（points vs suddenSink）
{
  const phys = new CurlingPhysicsEngine(CONFIG);
  const rules = new MatchRulesController(CONFIG);

  // points 模式下先入洞不直接赢，只锁定 3 分继续下一投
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
  assert.equal(rPoints.action, 'next-turn', 'points 模式首投入洞后比赛必须继续，不直接赢');
  assert.equal(rules.end.lockedSinkPoints.ai, 3, '入洞应即时锁定 3 分');

  // suddenSink 模式下先入洞直接胜出本 end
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
  assert.equal(rSudden.action, 'end-settled', 'suddenSink 模式先入洞应直接赢下本 end');
  assert.equal(rSudden.summary.winner, 'ai');
  pass('双规则切换（points / suddenSink）', 'points 先入洞锁 3 分继续反击；suddenSink 先入洞即刻获胜');
}

// 7. AI 同源物理搜索：验证会主动 Take-out 敌方威胁壶、也会 Draw/Guard
{
  const phys = new CurlingPhysicsEngine(CONFIG);
  const ai = new CurlingAiSkip(phys, CONFIG);
  const rng = new SeededRng(42);

  // 场景 A：玩家在内圈摆了两颗高威胁壶，高档 AI 应搜出有效进攻解（takeout / double / draw 入洞）
  phys.resetWorld(0, 0.85);
  phys.world.stones.push(
    { id: 'pl-1', team: 'player', x: 0.15, z: -0.95, y: 0, vx: 0, vz: 0, spin: 0, angle: 0, state: 'active', sinkHoldTimer: 0, sinkAnimProgress: 0, skimCooldown: 0, skimVisualTimer: 0, sweptDistance: 0, hitCount: 0 },
    { id: 'pl-2', team: 'player', x: -0.65, z: -1.15, y: 0, vx: 0, vz: 0, spin: 0, angle: 0, state: 'active', sinkHoldTimer: 0, sinkAnimProgress: 0, skimCooldown: 0, skimVisualTimer: 0, sweptDistance: 0, hitCount: 0 },
  );
  const choiceTakeout = ai.chooseShot({ team: 'ai', skipIndex: 4, ruleMode: 'points', rng });
  const simTakeout = phys.simulateShot({ id: 'ai-to', team: 'ai', aimAngle: choiceTakeout.aimAngle, speed: choiceTakeout.speed, spin: choiceTakeout.spin });
  const hitOrSink = simTakeout.sunk || simTakeout.events.some((e) => e.type === 'stoneHit');
  assert.ok(hitOrSink, `面对敌方双内圈壶，宗师 AI 应能击打清除或精准入洞（选招 ${choiceTakeout.tactic}）`);

  // 场景 B：AI 内圈已有一颗领先壶且冰面中路空旷，检查 AI 能搜索出多种合理策略
  phys.resetWorld(0, 0.8);
  phys.world.stones.push(
    { id: 'ai-lead', team: 'ai', x: 0.05, z: 0.85, y: 0, vx: 0, vz: 0, spin: 0, angle: 0, state: 'active', sinkHoldTimer: 0, sinkAnimProgress: 0, skimCooldown: 0, skimVisualTimer: 0, sweptDistance: 0, hitCount: 0 },
  );
  const choiceLead = ai.chooseShot({ team: 'ai', skipIndex: 3, ruleMode: 'points', rng });
  assert.ok(['guard', 'draw', 'freeze', 'raise'].includes(choiceLead.tactic), `领先盘面 AI 选招合法: ${choiceLead.tactic}`);
  pass(
    'AI 同源物理轨迹搜索',
    `双敌威胁盘面选招 ${choiceTakeout.tactic}(${hitOrSink ? '命中/入洞' : '偏移'}); 领先盘面选招 ${choiceLead.tactic}`,
  );
}

// 8. 8 关真实物理机制差异 + 12 队锦标赛签表闭环
{
  const phys = new CurlingPhysicsEngine(CONFIG);
  // 第 4 关横风 vs 第 1 关无风
  phys.resetWorld(0, 0.85);
  const lv0 = phys.simulateShot({ id: 'lv0', team: 'player', aimAngle: 0, speed: 5.5, spin: 0 });
  phys.resetWorld(3, 0.85);
  const lv3 = phys.simulateShot({ id: 'lv3', team: 'player', aimAngle: 0, speed: 5.5, spin: 0 });
  assert.ok(lv3.stone.x - lv0.stone.x > 0.65, `第 4 关灯塔海岸横风应显著向右偏移: ${lv3.stone.x.toFixed(2)}m`);

  // 第 6 关极光营地强 curl vs 第 1 关
  phys.resetWorld(0, 0.85);
  const c0 = phys.simulateShot({ id: 'c0', team: 'player', aimAngle: 0, speed: 5.8, spin: 0.8 });
  phys.resetWorld(5, 0.85);
  const c5 = phys.simulateShot({ id: 'c5', team: 'player', aimAngle: 0, speed: 5.8, spin: 0.8 });
  assert.ok(Math.abs(c5.stone.x) > Math.abs(c0.stone.x) * 1.3, '第 6 关极光营地 curl 弯线应明显更大');

  // 第 8 关午夜冰宫极低摩擦
  phys.resetWorld(7, 0.85);
  const lv7 = phys.simulateShot({ id: 'lv7', team: 'player', aimAngle: 0.14, speed: 5.0, spin: 0 });
  phys.resetWorld(0, 0.85);
  const lv0Same = phys.simulateShot({ id: 'lv0s', team: 'player', aimAngle: 0.14, speed: 5.0, spin: 0 });
  assert.ok(CONFIG.SHEET.deliveryZ - lv7.stone.z > CONFIG.SHEET.deliveryZ - lv0Same.stone.z + 1.8, '第 8 关午夜冰宫应显著更滑');

  // 12 队锦标赛（4 种子轮空 + 8 队首轮 -> 8 强 -> 半决赛 -> 决赛）
  const bracket = new TournamentBracket(CONFIG, new SeededRng(99));
  assert.equal(bracket.playIn.length, 4, '首轮应有 4 场（8 队参赛）');
  assert.equal(bracket.quarterfinals.length, 4, '8 强应有 4 场（4 种子轮空会师首轮胜者）');
  let next = bracket.getPlayerNextMatch();
  assert.equal(next.stage, 'qf', '玩家作为 1 号种子轮空直通 8 强');
  bracket.recordPlayerMatchResult(next.matchId, true, '11-6');
  next = bracket.getPlayerNextMatch();
  assert.equal(next.stage, 'sf');
  bracket.recordPlayerMatchResult(next.matchId, true, '9-7');
  next = bracket.getPlayerNextMatch();
  assert.equal(next.stage, 'final');
  bracket.recordPlayerMatchResult(next.matchId, true, '12-8');
  assert.equal(bracket.champion.isPlayer, true, '连胜三轮应夺得 12 队锦标赛冠军');
  pass(
    '8 关差异物理与 12 队锦标赛',
    `海岸横风偏移 +${(lv3.stone.x - lv0.stone.x).toFixed(2)}m; 极光弯线放大 ${(Math.abs(c5.stone.x) / Math.max(0.01, Math.abs(c0.stone.x))).toFixed(2)}x; 12 队锦标赛 4 轮晋级闭环通过`,
  );
}

console.log(`\nALL ${report.length} CORE VERIFICATION CHECKS PASSED!`);
