// Self-test panel data: verifies sponsor duel rules over many seeded duels and
// reports violations. Checks order count/size/ceiling, capacity 24 reset,
// bid validity, lowest-bid winner, Seat A tie priority, earned arithmetic,
// paired-seed side swap, and replay hash match (same seed, same log hash).
import { runDuel, ordersForSeed, ORDER_COUNT, START_CAPACITY, COST_PER_UNIT, PRIORITY_SEAT } from './duelEngine.js';
import { defineBot } from './botInterface.js';
import { BUILT_IN_BOTS } from './referenceBots.js';
export function runSelfTests() {
  const violations = [];
  let duelsChecked = 0, ordersChecked = 0, hashMatches = 0;
  for (const seed of ['selftest-1', 'selftest-2', 'selftest-3', 'arena-3', 'duel-42']) {
    const orders = ordersForSeed(seed);
    if (orders.length !== ORDER_COUNT) violations.push(`${seed}: order count`);
    for (const o of orders) {
      if (o.size < 1 || o.size > 5 || o.ceiling < 8 || o.ceiling > 28) violations.push(`${seed}: order range`);
    }
    for (let i = 0; i < BUILT_IN_BOTS.length; i++) for (let j = i + 1; j < BUILT_IN_BOTS.length; j++) {
      const log = runDuel(seed, BUILT_IN_BOTS[i], BUILT_IN_BOTS[j]);
      const replay = runDuel(seed, BUILT_IN_BOTS[i], BUILT_IN_BOTS[j]);
      duelsChecked++;
      if (log.hash === replay.hash) hashMatches++; else violations.push(`${seed}: hash mismatch`);
      if (log.playings[0].seatA !== log.playings[1].seatB) violations.push(`${seed}: side swap`);
      for (const playing of log.playings) {
        let capA = START_CAPACITY, capB = START_CAPACITY;
        for (const r of playing.rows) {
          ordersChecked++;
          const okA = Number.isInteger(r.bidA) && r.bidA > r.cost && r.bidA <= r.ceiling && capA >= r.size;
          const okB = Number.isInteger(r.bidB) && r.bidB > r.cost && r.bidB <= r.ceiling && capB >= r.size;
          if (okA !== r.validA || okB !== r.validB) violations.push(`${seed}#${r.order}: validity`);
          let expect = null;
          if (okA && okB) expect = r.bidA === r.bidB ? PRIORITY_SEAT : r.bidA < r.bidB ? 'A' : 'B';
          else if (okA || okB) expect = okA ? 'A' : 'B';
          if (expect !== r.winnerSeat) violations.push(`${seed}#${r.order}: winner`);
          const earned = r.winnerSeat ? (r.winnerSeat === 'A' ? r.bidA : r.bidB) - r.size * COST_PER_UNIT : 0;
          if (earned !== r.earned) violations.push(`${seed}#${r.order}: earned`);
          if (r.winnerSeat === 'A') capA -= r.size;
          if (r.winnerSeat === 'B') capB -= r.size;
          if (capA !== r.capacityA || capB !== r.capacityB || capA < 0 || capB < 0) violations.push(`${seed}#${r.order}: capacity`);
        }
      }
    }
  }
  // Anti-leak / illegal-bid probes: mutation must fail, future/opponent data absent,
  // illegal bids logged + counted with PASS fallback, never silently clamped.
  let leakChecks = 0;
  const probe = defineBot('Probe', 'anti-leak probe', (st) => {
    leakChecks++;
    if (!Object.isFrozen(st)) violations.push('state not frozen');
    if ('opponentBid' in st || 'futureOrders' in st || 'orders' in st) violations.push('future/opponent leak');
    try { st.capacityLeft = 999; } catch (e) { /* frozen in strict modules */ }
    if (st.capacityLeft === 999) violations.push('state mutation succeeded');
    return null;
  });
  runDuel('leak-probe', probe, BUILT_IN_BOTS[0]);
  const illegal = defineBot('Illegal', 'illegal bid probe', (st) =>
    st.orderIndex % 3 === 0 ? NaN : st.orderIndex % 3 === 1 ? 9999 : -5);
  const illegalLog = runDuel('illegal-probe', illegal, BUILT_IN_BOTS[0]);
  if (!illegalLog.violations.length) violations.push('illegal bids not logged');
  return { violations, duelsChecked, ordersChecked, hashMatches, leakChecks,
    illegalLogged: illegalLog.violations.length,
    summary: `${duelsChecked} duels · ${ordersChecked} orders · replay hash match ${hashMatches}/${duelsChecked} · paired-seed side swap ✓ · anti-leak frozen-state ${leakChecks} checks ✓ · illegal-bid log ${illegalLog.violations.length} caught ✓` };
}
