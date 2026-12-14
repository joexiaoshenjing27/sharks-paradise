/**
 * Seedable PRNG (cyrb128 hash + Mulberry32) for reproducible days,
 * table layouts, shop stock, challenges, and endings.
 */
function cyrb128(str) {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return (h1 ^ h2 ^ h3 ^ h4) >>> 0;
}

export class SeededRNG {
  constructor(seedInput) {
    this.seedString = String(seedInput);
    this.state = typeof seedInput === 'number'
      ? (seedInput >>> 0)
      : cyrb128(this.seedString);
  }

  /** Returns a float in [0, 1) */
  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [min, max] inclusive */
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** Float in [min, max) */
  range(min, max) {
    return min + this.next() * (max - min);
  }

  /** Pick one element from array */
  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }

  /** Returns a new shuffled copy of array */
  shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /** Create a deterministic child stream without disturbing parent order */
  fork(label) {
    return new SeededRNG(`${this.seedString}::${label}`);
  }
}

export function generateDaySeed(dayNumber) {
  const randomPart = Math.floor(Math.random() * 0xffffff).toString(36).toUpperCase().padStart(5, '0');
  return `D${dayNumber}-${randomPart}`;
}
