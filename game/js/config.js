/**
 * game/js/config.js — 雪沙漏冰壶（Snow Hourglass Curling）唯一配置契约与数据表
 *
 * 系统清单：
 * - 统一米制世界坐标契约（冰台 XZ 平面，洞口在原点 (0, 0)，对齐木屋 5×4m / 松树 6m / 星灯 3.6m）
 * - 冰壶物理、固定时间步长、入洞三参数（sinkRadius / sinkMaxSpeed / sinkHoldTime）与低速洞口雪流吸附
 * - 混合雪层时钟（滑行耗时 + 每投固定消耗）、摩擦连续下限与双规则模式（points / suddenSink）
 * - 8 关微缩雪球景观与独立物理机制参数表
 * - 5 档 AI Skip 决策参数表、6 种 Shot 瞄准辅助预设表与 12 队锦标赛签表
 *
 * 边界说明：本文件由游戏本体维护，美术资产模块（Codex assets.js）只读引用，双方严禁各写一份坐标常数。
 */

const GAME_META = {
  title: 'Snow Hourglass Curling',
  subtitle: '雪沙漏冰壶',
  version: '1.0.0',
  scaleCaption: '8 WORLDS · 12-TEAM CUP · 16 STONES/END',
  defaultRuleMode: 'points', // "points"（默认积分闭环） | "suddenSink"（先入洞直接胜 end）
  defaultLevelIndex: 0,
  defaultSkipIndex: 1,
  defaultEndsPerMatch: 4,
};

/**
 * 冰台与 House 坐标契约（单位：米；XZ 平面，y = 0 为冰面，原点 (0, 0) 为沙漏口圆心）
 */
const SHEET_CONFIG = {
  halfWidth: 4.2,
  halfLength: 10.6,
  deliveryZ: 9.2,          // 双方站在洞口两侧对投：蓝队(player)在 +9.2m 朝 -Z 投，红队(ai)在 -9.2m 朝 +Z 投
  hogLineZ: 5.4,
  backBoundaryZ: 10.35,
  guardLineZ: 4.35,
  outerRingRadius: 3.45,   // 外圈 1 分区半径
  innerRingRadius: 1.85,   // 内圈 2 分区半径
  holeVisualRadius: 0.68,  // 洞口冰缘可视化半径
  stoneRadius: 0.34,       // 冰壶物理代理圆半径
  stoneHeight: 0.24,       // 冰壶总高度
  stoneMass: 1.0,
  wallBuffer: 0.04,
};

/**
 * 沙漏宏观几何契约（用于相机路径、外部展示机位、下球收集区与 Codex 资产对齐）
 */
const HOURGLASS_CONFIG = {
  villageRadius: 16.4,     // 上半球微缩村庄雪盘半径
  bulbRadius: 19.2,        // 玻璃球最大半径
  upperDeckY: 0.0,         // 上半球冰台高度
  upperDomeTopY: 14.2,     // 上半球顶部收口高度
  neckY: -6.8,             // 沙漏细颈中心高度（黄金比例紧凑双球）
  neckRadius: 1.55,        // 细颈通道半径（大于洞口便于冰壶与雪流落入下球）
  lowerCenterY: -13.6,     // 下半球中心高度
  lowerFloorY: -19.2,      // 下半球底部积雪基座高度
  plaqueY: -21.2,          // 木底座铭牌中心高度
  baseRadius: 18.4,        // 上下木底座半径
  pillarRadius: 17.5,      // 四根木框立柱分布半径
  pillarCount: 4,
};

/**
 * 核心物理、入洞三参数、雪流吸附与刷冰弯线参数
 */
