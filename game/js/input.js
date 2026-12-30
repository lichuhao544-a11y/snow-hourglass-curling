// Keyboard and pointer bindings. Space launches while aiming and sweeps during travel.
class CurlingInputController {
  constructor(canvas, config, callbacks) {
    this.canvas = canvas;
    this.config = config;
    this.callbacks = callbacks || {};

    this.aim = {
      angle: 0.0,
      speed: 6.45,
      spin: 0.35,
      presetId: 'draw',
    };

    this.keys = new Set();
    this.pointerDragging = false;
    this.pointerStart = { x: 0, y: 0 };
    this.pointerSweepHeld = false;
    this.uiSweepHeld = false;
    this.enabled = true;

    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  setAimParams(params) {
    const P = this.config.PHYSICS;
    if (typeof params.angle === 'number' || typeof params.aimAngle === 'number') {
      const a = typeof params.angle === 'number' ? params.angle : params.aimAngle;
      this.aim.angle = Math.max(-P.maxAimAngleRad, Math.min(P.maxAimAngleRad, a));
    }
    if (typeof params.speed === 'number') {
      this.aim.speed = Math.max(P.minLaunchSpeed, Math.min(P.maxLaunchSpeed, params.speed));
    }
    if (typeof params.spin === 'number') {
      this.aim.spin = Math.max(-1, Math.min(1, params.spin));
    }
    if (params.presetId) {
      this.aim.presetId = params.presetId;
    }
    if (this.callbacks.onAimChanged) this.callbacks.onAimChanged(this.aim);
  }

  isSweepingRequested() {
    return this.keys.has('Space') || this.pointerSweepHeld || this.uiSweepHeld;
  }

  setUiSweepHeld(held) {
    this.uiSweepHeld = Boolean(held);
  }

  update(dt, phase) {
    if (!this.enabled || phase !== 'player-aim') return;
    const P = this.config.PHYSICS;
    let changed = false;

    const angleRate = 0.42;
    const speedRate = 2.6;
    const spinRate = 1.4;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) {
      this.aim.angle = Math.max(-P.maxAimAngleRad, this.aim.angle - angleRate * dt);
      changed = true;
    }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) {
      this.aim.angle = Math.min(P.maxAimAngleRad, this.aim.angle + angleRate * dt);
      changed = true;
    }
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) {
      this.aim.speed = Math.min(P.maxLaunchSpeed, this.aim.speed + speedRate * dt);
      changed = true;
    }
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) {
      this.aim.speed = Math.max(P.minLaunchSpeed, this.aim.speed - speedRate * dt);
      changed = true;
    }
    if (this.keys.has('KeyQ')) {
      this.aim.spin = Math.max(-1, this.aim.spin - spinRate * dt);
      changed = true;
    }
    if (this.keys.has('KeyE')) {
      this.aim.spin = Math.min(1, this.aim.spin + spinRate * dt);
      changed = true;
    }

    if (changed && this.callbacks.onAimChanged) {
      this.callbacks.onAimChanged(this.aim);
    }
  }

  onKeyDown(ev) {
    if(this.callbacks.isPaused()){
      this.keys.clear();this.pointerDragging=false;
      if(ev.code==='Escape')this.callbacks.closePanel();
      return;
    }
    if(ev.repeat && ['Enter','Space','Escape','KeyT','KeyP'].includes(ev.code))return;
    if(ev.code==='Enter' || ev.code==='Space')ev.preventDefault();
    if (ev.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(ev.target.tagName)) return;
    if (this.callbacks.onUserGesture) this.callbacks.onUserGesture();

    const phase = this.callbacks.getPhase ? this.callbacks.getPhase() : 'player-aim';
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.code)) {
      ev.preventDefault();
    }

    if (phase === 'intro' && (ev.code === 'Space' || ev.code === 'Enter' || ev.code === 'Escape')) {
      if (this.callbacks.onSkipIntro) this.callbacks.onSkipIntro();
      return;
    }

    if (!this.keys.has(ev.code)) {

      if (phase === 'player-aim' && ev.code.startsWith('Digit')) {
        const idx = Number(ev.code.replace('Digit', '')) - 1;
        const preset = this.config.SHOT_PRESETS[idx];
        if (preset && this.callbacks.onSelectPreset) {
          this.callbacks.onSelectPreset(preset.id);
        }
      } else if (phase === 'player-aim' && (ev.code === 'Space' || ev.code === 'Enter')) {
        if (this.callbacks.onLaunch) this.callbacks.onLaunch({ ...this.aim });
      } else if (ev.code === 'KeyV') {
        if (this.callbacks.onCycleCamera) this.callbacks.onCycleCamera();
      } else if (ev.code === 'KeyT') {
        if (this.callbacks.onToggleTournament) this.callbacks.onToggleTournament();
      } else if (ev.code === 'KeyM') {
        if (this.callbacks.onToggleMute) this.callbacks.onToggleMute();
      } else if (ev.code === 'Escape' || ev.code === 'KeyP') {
        if (this.callbacks.onToggleSettings) this.callbacks.onToggleSettings();
      }
    }

    this.keys.add(ev.code);
  }

  onKeyUp(ev) {
    this.keys.delete(ev.code);
  }

  onPointerDown(ev) {
    if (ev.button !== 0) return;
    if (this.callbacks.onUserGesture) this.callbacks.onUserGesture();

    const phase = this.callbacks.getPhase ? this.callbacks.getPhase() : 'player-aim';
    if (phase === 'intro') {
      if (this.callbacks.onSkipIntro) this.callbacks.onSkipIntro();
      return;
    }
    if (phase === 'sliding-player') {
      this.pointerSweepHeld = true;
      return;
    }
    if (phase === 'player-aim') {
      this.pointerDragging = true;
      this.pointerStart = { x: ev.clientX, y: ev.clientY, angle: this.aim.angle, speed: this.aim.speed };
    }
  }

  onPointerMove(ev) {
    if (!this.pointerDragging) return;
    const phase = this.callbacks.getPhase ? this.callbacks.getPhase() : 'player-aim';
    if (phase !== 'player-aim') {
      this.pointerDragging = false;
      return;
    }
    const dx = ev.clientX - this.pointerStart.x;
    const dy = ev.clientY - this.pointerStart.y;
    const P = this.config.PHYSICS;

    const nextAngle = Math.max(-P.maxAimAngleRad, Math.min(P.maxAimAngleRad, this.pointerStart.angle + dx * 0.0022));
    const nextSpeed = Math.max(P.minLaunchSpeed, Math.min(P.maxLaunchSpeed, this.pointerStart.speed + dy * 0.018));
    this.aim.angle = nextAngle;
    this.aim.speed = nextSpeed;
    if (this.callbacks.onAimChanged) this.callbacks.onAimChanged(this.aim);
  }

  onPointerUp(ev) {
    if (this.pointerSweepHeld) {
      this.pointerSweepHeld = false;
    }
    if (this.pointerDragging) {
      const dist = Math.hypot(ev.clientX - this.pointerStart.x, ev.clientY - this.pointerStart.y);
      this.pointerDragging = false;

      const dy = ev.clientY - this.pointerStart.y;
      if (dist > 36 && dy > 28 && this.callbacks.onLaunch) {
        this.callbacks.onLaunch({ ...this.aim });
      }
    }
  }
}

if (typeof window !== 'undefined') {
  window.SnowCurling = window.SnowCurling || {};
  window.SnowCurling.CurlingInputController = CurlingInputController;
}
