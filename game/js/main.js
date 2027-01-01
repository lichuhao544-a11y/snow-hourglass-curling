// Snowglass Curling. Coordinate end transitions, real-time play and deterministic replay captures.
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

    this.perf = {
      frameCount: 0,
      accumTime: 0,
      fps: 60,
      calls: 0,
      triangles: 0,
    };

    this.physics = new SC.CurlingPhysicsEngine(this.config);
    this.rules = new SC.MatchRulesController(this.config);
    if (this.query.ruleMode === 'points') {
      this.rules.setRuleMode(this.query.ruleMode);
    }
    this.bracket = new SC.TournamentBracket(this.config, this.rng.fork('cup'));
    this.ai = new SC.CurlingAiSkip(this.physics, this.config);
    this.audio = new SC.SnowAudioSynth();

    this.initRendererAndScene();
    this.assets = new SC.AssetLoaderBridge(this.config);
    this.cameraCtrl = new SC.HourglassCameraController(this.camera, this.config);

    this.stoneMeshes = new Map();
    this.burstParticles = [];
    this.buildStaticAssemblies();
    this.buildGameplayOverlays();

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

    this.cabinAssembly = this.assets.buildCabinInterior(this.scene);

    this.hourglassAssembly = this.assets.buildHourglass(this.hourglassWorldRoot, { snowLevel: 1 });

    this.snowParticles = this.assets.createSnowParticleSystem(460);
    this.hourglassWorldRoot.add(this.snowParticles);

    this.stonesGroup = new THREE.Group();
    this.hourglassWorldRoot.add(this.stonesGroup);

    this.villageAssembly = null;
    this.loadLevelVisuals(this.levelIndex);
  }

  buildGameplayOverlays() {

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
    this.trajLine.frustumCulled=false;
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

    const trailCanvas = document.createElement('canvas');
    trailCanvas.width = 128;
    trailCanvas.height = 256;
    const tctx = trailCanvas.getContext('2d');
    // Fine curved strokes in a translucent layer of compressed snow.
    let seed=217;
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    tctx.fillStyle='rgba(222,241,250,.69)';
    tctx.fillRect(0,0,128,256);
    for(let i=-2;i<36;i++){
      const y=i*8, slope=i%2===0?12:-12;
      for(let k=0;k<5;k++){
        const offset=y+rand()*5;
        tctx.strokeStyle='rgba(249,253,255,'+(.16+rand()*.48)+')';
        tctx.lineWidth=.52+rand()*2.25;
        tctx.beginPath();
        tctx.moveTo(9+rand()*22,offset-slope);
        tctx.quadraticCurveTo(59,offset+10,101+rand()*18,offset+slope);
        tctx.stroke();
      }
    }
    const mask=tctx.createLinearGradient(0,0,128,0);
    for(const [x,a] of [[0,0],[.08,.04],[.22,.65],[.395,1],[.605,1],[.78,.65],[.92,.04],[1,0]])
      mask.addColorStop(x,'rgba(255,255,255,'+a+')');
    tctx.globalCompositeOperation='destination-in';
    tctx.fillStyle=mask;
    tctx.fillRect(0,0,128,256);
    tctx.globalCompositeOperation='source-over';
    for(let i=0;i<620;i++){
      const x=64+(i%2?1:-1)*(19+rand()*35),y=rand()*256;
      tctx.fillStyle='rgba(245,252,255,'+(.37+rand()*.63)+')';
      tctx.beginPath();
      tctx.arc(x,y,.41+rand()**3*1.85,0,Math.PI*2);
      tctx.fill();
    }
    const trailTex = new THREE.CanvasTexture(trailCanvas);
    trailTex.wrapS = THREE.ClampToEdgeWrapping;
    trailTex.wrapT = THREE.RepeatWrapping;
    if (THREE.sRGBEncoding) trailTex.encoding = THREE.sRGBEncoding;

    const maxTrailSegs = 260;
    const trailGeo = new THREE.PlaneGeometry(1, 1, 1, maxTrailSegs - 1);
    trailGeo.rotateX(-Math.PI * 0.5);
    const trailMat = new THREE.MeshBasicMaterial({
      map: trailTex, vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1, toneMapped:false,
      depthWrite: false,
    });
    trailGeo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(maxTrailSegs*8),4));
    this.brushRibbon = new THREE.Mesh(trailGeo, trailMat);
    this.brushRibbon.frustumCulled = false;
    trailMat.forceSinglePass = true;
    this.brushRibbon.geometry.setDrawRange(0, 0);
    this.brushRibbon.renderOrder = 4;
    this.hourglassWorldRoot.add(this.brushRibbon);

    this.crew = window.SnowHourglassAssets.workshops.crew();

    this.hourglassWorldRoot.add(this.crew);

    const burstGeo = new THREE.DodecahedronGeometry(0.08, 0);
    const burstMat = new THREE.MeshBasicMaterial({ color: 0xf0f8ff, transparent: true, opacity: 0.85 });
    this.burstInst = new THREE.InstancedMesh(burstGeo, burstMat, 96);
    this.burstInst.count = 0;
    this.hourglassWorldRoot.add(this.burstInst);
  }

  loadLevelVisuals(levelIndex) {
    this.levelIndex = ((levelIndex % this.config.LEVELS.length) + this.config.LEVELS.length) % this.config.LEVELS.length;
    const lv = this.config.LEVELS[this.levelIndex];
    if(this.cameraCtrl)this.cameraCtrl.tour=lv.index!==0;
    this.hourglassAssembly.refs.setVenue(lv);

    if (this.villageAssembly && this.villageAssembly.group.userData.levelId!==lv.id) {
      const old=this.villageAssembly;
      this.hourglassWorldRoot.remove(old.group);
      {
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
    this.renderer.shadowMap.autoUpdate=false;
    this.renderer.shadowMap.needsUpdate=true;
    this.villageAssembly = this.assets.buildVillage(this.hourglassWorldRoot, lv, { snowLevel: this.physics.world.snowLevel });

    this.scene.background = new THREE.Color(lv.palette.skyTop);
    this.scene.fog.color.setHex(lv.palette.fogColor);
    this.ambientLight.color.setHex(lv.palette.ambientColor);
    this.ambientLight.intensity = lv.palette.ambientIntensity * (lv.index===0 ? .66 : .72);
    this.moonLight.color.setHex(lv.palette.moonColor);
    this.moonLight.intensity = lv.palette.moonIntensity * (lv.index===0 ? .68 : .71);
    this.warmRimLight.color.setHex(lv.palette.warmLightColor);
    this.warmRimLight.color.convertSRGBToLinear();
    this.warmRimLight.intensity=lv.index===0 ? .43 : lv.palette.warmLightIntensity*.17;
  }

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

  resetBoardForEnd(snowLevel = 1.0) {
    this.delivery=0;
    this.dropHold=0;
    this.physics.resetWorld(this.levelIndex, snowLevel);
    this.stoneMeshes.forEach(mesh=>{
      this.stonesGroup.remove(mesh);
      mesh.userData.sinkRing.geometry.dispose();
      mesh.userData.sinkRing.material.dispose();
    });
    this.burstParticles.length=0;this.burstInst.count=0;
    this.stoneMeshes.clear();
    this.brushRibbon.geometry.setDrawRange(0, 0);

    this.trajTargetRing.visible = false;
    this.trajLine.geometry.setDrawRange(0, 0);
    this.syncVisualsAndPlaque();
  }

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

  refreshAimTrajectoryPreview(aim) {
    const sim = this.physics.simulateShot(
      { id: 'preview', team: 'player', aimAngle: aim.angle, speed: aim.speed, spin: aim.spin },
      { recordPath: true, drainSnow: true, maxSimSeconds: 10.0 },
    );

    const pts = sim.path || [];
    const attr = this.trajLine.geometry.attributes.position;
    const count = Math.min(pts.length, 90);
    for (let i = 0; i < count; i++) {
      const pt=pts[Math.round(i*(pts.length-1)/Math.max(1,count-1))];
      attr.setXYZ(i, pt.x, 0.06, pt.z);
    }
    attr.needsUpdate = true;
    this.trajLine.geometry.setDrawRange(0, count);
    this.trajLine.computeLineDistances();

    const colorHex = 0x005eaa;
    this.trajMat.color.setHex(colorHex);
    this.trajTargetRing.material.color.setHex(colorHex);

    if (count > 0) {
      const endPt = sim.sunk ? { x: 0, z: 0 } : pts[pts.length - 1];
      this.trajTargetRing.position.set(endPt.x, 0.045, endPt.z);
      this.trajTargetRing.visible = true;
    } else {
      this.trajTargetRing.visible = false;
    }
  }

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
      consumeSnow: true,
    });
    this.ensureStoneMesh(stone);
    this.delivery=.65;
    this.phase = 'sliding-player';
    this.trajTargetRing.visible = false;
    this.trajLine.geometry.setDrawRange(0, 0);
    this.cameraCtrl.setMode(this.cameraCtrl.playViewPreference==='aim'?'follow':this.cameraCtrl.playViewPreference);
  }

  executeAiTurn() {
    const decision = this.ai.chooseShot({
      team: 'ai',
      skipIndex: this.skipIndex,
      ruleMode: this.rules.ruleMode,
      endState: this.rules.end,
      score: this.rules.match.matchScore,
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
      consumeSnow: true,
    });
    this.ensureStoneMesh(stone);
    this.delivery=.65;
    this.phase = 'sliding-ai';
    this.cameraCtrl.setMode(this.cameraCtrl.playViewPreference==='aim'?'follow':this.cameraCtrl.playViewPreference);
    this.hud.showToast(`Red plays ${decision.tactic.toUpperCase()}`, 'info', 1.8);
  }

  ensureStoneMesh(stone) {
    if (this.stoneMeshes.has(stone.id)) return this.stoneMeshes.get(stone.id);
    const mesh = this.assets.createStoneMesh(stone.team);
    mesh.position.set(stone.x, stone.y || 0, stone.z);
    this.stonesGroup.add(mesh);
    this.stoneMeshes.set(stone.id, mesh);
    return mesh;
  }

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

  processPhysicsEvents(events) {
    if (!events || events.length === 0) return;
    this.rules.handlePhysicsEvents(events);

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
        this.hud.showToast('TOO FAST · The stone skimmed the hole', 'warn', 2.4);
      } else if (ev.type === 'sink') {
        this.audio.playSink();
        this.spawnSnowBurst(0, 0, 24, 2.4);
        const label = ev.team === 'player' ? 'Blue' : 'Red';
        const suffix = 'Button locked for this end';
        this.hud.showToast(`★ ${label} sinks a stone · ${suffix}`, 'gold', 2.8);
      }
    }

  }

  handleTurnCompletelySettled() {
    this.physics.setSweepActive(false);

    const outcome = this.rules.onTurnSettled(this.physics.world);
    if (outcome.action === 'next-turn') {
      if (outcome.lastPairEqualizer) {
        this.hud.showToast('LAST PAIR · Snow is gone. One throw left to even the count.', 'warn', 3.4);
      }
      this.beginCurrentTurn();
    } else if (outcome.action === 'end-settled' || outcome.action === 'match-complete') {
      this.phase = 'settle';
      this.cameraCtrl.setMode('settle');
      // Both ends of the cup final take place in the Ice Palace.
      const nextLvIdx = this.activeTournamentMatch?.stage==='final'
        ? 7 : (this.levelIndex+1)%this.config.LEVELS.length;
      const nextLv = this.config.LEVELS[nextLvIdx];
      this.pendingNextLevelIndex = nextLvIdx;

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
      this.hud.showSettlementModal(outcome.summary, outcome.matchComplete, outcome.matchWinner, nextLv.shortName);
    }
  }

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

  // Lift early and clear of the tabletop before rotating the snow-capped bronze frame.
  poseFlip() {
    const p=this.flipProgress, ease=p*p*(3-2*p);
    const H=this.config.HOURGLASS;
    const lift=H.baseRadius*1.42*THREE.MathUtils.smoothstep(Math.min(p,1-p),0,.14);
    this.hourglassPivot.position.y=H.neckY+lift;
    this.hourglassPivot.rotation.set(Math.sin(ease*Math.PI)*.20,0,ease*Math.PI*2);
    return lift;
  }

  startTournamentMatch(matchInfo) {
    this.activeTournamentMatch = matchInfo;
    this.skipIndex = matchInfo.skipIndex;
    this.hud.syncSettingsDropdowns(this.rules.ruleMode, matchInfo.levelIndex, this.skipIndex);
    this.startFreshMatch({ levelIndex: matchInfo.levelIndex, totalEnds: 2, playIntro: false });
    this.hud.showToast(`Cup · ${matchInfo.stageLabel} vs ${matchInfo.opponent.name}`, 'gold', 3.0);
  }

  applySettingsAndRestart(opts) {
    if (!window.WinterCollection.canStart(opts.levelIndex)) return;
    this.rules.setRuleMode(opts.ruleMode);
    this.skipIndex = opts.skipIndex;
    this.activeTournamentMatch = null;
    this.startFreshMatch({ levelIndex: opts.levelIndex, playIntro: false });
    this.hud.showToast(
      `Now playing · ${this.config.LEVELS[opts.levelIndex].shortName} · Closest stones`,
      'info',
      2.2,
    );
  }

  cycleCameraView() {
    const view = this.cameraCtrl.cyclePlayView();
    const names = { aim: 'Rink', topdown: 'Overhead', overview: 'Hourglass' };
    this.hud.showToast(`View · ${names[view] || view}`, 'info', 1.4);
  }

  toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    this.syncVisualsAndPlaque();
  }

  // Render the frozen end once from above, using the same meshes and ice.
  captureHouseView() {
    const panel=document.getElementById('house-view');
    if(!panel.classList.contains('hidden'))return;
    const canvas=panel.querySelector('canvas');
    const S=this.config.SHEET, half=S.halfWidth, span=half*canvas.height/canvas.width;
    const z=span-S.backBoundaryZ;
    const overhead=new THREE.OrthographicCamera(-half,half,span,-span,.1,15);
    overhead.up.set(0,0,-1);
    overhead.position.set(0,8,z);
    overhead.lookAt(0,0,z);
    const r=this.renderer, viewport=r.getViewport(new THREE.Vector4());
    const ratio=r.getPixelRatio();
    const scale=Math.min(1,this.canvas.width/canvas.width,this.canvas.height/canvas.height);
    const w=Math.floor(canvas.width*scale),h=Math.floor(canvas.height*scale);
    try {
      r.setViewport(0,0,w/ratio,h/ratio);
      r.render(this.scene,overhead);
      canvas.getContext('2d').drawImage(this.canvas,0,this.canvas.height-h,w,h,0,0,canvas.width,canvas.height);
      panel.classList.remove('hidden');
    } finally {
      r.setViewport(viewport);
    }
  }

  // Replay actual throws before freezing the requested frame.
  setupScreenshotMode(shotName) {
    this.screenshotFrozen = true;
    this.hud.el.hudRoot.style.transition='none';
    this.rng = new window.SnowCurling.SeededRng(this.query.seed);
    this.rules.resetMatch({ levelIndex: this.levelIndex, totalEnds: this.config.LEVELS.length, initialHammer: 'player' });
    this.loadLevelVisuals(this.levelIndex);
    this.resetBoardForEnd(1.0);

    let replayOutcome;
    const playRealShot = (team, angle, speed, spin, sweep = false, stopAtSeconds = null, sweepStartStep = 20, sweepEndStep = 360) => {
      if (this.rules.end.status!=='playing' || team!==this.rules.getCurrentTurnTeam() ||
          this.physics.isAnyStoneMoving()) throw new Error('Invalid replay turn');
      const P=this.config.PHYSICS;
      if(Math.abs(angle)>P.maxAimAngleRad || speed<P.minLaunchSpeed ||
        speed>P.maxLaunchSpeed || Math.abs(spin)>1)throw new Error('Unreachable replay input');
      const id = `shot-${team}-${this.physics.world.stones.length + 1}`;
      this.rules.registerThrowLaunched(team);
      const stone = this.physics.launchStone({ id, team, aimAngle: angle, speed, spin, consumeSnow: true });
      this.ensureStoneMesh(stone);
      const dt = this.config.PHYSICS.fixedDt;
      const maxSteps = Math.floor((stopAtSeconds ?? this.config.PHYSICS.maxSimSecondsPerShot) / dt);
      for (let i = 0; i < maxSteps; i++) {
        this.physics.setSweepActive(sweep && i > sweepStartStep && i < sweepEndStep);
        const evs = this.physics.stepFixed(dt, this.physics.world, [], { recordTrail: true, drainSnow: true });
        if (evs.length > 0) this.rules.handlePhysicsEvents(evs);
        if (!stopAtSeconds && !this.physics.isAnyStoneMoving()) break;
      }
      if (stopAtSeconds === null) {
        this.physics.setSweepActive(false);
        if (this.physics.isAnyStoneMoving()) throw new Error('Replay shot did not settle');
        replayOutcome = this.rules.onTurnSettled(this.physics.world);
      }
      return stone;
    };

    const moments={intro2:3.42,flow:5.6,intro3:7.1};
    if(Object.hasOwn(moments,shotName)){
      this.phase='intro';
      this.cameraCtrl.freezeIntroAt(moments[shotName]);
      this.hud.updateIntroVisuals(true,shotName==='intro3'?3:2,this.cameraCtrl.glassFogFlash);
      this.syncVisualsAndPlaque();
      this.updateDynamicMeshes(0);
      return;
    }

    const world=this.physics.world;
    const deliver=(x,z,spin=0)=>{
      const team=this.rules.getCurrentTurnTeam();
      const a=this.ai.plan(team,'draw',x,z,spin,null,3);
      return playRealShot(team,+a.aimAngle.toFixed(3),+a.speed.toFixed(2),spin);
    };
    if(shotName==='neck'||shotName==='sink'){
      // Keep the live follow camera and the actual broom marks.
      window.SnowCurling.replayOpeningEnds(this);
      for(const args of [[-2.67,-.15],[1.53,.1],[-1.55,1.13],[2.74,1.08],
        [1.3,2.72],[-2.73,3.62],[2.25,5.31]])deliver(...args);
      const rock=playRealShot('player',-.09907,9.126,1,false,0);
      const advance=()=>{
        this.physics.setSweepActive(rock.z<18 && rock.z>10 && rock.state==='active');
        const events=this.physics.stepFixed(this.config.PHYSICS.fixedDt,world,[],{recordTrail:true,drainSnow:true});
        this.rules.handlePhysicsEvents(events);
      };
      for(let i=0;i<500 && rock.z>15.2;i++)advance();
      this.phase='sliding-player';
      this.hideControlsForShot=true;
      this.isNeckCover=shotName==='neck';
      this.isSinkCloseup=shotName==='sink';
      if(this.isNeckCover){
        this.cameraCtrl.setMode('coverA');
        this.cameraCtrl.snapToMode('coverA',{activeStone:rock});
      }else{
        for(let i=0;i<1600 && rock.sinkAnimProgress<.07;i++)advance();
        if(rock.state!=='sinking')throw new Error('Replay missed the neck');
        this.cameraCtrl.setMode('settle');
        this.camera.position.set(1.18,2.55,5.26);
        this.camera.lookAt(0,0,.12);
      }
      this.hud.updateIntroVisuals(false,4,0);
      this.syncVisualsAndPlaque();
      this.updateDynamicMeshes(0);
      document.body.classList.add(this.isNeckCover?'neck-view':'sink-view');
      return;
    }
    // A tap back, two wings and a pair of guards. Only delivery inputs are scripted.
    if(shotName!=='cup'){
      for(const args of [[-.75,.8],[-.44,.36],[1.85,-.65,.15],[-2.15,-.45,-.1],
          [.68,.22],[1.53,4.7],[-1.58,5.45]]) deliver(...args);
    }
    if(['flip','settle'].includes(shotName)){
      while(this.rules.end.status==='playing') deliver(0,0);
    }else{
      this.hideControlsForShot=true;
      const cover=['cover','coverA'].includes(shotName);
      const outside=shotName==='coverB';
      const cup=shotName==='cup';
      const mode=cover?'coverA':outside||cup?'coverB':'playAngle';
      let active;
      if(shotName==='delivery'){
        // The clock for stone travel starts after the 650 ms delivery slide.
        active=playRealShot('player',-.054,9.25,.75,false,0);
        this.phase='sliding-player';
        this.delivery=.19;
        this.input.setAimParams({angle:-.054,speed:9.25,spin:.75});
      }else if(cover){
        active=playRealShot('player',-.054,9.25,.75,true,1.16,6,360);
        this.phase='sliding-player';
        this.input.setAimParams({angle:-.054,speed:9.25,spin:.75});
      }else{
        this.phase=cup?'ai-think':'player-aim';
        if(!cup)this.applyShotPreset('draw');
        this.trajLine.geometry.setDrawRange(0,0);
        this.trajTargetRing.visible=false;
      }
      this.cameraCtrl.setMode(mode);
      this.cameraCtrl.snapToMode(mode,{activeStone:active});
      this.hud.updateIntroVisuals(false,4,0);
      this.syncVisualsAndPlaque();
      this.updateDynamicMeshes(0);
      if(cup)this.hud.toggleModal('bracket');
      return;
    }
    if (shotName === 'flip') {

      this.phase = 'flip';
      this.flipProgress = 0.21;
      const lift=this.poseFlip();
      this.hideControlsForShot = true;
      this.cameraCtrl.setMode('flip',true);
      this.camera.position.set(5.0, 6.8+lift, 139);
      this.camera.lookAt(0.0, -6.3+lift, 0.0);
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
        this.hud.showSettlementModal(settled.summary, false, null, this.config.LEVELS[(this.levelIndex+1)%this.config.LEVELS.length].shortName);
      }
      return;
    }

    this.cameraCtrl.skipIntro();
    this.hud.updateIntroVisuals(false, 4, 0);
    this.beginCurrentTurn();
  }

  updateDynamicMeshes(dt) {
    const world = this.physics.world;
    const dummy = new THREE.Object3D();
    let maxSpeed = 0;
    let activeStone = null;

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

    if(this.delivery>0 && activeStone)
      this.stoneMeshes.get(activeStone.id).position.z+=2*(this.delivery/.65)**2;
    const trail=world.brushTrail;
    const strip=this.brushRibbon.geometry;
    const {position:points,uv:uvs,color:tint}=strip.attributes;
    let distance=0;
    for(let i=trail.length-1;i>=0;i--){
      const pt=trail[i],prev=trail[i-1]||pt,next=trail[i+1]||pt;
      distance+=Math.hypot(next.x-pt.x,next.z-pt.z);
      const dx=next.x-prev.x,dz=next.z-prev.z;
      const swept=pt.intensity>.6;
      const shoulder=swept?.44+.56*THREE.MathUtils.smoothstep(distance,0,.42):1;
      const width=(swept?.73:.24)*shoulder*(1+.05*Math.sin(distance*10));
      // Freshly brushed ice reflects the sky until snow settles back over it.
      const reach=swept?4.6:2.35;
      const fade=Math.exp(-distance/reach-pt.age*.7)*Math.min(1,i/3);
      const alpha=fade*(swept?1:.26);
      const k=width/(Math.hypot(dx,dz)||1);
      for(let side=0;side<2;side++){
        const vertex=i*2+side,offset=side? k:-k;
        points.setXYZ(vertex,pt.x+offset*dz,.046,pt.z-offset*dx);
        uvs.setXY(vertex,side,(pt.z+pt.x*.1)*.5);
        tint.setXYZW(vertex,1,1,1,alpha);
      }
    }
    tint.needsUpdate=true;
    strip.setDrawRange(0, Math.max(0, trail.length - 1) * 6);
    points.needsUpdate = true;
    uvs.needsUpdate = true;

    const isSweepingVis = world.sweepActive && activeStone && activeStone.state === 'active';
    const crewTime=this.screenshotFrozen?1.55:performance.now()/1000;
    const crewDt=this.screenshotFrozen && this.delivery>0 ? .65-this.delivery :
      this.screenshotFrozen && isSweepingVis ? 1.81 : dt;
    this.crew.userData.update(this.phase,activeStone,isSweepingVis,crewTime,crewDt,world.stones);
    if (!this.screenshotFrozen && !this.delivery && activeStone?.state==='active' && maxSpeed>1.2 && !this.hud.isAnyModalOpen()){
      this.chips=(this.chips||0)+dt*38;
      if(this.chips>=1){
        this.chips%=1;
        const a=Math.random()*Math.PI*2;
        this.burstParticles.push({x:activeStone.x+.28*Math.cos(a),y:.04,z:activeStone.z+.28*Math.sin(a),
          vx:Math.cos(a)*.84,vy:Math.random()*.72,vz:Math.sin(a)*.84,life:.19});
        if(this.burstParticles.length>96)this.burstParticles.shift();
      }
    }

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

    const nowSec = this.screenshotFrozen ? 1.55 : performance.now() * 0.001;
    this.cabinAssembly?.refs.animate?.(nowSec);
    this.hourglassAssembly?.refs.animate?.(nowSec,this.phase==='flip');
    if (this.cabinAssembly && this.cabinAssembly.refs && this.cabinAssembly.refs.hearthLight) {
      this.cabinAssembly.refs.hearthLight.intensity = 2.45 + Math.sin(nowSec * 9.5) * 0.28 + Math.cos(nowSec * 15.2) * 0.16;
    }
    if (this.villageAssembly && this.villageAssembly.refs) {
      const vRefs = this.villageAssembly.refs;
      if (vRefs.animators) {
        for (let i = 0; i < vRefs.animators.length; i++) vRefs.animators[i](this.screenshotFrozen?1.55:nowSec,world);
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
      introMode: this.phase === 'intro',
      subCaption: this.phase === 'flip' ? 'TURNING THE HOURGLASS · NEXT VENUE' : '3D CURLING IN A SNOW HOURGLASS',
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
      lockedTeam: world.sunkHistory[0]?.team,
      liveScoreBlue: totalBlue,
      liveScoreRed: totalRed,
      stonesLeftBlue: this.rules.end.stonesLeft.player,
      stonesLeftRed: this.rules.end.stonesLeft.ai,
      snowLevel: world.snowLevel,
      chimeSurge: world.chimeSurgeActive,
      lastPairActive: this.rules.end.lastPairActive,
      currentTurn: this.rules.getCurrentTurnTeam(),
      phase: this.phase,
      aiSkipName: skip.title,
      lastAiTactic: this.lastAiTactic,
      sweeping: world.sweepActive,
      sweepEnergyRatio: world.sweepEnergyLeft / this.config.PHYSICS.sweepEnergyMax,
      muted: this.audio.muted,
      hideControls: this.hideControlsForShot,
    });
  }

  // Photograph the room separately. The snowglass, stones and scoreboard
  // are drawn at full resolution, without a blur pass over the playing field.
  renderStudy(amount) {
    const T=THREE,renderer=this.renderer;
    if(!this.study){
      const target=new T.WebGLRenderTarget(8,8);
      target.depthTexture=new T.DepthTexture(8,8);
      const panel=new T.Scene();
      const shader=new T.ShaderMaterial({
        depthTest:false,depthWrite:false,
        uniforms:{room:{value:target.texture},depth:{value:target.depthTexture},
          aspect:{value:1},strength:{value:1},focus:{value:125}},
        vertexShader:`varying vec2 coord;
        void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader:`
          varying vec2 coord;
          uniform sampler2D room,depth;
          uniform float aspect,strength,focus;
          void main(){
            float d=texture2D(depth,coord).x;
            float z=105./(420.-419.75*d);
            float blur=strength*(.0027+.011*smoothstep(.045,.45,abs(z-focus)/focus));
            vec2 p=vec2(0.,1.);
            vec3 col=vec3(0.);
            for(int i=0;i<19;i++){
              p=mat2(-.73737,.67549,-.67549,-.73737)*p;
              vec2 offset=p*vec2(1./aspect,1.)*blur*sqrt(float(i)/18.);
              col+=texture2D(room,coord+offset).rgb;
            }
            vec3 c=col/19.;
            c=pow(c,vec3(.535,.574,.586));
            c+=vec3(.067,.042,.022)*(.76+.27*sin(16.*coord.x));
            c*=1.-.65*dot(coord-.5,coord-.5);
            gl_FragColor=vec4(c,1.);
          }`
      });
      const plane=new T.Mesh(new T.PlaneGeometry(2,2),shader);
      plane.frustumCulled=false;panel.add(plane);
      this.study={target,panel,shader};
    }
    const {target,panel,shader}=this.study;
    const h=Math.min(720,Math.ceil(renderer.domElement.height*.92));
    target.setSize(Math.round(this.camera.aspect*h),h);
    shader.uniforms.strength.value=amount;
    shader.uniforms.aspect.value=this.camera.aspect;
    shader.uniforms.focus.value=this.camera.position.z;
    const room=this.cabinAssembly.group,background=this.scene.background;
    const shadow=renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate=false;
    this.hourglassPivot.visible=false;
    renderer.setRenderTarget(target);
    renderer.render(this.scene,this.camera);
    renderer.setRenderTarget(null);
    renderer.render(panel,this.camera);
    this.hourglassPivot.visible=true;
    renderer.shadowMap.needsUpdate=shadow;
    // Keep room lights in the main scene while hiding their geometry.
    if(!this.roomMeshes){
      this.roomMeshes=[];
      room.traverse(o=>{if(o.isMesh||o.isSprite||o.isPoints)this.roomMeshes.push(o);});
    }
    for(const o of this.roomMeshes)o.visible=false;
    renderer.autoClear=false;this.scene.background=null;
    renderer.render(this.scene,this.camera);
    renderer.autoClear=true;this.scene.background=background;
    for(const o of this.roomMeshes)o.visible=true;
  }

  animate(now) {
    requestAnimationFrame(this.animate);
    const elapsed=Math.max(.001,(now-this.lastTimestamp)*.001);
    const dt=Math.min(.05,elapsed);
    this.lastTimestamp = now;

    if (!this.screenshotFrozen) {
      this.hud.tickToast(dt);
      const modalPaused = this.hud.isAnyModalOpen();

      if (!modalPaused) {
        if (this.phase === 'player-aim') {
          this.input.update(dt, this.phase);
        } else if (this.phase === 'ai-think') {
          this.aiThinkTimer -= dt;
          if (this.aiThinkTimer <= 0) {
            this.executeAiTurn();
          }
        } else if (this.phase === 'sliding-player' || this.phase === 'sliding-ai') {
          this.delivery=Math.max(0,this.delivery-dt);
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
          const events = this.delivery>0 ? [] : this.physics.stepFrame(this.cameraCtrl.mode==='drop'?dt*.62:dt, {
            recordTrail: true,
            drainSnow: true,
          });
          this.processPhysicsEvents(events);

          if (this.physics.world.chimeSurgeActive && !this.lastChimeFlag) {
            this.audio.playClockChime();
            this.hud.showToast('CHIME · Snow drains faster while the ring glows', 'warn', 2.0);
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

          // Swap scenery once, while the hourglass is upside down.
          if (this.flipProgress >= 0.5 && !this.flipSwappedLevel) {
            this.flipSwappedLevel = true;
            this.rules.advanceToNextEnd(this.pendingNextLevelIndex);
            this.loadLevelVisuals(this.pendingNextLevelIndex);
            this.resetBoardForEnd(1.0);
          }

          if (this.flipProgress >= 1) {
            this.hourglassPivot.rotation.set(0, 0, 0);
            this.renderer.shadowMap.needsUpdate=true;
            this.beginCurrentTurn();
          }
        }
      }

      const dyn = this.updateDynamicMeshes(modalPaused?0:dt);
      const camInfo = this.cameraCtrl.update(dt, {
        aimAngle: this.input.aim.angle,
        activeStone: dyn.activeStone, delivery:this.delivery,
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

    // Reuse the miniature's shadow in its local frame during the turn.
    if(this.phase==='flip' && this.lockedShadow && !this.renderer.shadowMap.needsUpdate){
      this.hourglassWorldRoot.updateWorldMatrix(true,false);
      this.moonLight.shadow.matrix.copy(this.lockedShadow).multiply(this.shadowInverse.copy(this.hourglassWorldRoot.matrixWorld).invert());
    }
    const eye=this.camera.position;
    const isCoverB=this.cameraCtrl.mode==='coverB';
    const longView=['aim','follow','topdown','settle','coverA','playAngle'].includes(this.cameraCtrl.mode);
    this.villageAssembly.group.userData.lane.visible=longView;
    this.crew.visible=longView;
    this.readyStones ??= {};
    for(const team of ['player','ai']){
      const ready=longView && this.phase===(team==='player'?'player-aim':'ai-think');
      if(ready && !this.readyStones[team]){
        const mesh=this.assets.createStoneMesh(team);
        mesh.userData.sinkRing.visible=false;
        mesh.position.set(0,0,this.config.SHEET.deliveryZ+2);
        this.hourglassWorldRoot.add(mesh);
        this.readyStones[team]=mesh;
      }
      if(this.readyStones[team])this.readyStones[team].visible=ready;
    }
    const inside=longView || this.phase!=='flip' && !isCoverB && eye.y<=this.config.HOURGLASS.upperDomeTopY+.01 &&
      Math.hypot(eye.x,eye.z)<this.config.HOURGLASS.villageRadius;
    const horizon=this.villageAssembly.refs.horizon;
    if(horizon)horizon.visible=inside;
    this.hourglassAssembly.refs.view(inside,this.phase==='flip');
    if(this.hourglassAssembly.refs.glassMat?.uniforms?.uFrostAmount){
      this.hourglassAssembly.refs.glassMat.uniforms.uFrostAmount.value=isCoverB?.11:.14;
    }
    const macro=longView ? 0 : isCoverB ? 0.72 : THREE.MathUtils.smoothstep(eye.z,30,121);
    this.villageAssembly.refs.frameGrove?.(isCoverB || (this.phase==='intro' ? eye.z>17.5 : macro>.1));
    if(isCoverB){
      this.camera.zoom=1.18 * Math.min(1, this.camera.aspect / 1.56);
      this.hourglassWorldRoot.scale.set(1.06, 1, 1.06);
    }else{
      this.camera.zoom=1+macro*(this.phase==='flip'?.392:this.phase==='intro'?.564:.479);
      this.camera.zoom*=1-macro*Math.max(0,1-this.camera.aspect/1.16);
      this.hourglassWorldRoot.scale.set(1+.092*macro,1,1+.092*macro);
    }
    // Leave room below the whole plinth for the launch and sweep controls.
    const controls=this.cameraCtrl.mode==='overview' && !this.hideControlsForShot &&
      (this.phase==='player-aim'||this.phase==='sliding-player');
    this.barFraming=THREE.MathUtils.damp(this.barFraming||0,controls?1:0,10,dt);
    const lift=this.barFraming*macro;
    this.camera.zoom*=1-.24*lift;
    this.camera.updateProjectionMatrix();
    if(lift>0){
      this.camera.projectionMatrix.elements[9]-=.161*lift;
      this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    }
    this.scene.fog.density=isCoverB ? .0014 : .0082-.00665*macro;
    this.hourglassAssembly.refs.neckStreamMat.size=this.isSinkCloseup?.125:this.isNeckCover?.23:isCoverB ? .94 : .52+.06*THREE.MathUtils.smoothstep(eye.z,18,36)+.32*macro;
    const rinkView=inside && ['follow','aim','coverA'].includes(this.cameraCtrl.mode) &&
      ['sliding-player','sliding-ai','player-aim','ai-think'].includes(this.phase);
    const sliding=this.phase.startsWith('sliding-');
    document.getElementById('hud-root').classList.toggle('in-flight',sliding);
    const aiming=this.phase==='player-aim' && !this.screenshotFrozen;
    this.hud.el.hudRoot.classList.toggle('aim-deck',aiming && rinkView);
    this.hourglassAssembly.refs.showCutaway(rinkView,sliding,this.physics.world.stones,aiming);
    if((rinkView || isCoverB) && !this.hud.isAnyModalOpen()){
      const w=window.innerWidth,h=window.innerHeight;
      this.camera.updateMatrixWorld();
      const target=this.hourglassWorldRoot.localToWorld(new THREE.Vector3(0,.019,0)).project(this.camera);
      const x=(target.x+1)*w/2,y=(1-target.y)*h/2;
      const inset=Math.max(28,w*.042);
      this.hud.setCoverCallouts({
        cleanHud:this.screenshotFrozen,
        sink:{targetX:x,targetY:y,tagX:inset,tagY:h*(this.isNeckCover?.321:isCoverB?.265:.304),
          flank:this.cameraCtrl.mode==='coverA',alignRight:false},
        snow:{targetX:w*.51,targetY:h*(this.isNeckCover?.823:isCoverB?.57:aiming?.758:.894),
          tagX:w-inset,tagY:h*(aiming?.718:.83),alignRight:true},
      });
    }else {
      this.hud.setCoverCallouts(null);
      if(this.screenshotFrozen)this.hud.el.hudRoot.classList.add('cover-clean');
    }
    const baking=this.renderer.shadowMap.needsUpdate;
    if(this.cameraCtrl.mode==='coverA')this.captureHouseView();
    if(eye.z>22){
      this.renderer.info.autoReset=false;
      this.renderer.info.reset();
      this.renderStudy(isCoverB ? 0.45 : THREE.MathUtils.smoothstep(eye.z,22,50));
      this.renderer.info.autoReset=true;
    }else this.renderer.render(this.scene,this.camera);

    if(baking){
      this.lockedShadow=this.moonLight.shadow.matrix.clone().multiply(this.hourglassWorldRoot.matrixWorld);
      this.shadowInverse=new THREE.Matrix4();
    }
    this.perf.frameCount += 1;
    this.perf.accumTime += elapsed;
    this.perf.calls = this.renderer.info.render.calls;
    this.perf.triangles = this.renderer.info.render.triangles;
    if (this.perf.accumTime >= 0.5) {
      this.perf.fps = Math.round(this.perf.frameCount / this.perf.accumTime);
      // Keep the HUD at native resolution. Only scale the 3D buffer after sustained load.
      if(!this.screenshotFrozen && this.phase!=='flip'){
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
