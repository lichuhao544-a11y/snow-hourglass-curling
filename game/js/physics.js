/**
 * game/js/physics.js — 纯逻辑冰壶物理引擎（零渲染依赖，支持浏览器与 Node 独立单测）
 *
 * 系统清单：
 * - 固定时间步长（120Hz）+ 子步进（substeps = 2）防高速穿透
 * - 简单代理形状碰撞（壶 = 圆，洞口 = 圆，冰台边线 = 线段），彻底与美术高精度网格解耦
 * - 真实冰壶旋转弯线（Curl）与刷冰物理（局部减阻 + 降 Curl 弯线，同时记录雪面刷冰亮线）
 * - 雪层厚度连续映射摩擦系数（带安全下限，流干仍停）+ 8 关差异机制（冰斑/深雪/阵风/不对称冰道/强弧/钟声雪流）
 * - 洞口低速雪流吸附与入洞三参数（sinkRadius / sinkMaxSpeed / sinkHoldTime）+ 高速过洞颠簸事件
 */

function resolvePhysicsConfig(overrideConfig) {
  if (overrideConfig) return overrideConfig;
  if (typeof window !== 'undefined' && window.SnowCurling && window.SnowCurling.CONFIG) {
    return window.SnowCurling.CONFIG;
  }
  if (typeof globalThis !== 'undefined' && globalThis.SNOW_CONFIG) {
    return globalThis.SNOW_CONFIG;
  }
  return null;
}

/** 创建一颗标准化物理冰壶对象 */
function createStoneState(id, team, x, z, vx = 0, vz = 0, spin = 0) {
  return {
    id,
    team,           // 'player' | 'ai'
    x,
    z,
    y: 0,           // 正常在冰面为 0；过洞颠簸略升，入洞掉落时下降至下球收集区
    vx,
    vz,
    spin,           // 旋转强度 [-1, 1]（正为顺时针右偏，负为逆时针左偏，相对前进方向）
    angle: 0,       // 视觉绕 Y 轴自转角
    state: 'active', // 'active' | 'sinking' | 'sunk' | 'out'
    sinkHoldTimer: 0,
    sinkAnimProgress: 0,
    sinkLandX: 0,
    sinkLandZ: 0,
    skimCooldown: 0,
    skimVisualTimer: 0,
    sweptDistance: 0,
    hitCount: 0,
  };
}

/** 深拷贝物理世界快照（供 AI 候选轨迹前向模拟复用同一套物理引擎） */
function clonePhysicsWorld(world) {
  return {
    stones: world.stones.map((s) => ({ ...s })),
    snowLevel: world.snowLevel,
    levelIndex: world.levelIndex,
    elapsedSlideTime: world.elapsedSlideTime,
    clockTime: world.clockTime,
    brushTrail: [],
    sunkHistory: world.sunkHistory.map((h) => ({ ...h })),
    activeStoneId: world.activeStoneId,
    sweepActive: false,
    sweepEnergyLeft: world.sweepEnergyLeft,
  };
}

/** 查询当前坐标在指定关卡与雪层厚度下的局部摩擦系数 */
function computeLocalFriction(x, z, snowLevel, levelPhysics, config, isSweeping) {
  const P = config.PHYSICS;
  const clampedSnow = Math.max(0, Math.min(1, snowLevel));
  // 满雪阻力大，雪变薄摩擦连续下降；设安全下限保证流干仍能刹停
  let mu = P.frictionEmptySnow + (P.frictionFullSnow - P.frictionEmptySnow) * Math.pow(clampedSnow, 0.88);
  mu *= levelPhysics.frictionScale ?? 1.0;

  // 第 5 关：左右冰道摩擦不对称（左侧快冰、右侧慢冰）
  if (levelPhysics.asymmetryX) {
    const normX = Math.max(-1, Math.min(1, x / config.SHEET.halfWidth));
    mu *= 1.0 + normX * levelPhysics.asymmetryX;
  }

  // 第 2 / 3 关：局部镜面冰斑或深雪区
  if (levelPhysics.zones && levelPhysics.zones.length > 0) {
    for (let i = 0; i < levelPhysics.zones.length; i++) {
      const zone = levelPhysics.zones[i];
      const dx = (x - zone.x) / zone.rx;
      const dz = (z - zone.z) / zone.rz;
      const d2 = dx * dx + dz * dz;
      if (d2 < 1.0) {
        // 平滑边缘过渡避免摩擦跳变
        const blend = 1.0 - d2;
        mu *= 1.0 + (zone.frictionMult - 1.0) * blend;
      }
    }
  }

  // 刷冰明显降低摩擦，使冰壶滑行更远
  if (isSweeping) {
    mu *= P.sweepFrictionFactor;
  }

  return Math.max(P.frictionMinClamp, Math.min(P.frictionMaxClamp, mu));
}

