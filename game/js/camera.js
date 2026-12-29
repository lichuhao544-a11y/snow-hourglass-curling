/**
 * game/js/camera.js — 多机位相机系统与 4 阶段入场动画路径控制器
 *
 * 系统清单：
 * - 入场动画（9.5 秒，可点击/按键随时跳过）：
 *   第 1 幕 木屋壁炉全景 → 第 2 幕 缓慢推近雪沙漏 → 第 3 幕 穿过玻璃雾晕与尺度翻转 → 第 4 幕 落位球内投壶机位
 * - 球内投壶低机位（俯视洞口与冰道，窥见下球细颈与球外巨人光晕）
 * - 滑行贴壶跟随机位（平滑跟拍冰壶弯线、刷冰与近洞悬念）
 * - 俯视战术机位（纯俯视看清全盘 House、Guard 与走线）
 * - 外部展示机位（专用于封面截图与沙漏翻转动画：整只沙漏 + 清晰俯视五要素兼得）
 * - 冰壶撞边线玻璃轻震反馈
 */

function lerpVec3(out, a, b, t) {
  out.set(
    a.x + (b.x - a.x) * t,
    a.y + (b.y - a.y) * t,
    a.z + (b.z - a.z) * t,
  );
  return out;
}

function smoothstep01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

class HourglassCameraController {
  constructor(camera, config) {
    this.camera = camera;
    this.config = config;
    this.mode = 'intro'; // 'intro' | 'aim' | 'follow' | 'topdown' | 'overview' | 'flip' | 'settle'
    this.playViewPreference = 'aim'; // 玩家可按 V 键在 'aim'(球内) / 'topdown'(纯俯视) / 'overview'(外部沙漏) 间切换

    this.introTime = 0;
    this.introDuration = 9.5;
    this.introDone = false;
    this.glassFogFlash = 0;
    this.glassPassedTriggered = false;

    this.shakeIntensity = 0;
    this.shakeTime = 0;

    this.currentPos = new THREE.Vector3(24, 18, 62);
    this.currentLook = new THREE.Vector3(0, -6, 0);
    this.targetPos = new THREE.Vector3();
    this.targetLook = new THREE.Vector3();
  }

  /** 重置并启动 4 阶段入场动画 */
  startIntro() {
    this.mode = 'intro';
    this.introTime = 0;
    this.introDone = false;
    this.glassFogFlash = 0;
    this.glassPassedTriggered = false;
    this.evaluateIntroPose(0);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  /** 跳过入场动画，瞬间落位到第 4 幕球内投壶机位 */
  skipIntro() {
    this.introTime = this.introDuration;
    this.introDone = true;
    this.glassFogFlash = 0;
    this.glassPassedTriggered = true;
    this.mode = this.playViewPreference;
    this.snapToMode(this.mode);
  }

  /** 定格到入场动画指定时间点（专供截图模式定格第 2 幕木屋沙漏同框或第 3 幕穿玻璃瞬间） */
  freezeIntroAt(seconds) {
    this.mode = 'intro';
    this.introTime = Math.max(0, Math.min(this.introDuration, seconds));
    this.introDone = false;
    this.evaluateIntroPose(this.introTime);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  /** 切换球内视角偏好（球内投壶 / 战术俯视 / 外部展示） */
  cyclePlayView() {
    const order = ['aim', 'topdown', 'overview'];
    const idx = order.indexOf(this.playViewPreference);
    this.playViewPreference = order[(idx + 1) % order.length];
    if (this.mode === 'aim' || this.mode === 'topdown' || this.mode === 'overview' || this.mode === 'follow') {
      this.mode = this.playViewPreference;
    }
    return this.playViewPreference;
  }

  setMode(mode, instant = false) {
    this.mode = mode;
    if (instant) this.snapToMode(mode);
  }

  /** 冰壶撞边线触发玻璃轻震 */
  triggerGlassShake(intensity = 0.5) {
    this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.65, intensity * 0.42));
  }

