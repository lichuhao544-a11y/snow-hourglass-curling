/**
 * game/js/main.js — 雪沙漏冰壶主控装配、渲染循环、状态机与真实游戏状态截图模式
 *
 * 系统清单：
 * - 装配 Three.js 渲染器（阴影封顶 1024px、ACES 色调映射、性能统计监控）与全套玩法模块
 * - 完整状态机：intro（4 阶段入场）→ player-aim → sliding-player（实时刷冰）→ ai-think → sliding-ai → tiebreaker → settle → flip（翻转过关）
 * - 实时物理预测虚线、雪面明亮刷冰轨迹带（brushTrail）、刷冰队员动态跟随与碰撞/擦洞雪花粒子
 * - 真实状态截图模式（?shot=cover|flip|play|settle|intro2|intro3&seed=1），严格通过真实物理投壶驱动，绝不伪造画面
 */

function parseQueryOptions() {
  const params = new URLSearchParams(window.location.search || '');
  return {
    shot: params.get('shot') || null,
    seed: params.get('seed') || '1',
    skipIntro: params.get('skipIntro') === '1',
    level: params.has('level') ? Number(params.get('level')) : null,
    ruleMode: params.get('rule') || null,
  };
}

class SnowHourglassGame {
  constructor() {
    const SC = window.SnowCurling;
    this.config = SC.CONFIG;
    this.query = parseQueryOptions();
    this.rng = new SC.SeededRng(this.query.seed);

    this.canvas = document.getElementById('game-canvas');
    this.phase = 'intro'; // 'intro' | 'player-aim' | 'sliding-player' | 'ai-think' | 'sliding-ai' | 'settle' | 'flip'
    this.levelIndex =
      (this.query.shot || window.WinterCollection.canStart(this.query.level)) && Number.isInteger(this.query.level) && this.query.level >= 0 && this.query.level < this.config.LEVELS.length
        ? this.query.level
        : this.config.GAME_META.defaultLevelIndex;
    this.skipIndex = this.config.GAME_META.defaultSkipIndex;
    this.activeTournamentMatch = null;
    this.lastAiTactic = '';
    this.activeAiSweepDecider = null;
    this.aiThinkTimer = 0;
    this.flipProgress = 0;
    this.flipDuration = 2.4;
    this.flipSwappedLevel = false;
    this.pendingNextLevelIndex = 0;
    this.lastChimeFlag = false;
    this.screenshotFrozen = false;
    this.hideControlsForShot = false;

    // 性能采样计数器
    this.perf = {
      frameCount: 0,
      accumTime: 0,
      fps: 60,
      calls: 0,
      triangles: 0,
    };

    // 核心逻辑子系统
    this.physics = new SC.CurlingPhysicsEngine(this.config);
    this.rules = new SC.MatchRulesController(this.config);
    if (this.query.ruleMode === 'suddenSink' || this.query.ruleMode === 'points') {
      this.rules.setRuleMode(this.query.ruleMode);
    }
    this.bracket = new SC.TournamentBracket(this.config, this.rng.fork('cup'));
    this.ai = new SC.CurlingAiSkip(this.physics, this.config);
    this.audio = new SC.SnowAudioSynth();

    // Three.js 渲染管线与场景层级
    this.initRendererAndScene();
    this.assets = new SC.AssetLoaderBridge(this.config);
    this.cameraCtrl = new SC.HourglassCameraController(this.camera, this.config);

    // 动态实体映射与可视化辅助件
    this.stoneMeshes = new Map();
    this.burstParticles = [];
    this.buildStaticAssemblies();
    this.buildGameplayOverlays();

    // 输入与克制 HUD
    this.input = new SC.CurlingInputController(this.canvas, this.config, {
      getPhase: () => this.phase,
      isPaused: () => this.hud?.isAnyModalOpen(),
      closePanel: () => { if(this.phase!=='settle') this.hud.closeModals(); },
      onUserGesture: () => this.audio.unlock(),
      onSkipIntro: () => this.skipIntro(),
      onAimChanged: (aim) => this.handleAimChanged(aim),
      onSelectPreset: (presetId) => this.applyShotPreset(presetId),
      onLaunch: (aim) => this.launchPlayerStone(aim),
      onCycleCamera: () => this.cycleCameraView(),
      onToggleTournament: () => this.hud.toggleModal('bracket'),
      onToggleSettings: () => {
        this.hud.toggleModal('settings', {
          ruleMode: this.rules.ruleMode,
          levelIndex: this.levelIndex,
          skipIndex: this.skipIndex,
        });
      },
      onToggleMute: () => this.toggleMute(),
    });

    this.hud = new SC.HourglassHudController(this.config, {
      onSkipIntro: () => this.skipIntro(),
      onCycleCamera: () => this.cycleCameraView(),
      onToggleMute: () => this.toggleMute(),
      onSelectPreset: (presetId) => this.applyShotPreset(presetId),
      onSliderAim: (partial) => this.input.setAimParams(partial),
      onLaunchButton: () => this.launchPlayerStone({ ...this.input.aim }),
      onUiSweep: (held) => this.input.setUiSweepHeld(held),
      onApplySettings: (opts) => this.applySettingsAndRestart(opts),
      onReplayIntro: () => {
        if(this.phase==='flip'||this.phase==='settle')return;
        this.resumePhase=this.phase;
        this.startIntroSequence();
      },
      onOpenSettings: () => this.input.callbacks.onToggleSettings(),
      onAdvanceAfterSettle: (matchComplete) => this.handleAdvanceAfterSettle(matchComplete),
      onRequestTournamentSnapshot: () => this.bracket.getSnapshot(),
      onStartTournamentMatch: (matchInfo) => this.startTournamentMatch(matchInfo),
      onResetTournament: () => {
        this.bracket.reset();
        this.hud.renderTournamentModal(this.bracket.getSnapshot());
      },
    });

    this.hud.syncSettingsDropdowns(this.rules.ruleMode, this.levelIndex, this.skipIndex);

    // 启动正常流程或真实游戏状态截图模式
    if (this.query.shot) {
      this.setupScreenshotMode(this.query.shot);
    } else {
      this.startFreshMatch({ levelIndex: this.levelIndex, playIntro: !this.query.skipIntro });
    }

    this.lastTimestamp = performance.now();
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  initRendererAndScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.displayRatio=Math.min(window.devicePixelRatio || 1,this.config.PERF_BUDGET.maxPixelRatio);
    this.renderer.setPixelRatio(this.displayRatio);
    this.slowFrames=0;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    if (THREE.sRGBEncoding) this.renderer.outputEncoding = THREE.sRGBEncoding;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f1a28);
    this.scene.fog = new THREE.FogExp2(0x162231, 0.0082);

    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.25, 420);

    // 柔和冷月主光 + 暖色补光（压低冷环境光突出暖琥珀灯窗反差，阴影图封顶 1024）
    this.ambientLight = new THREE.HemisphereLight(0x527499, 0x1a1714, 0.54);
    this.scene.add(this.ambientLight);

    this.moonLight = new THREE.DirectionalLight(0xa8cef5, 0.88);
    this.moonLight.position.set(-16, 28, 18);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.mapSize.width = this.config.PERF_BUDGET.shadowMapSize;
    this.moonLight.shadow.mapSize.height = this.config.PERF_BUDGET.shadowMapSize;
    this.moonLight.shadow.camera.near = 6;
    this.moonLight.shadow.camera.far = 72;
    this.moonLight.shadow.camera.left = -20;
    this.moonLight.shadow.camera.right = 20;
    this.moonLight.shadow.camera.top = 20;
    this.moonLight.shadow.camera.bottom = -20;
    this.moonLight.shadow.bias = -0.0005;
    this.scene.add(this.moonLight);

    this.warmRimLight = new THREE.DirectionalLight(0xffa642, 0.62);
    this.warmRimLight.position.set(22, 12, -16);
    this.scene.add(this.warmRimLight);

    // 沙漏整体可翻转容器（翻转动画时连同玻璃、村庄、冰壶、刷冰痕一同倾转）
    this.hourglassPivot = new THREE.Group();
    this.hourglassPivot.position.set(0, this.config.HOURGLASS.neckY, 0);
    this.scene.add(this.hourglassPivot);

    this.hourglassWorldRoot = new THREE.Group();
    this.hourglassWorldRoot.position.set(0, -this.config.HOURGLASS.neckY, 0);
    this.hourglassPivot.add(this.hourglassWorldRoot);

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  buildStaticAssemblies() {
    // 1. 外部巨人木屋场景（固定在世界空间，不随沙漏翻转）
    this.cabinAssembly = this.assets.buildCabinInterior(this.scene);

    // 2. 雪沙漏双球与木框（挂在可翻转容器下）
    this.hourglassAssembly = this.assets.buildHourglass(this.hourglassWorldRoot, { snowLevel: 1 });

    // 3. 球内飘雪粒子系统（沉浸“在里面感”）
    this.snowParticles = this.assets.createSnowParticleSystem(460);
    this.hourglassWorldRoot.add(this.snowParticles);

    // 4. 冰壶 3D 容器
    this.stonesGroup = new THREE.Group();
    this.hourglassWorldRoot.add(this.stonesGroup);

    // 5. 加载第一关微缩村庄
    this.villageAssembly = null;
    this.loadLevelVisuals(this.levelIndex);
  }

  /** 构建投壶预测虚线、落点圈、雪面刷冰亮线与双侧刷冰队员占位 */
  buildGameplayOverlays() {
    // 预测虚线（最多 90 个采样点）
    const maxLinePts = 90;
    const trajGeo = new THREE.BufferGeometry();
    trajGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxLinePts * 3), 3));
    trajGeo.setDrawRange(0, 0);
    this.trajMat = new THREE.LineDashedMaterial({
      color: 0x9cd8ff,
      dashSize: 0.35,
      gapSize: 0.22,
      transparent: true,
      opacity: 0.88,
    });
    this.trajLine = new THREE.Line(trajGeo, this.trajMat);
    this.trajLine.renderOrder = 5;
    this.hourglassWorldRoot.add(this.trajLine);

    this.trajTargetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.42, 28),
      new THREE.MeshBasicMaterial({ color: 0x9cd8ff, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.trajTargetRing.rotation.x = -Math.PI * 0.5;
    this.trajTargetRing.position.y = 0.04;
    this.trajTargetRing.visible = false;
    this.hourglassWorldRoot.add(this.trajTargetRing);

    // 雪面明亮刷冰轨迹（带羽化光泽渐变的晶莹冰蓝亮线，在俯视与封面下极其自然醒目）
    const trailCanvas = document.createElement('canvas');
    trailCanvas.width = 64;
    trailCanvas.height = 64;
    const tctx = trailCanvas.getContext('2d');
    const tgrad = tctx.createLinearGradient(0, 0, 64, 0);
    tgrad.addColorStop(0.0, 'rgba(130, 224, 255, 0.0)');
    tgrad.addColorStop(0.25, 'rgba(166, 236, 255, 0.65)');
    tgrad.addColorStop(0.5, 'rgba(245, 253, 255, 0.96)');
    tgrad.addColorStop(0.75, 'rgba(166, 236, 255, 0.65)');
    tgrad.addColorStop(1.0, 'rgba(130, 224, 255, 0.0)');
    tctx.fillStyle = tgrad;
    tctx.fillRect(0, 0, 64, 64);
    const trailTex = new THREE.CanvasTexture(trailCanvas);
    if (THREE.sRGBEncoding) trailTex.encoding = THREE.sRGBEncoding;

    const maxTrailSegs = 260;
    const trailGeo = new THREE.PlaneGeometry(0.74, 0.36);
    trailGeo.rotateX(-Math.PI * 0.5);
    const trailMat = new THREE.MeshBasicMaterial({
      map: trailTex,
      transparent: true,
      opacity: 0.51,
      depthWrite: false,
    });
    this.brushTrailInst = new THREE.InstancedMesh(trailGeo, trailMat, maxTrailSegs);
    this.brushTrailInst.count = 0;
    this.brushTrailInst.renderOrder = 4;
    this.hourglassWorldRoot.add(this.brushTrailInst);

    // 两名刷冰队员复用已有的跟随和挥扫动作。
    this.crew = window.SnowHourglassAssets.workshops.crew();

    this.hourglassWorldRoot.add(this.crew);

    // 碰撞/擦洞雪花飞溅粒子池（InstancedMesh）
    const burstGeo = new THREE.DodecahedronGeometry(0.08, 0);
    const burstMat = new THREE.MeshBasicMaterial({ color: 0xf0f8ff, transparent: true, opacity: 0.85 });
    this.burstInst = new THREE.InstancedMesh(burstGeo, burstMat, 96);
    this.burstInst.count = 0;
    this.hourglassWorldRoot.add(this.burstInst);
  }

  /** 切换并重建当前关卡微缩村庄景观与灯光氛围 */
  loadLevelVisuals(levelIndex) {
    this.levelIndex = ((levelIndex % this.config.LEVELS.length) + this.config.LEVELS.length) % this.config.LEVELS.length;
    const lv = this.config.LEVELS[this.levelIndex];

    if (this.villageAssembly && this.villageAssembly.group) {
      const old=this.villageAssembly;
      this.hourglassWorldRoot.remove(old.group);
      if(!old.external){
        const shared=new Set(Object.values(this.assets.textures));
        const retired=new Set();
        old.group.traverse(node=>{
          if(node.isInstancedMesh)node.dispose();
          if(node.geometry)retired.add(node.geometry);
          for(const material of [].concat(node.material||[])){
            if(material.map&&!shared.has(material.map))retired.add(material.map);
            retired.add(material);
          }
        });
        for(const resource of retired)resource.dispose();
      }
    }
    if(lv.index!==0) this.renderer.setPixelRatio(this.displayRatio);
    this.renderer.shadowMap.autoUpdate=lv.index!==0;
    this.renderer.shadowMap.needsUpdate=true;
    this.villageAssembly = this.assets.buildVillage(this.hourglassWorldRoot, lv, { snowLevel: this.physics.world.snowLevel });

    // 应用关卡专属冷暖配色与灯光参数（保持微距黄昏冷调与暖琥珀窗光的高对比度）
    this.scene.background = new THREE.Color(lv.palette.skyTop);
    this.scene.fog.color.setHex(lv.palette.fogColor);
    this.ambientLight.color.setHex(lv.palette.ambientColor);
    this.ambientLight.intensity = lv.palette.ambientIntensity * (lv.index===0 ? .66 : .72);
    this.moonLight.color.setHex(lv.palette.moonColor);
    this.moonLight.intensity = lv.palette.moonIntensity * (lv.index===0 ? .68 : .86);
    this.warmRimLight.color.setHex(lv.palette.warmLightColor);
    if(lv.index===0) this.warmRimLight.color.convertSRGBToLinear();
    this.warmRimLight.intensity=lv.index===0 ? .43 : .62;
  }

  /** 开始一场完整比赛 */
  startFreshMatch(options = {}) {
    this.resumePhase=null;
    this.hourglassPivot.position.y=this.config.HOURGLASS.neckY;
    this.hourglassPivot.rotation.set(0,0,0);
    const lvIdx = options.levelIndex ?? this.levelIndex;
    this.rules.resetMatch({
      levelIndex: lvIdx,
      totalEnds: options.totalEnds || this.config.LEVELS.length,
      initialHammer: 'player',
    });
    this.loadLevelVisuals(lvIdx);
    this.resetBoardForEnd(1.0);
    this.hud.closeModals();

    if (options.playIntro) {
      this.startIntroSequence();
    } else {
      this.cameraCtrl.skipIntro();
      this.hud.updateIntroVisuals(false, 4, 0);
      this.beginCurrentTurn();
    }
  }

  /** 启动 9.5 秒 4 阶段入场动画（木屋壁炉 → 推向沙漏 → 穿玻璃 → 落冰场） */
  startIntroSequence() {
    this.phase = 'intro';
    this.cameraCtrl.startIntro();
    this.hud.updateIntroVisuals(true, 1, 0);
  }

  skipIntro() {
    if (this.phase !== 'intro') return;
    this.cameraCtrl.skipIntro();
    this.hud.updateIntroVisuals(false, 4, 0);
    this.finishIntro();
  }

  finishIntro() {
    if(!this.resumePhase){this.beginCurrentTurn();return;}
    this.phase=this.resumePhase;
    this.resumePhase=null;
    this.cameraCtrl.setMode(this.phase.startsWith('sliding')?'follow':this.cameraCtrl.playViewPreference);
  }

  /** 重置冰台物理与 3D 冰壶网格（用于新 end 或加赛清空重置） */
  resetBoardForEnd(snowLevel = 1.0) {
    this.dropHold=0;
    this.physics.resetWorld(this.levelIndex, snowLevel);
    this.stoneMeshes.forEach(mesh=>{
      this.stonesGroup.remove(mesh);
      mesh.userData.sinkRing.geometry.dispose();
      mesh.userData.sinkRing.material.dispose();
    });
    this.burstParticles.length=0;this.burstInst.count=0;
    this.stoneMeshes.clear();
    this.brushTrailInst.count = 0;

    this.trajTargetRing.visible = false;
    this.trajLine.geometry.setDrawRange(0, 0);
    this.syncVisualsAndPlaque();
  }

  /** 根据 rules 状态进入蓝队瞄准或红队 AI 思考回合 */
  beginCurrentTurn() {
    const team = this.rules.getCurrentTurnTeam();
    this.activeAiSweepDecider = null;

    if (team === 'player') {
      this.phase = 'player-aim';
      this.cameraCtrl.setMode(this.cameraCtrl.playViewPreference);
      this.applyShotPreset(this.input.aim.presetId || 'draw');
    } else {
      this.phase = 'ai-think';
      this.aiThinkTimer = 0.65;
      this.trajTargetRing.visible = false;
      this.trajLine.geometry.setDrawRange(0, 0);
      this.cameraCtrl.setMode(this.cameraCtrl.playViewPreference);
    }
    this.syncVisualsAndPlaque();
  }

  /** 应用 6 种 Shot 瞄准辅助预设并刷新预测虚线 */
  applyShotPreset(presetId) {
    const suggested = this.ai.suggestPresetAim(presetId, 'player', this.physics.world);
    this.input.setAimParams({
      angle: suggested.aimAngle,
      speed: suggested.speed,
      spin: suggested.spin,
      presetId,
    });
  }

  handleAimChanged(aim) {
    this.hud.syncAimControls(aim);
    if (this.phase === 'player-aim') {
      this.refreshAimTrajectoryPreview(aim);
    }
  }

  /** 用同一套 physics.simulateShot 实时绘制瞄准预测虚线与落点颜色提示 */
  refreshAimTrajectoryPreview(aim) {
    const sim = this.physics.simulateShot(
      { id: 'preview', team: 'player', aimAngle: aim.angle, speed: aim.speed, spin: aim.spin },
      { recordPath: true, drainSnow: false, maxSimSeconds: 10.0 },
    );

    const pts = sim.path || [];
    const attr = this.trajLine.geometry.attributes.position;
    const count = Math.min(pts.length, 90);
    for (let i = 0; i < count; i++) {
      attr.setXYZ(i, pts[i].x, 0.06, pts[i].z);
    }
    attr.needsUpdate = true;
    this.trajLine.geometry.setDrawRange(0, count);
    this.trajLine.computeLineDistances();

    // 颜色编码手感反馈：预测精准入洞=琥珀金，高速过洞=警示橙，普通落点=冰蓝
    const colorHex = sim.sunk ? 0xffd269 : sim.skimmed ? 0xff8c5a : 0x8bd4ff;
    this.trajMat.color.setHex(colorHex);
    this.trajTargetRing.material.color.setHex(colorHex);

    if (count > 0) {
      const endPt = sim.sunk ? { x: 0, z: 0 } : pts[count - 1];
      this.trajTargetRing.position.set(endPt.x, 0.045, endPt.z);
      this.trajTargetRing.visible = true;
    } else {
      this.trajTargetRing.visible = false;
    }
  }

  /** 蓝队玩家正式投壶 */
  launchPlayerStone(aim) {
    if (this.phase !== 'player-aim'||this.hud.isAnyModalOpen()) return;
    this.audio.unlock();
    const id = `pl-e${this.rules.end.number}-t${this.rules.end.throwsTaken.player + 1}-${Date.now() % 10000}`;
    this.rules.registerThrowLaunched('player');
    const stone = this.physics.launchStone({
      id,
      team: 'player',
      aimAngle: aim.angle,
      speed: aim.speed,
      spin: aim.spin,
      consumeSnow: this.rules.end.status !== 'tiebreaker',
    });
    this.ensureStoneMesh(stone);
    this.phase = 'sliding-player';
    this.trajTargetRing.visible = false;
    this.trajLine.geometry.setDrawRange(0, 0);
    this.cameraCtrl.setMode(this.cameraCtrl.playViewPreference==='aim'?'follow':this.cameraCtrl.playViewPreference);
  }

  /** 红队 AI 执行同源物理搜索并投壶 */
  executeAiTurn() {
    const decision = this.ai.chooseShot({
      team: 'ai',
      skipIndex: this.skipIndex,
      ruleMode: this.rules.ruleMode,
      endState: this.rules.end,
      rng: this.rng,
    });
    this.lastAiTactic = decision.tactic;
    this.activeAiSweepDecider = decision.sweepDecider;

    const id = `ai-e${this.rules.end.number}-t${this.rules.end.throwsTaken.ai + 1}-${Date.now() % 10000}`;
    this.rules.registerThrowLaunched('ai');
    const stone = this.physics.launchStone({
      id,
      team: 'ai',
      aimAngle: decision.aimAngle,
      speed: decision.speed,
      spin: decision.spin,
      consumeSnow: this.rules.end.status !== 'tiebreaker',
    });
    this.ensureStoneMesh(stone);
    this.phase = 'sliding-ai';
    this.cameraCtrl.setMode(this.cameraCtrl.playViewPreference==='aim'?'follow':this.cameraCtrl.playViewPreference);
    this.hud.showToast(`红队 AI 出招：${decision.tactic.toUpperCase()}`, 'info', 1.8);
  }

  ensureStoneMesh(stone) {
    if (this.stoneMeshes.has(stone.id)) return this.stoneMeshes.get(stone.id);
    const mesh = this.assets.createStoneMesh(stone.team);
    mesh.position.set(stone.x, stone.y || 0, stone.z);
    this.stonesGroup.add(mesh);
    this.stoneMeshes.set(stone.id, mesh);
    return mesh;
  }

  /** 生成碰撞/高速过洞雪花飞溅粒子 */
  spawnSnowBurst(x, z, count = 14, speedScale = 2.6) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.8) * speedScale;
      this.burstParticles.push({
        x,
        y: 0.2,
        z,
        vx: Math.cos(a) * spd,
        vy: 1.2 + Math.random() * 2.2,
        vz: Math.sin(a) * spd,
        life: 0.55 + Math.random() * 0.35,
      });
      if (this.burstParticles.length > 96) this.burstParticles.shift();
    }
  }

  /** 处理物理引擎本帧抛出的关键事件（入洞/过洞/碰撞/撞边线玻璃震动） */
  processPhysicsEvents(events) {
    if (!events || events.length === 0) return;
    const ruleOutcome = this.rules.handlePhysicsEvents(events);

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'stoneHit') {
        this.audio.playStoneHit(ev.intensity);
        this.cameraCtrl.triggerGlassShake(Math.min(.4,ev.intensity*.22));
        this.spawnSnowBurst(ev.x, ev.z, 10, 2.2);
      } else if (ev.type === 'wallHit') {
        this.audio.playWallGlassHit(ev.intensity);
        this.cameraCtrl.triggerGlassShake(ev.intensity);
      } else if (ev.type === 'skimHole') {
        this.audio.playSkimHole();
        this.spawnSnowBurst(ev.x, ev.z, 20, 3.2);
        this.hud.showToast('TOO FAST! 速度过快擦洞而过（未满足入洞三参数）', 'warn', 2.4);
      } else if (ev.type === 'sink') {
        this.audio.playSink();
        this.spawnSnowBurst(0, 0, 24, 2.4);
        const label = ev.team === 'player' ? '蓝队' : '红队';
        const suffix = this.rules.ruleMode === 'suddenSink' ? '一球入洞制胜！' : '+3 分即时锁定！';
        this.hud.showToast(`★ ${label}精准入洞 · ${suffix}`, 'gold', 2.8);
      }
    }

    if (ruleOutcome.suddenEndTriggered) {
      // suddenSink 立即胜出后允许入洞动画播完即进入结算
      this.hud.showToast('SUDDEN SINK · 入洞绝杀成立！', 'gold', 2.6);
    }
  }

  /** 一壶彻底静止后推进规则状态机 */
  handleTurnCompletelySettled() {
    this.physics.setSweepActive(false);


    const outcome = this.rules.onTurnSettled(this.physics.world);
    if (outcome.action === 'next-turn') {
      if (outcome.lastPairEqualizer) {
        this.hud.showToast('LAST PAIR · 雪层已干，补齐最后一轮确保双方投壶数相等！', 'warn', 3.4);
      }
      this.beginCurrentTurn();
    } else if (outcome.action === 'start-tiebreaker' || outcome.action === 'tiebreaker-next-shooter') {
      this.hud.showToast(outcome.message, 'gold', 3.5);
      this.resetBoardForEnd(outcome.snowLevel);
      this.beginCurrentTurn();
    } else if (outcome.action === 'end-settled' || outcome.action === 'match-complete') {
      this.phase = 'settle';
      this.cameraCtrl.setMode('settle');
      const nextLvIdx = (this.levelIndex + 1) % this.config.LEVELS.length;
      const nextLv = this.config.LEVELS[nextLvIdx];
      this.pendingNextLevelIndex = nextLvIdx;

      // 若正在打 12 队锦标赛且整场结束，自动推进 Bracket 签表
      if (outcome.matchComplete && this.activeTournamentMatch) {
        const sc = outcome.summary.cumulative;
        this.bracket.recordPlayerMatchResult(
          this.activeTournamentMatch.matchId,
          outcome.matchWinner === 'player',
          `${sc.player}-${sc.ai}`,
        );
        this.activeTournamentMatch = null;
      }

      this.syncVisualsAndPlaque();
      if (outcome.matchComplete && outcome.matchWinner==='player') outcome.summary.unlockedVenue = window.WinterCollection.award();
      this.hud.showSettlementModal(outcome.summary, outcome.matchComplete, outcome.matchWinner, nextLv.nameZh);
    }
  }

  /** 结算弹窗点击后：翻转沙漏进入下一关，或开启新比赛 */
  handleAdvanceAfterSettle(matchComplete) {
    if (matchComplete) {
      const next = (this.levelIndex + 1) % this.config.LEVELS.length;
      this.startFreshMatch({ levelIndex: window.WinterCollection.canStart(next) ? next : 0, playIntro: false });
      return;
    }
    this.phase = 'flip';
    this.flipProgress = 0;
    this.flipSwappedLevel = false;
    this.cameraCtrl.setMode('flip',true);
    this.audio.playHourglassFlip();
    this.hud.tickToast(10);
  }

  // Lift clear of the tabletop before rotating the wide wood base.
  poseFlip() {
    const p=this.flipProgress, ease=p*p*(3-2*p);
    const H=this.config.HOURGLASS;
    const lift=H.baseRadius*.92*THREE.MathUtils.smoothstep(Math.min(p,1-p),0,.27);
    this.hourglassPivot.position.y=H.neckY+lift;
    this.hourglassPivot.rotation.set(Math.sin(ease*Math.PI)*.22,0,ease*Math.PI*2);
    return lift;
  }

  /** 启动 12 队锦标赛对决 */
  startTournamentMatch(matchInfo) {
    this.activeTournamentMatch = matchInfo;
    this.skipIndex = matchInfo.skipIndex;
    this.hud.syncSettingsDropdowns(this.rules.ruleMode, matchInfo.levelIndex, this.skipIndex);
    this.startFreshMatch({ levelIndex: matchInfo.levelIndex, totalEnds: 2, playIntro: false });
    this.hud.showToast(`锦标赛 ${matchInfo.stageLabel} · 对手 ${matchInfo.opponent.name}`, 'gold', 3.0);
  }

  applySettingsAndRestart(opts) {
    if (!window.WinterCollection.canStart(opts.levelIndex)) return;
    this.rules.setRuleMode(opts.ruleMode);
    this.skipIndex = opts.skipIndex;
    this.activeTournamentMatch = null;
    this.startFreshMatch({ levelIndex: opts.levelIndex, playIntro: false });
    this.hud.showToast(
      `已切换：${this.config.LEVELS[opts.levelIndex].nameZh} · ${opts.ruleMode === 'suddenSink' ? '绝杀模式' : '积分模式'}`,
      'info',
      2.2,
    );
  }

  cycleCameraView() {
    const view = this.cameraCtrl.cyclePlayView();
    const names = { aim: '球内投壶机位', topdown: '战术俯视机位', overview: '外部沙漏展示机位' };
    this.hud.showToast(`机位切换：${names[view] || view}`, 'info', 1.4);
  }

  toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    this.syncVisualsAndPlaque();
  }

  /**
   * 真实游戏状态截图模式（复用真实物理投壶、真实刷冰轨迹、真实入洞与真实计分，绝不伪造静态假图）
   * 支持：?shot=cover | flip | play | settle | intro2 | intro3 &seed=1
   */
  setupScreenshotMode(shotName) {
    this.screenshotFrozen = true;
    this.rng = new window.SnowCurling.SeededRng(this.query.seed);
    this.rules.resetMatch({ levelIndex: this.levelIndex, totalEnds: this.config.LEVELS.length, initialHammer: 'player' });
    this.loadLevelVisuals(this.levelIndex);
    this.resetBoardForEnd(1.0);

    // 帮助函数：用真实物理引擎跑完一投（可选全程刷冰以在冰面生成真实明亮刷冰轨迹）
    let replayOutcome;
    const playRealShot = (team, angle, speed, spin, sweep = false, stopAtSeconds = null) => {
      const id = `shot-${team}-${this.physics.world.stones.length + 1}`;
      this.rules.registerThrowLaunched(team);
      const stone = this.physics.launchStone({ id, team, aimAngle: angle, speed, spin, consumeSnow: true });
      this.ensureStoneMesh(stone);
      const dt = this.config.PHYSICS.fixedDt;
      const maxSteps = Math.floor((stopAtSeconds || this.config.PHYSICS.maxSimSecondsPerShot) / dt);
      for (let i = 0; i < maxSteps; i++) {
        this.physics.setSweepActive(sweep && i > 20 && i < 360);
        const evs = this.physics.stepFixed(dt, this.physics.world, [], { recordTrail: true, drainSnow: true });
        if (evs.length > 0) this.rules.handlePhysicsEvents(evs);
        if (!stopAtSeconds && !this.physics.isAnyStoneMoving()) break;
      }
      if (!stopAtSeconds) {
        this.physics.setSweepActive(false);
        if (this.physics.isAnyStoneMoving()) throw new Error('Replay shot did not settle');
        replayOutcome = this.rules.onTurnSettled(this.physics.world);
      }
      return stone;
    };

    if (shotName === 'intro2' || shotName === 'intro3') {
      this.phase = 'intro';
      this.cameraCtrl.freezeIntroAt(shotName === 'intro2' ? 4.2 : 6.45);
      this.hud.updateIntroVisuals(true, shotName === 'intro2' ? 2 : 3, shotName === 'intro3' ? 0.58 : 0);
      this.syncVisualsAndPlaque();
      return;
    }

    // 用真实物理打出富有攻防张力的中局盘面（含红蓝对峙、已入洞落入下球的壶、以及醒目的真实刷冰轨迹）
    const lp = this.physics.getLevelPhysics(this.levelIndex);
    const drawSpd = window.SnowCurling.estimateSpeedForDistance(this.config.SHEET.deliveryZ * 0.99, 1.0, lp, this.config);

    // 第 1 投：红队精准入洞（落入下半球收集区锁定 3 分）
    playRealShot('ai', 0.0, drawSpd, 0.0, false);
    // 第 2 投：蓝队精准入洞（落入下半球收集区锁定 3 分）
    const drawSpd2 = window.SnowCurling.estimateSpeedForDistance(this.config.SHEET.deliveryZ * 0.99, this.physics.world.snowLevel, lp, this.config);
    playRealShot('player', 0.0, drawSpd2, 0.0, false);
    // 第 3 投：红队停在内圈左侧（2 分位）
    playRealShot('ai', -0.14, 5.45, 0.42, false);
    // 第 4 投：蓝队右侧大弧线进内圈并刷冰（留下明亮刷冰轨迹！）
    playRealShot('player', 0.12, 5.15, -0.55, true);
    // 第 5 投：红队中路前场设防 Guard
    playRealShot('ai', 0.05, 4.10, -0.25, false);
    // 第 6 投：蓝队外圈偏右设防
    playRealShot('player', -0.17, 4.65, 0.35, false);
    // 第 7 投：红队外圈偏后
    playRealShot('ai', 0.16, 5.65, -0.25, false);

    if (shotName === 'cover') {
      // Same delivery, seen from the room at 1.45 s and from the ice at 1.55 s.
      playRealShot('player', -0.07, 5.35, 0.55, true, 1.45);
      // Keep the snow level consumed by these shots.
      this.phase = 'sliding-player';
      this.hideControlsForShot = true;
      this.cameraCtrl.snapToMode('overview');
      // 完整呈现双球玻璃沙漏、俯视冰道五要素、细颈雪流、下球积雪与已入洞壶、底部木框黄铜铭牌
      this.camera.position.set(0.0, 20.4, 68.4);
      this.camera.lookAt(0, -5.7, 0.0);
      this.hud.updateIntroVisuals(false, 4, 0);
      this.syncVisualsAndPlaque();
      if (this.hud.el.turnBanner) {
        this.hud.el.turnBanner.textContent = '';
      }
      this.updateDynamicMeshes(0.016);
      return;
    }

    // Continue with legal alternating turns until the actual rules declare a winner.
    if (shotName === 'flip' || shotName === 'settle') {
      playRealShot('player', -0.07, 5.35, 0.55, true);
      for (let i=0; i<18 && !replayOutcome?.summary; i++) {
        if (replayOutcome?.snowLevel != null) this.resetBoardForEnd(replayOutcome.snowLevel);
        const team = this.rules.getCurrentTurnTeam();
        const aim = this.ai.suggestPresetAim(team==='player' ? 'draw' : 'guard',team,this.physics.world);
        playRealShot(team,aim.aimAngle,aim.speed,aim.spin,false);
      }
      if (!replayOutcome?.summary) throw new Error('End replay needs more turns');
    }
    if (shotName === 'flip') {
      // 翻转沙漏瞬间：整只沙漏完整框在画面内倾斜 42°、巨人手影淡入、雪花向上倒灌
      this.phase = 'flip';
      this.flipProgress = 0.21;
      const lift=this.poseFlip();
      this.hideControlsForShot = true;
      this.cameraCtrl.snapToMode('flip');
      this.camera.position.set(5.0, 6.5+lift, 88);
      this.camera.lookAt(0.0, -2.6+lift, 0.0);
      this.hud.updateIntroVisuals(false, 4, 0);
      this.syncVisualsAndPlaque();
      this.updateDynamicMeshes(0.016);
      return;
    }

    if (shotName === 'play' || shotName === 'field') {
      // 球内低机位实拍：蓝队壶带着鲜明刷冰轨迹与双侧刷冰队员逼近洞口，清晰展现“在沙漏里面打冰壶”
      const active = playRealShot('player', -0.07, 5.35, 0.55, true, 1.55);
      // Use the simulated snow depth and live sweep state.
      this.phase = 'sliding-player';
      // The active shot is already sweeping at this timestamp.
      this.hideControlsForShot = false;
      this.cameraCtrl.snapToMode('aim');
      this.camera.position.set(1.0, 6.8, 12.2);
      this.camera.lookAt(active.x * 0.25, -0.25, -1.6);
      this.input.setAimParams({angle:-.07,speed:5.35,spin:.55});
      this.hud.syncAimControls(this.input.aim);
      if(shotName==='field'){
        this.camera.position.set(.1,4.35,16.9);
        this.camera.lookAt(0,-.14,-.6);
        this.hideControlsForShot=true;
      }
      this.hud.updateIntroVisuals(false, 4, 0);
      this.syncVisualsAndPlaque();
      this.updateDynamicMeshes(0.016);
      return;
    }

    if (shotName === 'settle') {
      const settled = replayOutcome;
      this.phase = 'settle';
      this.hideControlsForShot = true;
      this.cameraCtrl.snapToMode('settle');
      this.hud.updateIntroVisuals(false, 4, 0);
      this.syncVisualsAndPlaque();
      this.updateDynamicMeshes(0.016);
      if (settled.summary) {
        this.hud.showSettlementModal(settled.summary, false, null, this.config.LEVELS[1].nameZh);
      }
      return;
    }

    this.cameraCtrl.skipIntro();
    this.hud.updateIntroVisuals(false, 4, 0);
    this.beginCurrentTurn();
  }

  /** 同步 3D 冰壶、刷冰轨迹带、刷冰队员、飘雪与碰撞雪粉粒子 */
  updateDynamicMeshes(dt) {
    const world = this.physics.world;
    const dummy = new THREE.Object3D();
    let maxSpeed = 0;
    let activeStone = null;

    // 1. 同步每颗物理冰壶位置、自转与入洞读秒光环
    for (let i = 0; i < world.stones.length; i++) {
      const s = world.stones[i];
      const mesh = this.ensureStoneMesh(s);
      window.SnowHourglassAssets.workshops.placeStone(mesh,s,this.hourglassAssembly.refs.lowerSnowMound);

      if (mesh.userData && mesh.userData.sinkRing) {
        const holdRatio = Math.min(1, (s.sinkHoldTimer || 0) / this.config.PHYSICS.sinkHoldTime);
        mesh.userData.sinkRing.visible = s.state === 'active' && holdRatio > 0.05;
        mesh.userData.sinkRing.material.opacity = s.state === 'active' && holdRatio > 0.05 ? 0.35 + holdRatio * 0.65 : 0;
        const sc = 1.0 + holdRatio * 0.25;
        mesh.userData.sinkRing.scale.set(sc, sc, 1);
      }

      if (s.state === 'active') {
        const sp = Math.hypot(s.vx, s.vz);
        if (sp > maxSpeed) maxSpeed = sp;
      }
      if (s.id === world.activeStoneId) activeStone = s;
    }

    // 2. 同步雪面刷冰亮线轨迹（InstancedMesh）
    const trail = world.brushTrail;
    const trailCount = Math.min(trail.length, 260);
    for (let i = 0; i < trailCount; i++) {
      const pt = trail[i];
      dummy.position.set(pt.x, 0.024, pt.z);
      dummy.rotation.set(0, Math.atan2(pt.dirX, pt.dirZ), 0);
      const scale = 0.85 + Math.sin(i * 0.4) * 0.12;
      dummy.scale.set(scale, 1, 1.15);
      dummy.updateMatrix();
      this.brushTrailInst.setMatrixAt(i, dummy.matrix);
    }
    this.brushTrailInst.count = trailCount;
    this.brushTrailInst.instanceMatrix.needsUpdate = true;

    // 3. 刷冰队员跟随活跃冰壶左右刷扫
    const isSweepingVis = world.sweepActive && activeStone && activeStone.state === 'active';
    this.crew.userData.update(this.phase,activeStone,isSweepingVis,this.screenshotFrozen?1.55:performance.now()/1000,dt);
    if (activeStone?.state==='active' && maxSpeed>1.2 && !this.hud.isAnyModalOpen()){
      this.chips=(this.chips||0)+dt*38;
      if(this.chips>=1){
        this.chips%=1;
        const a=Math.random()*Math.PI*2;
        this.burstParticles.push({x:activeStone.x+.28*Math.cos(a),y:.04,z:activeStone.z+.28*Math.sin(a),
          vx:Math.cos(a)*.84,vy:Math.random()*.72,vz:Math.sin(a)*.84,life:.19});
        if(this.burstParticles.length>96)this.burstParticles.shift();
      }
    }

    // 4. 飘雪粒子（翻转时向上倒灌）
    if (this.snowParticles) {
      const posAttr = this.snowParticles.geometry.attributes.position;
      const speeds = this.snowParticles.userData.speeds;
      const dirSign = this.phase === 'flip' ? 2.4 : -1.0;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) + dirSign * speeds[i] * dt;
        if (y < 0.1) y = 15.8;
        if (y > 16.0) y = 0.2;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }

    // 5. 碰撞与擦洞雪粉爆发粒子
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const p = this.burstParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.burstParticles.splice(i, 1);
        continue;
      }
      p.vy -= 7.8 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.04, p.y + p.vy * dt);
      p.z += p.vz * dt;
    }
    for (let i = 0; i < this.burstParticles.length; i++) {
      const p = this.burstParticles[i];
      dummy.position.set(p.x, p.y, p.z);
      const s = Math.max(0.2, p.life * 1.4);
      dummy.scale.set(s, s, s);
      dummy.rotation.set(p.life * 4, p.life * 3, 0);
      dummy.updateMatrix();
      this.burstInst.setMatrixAt(i, dummy.matrix);
    }
    this.burstInst.count = this.burstParticles.length;
    this.burstInst.instanceMatrix.needsUpdate = true;

    // 6. 村落活物动画（观众轻晃、火炉摇曳、摩天轮/灯塔/火车运转）
    const nowSec = performance.now() * 0.001;
    this.cabinAssembly?.refs.animate?.(nowSec);
    this.hourglassAssembly?.refs.animate?.(nowSec,this.phase==='flip');
    if (this.cabinAssembly && this.cabinAssembly.refs && this.cabinAssembly.refs.hearthLight) {
      this.cabinAssembly.refs.hearthLight.intensity = 2.45 + Math.sin(nowSec * 9.5) * 0.28 + Math.cos(nowSec * 15.2) * 0.16;
    }
    if (this.villageAssembly && this.villageAssembly.refs) {
      const vRefs = this.villageAssembly.refs;
      if (vRefs.animators) {
        for (let i = 0; i < vRefs.animators.length; i++) vRefs.animators[i](nowSec);
      }
      if (vRefs.npcInst && vRefs.npcData) {
        for (let i = 0; i < vRefs.npcData.length; i++) {
          const n = vRefs.npcData[i];
          const bob = Math.abs(Math.sin(nowSec * 2.6 + n.phase)) * 0.08;
          dummy.position.set(n.x, 0.72 + bob, n.z);
          dummy.rotation.set(0, n.x > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, Math.sin(nowSec * 3.2 + n.phase) * 0.06);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          vRefs.npcInst.setMatrixAt(i, dummy.matrix);
        }
        vRefs.npcInst.instanceMatrix.needsUpdate = true;
      }
    }

    return { maxSpeed, activeStone };
  }

  /** 同步雪层视觉、底座黄铜铭牌和角落 HUD */
  syncVisualsAndPlaque() {
    const world = this.physics.world;
    const liveScores = window.SnowCurling.evaluateBoardScores(world, this.rules.end.lockedSinkPoints, this.config);
    // A settled end is already included in the match ledger.
    const settled = this.rules.end.status === 'settled';
    const totalBlue = this.rules.match.matchScore.player + (settled ? 0 : liveScores.player.total);
    const totalRed = this.rules.match.matchScore.ai + (settled ? 0 : liveScores.ai.total);

    const plaqueData = {
      currentEnd: this.rules.match.currentEnd,
      totalEnds: this.rules.match.totalEnds,
      hammer: this.rules.end.hammer,
      snowLevel: world.snowLevel,
      playerScore: totalBlue,
      aiScore: totalRed,
      lastPairActive: this.rules.end.lastPairActive,
      caption: this.config.GAME_META.scaleCaption,
    };

    const handShadowOpacity =
      this.phase === 'flip' ? Math.sin(Math.min(1, this.flipProgress) * Math.PI) * 0.42 : 0;

    this.assets.updateSnowVisuals(
      {
        village: this.villageAssembly ? this.villageAssembly.refs : null,
        hourglass: this.hourglassAssembly ? this.hourglassAssembly.refs : null,
      },
      {
        snowLevel: world.snowLevel,
        chimeSurge: world.chimeSurgeActive,
        handShadowOpacity,
        plaqueData,
      },
    );

    const skip = this.config.AI_SKIPS[this.skipIndex] || this.config.AI_SKIPS[1];
    this.hud.renderHudState({
      levelIndex: this.levelIndex,
      currentEnd: this.rules.match.currentEnd,
      totalEnds: this.rules.match.totalEnds,
      hammer: this.rules.end.hammer,
      ruleMode: this.rules.ruleMode,
      liveScoreBlue: totalBlue,
      liveScoreRed: totalRed,
      stonesLeftBlue: this.rules.end.stonesLeft.player,
      stonesLeftRed: this.rules.end.stonesLeft.ai,
      snowLevel: world.snowLevel,
      chimeSurge: world.chimeSurgeActive,
      lastPairActive: this.rules.end.lastPairActive,
      inTiebreaker: this.rules.end.status === 'tiebreaker',
      tiebreakerRound: this.rules.end.tiebreaker ? this.rules.end.tiebreaker.round : 0,
      currentTurn: this.rules.getCurrentTurnTeam(),
      phase: this.phase,
      aiSkipName: skip.titleZh,
      lastAiTactic: this.lastAiTactic,
      sweeping: world.sweepActive,
      sweepEnergyRatio: world.sweepEnergyLeft / this.config.PHYSICS.sweepEnergyMax,
      muted: this.audio.muted,
      hideControls: this.hideControlsForShot,
    });
  }

  /** 主帧循环 */
  animate(now) {
    requestAnimationFrame(this.animate);
    const elapsed=Math.max(.001,(now-this.lastTimestamp)*.001);
    const dt=Math.min(.05,elapsed);
    this.lastTimestamp = now;

    if (!this.screenshotFrozen) {
      this.hud.tickToast(dt);
      const modalPaused = this.hud.isAnyModalOpen();

      // 仅在非暂停状态下推进游戏状态机与物理（暂停/瞄准/动画绝不消耗雪层）
      if (!modalPaused) {
        if (this.phase === 'player-aim') {
          this.input.update(dt, this.phase);
        } else if (this.phase === 'ai-think') {
          this.aiThinkTimer -= dt;
          if (this.aiThinkTimer <= 0) {
            this.executeAiTurn();
          }
        } else if (this.phase === 'sliding-player' || this.phase === 'sliding-ai') {
          if (this.phase === 'sliding-player') {
            this.physics.setSweepActive(this.input.isSweepingRequested());
          } else if (this.activeAiSweepDecider) {
            const active = this.physics.world.stones.find((s) => s.id === this.physics.world.activeStoneId);
            this.physics.setSweepActive(active ? this.activeAiSweepDecider(active) : false);
          }

          // Only cut away after the last moving stone clears the playing surface.
          const rocks=this.physics.world.stones;
          const dropping=rocks.some(s=>s.state==='sinking' && s.sinkAnimProgress>.22)
            && !rocks.some(s=>s.state==='active'&&Math.hypot(s.vx,s.vz)>this.config.PHYSICS.stopSpeed);
          if(dropping && this.cameraCtrl.mode==='follow'){
            this.cameraCtrl.setMode('drop',true);
            this.dropHold=.32;
          }
          const events = this.physics.stepFrame(this.cameraCtrl.mode==='drop'?dt*.62:dt, {
            recordTrail: true,
            drainSnow: this.rules.end.status !== 'tiebreaker',
          });
          this.processPhysicsEvents(events);

          // 第 7 关老城钟楼进入钟声加速瞬间触发钟鸣音效
          if (this.physics.world.chimeSurgeActive && !this.lastChimeFlag) {
            this.audio.playClockChime();
            this.hud.showToast('钟楼整点报时 · 雪流暂时加速！', 'warn', 2.0);
          }
          this.lastChimeFlag = this.physics.world.chimeSurgeActive;

          if (!this.physics.isAnyStoneMoving()) {
            this.dropHold-=dt;
            if(this.dropHold<=0){
              if(this.cameraCtrl.mode==='drop')this.cameraCtrl.snapToMode(this.cameraCtrl.playViewPreference);
              this.handleTurnCompletelySettled();
            }
          }
        } else if (this.phase === 'flip') {
          this.flipProgress = Math.min(1, this.flipProgress + dt / this.flipDuration);
          this.poseFlip();

          // 翻转过半瞬间切换新微缩景观并重新注满雪层
          if (this.flipProgress >= 0.5 && !this.flipSwappedLevel) {
            this.flipSwappedLevel = true;
            this.rules.advanceToNextEnd(this.pendingNextLevelIndex);
            this.loadLevelVisuals(this.pendingNextLevelIndex);
            this.resetBoardForEnd(1.0);
          }

          if (this.flipProgress >= 1) {
            this.hourglassPivot.rotation.set(0, 0, 0);
            this.beginCurrentTurn();
          }
        }
      }

      const dyn = this.updateDynamicMeshes(modalPaused?0:dt);
      const camInfo = this.cameraCtrl.update(dt, {
        aimAngle: this.input.aim.angle,
        activeStone: dyn.activeStone,
        dropProgress: this.dropHold>0 ? this.physics.world.stones.find(s=>s.state==='sinking')?.sinkAnimProgress??1 : 0,
      });

      if(this.phase==='flip')this.camera.position.y+=this.hourglassPivot.position.y-this.config.HOURGLASS.neckY;
      if (this.phase === 'intro') {
        this.hud.updateIntroVisuals(true, camInfo.introStage, camInfo.glassFogFlash);
        if (camInfo.justPassedGlass) {
          this.audio.playGlassPass();
        }
        if (camInfo.introFinishedNow) {
          this.hud.updateIntroVisuals(false, 4, 0);
          this.finishIntro();
        }
      }

      this.audio.updateContinuous(dt, {
        maxStoneSpeed: dyn.maxSpeed,
        sweeping: this.physics.world.sweepActive,
        inIntro: this.phase === 'intro',
        insideGlass: camInfo.insideGlass,
      });

      this.syncVisualsAndPlaque();
    }

    if (this.phase==='flip') this.renderer.shadowMap.needsUpdate=true;
    const eye=this.camera.position;
    const inside=this.phase!=='flip' && eye.y<=this.config.HOURGLASS.upperDomeTopY+.01 &&
      Math.hypot(eye.x,eye.z)<this.config.HOURGLASS.villageRadius;
    this.hourglassAssembly.refs.view(inside,this.phase==='flip');
    this.renderer.render(this.scene, this.camera);

    // 采集实时性能指标（帧率、draw calls、三角面数）
    this.perf.frameCount += 1;
    this.perf.accumTime += elapsed;
    this.perf.calls = this.renderer.info.render.calls;
    this.perf.triangles = this.renderer.info.render.triangles;
    if (this.perf.accumTime >= 0.5) {
      this.perf.fps = Math.round(this.perf.frameCount / this.perf.accumTime);
      // Keep the HUD at native resolution. Only scale the 3D buffer after sustained load.
      if(!this.screenshotFrozen && this.levelIndex===0 && this.phase!=='flip'){
        this.slowFrames=this.perf.fps<53 ? this.slowFrames+1 : 0;
        const ratio=this.renderer.getPixelRatio();
        if(this.slowFrames>=3 && ratio>.81){
          this.renderer.setPixelRatio(Math.max(.81,ratio*.9));
          this.slowFrames=0;
        }
      }
      this.perf.frameCount = 0;
      this.perf.accumTime = 0;
      this.hud.updatePerfStats({
        fps: this.perf.fps,
        calls: this.perf.calls,
        triangles: this.perf.triangles,
        usingCodex: this.assets.usingCodexAssets,
      });
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new SnowHourglassGame();
  window.__SNOW_GAME__ = game;
});