/** 查询当前时刻的横向阵风加速度（第 4 关灯塔海岸机制） */
function computeCrosswindX(clockTime, levelPhysics) {
  if (!levelPhysics.windX) return 0;
  const period = levelPhysics.windPulsePeriod || 7.5;
  const amp = levelPhysics.windPulseAmp || 0;
  return levelPhysics.windX + Math.sin((clockTime / period) * Math.PI * 2) * amp;
}

/** 查询当前时刻的雪流消耗倍率（第 7 关老城钟楼钟声加速雪流） */
function computeSnowDrainRate(clockTime, levelPhysics, config) {
  const baseRate = config.RULES.snowDrainPerSlideSec * (levelPhysics.drainScale ?? 1.0);
  if (levelPhysics.chimePeriod > 0 && levelPhysics.chimeDuration > 0) {
    const phase = clockTime % levelPhysics.chimePeriod;
    if (phase < levelPhysics.chimeDuration) {
      return { rate: baseRate * levelPhysics.chimeDrainMult, chimeSurge: true };
    }
  }
  return { rate: baseRate, chimeSurge: false };
}

class CurlingPhysicsEngine {
  constructor(configOverride) {
    this.config = resolvePhysicsConfig(configOverride);
    if (!this.config) {
      throw new Error('CurlingPhysicsEngine requires SNOW_CONFIG');
    }
    this.accumulator = 0;
    this.resetWorld(0, 1.0);
  }

  /** 重置整个物理冰台状态 */
  resetWorld(levelIndex = 0, initialSnow = 1.0) {
    this.world = {
      stones: [],
      snowLevel: Math.max(0, Math.min(1, initialSnow)),
      levelIndex,
      elapsedSlideTime: 0,
      clockTime: 0,
      brushTrail: [],
      sunkHistory: [],
      activeStoneId: null,
      sweepActive: false,
      sweepEnergyLeft: this.config.PHYSICS.sweepEnergyMax,
      lastTrailX: null,
      lastTrailZ: null,
      chimeSurgeActive: false,
    };
    this.accumulator = 0;
    return this.world;
  }

  getLevelPhysics(levelIndex = this.world.levelIndex) {
    const levels = this.config.LEVELS;
    const lv = levels[levelIndex] || levels[0];
    return lv.physics;
  }

  /**
   * 从指定阵营发球线投出一颗新冰壶，并扣除每投固定雪层消耗
   * @param {object} shot - { id, team, aimAngle, speed, spin, consumeSnow }
   */
  launchStone(shot) {
    const cfg = this.config;
    const teamCfg = cfg.TEAMS[shot.team];
    const side = teamCfg.side; // +1 代表从 +Z 投向 -Z；-1 代表从 -Z 投向 +Z
    const speed = Math.max(cfg.PHYSICS.minLaunchSpeed, Math.min(cfg.PHYSICS.maxLaunchSpeed, shot.speed));
    const clampedAngle = Math.max(-cfg.PHYSICS.maxAimAngleRad, Math.min(cfg.PHYSICS.maxAimAngleRad, shot.aimAngle));
    const spin = Math.max(-1, Math.min(1, shot.spin || 0));

    // 正向基准方向是朝向原点 (0, 0)：蓝队 (side=+1) 朝 -Z，红队 (side=-1) 朝 +Z
    const dirZ = -side;
    const vx = Math.sin(clampedAngle) * speed * side;
    const vz = Math.cos(clampedAngle) * speed * dirZ;
    const startX = typeof shot.startX === 'number' ? shot.startX : 0;
    const startZ = typeof shot.startZ === 'number' ? shot.startZ : teamCfg.deliveryZ;

    const stone = createStoneState(shot.id, shot.team, startX, startZ, vx, vz, spin);
    this.world.stones.push(stone);
    this.world.activeStoneId = stone.id;
    this.world.sweepActive = false;
    this.world.sweepEnergyLeft = cfg.PHYSICS.sweepEnergyMax;
    this.world.lastTrailX = startX;
    this.world.lastTrailZ = startZ;

    // 混合雪层消耗的固定投壶份额（可按配置关闭，例如加赛热身或轨迹预测）
    if (shot.consumeSnow !== false) {
      const drainScale = this.getLevelPhysics().drainScale ?? 1.0;
      const fixedDrain = cfg.RULES.snowDrainPerShot * drainScale;
      this.world.snowLevel = Math.max(0, this.world.snowLevel - fixedDrain);
    }

    return stone;
  }

