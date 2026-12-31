// Camera paths use world coordinates. V cycles through the three player views.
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
    this.playViewPreference = 'aim';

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

  skipIntro() {
    this.introTime = this.introDuration;
    this.introDone = true;
    this.glassFogFlash = 0;
    this.glassPassedTriggered = true;
    this.mode = this.playViewPreference;
    this.snapToMode(this.mode);
  }

  freezeIntroAt(seconds) {
    this.mode = 'intro';
    this.introTime = Math.max(0, Math.min(this.introDuration, seconds));
    this.introDone = false;
    this.evaluateIntroPose(this.introTime);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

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

  triggerGlassShake(intensity = 0.5) {
    this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.65, intensity * 0.42));
  }

  getPresetPose(mode, context = {}) {
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();

    if (mode === 'aim') {

      const aimAngle = context.aimAngle || 0;
      pos.set(aimAngle * 3.8, 7.6, 13.8);
      look.set(aimAngle * 1.4, -0.35, -1.2);
      if(this.tour){
        pos.set(aimAngle*3.1,6.96,15.38);
        look.set(aimAngle*1.35,.14,-1.28);
      }
    } else if (mode === 'topdown') {

      pos.set(0.0, 14.2, 6.4);
      look.set(0.0, -0.5, -0.4);
    } else if (mode === 'overview') {
      // Balanced macro studio framing: complete snow-capped hourglass, both plaques with table margin, lantern, books, and crisp upper rink.
      pos.set(0.0, 17.6, 129);
      look.set(0.0, -9.18, 0.0);
    } else if (mode === 'coverA') {
      // Elevated, closer in-bulb hero rink framing: maximizes house, stones and curved sweep above the compact raised waist.
      pos.set(0.24, 8.75, 10.75);
      look.set(0.0, -0.82, 0.35);
    } else if (mode === 'coverB') {
      // Exterior elevated 3/4 macro framing: full bronze hourglass & bottom score plaque in frame, clear upper house & lower mound.
      pos.set(14.5, 32.5, 90.0);
      look.set(0.0, -10.8, 0.0);
    } else if (mode === 'playAngle') {
      // Distinct angled rink perspective for alternate-world play screenshot (avoids duplicating the cover's centered overhead framing).
      pos.set(5.4, 5.2, 10.4);
      look.set(-0.3, 0.4, -1.2);
    } else if(mode==='drop'){
      const H=this.config.HOURGLASS;
      const p=smoothstep01(((context.dropProgress||0)-.42)/.58);
      pos.set(0,H.neckY+4.8-5*p,H.baseRadius*(1.68+.33*p));
      look.set(0,H.neckY-.64-8.56*p,0);
    } else if (mode === 'flip') {

      pos.set(5, 6.8, 139);
      look.set(0.0, -6.3, 0.0);
    } else if (mode === 'settle') {

      pos.set(3.2, 11.4, 8.8);
      look.set(0.0, -0.3, -0.3);
    } else if (mode === 'follow' && context.activeStone) {
      const s = context.activeStone;
      const side = s.team === 'player' ? 1 : -1;
      const distHole = Math.hypot(s.x, s.z);
      const lift = distHole < 3.6 ? 7.2 : 5.4;
      const backZ = side > 0 ? Math.min(14.8, s.z + 7.2) : Math.max(-13.8, s.z - 6.8);

      pos.set(s.x * 0.55 + (side < 0 ? 3.4 : 0), lift, side > 0 ? backZ : Math.min(13.2, s.z + 9.2));
      look.set(s.x * 0.45, -0.25, s.z * 0.45);
      // Hold a steady view of the rings while blue crosses the near guard line.
      if (side > 0) {
        const wide = THREE.MathUtils.smoothstep(s.z, .9, 3.65);
        pos.lerp(new THREE.Vector3(0, 7.6, 13.8),wide);
        look.lerp(new THREE.Vector3(0, -.35, -1.2),wide);
      }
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

  evaluateIntroPose(t) {
    const p0 = new THREE.Vector3(-12, 12, 144);
    const l0 = new THREE.Vector3(-3, -8, 0);

    const p1 = new THREE.Vector3(0, 13.7, 123);
    const l1 = new THREE.Vector3(0, -10.6, 0);

    const p2 = new THREE.Vector3(0, 4.91, 41.6);
    const l2 = new THREE.Vector3(0, -5.78, 0);

    const p3 = new THREE.Vector3(0, 7.6, 13.8);
    const l3 = new THREE.Vector3(0, -0.35, -1.2);
    if(this.tour){
      p3.set(0,6.96,15.38);
      l3.set(0,.14,-1.28);
    }

    let stage = 1;
    let insideGlass = false;

    if (t < 2.6) {

      stage = 1;
      const k = smoothstep01(t / 2.6);
      lerpVec3(this.currentPos, p0, new THREE.Vector3(0, 13.7, 123), k);
      lerpVec3(this.currentLook, l0, l1, k);
      this.glassFogFlash = 0;
    } else if (t < 5.6) {

      stage = 2;
      // Pause at the full cabinet, then follow the visible path from
      // the circular hole down to the narrow waist before entering play.
      const k = smoothstep01(Math.max(0,(t-3.54)/2.06));
      lerpVec3(this.currentPos,p1,p2,k);
      lerpVec3(this.currentLook,l1,l2,k);
      this.glassFogFlash = 0;
    } else if (t < 7.5) {

      stage = 3;
      const k = smoothstep01((t - 5.6) / 1.9);
      lerpVec3(this.currentPos, p2, new THREE.Vector3(0.4, 8.2, 15.8), k);
      lerpVec3(this.currentLook, l2, l3, k);

      const distMid = Math.abs(k - .933);
      this.glassFogFlash = Math.max(0, 1 - distMid / .155) * 0.72;
      insideGlass = k >= .933;
    } else {

      stage = 4;
      insideGlass = true;
      const k = smoothstep01((t - 7.5) / 2.0);
      lerpVec3(this.currentPos, new THREE.Vector3(0.4, 8.2, 15.8), p3, k);
      this.currentLook.copy(l3);
      this.glassFogFlash = 0;
    }

    return { stage, insideGlass, glassFogFlash: this.glassFogFlash };
  }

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
      insideGlass = this.mode === 'aim' || this.mode === 'follow' || this.mode === 'topdown' || this.mode === 'settle' || this.mode === 'coverA' || this.mode === 'playAngle';
      this.glassFogFlash = Math.max(0, this.glassFogFlash - dt * 2.5);
      const pose = this.getPresetPose(this.mode, context);
      const damp = 1 - Math.exp(-dt * (this.mode === 'follow' ? 4.8 : 5.5));
      this.currentPos.lerp(pose.pos, damp);
      this.currentLook.lerp(pose.look, damp);
    }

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
