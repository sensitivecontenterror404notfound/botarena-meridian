// Version comparison: bot version X and Y against the same three opponents on
// the same seeds; lists every order where the result changed between versions.
import { runDuel } from './duelEngine.js';
export function compareBotVersions(versionX, versionY, opponents, seeds = ['compare-1', 'compare-2']) {
  const duels = [], changedOrders = [];
  let totalX = 0, totalY = 0;
  for (const opponent of opponents) for (const seed of seeds) {
    const dx = runDuel(seed, versionX, opponent);
    const dy = runDuel(seed, versionY, opponent);
    totalX += dx.totalX; totalY += dy.totalX;
    duels.push({ opponent: opponent.name, seed, scoreX: dx.totalX, oppVsX: dx.totalY,
      scoreY: dy.totalX, oppVsY: dy.totalY, delta: dy.totalX - dx.totalX });
    dx.playings.forEach((playing, p) => playing.rows.forEach((row, i) => {
      const other = dy.playings[p].rows[i];
      if (row.winnerBot !== other.winnerBot || row.earned !== other.earned) {
        changedOrders.push({ opponent: opponent.name, seed, playing: p + 1, order: row.order,
          size: row.size, ceiling: row.ceiling,
          xResult: `${row.winnerBot || 'nobody'} +${row.earned}`,
          yResult: `${other.winnerBot || 'nobody'} +${other.earned}` });
      }
    }));
  }
  return { versionX: versionX.name, versionY: versionY.name, duels, changedOrders,
    totalX, totalY, difference: totalY - totalX, seeds };
}