  /** 设置当前帧刷冰开关（由玩家输入或 AI 刷冰控制器调用） */
  setSweepActive(active) {
    this.world.sweepActive = Boolean(active) && this.world.sweepEnergyLeft > 0;
  }

  /** 判断场上是否仍有活动滑行或正在坠落的冰壶 */
  isAnyStoneMoving(world = this.world) {
    const stopSq = this.config.PHYSICS.stopSpeed * this.config.PHYSICS.stopSpeed;
    for (let i = 0; i < world.stones.length; i++) {
      const s = world.stones[i];
      if (s.state === 'sinking') return true;
      if (s.state !== 'active') continue;
      if (s.vx * s.vx + s.vz * s.vz > stopSq) return true;
      // 即使速度很低，如果仍在洞口内计时待判定，也保持活动态
      if (s.sinkHoldTimer > 0) return true;
    }
    return false;
  }

  /** 固定时间步长推进（外部渲染循环传入可变 frameDt） */
  stepFrame(frameDt, options = {}) {
    const P = this.config.PHYSICS;
    const clampedDt = Math.min(Math.max(0, frameDt), P.maxFrameDt);
    this.accumulator += clampedDt;
    const events = [];
    while (this.accumulator >= P.fixedDt) {
      this.stepFixed(P.fixedDt, this.world, events, options);
      this.accumulator -= P.fixedDt;
    }
    return events;
  }

