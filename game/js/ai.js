/**
 * game/js/ai.js — 基于同源物理引擎前向模拟的候选轨迹搜索 AI（5 档 Skip 真实区分）
 *
 * 系统清单：
 * - 完全复用 physics.js 的 simulateShot 物理前向模拟，绝不作弊瞬移或篡改碰撞结果
 * - 针对当前盘面敌我壶分布、雪层厚度、Hammer 后手与双规则模式，生成 Draw / Guard / Take-out / Freeze / Raise / Double 候选
 * - 根据入洞价值、环区得分差、防守遮挡（Guard）价值与失误风险对每个候选打分选优
 * - 5 档 AI Skip 在搜索预算、战术权重、出手抖动误差与滑行刷冰纠偏上真实分层
 */

function resolveAiDependencies(physicsEngine, configOverride) {
  const cfg =
    configOverride ||
    (physicsEngine && physicsEngine.config) ||
    (typeof window !== 'undefined' && window.SnowCurling && window.SnowCurling.CONFIG) ||
    (typeof globalThis !== 'undefined' && globalThis.SNOW_CONFIG);
  return cfg;
}

/** 估算在当前雪层和关卡下，从发球线刚好滑行 distance 米所需的基准初速度 */
function estimateSpeedForDistance(distance, snowLevel, levelPhysics, config) {
  const P = config.PHYSICS;
  const clampedSnow = Math.max(0, Math.min(1, snowLevel));
  const muBase = P.frictionEmptySnow + (P.frictionFullSnow - P.frictionEmptySnow) * Math.pow(clampedSnow, 0.88);
  const mu = Math.max(P.frictionMinClamp, Math.min(P.frictionMaxClamp, muBase * (levelPhysics.frictionScale ?? 1.0)));
  const speed = Math.sqrt(Math.max(0.5, 2 * mu * P.gravity * Math.max(1.2, distance)));
  return Math.max(P.minLaunchSpeed, Math.min(P.maxLaunchSpeed, speed));
}

/** 根据目标点 (tx, tz) 反算粗略瞄准角与初速度（考虑旋转弧线补偿） */
function aimAtPoint(team, tx, tz, speed, spin, config) {
  const side = config.TEAMS[team].side; // player:+1 (z=+9.2 -> -Z), ai:-1 (z=-9.2 -> +Z)
  const startZ = config.TEAMS[team].deliveryZ;
  const dx = tx;
  const dz = tz - startZ;
  const forward = Math.max(1.0, Math.abs(dz));
  // 基准方向角（sin(angle) * side = dx / dist）
  let angle = Math.atan2(dx * side, forward);
  // 旋转弧线提前量补偿：顺时针(spin>0)相对前进方向向右偏，因此起始角向左回补
  const curlComp = -spin * 0.145 * (6.2 / Math.max(3.2, speed));
  angle += curlComp;
  const clamped = Math.max(-config.PHYSICS.maxAimAngleRad, Math.min(config.PHYSICS.maxAimAngleRad, angle));
  return { aimAngle: clamped, speed, spin };
}

class CurlingAiSkip {
  constructor(physicsEngine, configOverride) {
    this.physics = physicsEngine;
    this.config = resolveAiDependencies(physicsEngine, configOverride);
  }

