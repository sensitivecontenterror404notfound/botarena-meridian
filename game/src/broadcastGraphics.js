// Broadcast graphics: animated bid bars, win-probability graph, replay scrubber, Elo CI bars.
// Pure presentation helpers; every number comes from the deterministic duel log.
export function animatedBidBar(bid, ceiling, cost, valid, seat) {
  if (bid === null || bid === undefined) return `<div class="bidbar pass"><span style="width:4%"></span><em>PASS — no bid</em></div>`;
  const pct = Math.max(4, Math.min(100, bid / Math.max(ceiling, 1) * 100));
  const costPct = Math.min(100, cost / Math.max(ceiling, 1) * 100);
  return `<div class="bidbar ${seat.toLowerCase()} ${valid ? '' : 'invalid'}">
    <span style="width:${pct}%"></span><i style="left:${costPct}%" title="Cost floor ${cost}"></i>
    <em>Bid ${bid} / ceiling ${ceiling}${valid ? '' : ' ✗ invalid'}</em></div>`;
}
export function winProbabilitySeries(rows) {
  // Logistic on running score difference, damped early when few orders are settled.
  return rows.map((r, i) => {
    const diff = r.scoreA - r.scoreB;
    const weight = (i + 1) / 30;
    return 1 / (1 + Math.exp(-diff * (0.04 + 0.10 * weight)));
  });
}
export function winProbabilityGraph(rows, current, nameA, nameB) {
  const p = winProbabilitySeries(rows);
  const W = 560, H = 92, pts = p.map((v, i) =>
    `${(i / 29 * W).toFixed(1)},${(H - v * H).toFixed(1)}`).join(' ');
  const cx = current / 29 * W, cy = H - p[current] * H;
  const pctA = Math.round(p[current] * 100);
  return `<div class="probgraph"><div class="probhead"><b>WIN PROBABILITY</b>
    <span class="pa">${nameA} ${pctA}%</span><span class="pb">${nameB} ${100 - pctA}%</span></div>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Win probability graph">
    <line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" class="midline"/>
    <polygon points="0,${H} ${pts} ${W},${H}" class="probarea"/>
    <polyline points="${pts}" class="probline"/>
    <line x1="${cx}" y1="0" x2="${cx}" y2="${H}" class="playhead"/>
    <circle cx="${cx}" cy="${cy}" r="6" class="probDot"/>${replayMarkers(rows, W, H, p)}</svg></div>`;
}
export function replayTimelineScrubber(rows, current) {
  const ticks = rows.map((r, i) =>
    `<i class="${r.winnerSeat ? r.winnerSeat.toLowerCase() : 'none'} ${i === current ? 'cur' : ''}" title="Order ${r.order}"></i>`).join('');
  return `<div class="scrubber"><div class="scrubticks">${ticks}</div>
    <input id="scrub" type="range" min="0" max="29" step="1" value="${current}"
      aria-label="Replay timeline scrubber, order ${current + 1} of 30">
    <div class="scrublabels"><span>Order 1</span><b>▶ Order ${current + 1} / 30</b><span>Order 30</span></div>
    <div class="chapters"><span class="${current < 10 ? 'on' : ''}">◆ Opening 1–10</span><span class="${current >= 10 && current < 20 ? 'on' : ''}">◆ Midgame 11–20</span><span class="${current >= 20 ? 'on' : ''}">◆ Endgame 21–30</span></div></div>`;
}
export function eloConfidenceBar(elo, low, high, scaleMin, scaleMax) {
  const x = (v) => Math.max(0, Math.min(100, (v - scaleMin) / (scaleMax - scaleMin) * 100));
  return `<div class="cibar" title="Elo ${elo}, 95% CI ${low}–${high}">
    <span class="ciwhisker" style="left:${x(low)}%;width:${Math.max(2, x(high) - x(low))}%"></span>
    <i class="cidot" style="left:${x(elo)}%"></i></div>`;
}
export function capacitySegments(left) {
  return `<div class="capsegs">${Array.from({ length: 24 }, (_, i) =>
    `<i class="${i < left ? 'on' : ''} ${left <= 5 && i < left ? 'low' : ''}"></i>`).join('')}</div>`;
}
export function scoreDeltaSparkline(rows, current) {
  const W = 120, H = 34, deltas = rows.slice(0, current + 1).map((r) => r.scoreA - r.scoreB);
  const max = Math.max(10, ...deltas.map(Math.abs));
  const pts = deltas.map((d, i) => `${(deltas.length < 2 ? 0 : i / (deltas.length - 1) * W).toFixed(1)},${(H / 2 - d / max * (H / 2 - 3)).toFixed(1)}`).join(' ');
  const last = deltas[deltas.length - 1] || 0;
  return `<div class="sparklabel">Score delta ${last >= 0 ? '+' : ''}${last}</div>
  <svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Score delta sparkline">
  <line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" class="zero"/><polyline points="${pts}"/></svg>`;
}
export function replayMarkers(rows, W, H, series) {
  // Diamond markers at lead changes and the biggest single-order swing.
  let biggest = 0, biggestVal = -1;
  rows.forEach((r, i) => { if (r.earned > biggestVal) { biggestVal = r.earned; biggest = i; } });
  const marks = new Set([biggest]);
  rows.forEach((r, i) => { if (i && Math.sign(r.scoreA - r.scoreB) !== Math.sign(rows[i - 1].scoreA - rows[i - 1].scoreB)) marks.add(i); });
  return [...marks].map((i) => {
    const x = i / 29 * W, y = H - series[i] * H;
    return `<rect class="marker" x="${x - 5}" y="${y - 5}" width="10" height="10" transform="rotate(45 ${x} ${y})"><title>Order ${i + 1} marker</title></rect>`;
  }).join('');
}
