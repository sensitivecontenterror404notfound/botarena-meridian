// Duel log export and import: full JSON log out, validated JSON log back in.
export function exportDuelLogJson(log) { return JSON.stringify(log, null, 2); }
export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `botarena-duel-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (!log || typeof log.seed !== 'string' || !Array.isArray(log.playings) ||
      log.playings.length !== 2 || typeof log.hash !== 'string') {
    throw new Error('Not a BotArena duel log: needs seed, two playings and hash');
  }
  for (const playing of log.playings) {
    if (!Array.isArray(playing.rows) || playing.rows.length !== 30) {
      throw new Error('Duel log playing must hold exactly 30 orders');
    }
  }
  return log;
}