const PHYSICS_CONFIG = {
  gravity: 9.81,
  fixedDt: 1 / 120,
  substeps: 2,
  maxFrameDt: 0.05,
  maxSimSecondsPerShot: 18.0,

  // 速度与碰撞
  minLaunchSpeed: 3.0,
  maxLaunchSpeed: 10.6,
  maxAimAngleRad: 0.42,    // 最大左右偏角约 ±24°
  stopSpeed: 0.045,
  restitution: 0.88,       // 花岗岩壶互撞弹性
  wallRestitution: 0.46,   // 冰台边界/玻璃护栏反弹
  angularDamping: 0.45,

  // 摩擦连续变化（随雪层厚度 1 -> 0 变薄、冰面变滑，但存在明确下限防止无限滑行）
  frictionFullSnow: 0.235,
  frictionEmptySnow: 0.115,
  frictionMinClamp: 0.072,
  frictionMaxClamp: 0.36,

  // 旋转弧线（Curl）与刷冰（Sweep）
  curlBaseAccel: 0.68,     // 弧线基准横向加速度（满旋约 0.9~1.4m 肉眼可见冰壶弧线）
  curlLowSpeedBoost: 1.15, // 减速末段更明显拐弯
  curlSpeedScale: 0.38,
  sweepFrictionFactor: 0.70,  // 刷冰降低 30% 局部摩擦，明显滑得更远
  sweepCurlFactor: 0.16,      // 刷冰熔出微水膜显著拉直轨迹（削减 84% 横向咬冰弯线）
  sweepEnergyMax: 4.5,        // 每壶最多有效刷冰秒数
  brushTrailSampleDist: 0.18, // 刷冰亮线采样间距（米）

  // 入洞三参数（必须同时满足半径 + 速度阈值 + 持续时间，高速壶掠过洞口不进）
  sinkRadius: 0.48,
  sinkMaxSpeed: 1.55,
  sinkHoldTime: 0.24,
  skimBumpImpulse: 0.16,      // 高速过洞时的轻微颠簸减速与雪花溅射参数
  skimSpeedRetention: 0.93,

  // 洞口雪流吸附（仅对近洞、低速壶产生可感知柔和向心拉力，不吸高速壶）
  suctionRadius: 1.18,
  suctionStrength: 1.05,
  suctionMaxSpeed: 1.85,
};

/**
 * 雪层时钟与计分规则参数
 */
const RULES_CONFIG = {
  stonesPerTeam: 8,         // 每 end 双方各 8 壶，共 16 壶
  totalStonesPerEnd: 16,
  pointsSink: 3,            // 入洞即时锁定 3 分
  pointsInner: 2,           // end 结算时停在内圈 2 分
  pointsOuter: 1,           // end 结算时停在外圈 1 分

  // 雪层混合消耗制（仅在有效滑行阶段与投出瞬间消耗；瞄准、AI 思考、动画、暂停均不消耗）
  snowDrainPerShot: 0.042,        // 每投固定消耗 4.2%
  snowDrainPerSlideSec: 0.0085,   // 滑行阶段每秒消耗 0.85%
  snowWarningThreshold: 0.22,     // 低于 22% 时 UI 与雪流给出紧迫提示

  // 加赛闭环参数（顺序投且冰场清空重置，同雪层厚度，仍平局则雪层每轮变薄继续加赛，杜绝死局）
  tiebreakerMode: 'sequential-reset',
  tiebreakerInitialSnow: 0.42,
  tiebreakerSnowStep: 0.08,
  tiebreakerMinSnow: 0.10,
  tiebreakerDistanceEps: 0.015,   // 离洞距离差小于 1.5cm 视为精确平局，继续下一轮加赛
};

/**
 * 队伍配色（低饱和微缩工艺质感：深普鲁士蓝釉 vs 暖绯红釉）
 */
const TEAM_CONFIG = {
  player: {
    id: 'player',
    name: 'BLUE HEARTH',
    labelZh: '蓝队（玩家）',
    short: 'BLU',
    side: 1,               // +Z 端发球，朝 -Z 投向洞口
    deliveryZ: SHEET_CONFIG.deliveryZ,
    colorHex: '#2f6f9f',
    trimHex: '#d9c69e',
    glowHex: '#63b4e8',
  },
  ai: {
    id: 'ai',
    name: 'CRIMSON PINE',
    labelZh: '红队（对手）',
    short: 'RED',
    side: -1,              // -Z 端发球，朝 +Z 投向洞口
    deliveryZ: -SHEET_CONFIG.deliveryZ,
    colorHex: '#a83b36',
    trimHex: '#e0c693',
    glowHex: '#eb7963',
  },
};

