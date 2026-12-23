// Arena features: custom-bot studio, Swiss + playoff bracket, what-if fork,
// 50 paired-seed suite, efficiency KPIs, sealed-bid reveal, budget curve.
import { runDuel, runDuelFork } from './duelEngine.js';
import { defineBot, clampBid } from './botInterface.js';

export const CUSTOM_BOT_TEMPLATE =
`defineBot("MyBot", "Cost + 4, skip thin orders", (state) => {
  if (state.capacityLeft < state.size) return null;
  if (state.ceiling - state.cost < 5) return null;
  return { bid: clampBid(state, state.cost + 4),
    debug: { reason: "steady margin", ev: 4 } };
})`;

export function compileCustomBot(source) {
  // Studio sandbox: only defineBot/clampBid are in scope; errors are reported, never thrown to UI.
  try {
    const factory = new Function('defineBot', 'clampBid', '"use strict"; return (' + source + ');');
    const bot = factory(defineBot, clampBid);
    if (!bot || typeof bot.bid !== 'function' || !bot.name) throw new Error('Code must evaluate to defineBot(name, description, fn)');
    return { bot, error: null };
  } catch (e) { return { bot: null, error: String(e && e.message || e) }; }
}

export function efficiencyKpis(bots, seeds = ['league-1', 'league-2', 'league-3']) {
  const acc = new Map(bots.map((b) => [b.name, { earned: 0, spent: 0, overpay: 0, wins: 0 }]));
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++)
    for (const seed of seeds) {
      const log = runDuel(seed, bots[i], bots[j]);
      for (const p of log.playings) for (const r of p.rows) {
        if (!r.winnerSeat) continue;
        const name = r.winnerSeat === 'A' ? p.seatA : p.seatB;
        const a = acc.get(name), winBid = r.winnerSeat === 'A' ? r.bidA : r.bidB;
        const oppBid = r.winnerSeat === 'A' ? r.bidB : r.bidA;
        a.earned += r.earned; a.spent += r.size; a.wins++;
        a.overpay += Math.max(0, (oppBid == null ? r.cost + 1 : oppBid) - winBid + 1);
      }
    }
  return Object.fromEntries([...acc].map(([n, a]) => [n, {
    efficiency: a.spent ? a.earned / a.spent : 0,
    overpayRate: a.wins ? a.overpay / a.wins : 0, wins: a.wins,
  }]));
}

export function swissPlayoffBracket(bots) {
  // 3 Swiss rounds (pair neighbours in standings, avoid repeats where possible),
  // then semifinals 1v4 / 2v3 and a final. All seeds fixed = deterministic.
  const table = new Map(bots.map((b) => [b.name, { bot: b, pts: 0, score: 0, played: new Set() }]));
  const rounds = [];
  for (let round = 1; round <= 3; round++) {
    const order = [...table.values()].sort((a, b) => b.pts - a.pts || b.score - a.score || a.bot.name.localeCompare(b.bot.name));
    const used = new Set(), pairs = [];
    for (const e of order) {
      if (used.has(e.bot.name)) continue;
      const opp = order.find((o) => o !== e && !used.has(o.bot.name) && !e.played.has(o.bot.name))
        || order.find((o) => o !== e && !used.has(o.bot.name));
      if (!opp) continue;
      used.add(e.bot.name); used.add(opp.bot.name);
      e.played.add(opp.bot.name); opp.played.add(e.bot.name);
      const log = runDuel(`swiss-${round}-${e.bot.name}-${opp.bot.name}`, e.bot, opp.bot);
      e.score += log.totalX; opp.score += log.totalY;
      if (log.winner === 'Draw') { e.pts += 1; opp.pts += 1; }
      else if (log.winner === e.bot.name) e.pts += 3; else opp.pts += 3;
      pairs.push({ a: e.bot.name, b: opp.bot.name, score: `${log.totalX}–${log.totalY}`, winner: log.winner });
    }
    rounds.push({ round, pairs });
  }
  const seeded = [...table.values()].sort((a, b) => b.pts - a.pts || b.score - a.score).map((e) => e.bot);
  const semi = [[seeded[0], seeded[3]], [seeded[1], seeded[2]]].map(([a, b], i) => {
    const log = runDuel(`playoff-semi-${i + 1}`, a, b);
    return { a: a.name, b: b.name, score: `${log.totalX}–${log.totalY}`, winner: log.winner === 'Draw' ? a.name : log.winner };
  });
  const finalists = semi.map((s) => bots.find((b) => b.name === s.winner));
  const flog = runDuel('playoff-final', finalists[0], finalists[1]);
  const final = { a: finalists[0].name, b: finalists[1].name, score: `${flog.totalX}–${flog.totalY}`,
    winner: flog.winner === 'Draw' ? finalists[0].name : flog.winner };
  return { rounds, seeded: seeded.map((b) => b.name), semi, final, champion: final.winner };
}

