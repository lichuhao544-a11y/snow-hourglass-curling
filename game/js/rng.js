/**
 * game/js/rng.js — 可复现确定性伪随机数生成器（Mulberry32）
 *
 * 系统清单：
 * - 支持任意整型或字符串种子初始化，保证截图模式、回放与单元测试结果逐帧可复现
 * - 提供 [0,1) 均匀分布、区间采样、近似高斯采样（用于 AI 难度误差模拟）与独立子流派发
 */

function hashSeedString(input) {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return (input >>> 0) || 0x9e3779b9;
  }
  const str = String(input ?? 'snow-hourglass-1');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 0x9e3779b9;
}

class SeededRng {
  constructor(seed = 1) {
    this.initialSeed = hashSeedString(seed);
    this.state = this.initialSeed;
  }

  /** 返回 [0, 1) 均匀分布随机数 */
  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** 返回 [min, max) 区间浮点数 */
  range(min, max) {
    return min + (max - min) * this.next();
  }

  /** 返回 [min, max] 闭区间整数 */
  int(min, max) {
    return Math.floor(this.range(min, max + 1));
  }

  /** 近似零均值单位标准差正态分布（Irwin-Hall 3 项平均，零三角开销且完全确定性） */
  gaussian() {
    return (this.next() + this.next() + this.next() - 1.5) * 1.1547;
  }

  /** 派生互不干扰的确定性子流 */
  fork(salt = 1) {
    const mixed = (this.state ^ hashSeedString(salt)) >>> 0;
    return new SeededRng(mixed);
  }
}

if (typeof window !== 'undefined') {
  window.SnowCurling = window.SnowCurling || {};
  window.SnowCurling.SeededRng = SeededRng;
  window.SnowCurling.hashSeedString = hashSeedString;
}
if (typeof globalThis !== 'undefined') {
  globalThis.SeededRng = SeededRng;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SeededRng, hashSeedString };
}