/**
 * 6 种 Shot 瞄准辅助预设（仅给出推荐目标点、力度区间与旋转建议，绝非技能作弊）
 */
const SHOT_PRESETS = [
  {
    id: 'draw',
    name: 'Draw',
    labelZh: '精准入洞',
    hotkey: '1',
    desc: '轻柔停在洞口边缘，利用低速吸附与停留时间稳稳入洞锁 3 分。',
    targetOffsetZ: 0.0,
    targetOffsetX: 0.0,
    speedFactor: 0.56,
    defaultSpin: 0.45,
    recommendedSweep: 'light',
  },
  {
    id: 'guard',
    name: 'Guard',
    labelZh: '中路设防',
    hotkey: '2',
    desc: '停在洞口前方防线挡住对手直线，保护己方内圈优势壶。',
    targetOffsetZ: 4.35,
    targetOffsetX: 0.0,
    speedFactor: 0.36,
    defaultSpin: 0.32,
    recommendedSweep: 'none',
  },
  {
    id: 'takeout',
    name: 'Take-out',
    labelZh: '大力清场',
    hotkey: '3',
    desc: '高速直击对手得分壶将其撞出环区，速度过洞不会误入洞。',
    targetOffsetZ: 0.0,
    targetOffsetX: 0.0,
    speedFactor: 0.90,
    defaultSpin: 0.12,
    recommendedSweep: 'straight',
  },
  {
    id: 'freeze',
    name: 'Freeze',
    labelZh: '贴壶死锁',
    hotkey: '4',
    desc: '以轻巧力道紧贴对手壶前停住，使其难以被单飞清除。',
    targetOffsetZ: 0.72,
    targetOffsetX: 0.0,
    speedFactor: 0.50,
    defaultSpin: -0.45,
    recommendedSweep: 'fine',
  },
  {
    id: 'raise',
    name: 'Raise',
    labelZh: '推进己壶',
    hotkey: '5',
    desc: '撞击前方己方防守壶，将它轻推进内圈甚至直接送入洞口。',
    targetOffsetZ: 2.2,
    targetOffsetX: 0.0,
    speedFactor: 0.74,
    defaultSpin: 0.20,
    recommendedSweep: 'medium',
  },
  {
    id: 'double',
    name: 'Double',
    labelZh: '双飞解围',
    hotkey: '6',
    desc: '切入两颗敌壶之间的夹角，借助高速碰撞一次清除双威胁。',
    targetOffsetZ: -0.25,
    targetOffsetX: 0.35,
    speedFactor: 0.96,
    defaultSpin: -0.18,
    recommendedSweep: 'straight',
  },
];

/**
 * 5 档 AI Skip 参数表（同源物理模拟器搜索；难度差异体现在采样、精度、战术视野与刷冰纠偏）
 */
const AI_SKIPS = [
  {
    id: 'helena',
    name: 'Helena Frost',
    titleZh: '初雪学徒',
    tier: 1,
    candidateBudget: 18,
    angleJitter: 0.052,
    speedJitter: 0.40,
    spinJitter: 0.22,
    sweepSkill: 0.05,
    tacticalDepth: 0.55,
    aggression: 0.35,
    bio: '偏爱稳妥的正面轻推，偶尔会低估雪层变薄后的滑行增距。',
  },
  {
    id: 'tobias',
    name: 'Tobias Birch',
    titleZh: '松林村长',
    tier: 2,
    candidateBudget: 28,
    angleJitter: 0.032,
    speedJitter: 0.25,
    spinJitter: 0.14,
    sweepSkill: 0.35,
    tacticalDepth: 0.72,
    aggression: 0.52,
    bio: '擅长架设中路 Guard 与及时 Take-out，懂得利用后手 Hammer。',
  },
  {
    id: 'linnea',
    name: 'Linnea Cove',
    titleZh: '冰湖领航',
    tier: 3,
    candidateBudget: 40,
    angleJitter: 0.020,
    speedJitter: 0.16,
    spinJitter: 0.09,
    sweepSkill: 0.62,
    tacticalDepth: 0.86,
    aggression: 0.64,
    bio: '精于弧线绕障与 Freeze 贴防，会根据雪层变化主动刷冰微调。',
  },
  {
    id: 'soren',
    name: 'Soren Bell',
    titleZh: '钟楼棋手',
    tier: 4,
    candidateBudget: 54,
    angleJitter: 0.012,
    speedJitter: 0.10,
    spinJitter: 0.05,
    sweepSkill: 0.82,
    tacticalDepth: 0.94,
    aggression: 0.74,
    bio: '精密计算剩余雪量与双飞角度，擅长在最后一轮翻盘夺分。',
  },
  {
    id: 'astrid',
    name: 'Astrid Glaze',
    titleZh: '午夜大宗师',
    tier: 5,
    candidateBudget: 68,
    angleJitter: 0.006,
    speedJitter: 0.055,
    spinJitter: 0.03,
    sweepSkill: 0.95,
    tacticalDepth: 1.0,
    aggression: 0.82,
    bio: '全盘搜索最优解，精准拿捏入洞三参数并在极限冰面上刷线定胜。',
  },
];