  /** 单次固定时间步长（内含子步进防高速穿透） */
  stepFixed(dt, world = this.world, events = [], options = {}) {
    const cfg = this.config;
    const P = cfg.PHYSICS;
    const substeps = P.substeps || 2;
    const subDt = dt / substeps;
    const levelPhysics = this.getLevelPhysics(world.levelIndex);
    const trackTrails = options.recordTrail !== false;
    const drainSnow = options.drainSnow !== false;

    for (let step = 0; step < substeps; step++) {
      world.clockTime += subDt;
      let anySliding = false;
      const activeStone = world.stones.find((s) => s.id === world.activeStoneId && s.state === 'active') || null;
      const canSweepNow =
        world.sweepActive &&
        world.sweepEnergyLeft > 0 &&
        activeStone !== null &&
        Math.hypot(activeStone.vx, activeStone.vz) > P.stopSpeed * 1.4;

      if (canSweepNow) {
        world.sweepEnergyLeft = Math.max(0, world.sweepEnergyLeft - subDt);
        if (world.sweepEnergyLeft <= 0) world.sweepActive = false;
      }

      const windX = computeCrosswindX(world.clockTime, levelPhysics);

      // 1. 推进每颗壶的速度、摩擦、Curl 弯线、洞口吸附与位置
      for (let i = 0; i < world.stones.length; i++) {
        const s = world.stones[i];

        if (s.state === 'sinking') {
          s.sinkAnimProgress = Math.min(1, s.sinkAnimProgress + subDt * 1.35);
          // 顺沙漏细颈下坠并自然散落在下半球雪丘收集区前坡表面（外部展示机位一眼可见）
          const p = s.sinkAnimProgress;
          const ease = p * p * (3 - 2 * p);
          s.x += (s.sinkLandX - s.x) * Math.min(1, subDt * 3.8);
          s.z += (s.sinkLandZ - s.z) * Math.min(1, subDt * 3.8);
          const targetY = cfg.HOURGLASS.lowerFloorY + 3.6 + (s.sinkLandYOffset || 0);
          s.y = ease * targetY;
          s.angle += s.spin * 6.0 * subDt;
          if (s.sinkAnimProgress >= 1) {
            s.state = 'sunk';
            s.vx = 0;
            s.vz = 0;
          }
          continue;
        }

        if (s.state !== 'active') continue;

        if (s.skimCooldown > 0) s.skimCooldown = Math.max(0, s.skimCooldown - subDt);
        if (s.skimVisualTimer > 0) {
          s.skimVisualTimer = Math.max(0, s.skimVisualTimer - subDt);
          s.y = Math.sin((s.skimVisualTimer / 0.28) * Math.PI) * 0.14;
        } else {
          s.y = 0;
        }

        let speed = Math.hypot(s.vx, s.vz);
        const isSweepingThis = canSweepNow && activeStone && s.id === activeStone.id;

        // 洞口低速雪流吸附（仅限近洞且低速，高速壶不被吸）
        const distToHole = Math.hypot(s.x, s.z);
        if (distToHole > 0.002 && distToHole < P.suctionRadius && speed < P.suctionMaxSpeed) {
          const speedFactor = 1.0 - speed / P.suctionMaxSpeed;
          const distFactor = 1.0 - distToHole / P.suctionRadius;
          const pull = P.suctionStrength * (0.35 + 0.65 * distFactor) * (0.35 + 0.65 * speedFactor);
          s.vx += (-s.x / distToHole) * pull * subDt;
          s.vz += (-s.z / distToHole) * pull * subDt;
          speed = Math.hypot(s.vx, s.vz);
        }

        if (speed > P.stopSpeed) {
          anySliding = true;
          const dirX = s.vx / speed;
          const dirZ = s.vz / speed;

          // 局部动摩擦减速度
          const mu = computeLocalFriction(s.x, s.z, world.snowLevel, levelPhysics, cfg, isSweepingThis);
          const decel = mu * P.gravity;
          const newSpeed = Math.max(0, speed - decel * subDt);
          s.vx = dirX * newSpeed;
          s.vz = dirZ * newSpeed;

          // 冰壶 Curl 弯线（垂直于前进方向右侧 = (-dirZ, dirX)，减速末段拐弯更显著，刷冰显著减弱弯线）
          if (Math.abs(s.spin) > 0.001 && newSpeed > P.stopSpeed) {
            const perpX = -dirZ;
            const perpZ = dirX;
            const lowSpeedGain = 0.55 + P.curlLowSpeedBoost / (1.0 + P.curlSpeedScale * newSpeed);
            const sweepCurlMult = isSweepingThis ? P.sweepCurlFactor : 1.0;
            const curlAccel =
              s.spin * P.curlBaseAccel * (levelPhysics.curlScale ?? 1.0) * sweepCurlMult * lowSpeedGain;
            s.vx += perpX * curlAccel * subDt;
            s.vz += perpZ * curlAccel * subDt;
          }

          // 横向阵风（如灯塔海岸）
          if (windX !== 0) {
            s.vx += windX * subDt;
          }

          // 自转视觉角与阻尼
          s.angle += s.spin * (1.2 + speed * 0.45) * subDt;
          s.spin *= Math.max(0, 1.0 - P.angularDamping * subDt * 0.35);

          // 积分位移
          s.x += s.vx * subDt;
          s.z += s.vz * subDt;

          // 记录刷冰亮线轨迹
          if (isSweepingThis) {
            s.sweptDistance += newSpeed * subDt;
            if (trackTrails) {
              const lastX = world.lastTrailX ?? s.x;
              const lastZ = world.lastTrailZ ?? s.z;
              if (Math.hypot(s.x - lastX, s.z - lastZ) >= P.brushTrailSampleDist) {
                world.brushTrail.push({
                  x: s.x,
                  z: s.z,
                  dirX,
                  dirZ,
                  team: s.team,
                  age: 0,
                  intensity: 1.0,
                });
                world.lastTrailX = s.x;
                world.lastTrailZ = s.z;
                if (world.brushTrail.length > 260) {
                  world.brushTrail.shift();
                }
              }
            }
          }
        } else {
          // 如果停在洞口内部极低速区，持续保留在原地接受入洞三参数计时
          s.vx = 0;
          s.vz = 0;
        }

        // 2. 边界代理线段碰撞（撞击冰台边缘触发玻璃轻震事件）
        this.resolveWallBounds(s, events);

        // 3. 入洞三参数判定（sinkRadius + sinkMaxSpeed + sinkHoldTime）
        this.evaluateHoleSink(s, subDt, world, events);
      }

      // 4. 冰壶两两圆-圆弹性碰撞（只用 2D 代理圆，彻底脱离渲染网格）
      this.resolveStoneCollisions(world, events);

      // 5. 雪层时钟仅在滑行阶段消耗
      if (anySliding && drainSnow) {
        world.elapsedSlideTime += subDt;
        const drainInfo = computeSnowDrainRate(world.clockTime, levelPhysics, cfg);
        world.chimeSurgeActive = drainInfo.chimeSurge;
        world.snowLevel = Math.max(0, world.snowLevel - drainInfo.rate * subDt);
      } else {
        world.chimeSurgeActive = false;
      }
    }

    // 柔和老化刷冰轨迹，让最新几投的亮线清晰保留在冰面上
    if (trackTrails && world.brushTrail.length > 0) {
      for (let i = 0; i < world.brushTrail.length; i++) {
        world.brushTrail[i].age += dt;
      }
    }

    return events;
  }