  /** 计算各标准机位坐标与观察点 */
  getPresetPose(mode, context = {}) {
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();

    if (mode === 'aim') {
      // 球内发球区高俯角机位：清晰俯视整条冰道、House、洞口、刷冰亮线与对面木屋
      const aimAngle = context.aimAngle || 0;
      pos.set(aimAngle * 3.8, 7.6, 13.8);
      look.set(aimAngle * 1.4, -0.35, -1.2);
    } else if (mode === 'topdown') {
      // 战术俯视视角（依然在玻璃球内顶弧之下）
      pos.set(0.0, 14.2, 6.4);
      look.set(0.0, -0.5, -0.4);
    } else if (mode === 'overview') {
      // 外部高角度展示机位（封面核心机位）：
      // 完整纳入双球玻璃沙漏、木框立柱、上球俯视冰道五要素、细颈雪流、下球积雪与已入洞壶、底座黄铜铭牌
      pos.set(0.0, 20.4, 68.4);
      look.set(0.0, -5.7, 0.0);
    } else if(mode==='drop'){
      const H=this.config.HOURGLASS;
      const p=smoothstep01(((context.dropProgress||0)-.42)/.58);
      pos.set(0,H.neckY+.58,H.baseRadius*(1.32+.22*p));
      look.set(0,H.neckY-1.22-5.2*p,0);
    } else if (mode === 'flip') {
      // 翻转沙漏中景展示机位：完整框住整只倾斜沙漏、雪流倒灌与巨人手影
      pos.set(5, 6.5, 88);
      look.set(0.0, -2.6, 0.0);
    } else if (mode === 'settle') {
      // 结算俯视环区近景：清晰展示入洞口、内圈 2 分、外圈 1 分与双方壶距
      pos.set(3.2, 11.4, 8.8);
      look.set(0.0, -0.3, -0.3);
    } else if (mode === 'follow' && context.activeStone) {
      const s = context.activeStone;
      const side = s.team === 'player' ? 1 : -1;
      const distHole = Math.hypot(s.x, s.z);
      const lift = distHole < 3.6 ? 7.2 : 5.4;
      const backZ = side > 0 ? Math.min(14.8, s.z + 7.2) : Math.max(-13.8, s.z - 6.8);
      // 玩家视点保持在正前方略偏侧跟随，避免镜头倒转迷失方向
      pos.set(s.x * 0.55 + (side < 0 ? 3.4 : 0), lift, side > 0 ? backZ : Math.min(13.2, s.z + 9.2));
      look.set(s.x * 0.45, -0.25, s.z * 0.45);
    } else {
      pos.set(0, 7.6, 13.8);
      look.set(0, -0.35, -1.2);
    }

    return { pos, look };
  }