export function runSeedSuite(botA, botB, count = 50, onProgress) {
  // 50 paired seeds: each duel already plays both seat orders (side swap).
  const t0 = performance.now();
  let winsA = 0, winsB = 0, draws = 0, scoreA = 0, scoreB = 0, violations = 0;
  for (let i = 1; i <= count; i++) {
    const log = runDuel(`suite-${i}`, botA, botB);
    scoreA += log.totalX; scoreB += log.totalY; violations += log.violations.length;
    if (log.winner === 'Draw') draws++; else if (log.winner === botA.name) winsA++; else winsB++;
    if (onProgress && i % 10 === 0) onProgress(i / count);
  }
  const ms = performance.now() - t0;
  return { count, winsA, winsB, draws, scoreA, scoreB, delta: scoreA - scoreB,
    avgA: scoreA / count, avgB: scoreB / count, violations,
    latencyMs: ms / count, totalMs: ms };
}

export function whatIfFork(seed, botA, botB, fork) {
  const base = runDuel(seed, botA, botB);
  const forked = runDuelFork(seed, botA, botB, fork);
  return { base, forked, deltaX: forked.totalX - base.totalX, deltaY: forked.totalY - base.totalY };
}

export function sealedBidReveal(r, nameA, nameB) {
  const bar = (label, val, cls) => `<div class="revealrow"><span>${label}</span>
    <div class="revealbar ${cls}"><i style="width:${val == null ? 3 : Math.max(3, val / Math.max(r.ceiling, 1) * 100)}%"></i></div>
    <b>${val == null ? 'PASS' : val}</b></div>`;
  return `<div class="reveal"><div class="revealhead">🔓 SEALED-BID REVEAL — order ${r.order}</div>
    ${bar('Ceiling (prize)', r.ceiling, 'gold')}${bar(nameA, r.bidA, 'a')}${bar(nameB, r.bidB, 'b')}
    <div class="muted">Budget left after reveal: ${nameA} <b>${r.capacityA}/24</b> · ${nameB} <b>${r.capacityB}/24</b> · cost floor ${r.cost}</div></div>`;
}

export function remainingBudgetCurve(rows, current, nameA, nameB) {
  const W = 560, H = 84;
  const pts = (key) => rows.map((r, i) => `${(i / 29 * W).toFixed(1)},${(H - r[key] / 24 * (H - 8) - 4).toFixed(1)}`).join(' ');
  const cx = current / 29 * W;
  return `<div class="probgraph"><div class="probhead"><b>REMAINING BUDGET (capacity)</b>
    <span class="pa">${nameA} ${rows[current].capacityA}/24</span><span class="pb">${nameB} ${rows[current].capacityB}/24</span></div>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Remaining budget curve">
    <polyline points="${pts('capacityA')}" class="budgetA"/><polyline points="${pts('capacityB')}" class="budgetB"/>
    <line x1="${cx}" y1="0" x2="${cx}" y2="${H}" class="playhead"/></svg></div>`;
}
