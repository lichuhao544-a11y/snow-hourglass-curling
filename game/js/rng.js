// Seeded streams keep tournament draws independent of gameplay and art.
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

  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min, max) {
    return min + (max - min) * this.next();
  }

  int(min, max) {
    return Math.floor(this.range(min, max + 1));
  }

  gaussian() {
    return (this.next() + this.next() + this.next() - 1.5) * 1.1547;
  }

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