/**
 * 8 关微缩雪球景观与独立物理差异参数表（每关拥有真实物理机制差异）
 */
const LEVELS_CONFIG = [
  {
    id: 'pine-lodge',
    index: 0,
    name: 'Pine Lodge Dusk',
    nameZh: '松林木屋',
    mechanicTag: 'STANDARD ICE · BALANCED SNOW',
    mechanicZh: '标准均衡冰场，黄昏暖窗新手教学关',
    skipIndex: 0,
    palette: {
      skyTop: 0x0f1a28,
      skyBottom: 0x223244,
      fogColor: 0x162231,
      snowTint: 0xdbe5f0,
      iceTint: 0x9ec0d8,
      ambientColor: 0x5c7696,
      ambientIntensity: 0.68,
      moonColor: 0xbad4f5,
      moonIntensity: 0.95,
      warmLightColor: 0xffb259,
      warmLightIntensity: 2.3,
    },
    physics: {
      frictionScale: 1.0,
      curlScale: 1.0,
      drainScale: 1.0,
      windX: 0.0,
      windPulseAmp: 0.0,
      windPulsePeriod: 8.0,
      asymmetryX: 0.0,
      chimePeriod: 0.0,
      chimeDuration: 0.0,
      chimeDrainMult: 1.0,
      zones: [],
    },
    props: {
      theme: 'lodge',
      cabinCount: 4,
      firCount: 34,
      lanternCount: 6,
      spectatorCount: 10,
      hasTrain: false,
      hasFerris: false,
      hasLighthouseBeam: false,
      hasAurora: false,
      hasClocktower: false,
    },
  },
  {
    id: 'frozen-fishery',
    index: 1,
    name: 'Frozen Fishery Lake',
    nameZh: '冰湖渔村',
    mechanicTag: 'GLAZED SLICK ICE PATCHES',
    mechanicZh: '冰面存在两处镜面低摩擦冰斑，过斑明显提速',
    skipIndex: 1,
    palette: {
      skyTop: 0x102030,
      skyBottom: 0x264157,
      fogColor: 0x182b3b,
      snowTint: 0xd7e4ef,
      iceTint: 0x8ebbd6,
      ambientColor: 0x5b7c98,
      ambientIntensity: 0.70,
      moonColor: 0xc2def7,
      moonIntensity: 0.98,
      warmLightColor: 0xffaa4d,
      warmLightIntensity: 2.1,
    },
    physics: {
      frictionScale: 0.96,
      curlScale: 1.0,
      drainScale: 1.0,
      windX: 0.0,
      windPulseAmp: 0.0,
      windPulsePeriod: 8.0,
      asymmetryX: 0.0,
      chimePeriod: 0.0,
      chimeDuration: 0.0,
      chimeDrainMult: 1.0,
      zones: [
        { kind: 'slick', x: -1.65, z: -2.1, rx: 1.9, rz: 2.5, frictionMult: 0.66, label: '镜面冰斑' },
        { kind: 'slick', x: 1.75, z: 2.3, rx: 1.85, rz: 2.4, frictionMult: 0.68, label: '镜面冰斑' },
      ],
    },
    props: {
      theme: 'fishery',
      cabinCount: 3,
      firCount: 24,
      lanternCount: 6,
      spectatorCount: 12,
      hasBoats: true,
    },
  },
  {
    id: 'yule-market',
    index: 2,
    name: 'Winter Market Square',
    nameZh: '圣诞集市',
    mechanicTag: 'UNEVEN SNOW DRIFT ZONES',
    mechanicZh: '集市两侧积雪深厚阻力大，中道抛光偏滑',
    skipIndex: 1,
    palette: {
      skyTop: 0x161829,
      skyBottom: 0x2d2a3d,
      fogColor: 0x1f1e2e,
      snowTint: 0xe3e5ec,
      iceTint: 0xa4bed4,
      ambientColor: 0x736f8c,
      ambientIntensity: 0.72,
      moonColor: 0xd0d7f0,
      moonIntensity: 0.85,
      warmLightColor: 0xffa640,
      warmLightIntensity: 2.75,
    },
    physics: {
      frictionScale: 1.02,
      curlScale: 1.04,
      drainScale: 1.02,
      windX: 0.0,
      windPulseAmp: 0.0,
      windPulsePeriod: 8.0,
      asymmetryX: 0.0,
      chimePeriod: 0.0,
      chimeDuration: 0.0,
      chimeDrainMult: 1.0,
      zones: [
        { kind: 'drift', x: -2.25, z: 3.1, rx: 1.7, rz: 2.4, frictionMult: 1.40, label: '深雪堆' },
        { kind: 'drift', x: 2.25, z: -3.1, rx: 1.7, rz: 2.4, frictionMult: 1.38, label: '深雪堆' },
        { kind: 'slick', x: 0.0, z: 1.7, rx: 1.35, rz: 1.6, frictionMult: 0.80, label: '抛光中道' },
      ],
    },
    props: {
      theme: 'market',
      cabinCount: 5,
      firCount: 22,
      lanternCount: 10,
      spectatorCount: 18,
      hasFerris: true,
    },
  },
  {
    id: 'lighthouse-coast',
    index: 3,
    name: 'Lighthouse Cove',
    nameZh: '灯塔海岸',
    mechanicTag: 'COASTAL CROSSWIND GUSTS',
    mechanicZh: '蓝调海岸横向阵风持续把滑行壶推向右侧',
    skipIndex: 2,
    palette: {
      skyTop: 0x091626,
      skyBottom: 0x16314c,
      fogColor: 0x0e2135,
      snowTint: 0xd0dfee,
      iceTint: 0x86b2d1,
      ambientColor: 0x4d7396,
      ambientIntensity: 0.65,
      moonColor: 0xb6d6f5,
      moonIntensity: 1.0,
      warmLightColor: 0xffc66d,
      warmLightIntensity: 2.4,
    },
    physics: {
      frictionScale: 0.95,
      curlScale: 1.0,
      drainScale: 1.04,
      windX: 0.32,
      windPulseAmp: 0.08,
      windPulsePeriod: 7.5,
      asymmetryX: 0.0,
      chimePeriod: 0.0,
      chimeDuration: 0.0,
      chimeDrainMult: 1.0,
      zones: [],
    },
    props: {
      theme: 'lighthouse',
      cabinCount: 2,
      firCount: 18,
      lanternCount: 5,
      spectatorCount: 8,
      hasLighthouseBeam: true,
    },
  },
  {
    id: 'alpine-station',
    index: 4,
    name: 'Alpine Rail Station',
    nameZh: '山间车站',
    mechanicTag: 'ASYMMETRIC LEFT / RIGHT ICE',
    mechanicZh: '左侧轨道阴面快冰、右侧阳面偏涩，左右进线截然不同',
    skipIndex: 2,
    palette: {
      skyTop: 0x121c2a,
      skyBottom: 0x29394b,
      fogColor: 0x1c2836,
      snowTint: 0xdce4ed,
      iceTint: 0x99bdd5,
      ambientColor: 0x647991,
      ambientIntensity: 0.70,
      moonColor: 0xc9dcf2,
      moonIntensity: 0.92,
      warmLightColor: 0xffad4f,
      warmLightIntensity: 2.35,
    },
    physics: {
      frictionScale: 1.0,
      curlScale: 1.05,
      drainScale: 1.05,
      windX: 0.0,
      windPulseAmp: 0.0,
      windPulsePeriod: 8.0,
      asymmetryX: 0.24,    // x < 0 摩擦低（快），x > 0 摩擦高（慢）
      chimePeriod: 0.0,
      chimeDuration: 0.0,
      chimeDrainMult: 1.0,
      zones: [],
    },
    props: {
      theme: 'station',
      cabinCount: 3,
      firCount: 28,
      lanternCount: 8,
      spectatorCount: 12,
      hasTrain: true,
    },
  },
  {
    id: 'aurora-camp',
    index: 5,
    name: 'Aurora Timber Camp',
    nameZh: '极光营地',
    mechanicTag: 'HIGH-CURL FROSTED PEBBLE',
    mechanicZh: '极地粗霜冰面使旋转弧线放大 55%，绕柱弧线极其锋利',
    skipIndex: 3,
    palette: {
      skyTop: 0x071a24,
      skyBottom: 0x14383b,
      fogColor: 0x0d262c,
      snowTint: 0xd2e7e5,
      iceTint: 0x86c4c7,
      ambientColor: 0x4b8783,
      ambientIntensity: 0.72,
      moonColor: 0x9ae8dc,
      moonIntensity: 0.95,
      warmLightColor: 0xff9b42,
      warmLightIntensity: 2.25,
    },
    physics: {
      frictionScale: 0.98,
      curlScale: 1.55,
      drainScale: 1.06,
      windX: 0.0,
      windPulseAmp: 0.0,
      windPulsePeriod: 8.0,
      asymmetryX: 0.0,
      chimePeriod: 0.0,
      chimeDuration: 0.0,
      chimeDrainMult: 1.0,
      zones: [],
    },
    props: {
      theme: 'aurora',
      cabinCount: 2,
      firCount: 30,
      lanternCount: 6,
      spectatorCount: 10,
      hasAurora: true,
    },
  },
  {
    id: 'old-clocktower',
    index: 6,
    name: 'Old Clocktower Ward',
    nameZh: '老城钟楼',
    mechanicTag: 'CHIME SURGE SNOW DRAIN',
    mechanicZh: '钟楼整点共鸣时段雪流速率翻倍，考验节奏与末轮布局',
    skipIndex: 3,
    palette: {
      skyTop: 0x141724,
      skyBottom: 0x2c2b3c,
      fogColor: 0x1d1d2b,
      snowTint: 0xdfe2eb,
      iceTint: 0x9eb4cc,
      ambientColor: 0x6b6f8a,
      ambientIntensity: 0.68,
      moonColor: 0xd0d6ec,
      moonIntensity: 0.90,
      warmLightColor: 0xffb752,
      warmLightIntensity: 2.55,
    },
    physics: {
      frictionScale: 0.93,
      curlScale: 1.12,
      drainScale: 1.08,
      windX: 0.0,
      windPulseAmp: 0.0,
      windPulsePeriod: 8.0,
      asymmetryX: 0.0,
      chimePeriod: 9.0,
      chimeDuration: 3.0,
      chimeDrainMult: 2.35,
      zones: [],
    },
    props: {
      theme: 'clocktower',
      cabinCount: 5,
      firCount: 18,
      lanternCount: 9,
      spectatorCount: 14,
      hasClocktower: true,
    },
  },
  {
    id: 'midnight-palace',
    index: 7,
    name: 'Midnight Ice Palace',
    nameZh: '午夜冰宫',
    mechanicTag: 'ULTRA-FAST FINALS GLASS ICE',
    mechanicZh: '极低摩擦镜面决赛冰场，微小力度差即可决定入洞或过洞',
    skipIndex: 4,
    palette: {
      skyTop: 0x0a1322,
      skyBottom: 0x1b304d,
      fogColor: 0x122238,
      snowTint: 0xe2eef9,
      iceTint: 0xb2d8f5,
      ambientColor: 0x6e8fb5,
      ambientIntensity: 0.78,
      moonColor: 0xd8ecff,
      moonIntensity: 1.15,
      warmLightColor: 0xffd28a,
      warmLightIntensity: 1.9,
    },
    physics: {
      frictionScale: 0.72,
      curlScale: 1.18,
      drainScale: 1.12,
      windX: 0.0,
      windPulseAmp: 0.0,
      windPulsePeriod: 8.0,
      asymmetryX: 0.0,
      chimePeriod: 0.0,
      chimeDuration: 0.0,
      chimeDrainMult: 1.0,
      zones: [],
    },
    props: {
      theme: 'palace',
      cabinCount: 3,
      firCount: 20,
      lanternCount: 10,
      spectatorCount: 16,
      hasIceSpires: true,
    },
  },
];

