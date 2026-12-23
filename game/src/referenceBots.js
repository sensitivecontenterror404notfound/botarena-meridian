// Built-in deterministic reference bots: Sprint, Marge, Taktik, Zufall-fix,
// plus Taktik v1 / v2 for the version comparison screen.
import { defineBot, clampBid } from './botInterface.js';
import { seededRandom } from './seededRandom.js';

export const sprintBot = defineBot('Sprint', 'Bids low on small orders to win volume', (s) => {
  if (s.size >= 4 && s.ceiling - s.cost < 10) return null;
  return clampBid(s, s.cost + 2);
});
export const margeBot = defineBot('Marge', 'Bids for margin, skips thin orders', (s) => {
  const margin = s.ceiling - s.cost;
  if (margin < 6) return null;
  return clampBid(s, s.cost + Math.ceil(margin * 0.42));
});
function taktikBid(s, reserve, aggression) {
  const pressure = s.ordersLeft > 0 ? s.capacityLeft / s.ordersLeft : 0;
  if (s.capacityLeft <= reserve && s.ordersLeft > 8 && s.size > 2) return null;
  const margin = s.ceiling - s.cost;
  if (margin < 3) return null;
  const share = pressure > 1.2 ? aggression : aggression + 0.18;
  return clampBid(s, s.cost + Math.max(1, Math.ceil(margin * share)));
}
export const taktikBot = defineBot('Taktik', 'Adapts to capacity and orders left', (s) => taktikBid(s, 6, 0.36));
export const taktikV1Bot = defineBot('Taktik v1', 'Earlier Taktik: cautious reserve', (s) => taktikBid(s, 7, 0.46));
export const taktikV2Bot = defineBot('Taktik v2', 'Newer Taktik: leaner, bids earlier', (s) => taktikBid(s, 4, 0.40));
export const zufallFixBot = defineBot('Zufall-fix', 'Seeded pseudo-random, fully deterministic', (s) => {
  const rnd = seededRandom(`${s.seed}|${s.playing}|${s.orderIndex}|${s.seat}`);
  if (rnd() < 0.18) return null;
  return clampBid(s, s.cost + 1 + Math.floor(rnd() * Math.max(1, s.ceiling - s.cost)));
});
export const BUILT_IN_BOTS = [sprintBot, margeBot, taktikBot, zufallFixBot, taktikV1Bot, taktikV2Bot];
export function botByName(name) { return BUILT_IN_BOTS.find((b) => b.name === name) || taktikBot; }
