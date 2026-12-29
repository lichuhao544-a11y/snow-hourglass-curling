/**
 * game/js/input.js — 键鼠双模投壶操控、拉弦瞄准、刷冰弯线与 6 种 Shot 预设交互
 *
 * 系统清单：
 * - 键盘微调：A/D 或 ←/→ 调整瞄准角，W/S 或 ↑/↓ 调整投壶初速度，Q/E 调整旋转（Curl），Space/Enter 投壶，滑行期长按 Space 刷冰
 * - 鼠标直觉交互：在冰面画布按住拖拽微调瞄准线与蓄力，松手发射；滑行期间按住鼠标左键刷冰
 * - 6 种 Shot 瞄准辅助预设（1~6 快捷键或按钮）：只填充建议瞄准参数并实时更新预测虚线，绝非技能作弊
 * - 辅助热键：V 切换视角、T 打开 12 队锦标赛签表、Esc/P 设置面板、M 静音、任意点击/空格跳过入场动画
 */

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

  /** 应用指定预设或重置参数 */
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

  /** 返回当前玩家是否正在按住刷冰 */
  isSweepingRequested() {
    return this.keys.has('Space') || this.pointerSweepHeld || this.uiSweepHeld;
  }

  setUiSweepHeld(held) {
    this.uiSweepHeld = Boolean(held);
  }

  /** 每帧平滑响应持续按键微调（仅在玩家瞄准回合生效） */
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
      // 快捷键 1~6 选择 6 种 Shot 瞄准辅助预设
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

    // 水平拖拽调瞄准角，向下拉弦增加投壶初速度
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
      // 只有明显向下拉弦（> 36px）才在松手时发射，轻微拖拽仅作瞄准微调避免误触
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