/**
 * 12 队锦标赛签表配置（4 队种子轮空直通 8 强，8 队首轮捉对厮杀）
 */
const TOURNAMENT_TEAMS = [
  { id: 'player', name: 'Blue Hearth (You)', short: 'YOU', seed: 1, isPlayer: true, skipIndex: 2, levelIndex: 0 },
  { id: 'astrid-vc', name: 'Midnight Glaze', short: 'GLZ', seed: 2, isPlayer: false, skipIndex: 4, levelIndex: 7 },
  { id: 'soren-ct', name: 'Bellringer Four', short: 'BEL', seed: 3, isPlayer: false, skipIndex: 3, levelIndex: 6 },
  { id: 'linnea-au', name: 'Boreal Timber', short: 'BOR', seed: 4, isPlayer: false, skipIndex: 3, levelIndex: 5 },
  { id: 'rail-st', name: 'Iron Viaduct', short: 'VIA', seed: 5, isPlayer: false, skipIndex: 2, levelIndex: 4 },
  { id: 'beacon-cv', name: 'Beacon Harbor', short: 'BCN', seed: 6, isPlayer: false, skipIndex: 2, levelIndex: 3 },
  { id: 'yule-sq', name: 'Lantern Guild', short: 'LNT', seed: 7, isPlayer: false, skipIndex: 1, levelIndex: 2 },
  { id: 'lake-fs', name: 'Frost Netters', short: 'NET', seed: 8, isPlayer: false, skipIndex: 1, levelIndex: 1 },
  { id: 'pine-ld', name: 'Timberline Club', short: 'TMB', seed: 9, isPlayer: false, skipIndex: 0, levelIndex: 0 },
  { id: 'cedar-rg', name: 'Cedar Ridge', short: 'CDR', seed: 10, isPlayer: false, skipIndex: 0, levelIndex: 1 },
  { id: 'hearth-sm', name: 'Ember Stone', short: 'EMB', seed: 11, isPlayer: false, skipIndex: 1, levelIndex: 2 },
  { id: 'drift-vl', name: 'Snowdrift Vale', short: 'DRF', seed: 12, isPlayer: false, skipIndex: 2, levelIndex: 3 },
];

/**
 * 性能预算上限（用于资产实例化、阴影图与验收监控）
 */
const PERF_BUDGET = {
  shadowMapSize: 1024,
  maxPixelRatio: 2.0,
  targetFps: 60,
  maxDrawCallsWarn: 180,
  maxTrianglesWarn: 160000,
};

/**
 * 统一挂载全局命名空间（同时支持 Node 单元测试直接引用与浏览器离线脚本运行）
 */
const SNOW_CONFIG = {
  GAME_META,
  SHEET: SHEET_CONFIG,
  HOURGLASS: HOURGLASS_CONFIG,
  PHYSICS: PHYSICS_CONFIG,
  RULES: RULES_CONFIG,
  TEAMS: TEAM_CONFIG,
  SHOT_PRESETS,
  AI_SKIPS,
  LEVELS: LEVELS_CONFIG,
  TOURNAMENT_TEAMS,
  PERF_BUDGET,
};

if (typeof window !== 'undefined') {
  window.SnowCurling = window.SnowCurling || {};
  window.SnowCurling.CONFIG = SNOW_CONFIG;
}
if (typeof globalThis !== 'undefined') {
  globalThis.SNOW_CONFIG = SNOW_CONFIG;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SNOW_CONFIG;
}