  /** 冰台边界代理线段碰撞 */
  resolveWallBounds(stone, events) {
    const S = this.config.SHEET;
    const P = this.config.PHYSICS;
    const maxX = S.halfWidth - S.stoneRadius - S.wallBuffer;
    const maxZ = S.halfLength - S.stoneRadius - S.wallBuffer;
    let hitWall = false;
    let impactSpeed = 0;

    if (stone.x > maxX) {
      stone.x = maxX;
      impactSpeed = Math.max(impactSpeed, Math.abs(stone.vx));
      stone.vx = -Math.abs(stone.vx) * P.wallRestitution;
      stone.vz *= 0.88;
      hitWall = true;
    } else if (stone.x < -maxX) {
      stone.x = -maxX;
      impactSpeed = Math.max(impactSpeed, Math.abs(stone.vx));
      stone.vx = Math.abs(stone.vx) * P.wallRestitution;
      stone.vz *= 0.88;
      hitWall = true;
    }

    if (stone.z > maxZ) {
      stone.z = maxZ;
      impactSpeed = Math.max(impactSpeed, Math.abs(stone.vz));
      stone.vz = -Math.abs(stone.vz) * P.wallRestitution;
      stone.vx *= 0.88;
      hitWall = true;
    } else if (stone.z < -maxZ) {
      stone.z = -maxZ;
      impactSpeed = Math.max(impactSpeed, Math.abs(stone.vz));
      stone.vz = Math.abs(stone.vz) * P.wallRestitution;
      stone.vx *= 0.88;
      hitWall = true;
    }

    if (hitWall && impactSpeed > 0.45) {
      events.push({
        type: 'wallHit',
        stoneId: stone.id,
        team: stone.team,
        x: stone.x,
        z: stone.z,
        intensity: Math.min(1, impactSpeed / 7.5),
      });
    }
  }

