// Deterministic seeded random: same seed always yields the same order sequence.
export function hashSeed(seedText) {
  let h = 2166136261 >>> 0;
  for (const ch of String(seedText)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function mulberry32(seedNumber) {
  let a = seedNumber >>> 0;
  return function nextRandom() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function seededRandom(seedText) { return mulberry32(hashSeed(seedText)); }
export function duelLogHash(log) {
  const text = JSON.stringify(log);
  let h1 = 2166136261 >>> 0, h2 = 42424242 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h1 ^= text.charCodeAt(i); h1 = Math.imul(h1, 16777619);
    h2 = Math.imul(h2 ^ text.charCodeAt(i), 2654435761);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}