  /**
   * 为指定阵营与 6 种预设之一计算瞄准辅助建议（玩家和 AI 共用，纯粹几何+物理估算）
   */
  suggestPresetAim(presetId, team, world) {
    const cfg = this.config;
    const side = cfg.TEAMS[team].side;
    const startZ = cfg.TEAMS[team].deliveryZ;
    const oppTeam = team === 'player' ? 'ai' : 'player';
    const levelPhysics = this.physics.getLevelPhysics(world.levelIndex);
    const activeOpp = world.stones
      .filter((s) => s.state === 'active' && s.team === oppTeam)
      .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    const activeOwn = world.stones
      .filter((s) => s.state === 'active' && s.team === team)
      .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));

    const drawDist = Math.abs(startZ);
    const drawSpeed = estimateSpeedForDistance(drawDist * 0.985, world.snowLevel, levelPhysics, cfg);

    if (presetId === 'guard') {
      // Opposing deliveries start across the house. Protect the opponent-facing lane.
      const targetZ = -side * cfg.SHEET.guardLineZ;
      const guardDist = Math.abs(startZ - targetZ);
      const guardSpeed = estimateSpeedForDistance(guardDist, world.snowLevel, levelPhysics, cfg);
      const targetX = activeOwn.length > 0 ? Math.max(-1.2, Math.min(1.2, activeOwn[0].x * 0.6)) : 0;
      return { ...aimAtPoint(team, targetX, targetZ, guardSpeed, 0.25, cfg), presetId };
    }

    if (presetId === 'takeout') {
      const target = activeOpp[0] || { x: 0, z: 0 };
      const speed = Math.min(cfg.PHYSICS.maxLaunchSpeed, Math.max(drawSpeed * 1.48, 8.8));
      return { ...aimAtPoint(team, target.x, target.z, speed, target.x >= 0 ? -0.15 : 0.15, cfg), presetId };
    }

    if (presetId === 'freeze') {
      const target = activeOpp[0] || { x: 0, z: 0 };
      const stopZ = target.z + side * (cfg.SHEET.stoneRadius * 2.15);
      const dist = Math.hypot(target.x, startZ - stopZ);
      const speed = estimateSpeedForDistance(dist * 0.99, world.snowLevel, levelPhysics, cfg);
      const spin = target.x >= 0 ? -0.45 : 0.45;
      return { ...aimAtPoint(team, target.x, stopZ, speed, spin, cfg), presetId };
    }

    if (presetId === 'raise') {
      const frontOwn = activeOwn.find((s) => s.z * side > 0.6) || activeOwn[0] || { x: 0, z: side * 2.5 };
      const speed = Math.min(cfg.PHYSICS.maxLaunchSpeed, Math.max(drawSpeed * 1.24, 7.6));
      return { ...aimAtPoint(team, frontOwn.x, frontOwn.z, speed, 0.12, cfg), presetId };
    }

    if (presetId === 'double') {
      let tx = 0;
      let tz = 0;
      if (activeOpp.length >= 2) {
        tx = (activeOpp[0].x + activeOpp[1].x) * 0.5;
        tz = (activeOpp[0].z + activeOpp[1].z) * 0.5;
      } else if (activeOpp.length === 1) {
        tx = activeOpp[0].x + 0.22;
        tz = activeOpp[0].z;
      }
      const speed = Math.min(cfg.PHYSICS.maxLaunchSpeed, 9.8);
      return { ...aimAtPoint(team, tx, tz, speed, -0.15, cfg), presetId };
    }

    // 默认 Draw（精准入洞：速度微调至刚好以低速滑入洞口吸附区）
    const spin = levelPhysics.windX ? -Math.sign(levelPhysics.windX) * 0.55 : 0.35;
    return { ...aimAtPoint(team, 0, 0, drawSpeed, spin, cfg), presetId: 'draw' };
  }

  /**
   * AI 核心决策入口：构造多样化候选集 → 逐一运行 physics.simulateShot → 按盘面价值选最优投壶
   */
  chooseShot(context) {
    const {
      team = 'ai',
      skipIndex = 1,
      ruleMode = 'points',
      endState = null,
      rng = null,
    } = context || {};

    const cfg = this.config;
    const world = this.physics.world;
    const skip = cfg.AI_SKIPS[skipIndex] || cfg.AI_SKIPS[1];
    const side = cfg.TEAMS[team].side;
    const oppTeam = team === 'player' ? 'ai' : 'player';
    const levelPhysics = this.physics.getLevelPhysics(world.levelIndex);
    const startZ = cfg.TEAMS[team].deliveryZ;

    const activeOpp = world.stones
      .filter((s) => s.state === 'active' && s.team === oppTeam)
      .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    const activeOwn = world.stones
      .filter((s) => s.state === 'active' && s.team === team)
      .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));

    const drawSpeed = estimateSpeedForDistance(Math.abs(startZ) * 0.98, world.snowLevel, levelPhysics, cfg);
    const candidates = [];

    // A. 精准入洞（Draw）多旋向/微调力度候选（含左右绕柱线路）
    const drawOffsets = [
      { tx: 0, tz: 0, sMult: 0.96, spin: 0.0, tag: 'draw' },
      { tx: 0, tz: 0, sMult: 1.00, spin: 0.35, tag: 'draw' },
      { tx: 0, tz: 0, sMult: 1.00, spin: -0.35, tag: 'draw' },
      { tx: 0, tz: 0, sMult: 1.04, spin: 0.55, tag: 'draw' },
      { tx: 0, tz: 0, sMult: 1.04, spin: -0.55, tag: 'draw' },
      { tx: 0.95, tz: -side * 0.4, sMult: 1.01, spin: -0.78, tag: 'draw' },
      { tx: -0.95, tz: -side * 0.4, sMult: 1.01, spin: 0.78, tag: 'draw' },
      { tx: 0.75, tz: side * 0.55, sMult: 0.95, spin: -0.45, tag: 'draw' },
      { tx: -0.75, tz: side * 0.55, sMult: 0.95, spin: 0.45, tag: 'draw' },
    ];
    for (const d of drawOffsets) {
      candidates.push({
        ...aimAtPoint(team, d.tx, d.tz, drawSpeed * d.sMult, d.spin, cfg),
        tactic: d.tag,
        sweepPlan: d.sMult < 0.98 ? 'late' : 'none',
      });
    }

    // B. Guard 中路设防候选（尤其在己方已有得分壶或对手握有 Hammer 时极具战略价值）
    const guardZList = [-side * cfg.SHEET.guardLineZ, -side * (cfg.SHEET.outerRingRadius + cfg.SHEET.stoneRadius)];
    const guardXList = [0, -0.85, 0.85];
    for (const gz of guardZList) {
      const gSpeed = estimateSpeedForDistance(Math.abs(startZ - gz), world.snowLevel, levelPhysics, cfg);
      for (const gx of guardXList) {
        candidates.push({
          ...aimAtPoint(team, gx, gz, gSpeed, gx >= 0 ? -0.25 : 0.25, cfg),
          tactic: 'guard',
          sweepPlan: 'none',
        });
      }
    }

    // C. Take-out 撞飞对手环区内威胁壶候选
    const oppThreats = activeOpp.filter((s) => Math.hypot(s.x, s.z) <= cfg.SHEET.outerRingRadius + 0.55).slice(0, 4);
    for (const opp of oppThreats) {
      const hitSpeeds = [8.4, 9.6, 10.3];
      for (const spd of hitSpeeds) {
        candidates.push({
          ...aimAtPoint(team, opp.x, opp.z, spd, opp.x >= 0 ? -0.12 : 0.12, cfg),
          tactic: 'takeout',
          targetId: opp.id,
          sweepPlan: 'none',
        });
        // 偏移半个壶径打侧面角度，兼顾双飞或保留己壶
        candidates.push({
          ...aimAtPoint(team, opp.x + 0.24, opp.z, spd, -0.22, cfg),
          tactic: 'takeout',
          targetId: opp.id,
          sweepPlan: 'none',
        });
        candidates.push({
          ...aimAtPoint(team, opp.x - 0.24, opp.z, spd, 0.22, cfg),
          tactic: 'takeout',
          targetId: opp.id,
          sweepPlan: 'none',
        });
      }
    }

    // D. Double 双飞清场（存在两颗近距对手壶时瞄准夹角）
    if (oppThreats.length >= 2) {
      for (let i = 0; i < Math.min(2, oppThreats.length); i++) {
        for (let j = i + 1; j < Math.min(3, oppThreats.length); j++) {
          const a = oppThreats[i];
          const b = oppThreats[j];
          if (Math.hypot(a.x - b.x, a.z - b.z) < 2.2) {
            const mx = (a.x + b.x) * 0.5;
            const mz = (a.z + b.z) * 0.5;
            candidates.push({
              ...aimAtPoint(team, mx, mz, 10.1, 0, cfg),
              tactic: 'double',
              sweepPlan: 'none',
            });
          }
        }
      }
    }

    // E. Freeze 贴靠对手关键壶前停住
    if (oppThreats.length > 0) {
      const topOpp = oppThreats[0];
      const fz = topOpp.z + side * (cfg.SHEET.stoneRadius * 2.15);
      const fSpeed = estimateSpeedForDistance(Math.hypot(topOpp.x, startZ - fz) * 0.985, world.snowLevel, levelPhysics, cfg);
      candidates.push({
        ...aimAtPoint(team, topOpp.x, fz, fSpeed, 0.35, cfg),
        tactic: 'freeze',
        sweepPlan: 'late',
      });
      candidates.push({
        ...aimAtPoint(team, topOpp.x, fz, fSpeed, -0.35, cfg),
        tactic: 'freeze',
        sweepPlan: 'late',
      });
    }

    // F. Raise 推进己方前场防守壶入圈/入洞
    for (const own of activeOwn.slice(0, 2)) {
      if (own.z * side > 0.8 && Math.abs(own.x) < 1.8) {
        candidates.push({
          ...aimAtPoint(team, own.x, own.z, Math.min(9.2, drawSpeed * 1.28), 0.08, cfg),
          tactic: 'raise',
          sweepPlan: 'none',
        });
      }
    }

    // 按 AI Skip 的搜索预算截断并保证覆盖多战术
    const evalList = candidates.slice(0, Math.max(12, skip.candidateBudget));
    const baseEval = this.scoreWorldState(world, team, oppTeam, ruleMode, skip, endState);

    let bestCandidate = evalList[0];
    let bestUtility = -Infinity;
    let bestSim = null;

    for (let i = 0; i < evalList.length; i++) {
      const cand = evalList[i];
      const sim = this.physics.simulateShot(
        {
          id: `ai-cand-${i}`,
          team,
          aimAngle: cand.aimAngle,
          speed: cand.speed,
          spin: cand.spin,
        },
        {
          sweepPlan: cand.sweepPlan,
          recordPath: false,
          drainSnow: false,
          maxSimSeconds: 12.5,
        },
      );

      let utility = this.scoreWorldState(sim.world, team, oppTeam, ruleMode, skip, endState) - baseEval;

      // 鼓励在真实盘面中体现战术性格（如己方内圈领先时设 Guard、敌方多壶威胁时打 Take-out）
      if (cand.tactic === 'guard' && ruleMode==='points' && baseEval>0 &&
          endState?.status!=='tiebreaker' && endState?.stonesLeft?.[oppTeam]!==0 &&
          sim.stone.state==='active' && -side*sim.stone.z>cfg.SHEET.outerRingRadius) {
        // Only count a shield that actually obstructs the opponent's direct take-out.
        const entry=cfg.TEAMS[oppTeam].deliveryZ;
        const protectedStone=activeOwn.some(s=>{
          if(Math.hypot(s.x,s.z)>=cfg.SHEET.innerRingRadius)return false;
          const fraction=(sim.stone.z-entry)/(s.z-entry);
          return fraction>0 && fraction<1 && Math.abs(sim.stone.x-s.x*fraction)<cfg.SHEET.stoneRadius*1.65;
        });
        if(protectedStone)utility+=cfg.RULES.pointsSink*1.1*skip.tacticalDepth;
      }
      if ((cand.tactic === 'takeout' || cand.tactic === 'double') && oppThreats.length > 0) {
        utility += 0.35 * skip.aggression;
      }
      if (sim.skimmed && cand.tactic === 'draw') {
        utility -= 1.4; // 惩罚想轻推却过洞超速
      }

      // 轻微确定性扰动避免同分总选同一条线路
      const tieNoise = rng ? (rng.next() - 0.5) * (0.28 * (1.15 - skip.tacticalDepth)) : 0;
      const totalUtility = utility + tieNoise;

      if (totalUtility > bestUtility) {
        bestUtility = totalUtility;
        bestCandidate = cand;
        bestSim = sim;
      }
    }

    // 根据 Skip 档位施加真实投壶执行误差（低档易抖动，宗师极稳）
    const gauss = () => (rng ? rng.gaussian() : 0);
    const finalAngle = Math.max(
      -cfg.PHYSICS.maxAimAngleRad,
      Math.min(cfg.PHYSICS.maxAimAngleRad, bestCandidate.aimAngle + gauss() * skip.angleJitter),
    );
    const finalSpeed = Math.max(
      cfg.PHYSICS.minLaunchSpeed,
      Math.min(cfg.PHYSICS.maxLaunchSpeed, bestCandidate.speed + gauss() * skip.speedJitter),
    );
    const finalSpin = Math.max(-1, Math.min(1, bestCandidate.spin + gauss() * skip.spinJitter));

    // 构造实时动态刷冰决策：仅高档 AI 会在壶速度偏短、尚未越过洞口时主动刷冰补距
    const targetDistToHole = bestSim ? bestSim.finalDist : 0;
    const sweepDecider = (stone) => {
      if (skip.sweepSkill < 0.2) return false;
      if (bestCandidate.tactic === 'takeout' || bestCandidate.tactic === 'double') return false;
      const dist = Math.hypot(stone.x, stone.z);
      const speed = Math.hypot(stone.vx, stone.vz);
      const movingTowardHole = stone.x * stone.vx + stone.z * stone.vz < 0;
      if (!movingTowardHole) return false;
      // 距离洞口还有一段且速度已经衰减偏低，需要刷冰送进洞口/内圈
      if (dist > cfg.PHYSICS.sinkRadius * 1.2 && dist < 5.2) {
        const expectedStopDist = (speed * speed) / (2 * 0.17 * cfg.PHYSICS.gravity);
        if (expectedStopDist < dist * (0.94 + (1 - skip.sweepSkill) * 0.08)) {
          return true;
        }
      }
      return false;
    };

    return {
      aimAngle: finalAngle,
      speed: finalSpeed,
      spin: finalSpin,
      tactic: bestCandidate.tactic,
      expectedUtility: bestUtility,
      expectedTargetDist: targetDistToHole,
      skipName: skip.name,
      sweepDecider,
    };
  }

  /** 对单个物理局面给出数值估值（己方正值、敌方负值） */
  scoreWorldState(world, team, oppTeam, ruleMode, skip, endState) {
    const cfg = this.config;
    const S = cfg.SHEET;
    const R = cfg.RULES;

    let score = 0;
    let ownSunk = 0;
    let oppSunk = 0;
    for (let i = 0; i < world.sunkHistory.length; i++) {
      if (world.sunkHistory[i].team === team) ownSunk += 1;
      else if (world.sunkHistory[i].team === oppTeam) oppSunk += 1;
    }

    if (ruleMode === 'suddenSink') {
      if (ownSunk > 0) return 100;
      if (oppSunk > 0) return -100;
    }

    score += (ownSunk - oppSunk) * (R.pointsSink * 1.45);

    const side = cfg.TEAMS[team].side;
    const ownInnerStones = [];

    for (let i = 0; i < world.stones.length; i++) {
      const s = world.stones[i];
      if (s.state !== 'active') continue;
      const dist = Math.hypot(s.x, s.z);
      const sign = s.team === team ? 1 : -1;

      if (dist <= S.innerRingRadius + S.stoneRadius * 0.35) {
        score += sign * (R.pointsInner * 1.25 + (1 - dist / S.innerRingRadius) * 0.7);
        if (s.team === team) ownInnerStones.push(s);
      } else if (dist <= S.outerRingRadius + S.stoneRadius * 0.35) {
        score += sign * (R.pointsOuter * 1.15 + (1 - dist / S.outerRingRadius) * 0.35);
      } else {
        // 中路 Guard 价值：挡在对手发球来路与原点之间，保护己方内圈优势
        const inFrontOfOpp = s.z * (-side) > 1.8 && s.z * (-side) < 5.6 && Math.abs(s.x) < 1.25;
        if (inFrontOfOpp && s.team === team) {
          score += 0.55 * skip.tacticalDepth;
        }
      }
    }

    // 己方拥有内圈壶且前方存在己方中路护盾时额外加分（鼓励真实 Guard 布局）
    if (ownInnerStones.length > 0) {
      const hasGuard = world.stones.some(
        (s) =>
          s.state === 'active' &&
          s.team === team &&
          s.z * (-side) > 2.2 &&
          s.z * (-side) < 5.5 &&
          Math.abs(s.x) < 1.1,
      );
      if (hasGuard) {
        score += 0.9 * skip.tacticalDepth;
      }
    }

    // 若即将进入雪层耗尽或末轮，提高即时得分权重
    if (world.snowLevel < cfg.RULES.snowWarningThreshold || (endState && endState.lastPairActive)) {
      score *= 1.15;
    }

    return score;
  }
}

if (typeof window !== 'undefined') {
  window.SnowCurling = window.SnowCurling || {};
  window.SnowCurling.CurlingAiSkip = CurlingAiSkip;
  window.SnowCurling.estimateSpeedForDistance = estimateSpeedForDistance;
  window.SnowCurling.aimAtPoint = aimAtPoint;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CurlingAiSkip,
    estimateSpeedForDistance,
    aimAtPoint,
  };
}