  /** 冰壶两两圆-圆弹性碰撞（动量守恒 + 位置去穿透） */
  resolveStoneCollisions(world, events) {
    const stones = world.stones;
    const minDist = this.config.SHEET.stoneRadius * 2;
    const minDistSq = minDist * minDist;
    const restitution = this.config.PHYSICS.restitution;

    for (let i = 0; i < stones.length; i++) {
      const a = stones[i];
      if (a.state !== 'active') continue;

      for (let j = i + 1; j < stones.length; j++) {
        const b = stones[j];
        if (b.state !== 'active') continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;
        if (distSq >= minDistSq || distSq < 1e-9) continue;

        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;

        // 位置分离防粘连
        const overlap = (minDist - dist) * 0.505;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        // 法向相对速度与冲量
        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const velAlongNormal = rvx * nx + rvz * nz;
        if (velAlongNormal > 0) continue;

        const impulse = -(1 + restitution) * velAlongNormal * 0.5;
        a.vx -= impulse * nx;
        a.vz -= impulse * nz;
        b.vx += impulse * nx;
        b.vz += impulse * nz;

        // 切向微弱旋转传递
        const tx = -nz;
        const tz = nx;
        const tangentVel = rvx * tx + rvz * tz;
        a.spin = Math.max(-1, Math.min(1, a.spin + tangentVel * 0.04));
        b.spin = Math.max(-1, Math.min(1, b.spin - tangentVel * 0.04));

        // 碰撞重置入洞计时（被撞出洞口边缘即中断入洞）
        a.sinkHoldTimer = 0;
        b.sinkHoldTimer = 0;
        a.hitCount += 1;
        b.hitCount += 1;

        events.push({
          type: 'stoneHit',
          stoneA: a.id,
          stoneB: b.id,
          x: (a.x + b.x) * 0.5,
          z: (a.z + b.z) * 0.5,
          intensity: Math.min(1, Math.abs(velAlongNormal) / 8.0),
        });
      }
    }
  }

  /**
   * 入洞三参数判定：
   * 1. dist <= sinkRadius
   * 2. speed <= sinkMaxSpeed（否则触发高速擦洞 skimHole，颠簸溅雪但不入洞）
   * 3. 同时满足持续 sinkHoldTime 才真正落入沙漏细颈
   */
  evaluateHoleSink(stone, subDt, world, events) {
    const P = this.config.PHYSICS;
    const dist = Math.hypot(stone.x, stone.z);
    const speed = Math.hypot(stone.vx, stone.vz);

    if (dist <= P.sinkRadius) {
      if (speed <= P.sinkMaxSpeed) {
        stone.sinkHoldTimer += subDt;
        // 在洞口内柔和拉向原点并降速，呈现“滑入漏斗边缘”的手感
        stone.vx *= Math.max(0, 1 - 2.6 * subDt);
        stone.vz *= Math.max(0, 1 - 2.6 * subDt);
        if (stone.sinkHoldTimer >= P.sinkHoldTime) {
          stone.state = 'sinking';
          stone.sinkAnimProgress = 0;
          // 在下半球雪丘前坡表面错开落点，既不重叠又能透过玻璃看清收集区已入洞冰壶
          const idx = world.sunkHistory.length;
          const arcAngle = 0.45 + (idx % 5) * 0.56;
          const ringRadius = 4.6 + Math.floor(idx / 5) * 1.5;
          stone.sinkLandX = Math.cos(arcAngle) * ringRadius * (idx % 2 === 0 ? 1 : -1);
          stone.sinkLandZ = Math.abs(Math.sin(arcAngle) * ringRadius) + 2.6;
          stone.sinkLandYOffset = (idx % 3) * 0.45;
          world.sunkHistory.push({
            stoneId: stone.id,
            team: stone.team,
            landX: stone.sinkLandX,
            landZ: stone.sinkLandZ,
          });
          events.push({
            type: 'sink',
            stoneId: stone.id,
            team: stone.team,
            speedAtSink: speed,
            distAtSink: dist,
          });
        }
      } else {
        // 速度过高：无法入洞，触发颠簸溅雪事件并清零停留计时
        stone.sinkHoldTimer = 0;
        if (stone.skimCooldown <= 0) {
          stone.skimCooldown = 0.45;
          stone.skimVisualTimer = 0.28;
          stone.vx *= P.skimSpeedRetention;
          stone.vz *= P.skimSpeedRetention;
          events.push({
            type: 'skimHole',
            stoneId: stone.id,
            team: stone.team,
            speedAtHole: speed,
            x: stone.x,
            z: stone.z,
          });
        }
      }
    } else {
      // 离开洞口半径后迅速衰减停留计数
      stone.sinkHoldTimer = Math.max(0, stone.sinkHoldTimer - subDt * 3.0);
    }
  }

