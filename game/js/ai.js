// Score candidate deliveries with the live physics engine on isolated world snapshots.
function resolveAiDependencies(physicsEngine, configOverride) {
  const cfg =
    configOverride ||
    (physicsEngine && physicsEngine.config) ||
    (typeof window !== 'undefined' && window.SnowCurling && window.SnowCurling.CONFIG) ||
    (typeof globalThis !== 'undefined' && globalThis.SNOW_CONFIG);
  return cfg;
}

function estimateSpeedForDistance(distance, snowLevel, levelPhysics, config) {
  const P = config.PHYSICS;
  const clampedSnow = Math.max(0, Math.min(1, snowLevel));
  const muBase = P.frictionEmptySnow + (P.frictionFullSnow - P.frictionEmptySnow) * Math.pow(clampedSnow, 0.88);
  const mu = Math.max(P.frictionMinClamp, Math.min(P.frictionMaxClamp, muBase * (levelPhysics.frictionScale ?? 1.0)));
  const speed = Math.sqrt(Math.max(0.5, 2 * mu * P.gravity * Math.max(1.2, distance)));
  return Math.max(P.minLaunchSpeed, Math.min(P.maxLaunchSpeed, speed));
}

function aimAtPoint(team, tx, tz, speed, spin, config) {
  const side = config.TEAMS[team].side;
  const startZ = config.TEAMS[team].deliveryZ;
  const dx = tx;
  const dz = tz - startZ;
  const forward = Math.max(1.0, Math.abs(dz));

  let angle = Math.atan2(dx * side, forward);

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

  plan(team, tactic, x, z, spin, target, corrections) {
    const cfg = this.config, engine = this.physics, world = engine.world;
    const distance = cfg.SHEET.deliveryZ - z;
    const hit = ['peel', 'takeout', 'double'].includes(tactic);
    const speed = estimateSpeedForDistance(distance + (tactic === 'peel' ? 18 : hit ? 10 : 0),
      world.snowLevel - .045, engine.getLevelPhysics(), cfg);
    const shot = { ...aimAtPoint(team, x, z, speed, spin, cfg), team, tactic, targetId: target?.id };
    // Calibrate on clear ice. Keep the real stones for tactical evaluation.
    for (let i = 0; i < corrections; i++) {
      const sim = engine.simulateShot(shot, { practice: true, recordPath: hit });
      const p = hit ? sim.path.reduce((a,b) => Math.abs(a.z-z)<Math.abs(b.z-z)?a:b) : sim.stone;
      shot.aimAngle += (x - p.x) / Math.max(8, cfg.SHEET.deliveryZ - p.z);
      if (!hit) shot.speed *= Math.sqrt(distance / Math.max(distance*.75, cfg.SHEET.deliveryZ - p.z));
    }
    return shot;
  }

  suggestPresetAim(id, team, world, depth = 2, flank = 1) {
    const enemies = world.stones.filter(s => s.state === 'active' && s.team !== team)
      .sort((a,b) => Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z));
    const guard = enemies.find(s => s.z > 3.79 && Math.abs(s.x)<1.6);
    const target = id === 'peel' ? guard || enemies.at(-1) : enemies[0];
    let x = target?.x || 0, z = target?.z || 0, spin = 0;
    if (id === 'guard') { z = 5.1;
      const cover = world.stones.find(s=>s.team===team && s.state==='active' && Math.hypot(s.x,s.z)<2);
      x = cover ? cover.x*(this.config.SHEET.deliveryZ-z)/(this.config.SHEET.deliveryZ-cover.z) : .24*flank; }
    if (id === 'draw') { x = .38*flank; z = .22; spin = (guard ? .98 : .32)*flank; }
    if (id === 'button') { x = z = 0; }
    if (id === 'peel') x += x>0 ? -.39 : .39;
    if (id === 'freeze') z += .65;
    if (id === 'double' && enemies[1]) x += Math.sign(x-enemies[1].x)*.23;
    return { ...this.plan(team,id,x,z,spin,target,depth), presetId:id };
  }

  chooseShot({team='ai', skipIndex=1, endState, rng, score={player:0,ai:0}} = {}) {
    const cfg = this.config, world = this.physics.world;
    const skip = cfg.AI_SKIPS[skipIndex] || cfg.AI_SKIPS[1];
    const other = team === 'ai' ? 'player' : 'ai';
    const margin = score[team] - score[other];
    const dist = s => Math.hypot(s.x,s.z);
    const active = world.stones.filter(s => s.state === 'active');
    const enemies = active.filter(s => s.team !== team);
    const blocked = active.some(s => s.z > 3.79 && Math.abs(s.x)<.8);
    const threat = enemies.some(s => dist(s)<=3.79);
    const calls = ['draw'];
    if (blocked && enemies.some(s=>s.z>3.79)) calls.unshift('peel');
    if (threat) calls.unshift('takeout','freeze');
    if (!threat && !blocked && margin>=0 && (endState?.stonesLeft[team] ?? 8)>1) calls.push('guard');
    if (!blocked && !world.sunkHistory.length && endState?.stonesLeft[team]<=2 &&
        !active.some(s=>dist(s)<.9) && margin<=0) calls.push('button');
    const evaluate = typeof window === 'undefined'
      ? require('./rules.js').evaluateBoardScores : window.SnowCurling.evaluateBoardScores;
    const random = () => rng ? rng.next() : Math.random();
    let bestUtility = -Infinity, bestCandidate, bestSim;
    for (const tactic of calls) {
      const sides = tactic === 'draw' && skip.tier>=3 ? [1,-1] : [random()<.5?-1:1];
      for (const flank of sides) {
        const cand = this.suggestPresetAim(tactic,team,world,Math.ceil(skip.tier/2),flank);
        const sim = this.physics.simulateShot(cand);
        let utility = (random()-.5)*(1.08-skip.tacticalDepth)*3;
        for (const s of sim.world.stones) {
          if (s.state !== 'active') continue;
          const d = dist(s);
          utility += (s.team===team?1:-1)*(d<=3.79 ? 1+1/(.6+d) : .14);
        }
        const board = evaluate(sim.world, {}, cfg);
        utility += (board[team].total-board[other].total)*skip.tacticalDepth;
        if (sim.world.sunkHistory.length) utility += sim.world.sunkHistory[0].team===team?4:-4;
        if (tactic==='guard' && sim.stone.state==='active' && sim.stone.z>3.79)
          utility += active.some(s=>s.team===team && dist(s)<2) ? 3.25 : 2.85;
        if (tactic==='peel' && sim.world.stones.some(s=>s.id===cand.targetId && s.state==='out')) utility+=2.1;
        if (margin>0 && ['peel','takeout'].includes(tactic)) utility+=.85;
        if (margin<0 && ['draw','freeze'].includes(tactic)) utility+=.88;
        if (utility>bestUtility) { bestUtility=utility; bestCandidate=cand; bestSim=sim; }
      }
    }
    const gauss = () => rng ? rng.gaussian() : (random()+random()+random()-1.5)*2;
    const finalAngle = Math.max(
      -cfg.PHYSICS.maxAimAngleRad,
      Math.min(cfg.PHYSICS.maxAimAngleRad, bestCandidate.aimAngle + gauss() * skip.angleJitter),
    );
    const finalSpeed = Math.max(
      cfg.PHYSICS.minLaunchSpeed,
      Math.min(cfg.PHYSICS.maxLaunchSpeed, bestCandidate.speed + gauss() * skip.speedJitter),
    );
    const finalSpin = Math.max(-1, Math.min(1, bestCandidate.spin + gauss() * skip.spinJitter));

    const targetDistToHole = bestSim ? bestSim.finalDist : 0;
    const sweepDecider = (stone) => {
      if (skip.sweepSkill < 0.2) return false;
      if (bestCandidate.tactic === 'takeout' || ['double','peel','guard'].includes(bestCandidate.tactic)) return false;
      const dist = Math.hypot(stone.x, stone.z);
      const speed = Math.hypot(stone.vx, stone.vz);
      const movingTowardHole = stone.x * stone.vx + stone.z * stone.vz < 0;
      if (!movingTowardHole) return false;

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
      tactic: bestCandidate.tactic, targetId: bestCandidate.targetId,
      expectedUtility: bestUtility,
      expectedTargetDist: targetDistToHole,
      skipName: skip.name,
      sweepDecider,
    };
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
