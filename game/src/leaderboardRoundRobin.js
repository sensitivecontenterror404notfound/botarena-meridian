// Leaderboard: round-robin of all built-in bots, each pair in both seat orders
// (a duel already plays both), league points 3 per win and 1 per draw.
import { runDuel } from './duelEngine.js';
export function roundRobinLeaderboard(bots, seeds = ['league-1', 'league-2', 'league-3']) {
  const table = new Map(bots.map((b) => [b.name,
    { name: b.name, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0 }]));
  const matches = [];
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
    for (const seed of seeds) {
      const duel = runDuel(seed, bots[i], bots[j]);
      const a = table.get(bots[i].name), b = table.get(bots[j].name);
      a.played++; b.played++; a.scoreSum += duel.totalX; b.scoreSum += duel.totalY;
      if (duel.winner === 'Draw') { a.draws++; b.draws++; a.points++; b.points++; }
      else if (duel.winner === a.name) { a.wins++; b.losses++; a.points += 3; }
      else { b.wins++; a.losses++; b.points += 3; }
      matches.push({ seed, x: a.name, y: b.name, totalX: duel.totalX, totalY: duel.totalY, winner: duel.winner });
    }
  }
  const rows = [...table.values()].map((r) => ({ ...r, averageScore: r.scoreSum / Math.max(1, r.played) }))
    .sort((p, q) => q.points - p.points || q.averageScore - p.averageScore || p.name.localeCompare(q.name));
  return { rows, matches, seeds };
}