  /**
   * 完整前向模拟一次投壶直到全场静止（供轨迹虚线预览、AI 搜索与自动化验收共用）
   * @param {object} shot - { id, team, aimAngle, speed, spin }
   * @param {object} options - { sweepPlan, recordPath, drainSnow, maxSimSeconds }
   */
  simulateShot(shot, options = {}) {
    const simWorld = clonePhysicsWorld(this.world);
    const cfg = this.config;
    const teamCfg = cfg.TEAMS[shot.team];
    const side = teamCfg.side;
    const speed = Math.max(cfg.PHYSICS.minLaunchSpeed, Math.min(cfg.PHYSICS.maxLaunchSpeed, shot.speed));
    const clampedAngle = Math.max(-cfg.PHYSICS.maxAimAngleRad, Math.min(cfg.PHYSICS.maxAimAngleRad, shot.aimAngle));
    const spin = Math.max(-1, Math.min(1, shot.spin || 0));
    const startX = typeof shot.startX === 'number' ? shot.startX : 0;
    const startZ = typeof shot.startZ === 'number' ? shot.startZ : teamCfg.deliveryZ;

    const stone = createStoneState(
      shot.id || `sim-${simWorld.stones.length}`,
      shot.team,
      startX,
      startZ,
      Math.sin(clampedAngle) * speed * side,
      Math.cos(clampedAngle) * speed * -side,
      spin,
    );
    simWorld.stones.push(stone);
    simWorld.activeStoneId = stone.id;
    simWorld.sweepEnergyLeft = cfg.PHYSICS.sweepEnergyMax;

    const path = options.recordPath ? [{ x: stone.x, z: stone.z }] : null;
    const events = [];
    const dt = cfg.PHYSICS.fixedDt;
    const maxSteps = Math.ceil((options.maxSimSeconds || cfg.PHYSICS.maxSimSecondsPerShot) / dt);
    const sweepPlan = options.sweepPlan || null;

    for (let step = 0; step < maxSteps; step++) {
      const t = step * dt;
      if (typeof sweepPlan === 'function') {
        simWorld.sweepActive = Boolean(sweepPlan(stone, t, simWorld)) && simWorld.sweepEnergyLeft > 0;
      } else if (sweepPlan === 'full') {
        simWorld.sweepActive = simWorld.sweepEnergyLeft > 0;
      } else if (sweepPlan === 'late') {
        simWorld.sweepActive = t > 1.0 && simWorld.sweepEnergyLeft > 0;
      } else {
        simWorld.sweepActive = false;
      }

      this.stepFixed(dt, simWorld, events, {
        recordTrail: false,
        drainSnow: options.drainSnow === true,
      });

      if (path && step % 6 === 0 && stone.state === 'active') {
        path.push({ x: stone.x, z: stone.z });
      }

      if (!this.isAnyStoneMoving(simWorld)) {
        break;
      }
    }

    if (path && stone.state === 'active') {
      path.push({ x: stone.x, z: stone.z });
    }

    return {
      world: simWorld,
      stone,
      events,
      path,
      sunk: stone.state === 'sunk' || stone.state === 'sinking',
      skimmed: events.some((e) => e.type === 'skimHole' && e.stoneId === stone.id),
      finalDist: Math.hypot(stone.x, stone.z),
    };
  }
}

if (typeof window !== 'undefined') {
  window.SnowCurling = window.SnowCurling || {};
  window.SnowCurling.CurlingPhysicsEngine = CurlingPhysicsEngine;
  window.SnowCurling.createStoneState = createStoneState;
  window.SnowCurling.computeLocalFriction = computeLocalFriction;
  window.SnowCurling.computeCrosswindX = computeCrosswindX;
  window.SnowCurling.computeSnowDrainRate = computeSnowDrainRate;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CurlingPhysicsEngine,
    createStoneState,
    clonePhysicsWorld,
    computeLocalFriction,
    computeCrosswindX,
    computeSnowDrainRate,
  };
}
