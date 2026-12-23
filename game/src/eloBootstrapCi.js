// Elo ratings with bootstrap confidence intervals over round-robin match results,
// plus the head-to-head matrix. Deterministic: bootstrap resampling is seeded.
import { seededRandom } from './seededRandom.js';
export function eloWithBootstrapCi(names, matches, resamples = 400) {
  const compute = (sample) => {
    const rating = Object.fromEntries(names.map((n) => [n, 1500]));
    for (const m of sample) {
      const expected = 1 / (1 + 10 ** ((rating[m.y] - rating[m.x]) / 400));
      const actual = m.winner === 'Draw' ? 0.5 : m.winner === m.x ? 1 : 0;
      rating[m.x] += 32 * (actual - expected);
      rating[m.y] += 32 * ((1 - actual) - (1 - expected));
    }
    return rating;
  };
  const base = compute(matches);
  const samples = Object.fromEntries(names.map((n) => [n, []]));
  const rnd = seededRandom('elo-bootstrap');
  for (let i = 0; i < resamples; i++) {
    const sample = matches.map(() => matches[Math.floor(rnd() * matches.length)]);
    const r = compute(sample);
    for (const n of names) samples[n].push(r[n]);
  }
  return Object.fromEntries(names.map((n) => {
    const sorted = samples[n].sort((a, b) => a - b);
    return [n, { elo: Math.round(base[n]),
      ciLow: Math.round(sorted[Math.floor(resamples * 0.025)]),
      ciHigh: Math.round(sorted[Math.floor(resamples * 0.975)]) }];
  }));
}
export function headToHeadMatrix(names, matches) {
  const cell = {};
  for (const m of matches) {
    for (const [me, opp] of [[m.x, m.y], [m.y, m.x]]) {
      cell[`${me}|${opp}`] = cell[`${me}|${opp}`] || { w: 0, d: 0, l: 0 };
      if (m.winner === 'Draw') cell[`${me}|${opp}`].d++;
      else if (m.winner === me) cell[`${me}|${opp}`].w++;
      else cell[`${me}|${opp}`].l++;
    }
  }
  return cell;
}
export function botVersionRegistryHash(bot) {
  let h = 2166136261 >>> 0;
  const text = bot.name + bot.description + bot.bid.toString();
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
