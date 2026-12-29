/**
 * game/js/audio.js — 纯 WebAudio 程序化合成音效系统（零外部音频依赖）
 *
 * 系统清单：
 * - 入场木屋火炉噼啪氛围音，并在穿过玻璃瞬间通过低通滤波切换为沙漏玻璃内闷响
 * - 实时冰壶滑行冰面摩擦音（音量/滤波随速度连续调制）与刷冰沙沙高频摩擦音
 * - 花岗岩石壶碰撞、边界玻璃共鸣、高速过洞颠簸溅雪、入洞坠落钟鸣、翻转雪瀑倒灌与钟楼报时
 */

class SnowAudioSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.masterGain = null;
    this.slideNode = null;
    this.slideGain = null;
    this.slideFilter = null;
    this.sweepGain = null;
    this.hearthGain = null;
    this.hearthFilter = null;
    this.hearthTimer = 0;
  }

  /** 在首次用户手势时解锁 AudioContext（遵守浏览器自动播放策略） */
  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.55;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(2.0);
      this.initContinuousLoops();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.04);
    }
  }

  createNoiseBuffer(seconds) {
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // 略微偏向粉红噪声的温暖纹理
      last = (last + 0.08 * white) / 1.08;
      data[i] = white * 0.55 + last * 1.45;
    }
    return buffer;
  }

  initContinuousLoops() {
    const ctx = this.ctx;

    // 1. 持续冰面滑行声
    const slideSrc = ctx.createBufferSource();
    slideSrc.buffer = this.noiseBuffer;
    slideSrc.loop = true;
    this.slideFilter = ctx.createBiquadFilter();
    this.slideFilter.type = 'bandpass';
    this.slideFilter.frequency.value = 520;
    this.slideFilter.Q.value = 1.6;
    this.slideGain = ctx.createGain();
    this.slideGain.gain.value = 0;
    slideSrc.connect(this.slideFilter);
    this.slideFilter.connect(this.slideGain);
    this.slideGain.connect(this.masterGain);
    slideSrc.start();
    this.slideNode = slideSrc;

    // 2. 持续刷冰沙沙声
    const sweepSrc = ctx.createBufferSource();
    sweepSrc.buffer = this.noiseBuffer;
    sweepSrc.loop = true;
    const sweepFilter = ctx.createBiquadFilter();
    sweepFilter.type = 'highpass';
    sweepFilter.frequency.value = 1850;
    this.sweepGain = ctx.createGain();
    this.sweepGain.gain.value = 0;
    sweepSrc.connect(sweepFilter);
    sweepFilter.connect(this.sweepGain);
    this.sweepGain.connect(this.masterGain);
    sweepSrc.start();

    // 3. 入场壁炉暖风/火光底噪
    const hearthSrc = ctx.createBufferSource();
    hearthSrc.buffer = this.noiseBuffer;
    hearthSrc.loop = true;
    this.hearthFilter = ctx.createBiquadFilter();
    this.hearthFilter.type = 'lowpass';
    this.hearthFilter.frequency.value = 460;
    this.hearthGain = ctx.createGain();
    this.hearthGain.gain.value = 0;
    hearthSrc.connect(this.hearthFilter);
    this.hearthFilter.connect(this.hearthGain);
    this.hearthGain.connect(this.masterGain);
    hearthSrc.start();
  }

  /** 每帧更新滑行、刷冰和入场壁炉声场 */
  updateContinuous(dt, state) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 滑行摩擦音随最高活动壶速连续响应
    const speedNorm = Math.min(1, (state.maxStoneSpeed || 0) / 8.5);
    const targetSlideVol = speedNorm > 0.03 ? 0.03 + speedNorm * 0.20 : 0;
    this.slideGain.gain.setTargetAtTime(targetSlideVol, now, 0.06);
    this.slideFilter.frequency.setTargetAtTime(340 + speedNorm * 950, now, 0.08);

    // 刷冰高频刷擦脉冲
    const sweepVol = state.sweeping ? 0.14 + Math.abs(Math.sin(now * 26)) * 0.10 : 0;
    this.sweepGain.gain.setTargetAtTime(sweepVol, now, 0.03);

    // 入场动画壁炉声：进入玻璃内后低通滤波变为温暖闷响
    const hearthLevel = state.inIntro ? (state.insideGlass ? 0.07 : 0.16) : 0.03;
    const hearthCutoff = state.insideGlass ? 210 : 520;
    this.hearthGain.gain.setTargetAtTime(hearthLevel, now, 0.18);
    this.hearthFilter.frequency.setTargetAtTime(hearthCutoff, now, 0.18);

    if (state.inIntro && !state.insideGlass) {
      this.hearthTimer -= dt;
      if (this.hearthTimer <= 0) {
        this.hearthTimer = 0.18 + Math.random() * 0.42;
        this.playFireCrackle();
      }
    }
  }

  /** 木屋壁炉细微柴火噼啪 */
  playFireCrackle() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800 + Math.random() * 2400;
    bp.Q.value = 4.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08 + Math.random() * 0.07, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.035);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 1.2, 0.05);
  }

  /** 穿过沙漏玻璃瞬间：空灵柔和共鸣 + 闷响切入 */
  playGlassPass() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.65);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.75);
  }

  /** 花岗岩冰壶碰撞 */
  playStoneHit(intensity = 0.7) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.12, Math.min(1, intensity));

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980 + amp * 320, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.085);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32 * amp, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);

    // 矿石清脆谐波
    const ring = this.ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(2150 + amp * 420, now);
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.14 * amp, now);
    rg.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
    ring.connect(rg);
    rg.connect(this.masterGain);
    ring.start(now);
    ring.stop(now + 0.1);
  }

  /** 冰壶撞击冰场边界触发沙漏玻璃轻震共鸣 */
  playWallGlassHit(intensity = 0.6) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.15, Math.min(1, intensity));

    [320, 645, 972].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime((0.14 / (idx + 1)) * amp, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.45);
    });
  }

  /** 高速过洞擦边颠簸溅雪声 */
  playSkimHole() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, 0.1, 0.26);
  }

  /** 精准入洞落入沙漏细颈：清脆双音和弦 + 低沉落雪声 */
  playSink() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(f, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.58);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  /** 沙漏翻转雪流倒灌声 */
  playHourglassFlip() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.linearRampToValueAtTime(1150, now + 0.9);
    filter.frequency.linearRampToValueAtTime(340, now + 2.0);
    filter.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now, 0, 2.15);
  }

  /** 老城钟楼报时铜钟 */
  playClockChime() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [220, 441.5, 659].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14 / (i + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 1.4);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.45);
    });
  }
}

if (typeof window !== 'undefined') {
  window.SnowCurling = window.SnowCurling || {};
  window.SnowCurling.SnowAudioSynth = SnowAudioSynth;
}
