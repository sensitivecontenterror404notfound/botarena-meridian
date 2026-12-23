// Duel engine: 30 sealed-bid delivery orders, capacity 24 each, cost 3 per unit,
// lowest valid bid wins, fixed Seat A priority on ties, sequence played twice
// with seats swapped. Same seed + same bots = exactly the same duel log.
import { seededRandom, duelLogHash } from './seededRandom.js';

export const ORDER_COUNT = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const PRIORITY_SEAT = 'A';

export function ordersForSeed(seed) {
  const rnd = seededRandom(`orders|${seed}`);
  return Array.from({ length: ORDER_COUNT }, (_, i) => ({
    index: i + 1,
    size: 1 + Math.floor(rnd() * 5),
    ceiling: 8 + Math.floor(rnd() * 21),
  }));
}
function validBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > order.size * COST_PER_UNIT &&
    bid <= order.ceiling && capacityLeft >= order.size;
}
export function deepFreeze(o){ if(o&&typeof o==='object'){ Object.values(o).forEach(deepFreeze); Object.freeze(o);} return o; }
function sanitize(raw, order, capacityLeft, seat, playing) {
  // Illegal bids are never silently clamped: logged, counted, fallback PASS.
  let bid = raw, debug = null;
  if (raw && typeof raw === 'object') { bid = raw.bid; debug = raw.debug || null; }
  if (bid === null || bid === undefined) return { bid: null, valid: false, violation: null, debug };
  let reason = null;
  if (typeof bid !== 'number' || Number.isNaN(bid)) reason = 'ILLEGAL_BID NaN/non-number → FALLBACK PASS';
  else if (!Number.isInteger(bid)) reason = 'ILLEGAL_BID non-integer → FALLBACK PASS';
  else if (bid <= order.size * COST_PER_UNIT) reason = 'ILLEGAL_BID at/below cost → FALLBACK PASS';
  else if (bid > order.ceiling) reason = 'ILLEGAL_BID over ceiling → FALLBACK PASS';
  else if (capacityLeft < order.size) reason = 'ILLEGAL_BID insufficient capacity → FALLBACK PASS';
  if (reason) return { bid: null, rawBid: bid, valid: false, debug,
    violation: { playing, order: order.index, seat, rawBid: String(bid), reason } };
  return { bid, valid: true, violation: null, debug };
}
export function playPlaying(seed, seatABot, seatBBot, playing, fork = null) {
  const orders = ordersForSeed(seed);
  const state = {
    A: { bot: seatABot.name, capacityLeft: START_CAPACITY, score: 0 },
    B: { bot: seatBBot.name, capacityLeft: START_CAPACITY, score: 0 },
  };
  const rows = orders.map((order, i) => {
    const bids = {}, clean = {};
    for (const seat of ['A', 'B']) {
      const bot = seat === 'A' ? seatABot : seatBBot;
      const other = seat === 'A' ? 'B' : 'A';
      // Anti-leak: deep-frozen legal information only — no opponent bid, no future orders.
      const visible = deepFreeze({
        orderIndex: order.index, size: order.size, ceiling: order.ceiling,
        costPerUnit: COST_PER_UNIT, cost: order.size * COST_PER_UNIT,
        capacityLeft: state[seat].capacityLeft, ordersLeft: ORDER_COUNT - i,
        seat, playing, seed, myScore: state[seat].score,
        opponentCapacityLeft: state[other].capacityLeft,
      });
      let raw;
      try { raw = bot.bid(visible); }
      catch (e) { raw = { bid: null, debug: { reason: 'bot threw: ' + (e && e.message || e) } };
        clean[seat] = { bid: null, valid: false, debug: raw.debug,
          violation: { playing, order: order.index, seat, rawBid: 'throw', reason: 'BOT_ERROR → FALLBACK PASS' } };
        bids[seat] = null; continue; }
      if (fork && fork.playing === playing && fork.order === order.index && fork.seat === seat)
        raw = { bid: fork.bid, debug: { reason: 'what-if fork override' } };
      clean[seat] = sanitize(raw, order, state[seat].capacityLeft, seat, playing);
      bids[seat] = clean[seat].bid;
    }
    const okA = clean.A.valid, okB = clean.B.valid;
    let winnerSeat = null, why = 'No valid bid — order goes to nobody';
    if (okA && okB) {
      if (bids.A === bids.B) { winnerSeat = PRIORITY_SEAT; why = `Equal bids — fixed Seat ${PRIORITY_SEAT} priority decides`; }
      else { winnerSeat = bids.A < bids.B ? 'A' : 'B'; why = 'Lowest valid bid wins'; }
    } else if (okA || okB) {
      winnerSeat = okA ? 'A' : 'B';
      why = 'Only one valid bid';
    }
    let earned = 0;
    if (winnerSeat) {
      earned = bids[winnerSeat] - order.size * COST_PER_UNIT;
      state[winnerSeat].capacityLeft -= order.size;
      state[winnerSeat].score += earned;
    }
    return {
      playing, order: order.index, size: order.size, ceiling: order.ceiling,
      cost: order.size * COST_PER_UNIT,
      bidA: bids.A, bidB: bids.B, validA: okA, validB: okB,
      violationA: clean.A.violation, violationB: clean.B.violation,
      rationaleA: clean.A.debug || (bids.A == null ? { reason: 'pass: margin/capacity guard' } : { reason: `margin +${bids.A - order.size * COST_PER_UNIT} over cost`, ev: bids.A - order.size * COST_PER_UNIT }),
      rationaleB: clean.B.debug || (bids.B == null ? { reason: 'pass: margin/capacity guard' } : { reason: `margin +${bids.B - order.size * COST_PER_UNIT} over cost`, ev: bids.B - order.size * COST_PER_UNIT }),
      winnerSeat, winnerBot: winnerSeat ? state[winnerSeat].bot : null,
      earned, why,
      capacityA: state.A.capacityLeft, capacityB: state.B.capacityLeft,
      scoreA: state.A.score, scoreB: state.B.score,
    };
  });
  return { playing, seatA: seatABot.name, seatB: seatBBot.name, rows,
    violations: rows.flatMap((r) => [r.violationA, r.violationB].filter(Boolean)),
    scoreA: state.A.score, scoreB: state.B.score };
}
export function runDuel(seed, botX, botY) { return runDuelFork(seed, botX, botY, null); }
export function runDuelFork(seed, botX, botY, fork) {
  const first = playPlaying(seed, botX, botY, 1, fork);
  const second = playPlaying(seed, botY, botX, 2, fork);
  const totalX = first.scoreA + second.scoreB;
  const totalY = first.scoreB + second.scoreA;
  const log = {
    seed: String(seed), botX: botX.name, botY: botY.name,
    prioritySeat: PRIORITY_SEAT, startCapacity: START_CAPACITY,
    playings: [first, second], totalX, totalY, fork: fork || null,
    violations: [...first.violations, ...second.violations],
    winner: totalX === totalY ? 'Draw' : totalX > totalY ? botX.name : botY.name,
  };
  log.hash = duelLogHash({ ...log, hash: undefined });
  return log;
}