  snapToMode(mode, context = {}) {
    const pose = this.getPresetPose(mode, context);
    this.currentPos.copy(pose.pos);
    this.currentLook.copy(pose.look);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  /** 计算 4 阶段入场动画当前相机位姿、玻璃白晕强度与当前幕次编号 */
  evaluateIntroPose(t) {
    const p0 = new THREE.Vector3(-17, 7, 79);
    const l0 = new THREE.Vector3(-8, -8, -10);

    const p1 = new THREE.Vector3(11.5, 16.0, 39.0);
    const l1 = new THREE.Vector3(0, -5.5, 0);

    const p2 = new THREE.Vector3(2.4, 9.2, 19.8); // 即将穿过玻璃弧面
    const l2 = new THREE.Vector3(0, 0.2, -1.0);

    const p3 = new THREE.Vector3(0, 7.6, 13.8);   // 球内投壶机位
    const l3 = new THREE.Vector3(0, -0.35, -1.2);

    let stage = 1;
    let insideGlass = false;

    if (t < 2.6) {
      // 第 1 幕：木屋壁炉全景，先当正常静物景观慢慢看
      stage = 1;
      const k = smoothstep01(t / 2.6);
      lerpVec3(this.currentPos, p0, new THREE.Vector3(-4, 14, 66), k);
      lerpVec3(this.currentLook, l0, l1, k);
      this.glassFogFlash = 0;
    } else if (t < 5.6) {
      // 第 2 幕：缓慢推进雪沙漏，壁炉暖光映在玻璃上，内部雪村冰场逐渐清晰
      stage = 2;
      const k = smoothstep01((t - 2.6) / 3.0);
      lerpVec3(this.currentPos, new THREE.Vector3(-4, 14, 66), p1, Math.min(k / .55,1));
      if (k > 0.55) {
        const k2 = smoothstep01((k - 0.55) / 0.45);
        lerpVec3(this.currentPos, p1, p2, k2);
      }
      lerpVec3(this.currentLook, l1, l2, k);
      this.glassFogFlash = 0;
    } else if (t < 7.5) {
      // 第 3 幕：穿过玻璃弧面，短暂白雾晕闪烁，尺度瞬间翻转
      stage = 3;
      const k = smoothstep01((t - 5.6) / 1.9);
      lerpVec3(this.currentPos, p2, new THREE.Vector3(0.4, 8.2, 15.8), k);
      lerpVec3(this.currentLook, l2, l3, k);
      // 在 k ≈ 0.45 穿玻璃面瞬间白雾晕达到峰值
      const distMid = Math.abs(k - 0.45);
      this.glassFogFlash = Math.max(0, 1 - distMid / 0.38) * 0.72;
      insideGlass = k >= 0.45;
    } else {
      // 第 4 幕：稳稳落到冰场投壶机位
      stage = 4;
      insideGlass = true;
      const k = smoothstep01((t - 7.5) / 2.0);
      lerpVec3(this.currentPos, new THREE.Vector3(0.4, 8.2, 15.8), p3, k);
      this.currentLook.copy(l3);
      this.glassFogFlash = 0;
    }

    return { stage, insideGlass, glassFogFlash: this.glassFogFlash };
  }

  /** 每帧更新相机位姿，返回入场阶段与是否穿玻璃事件 */
  update(dt, context = {}) {
    let introStage = 4;
    let insideGlass = true;
    let justPassedGlass = false;
    let introFinishedNow = false;

    if (this.mode === 'intro') {
      this.introTime = Math.min(this.introDuration, this.introTime + dt);
      const info = this.evaluateIntroPose(this.introTime);
      introStage = info.stage;
      insideGlass = info.insideGlass;
      if (insideGlass && !this.glassPassedTriggered) {
        this.glassPassedTriggered = true;
        justPassedGlass = true;
      }
      if (this.introTime >= this.introDuration && !this.introDone) {
        this.introDone = true;
        introFinishedNow = true;
        this.mode = this.playViewPreference;
      }
    } else {
      insideGlass = this.mode === 'aim' || this.mode === 'follow' || this.mode === 'topdown' || this.mode === 'settle';
      this.glassFogFlash = Math.max(0, this.glassFogFlash - dt * 2.5);
      const pose = this.getPresetPose(this.mode, context);
      const damp = 1 - Math.exp(-dt * (this.mode === 'follow' ? 4.8 : 5.5));
      this.currentPos.lerp(pose.pos, damp);
      this.currentLook.lerp(pose.look, damp);
    }

    // 施加玻璃轻震微抖动
    this.camera.position.copy(this.currentPos);
    if (this.shakeIntensity > 0.002) {
      this.shakeTime += dt * 48;
      this.camera.position.x += Math.sin(this.shakeTime * 1.3) * this.shakeIntensity;
      this.camera.position.y += Math.cos(this.shakeTime * 1.9) * this.shakeIntensity * 0.65;
      this.shakeIntensity *= Math.exp(-dt * 7.5);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.lookAt(this.currentLook);

    return {
      introStage,
      insideGlass,
      glassFogFlash: this.glassFogFlash,
      justPassedGlass,
      introFinishedNow,
    };
  }
}

if (typeof window !== 'undefined') {
  window.SnowCurling = window.SnowCurling || {};
  window.SnowCurling.HourglassCameraController = HourglassCameraController;
}
