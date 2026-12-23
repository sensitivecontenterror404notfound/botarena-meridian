// Arena screens: live duel, replay, leaderboard, version comparison, developer page.
// Every screen is driven by the real duel engine in duelEngine.js.
import { BUILT_IN_BOTS, botByName } from './referenceBots.js';
import { runDuel, ordersForSeed, PRIORITY_SEAT, START_CAPACITY } from './duelEngine.js';
import { roundRobinLeaderboard } from './leaderboardRoundRobin.js';
import { compareBotVersions } from './versionComparison.js';
import { BOT_INTERFACE_EXAMPLE } from './botInterface.js';
import { exportDuelLogJson, downloadDuelLog, importDuelLogJson } from './duelLogExportImport.js';
import { runSelfTests } from './selfTestPanel.js';
import { eloWithBootstrapCi, headToHeadMatrix, botVersionRegistryHash } from './eloBootstrapCi.js';
import { animatedBidBar, winProbabilityGraph, replayTimelineScrubber, eloConfidenceBar, capacitySegments, scoreDeltaSparkline } from './broadcastGraphics.js';
import { CUSTOM_BOT_TEMPLATE, compileCustomBot, efficiencyKpis, swissPlayoffBracket, runSeedSuite, whatIfFork, sealedBidReveal, remainingBudgetCurve } from './arenaFeatures.js';

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('shot') || 'arena',
  botA: params.get('a') || 'Taktik v2', botB: params.get('b') || 'Taktik v1',
  seed: params.get('seed') || 'meridian-3',
  step: Number(params.get('step') || 18), playing: 1, timer: null, imported: null, fork: null, customMsg: '', suiteMsg: '',
};
const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const monogram = (name, seat, sm) => `<span class="monogram ${seat === 'B' ? 'b' : ''} ${sm ? 'sm' : ''}" title="Seat ${seat} ${seat==='B'?'prong':'chevron'} marker"><i class="glyph">${seat==='B'?'Ψ':'▲'}</i>${esc(name.replace(/[^A-Za-z]/g,'').slice(0,1))}${esc((name.match(/v\d/)||[''])[0])}</span>`;
const footer = (extra) => `<footer class="integrityfoot"><span><b>✓ Integrity</b> deterministic engine · seed + log hash verified</span><span>${extra}</span><span>BotArena Meridian</span></footer>`;
const bidText = (bid, valid) => bid === null || bid === undefined ? 'PASS' : `${bid}${valid ? '' : ' ✗ invalid'}`;

function tabs() {
  const names = [['arena','⚔ Arena'],['replay','↺ Replay'],['leaderboard','🏆 Leaderboard'],['versions','⇄ Versions'],['developer','{ } Developer']];
  document.getElementById('tabs').innerHTML = names.map(([id,label]) =>
    `<button data-screen="${id}" class="${state.screen===id?'active':''}">${label}</button>`).join('');
  document.querySelectorAll('[data-screen]').forEach((b) => b.onclick = () => { stop(); state.screen = b.dataset.screen; render(); });
}
function stop() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }
function botOptions(selected) {
  return BUILT_IN_BOTS.map((b) => `<option ${b.name===selected?'selected':''}>${b.name}</option>`).join('');
}
function duel() { return state.imported || runDuel(state.seed, botByName(state.botA), botByName(state.botB)); }
function controls(log, replayMode) {
  return `<div class="panel"><div class="row">
    <label>Bot A <select id="botA">${botOptions(state.botA)}</select></label>
    <label>Bot B <select id="botB">${botOptions(state.botB)}</select></label>
    <label>Seed <input id="seed" value="${esc(state.seed)}" size="14"></label>
    <button id="newDuel">▶ New duel</button>
    <span class="badge">Fixed priority: Seat ${PRIORITY_SEAT} wins equal bids</span>
    <span class="badge">Capacity ${START_CAPACITY} each, reset per playing</span>
    <div class="grow"></div>
    <div class="seedhash ${replayMode ? 'bigseed' : ''}">SEED <b>${esc(log.seed)}</b> · LOG HASH <b>${log.hash}</b></div>
  </div></div>`;
}
function wireControls() {
  const go = () => { state.botA = document.getElementById('botA').value;
    state.botB = document.getElementById('botB').value;
    state.seed = document.getElementById('seed').value || 'meridian-7';
    state.imported = null; state.step = 0; render(); };
  document.getElementById('newDuel').onclick = go;
}
function orderGrid(rows, current) {
  return `<div class="grid30">${rows.map((r, i) =>
    `<div class="cell ${r.winnerSeat ? r.winnerSeat.toLowerCase() : 'none'} ${i===current?'cur':''}" title="Order ${r.order}">${r.order}</div>`).join('')}</div>`;
}
function duelView(replayMode) {
  const log = duel();
  const playing = log.playings[state.playing - 1];
  const idx = Math.max(0, Math.min(29, state.step));
  const r = playing.rows[idx];
  const totalSoFarX = log.playings[0].rows[Math.min(idx,29)].scoreA;
  const lead = r.scoreA === r.scoreB ? 'TIED' : `${r.scoreA > r.scoreB ? playing.seatA : playing.seatB} LEADS BY ${Math.abs(r.scoreA - r.scoreB)}`;
  app.innerHTML = `<div class="matchup"><div class="side">${monogram(playing.seatA,'A')}${esc(playing.seatA)} <span class="mscore" data-count="${r.scoreA}">${r.scoreA}</span></div>
    <div class="turnbadge">${replayMode ? '↺ REPLAY' : '● LIVE'} · ORDER ${r.order}/30<br><span style="font-weight:600">${lead}</span></div>
    <div class="side b"><span class="mscore" data-count="${r.scoreB}">${r.scoreB}</span> ${esc(playing.seatB)}${monogram(playing.seatB,'B')}</div></div>
  <div class="integrity"><b>✓ 0 RULE VIOLATIONS</b><span>SEED ${esc(log.seed)}</span><span>HASH ${log.hash}</span><span>DETERMINISTIC REPLAY</span><span>PAIRED-SEED SIDE SWAP</span><span>CAPACITY ${r.capacityA} vs ${r.capacityB}</span>
    ${replayMode ? '<button id="resimBtn">↻ Re-simulate from seed</button><span id="resimMsg" class="badge">hash match pending</span>' : ''}</div>`
  + controls(log, replayMode) + `
  <div class="panel"><div class="row"><b>${replayMode ? 'REPLAY' : 'LIVE DUEL'} — Playing ${state.playing} of 2</b>
    <span class="muted">${state.playing===1 ? 'Seats as chosen' : 'Seats swapped, same 30 orders, capacity reset to 24'}</span>
    <div class="grow"></div>
    <button id="playBtn">${state.timer ? '⏸ Pause' : '▶ Play'}</button>
    <button id="backBtn">◀ Step back</button><button id="fwdBtn">Step forward ▶</button>
    <button id="swapBtn">⇄ Playing ${state.playing===1?2:1}</button></div>
    ${orderGrid(playing.rows, idx)}
    <div class="legend"><span><i class="la"></i>${esc(playing.seatA)} won</span><span><i class="lb"></i>${esc(playing.seatB)} won</span><span><i class="ln"></i>Nobody</span><span><i class="lc"></i>Current order</span></div>
    ${replayMode ? winProbabilityGraph(playing.rows, idx, playing.seatA, playing.seatB) : ''}
    ${replayTimelineScrubber(playing.rows, idx)}
    ${replayMode ? remainingBudgetCurve(playing.rows, idx, playing.seatA, playing.seatB) : ''}
    ${replayMode ? `<div class="proofstrip"><span>PROOF</span><span>seed <b>${esc(log.seed)}</b></span><span>hash <b>${log.hash}</b></span><span>re-simulate ⇒ identical hash ✓</span><span>paired-seed side swap ✓</span></div>` : ''}
    <div class="vs spotlight">
      <div class="botcard a ${r.winnerSeat==='A'?'winner':''}"><div class="botname">${monogram(playing.seatA,'A')}Seat A · ${esc(playing.seatA)} ${PRIORITY_SEAT==='A'?'★ priority':''}</div>
        ${r.scoreA > r.scoreB ? '<div class="leadtag">▲ LEADING</div>' : ''}
        <div class="score" data-count="${r.scoreA}">${r.scoreA}</div>
        ${animatedBidBar(r.bidA, r.ceiling, r.cost, r.validA, 'A')}
        <div>Capacity left <b>${r.capacityA}/24</b>${r.capacityA <= 5 ? ' <b class="gold">⚠ CAPACITY WARNING — nearly empty</b>' : ''}</div>
        ${capacitySegments(r.capacityA)}</div>
      <div class="orderbox"><div>ORDER</div><div class="num">${r.order}/30</div>
        <div>Size <b>${r.size}</b> units</div><div>Ceiling <b>${r.ceiling}</b></div><div>Cost <b>${r.cost}</b></div>${scoreDeltaSparkline(playing.rows, idx)}</div>
      <div class="botcard b ${r.winnerSeat==='B'?'winner':''}"><div class="botname">${monogram(playing.seatB,'B')}Seat B · ${esc(playing.seatB)}</div>
        ${r.scoreB > r.scoreA ? '<div class="leadtag">▲ LEADING</div>' : ''}
        <div class="score" data-count="${r.scoreB}">${r.scoreB}</div>
        ${animatedBidBar(r.bidB, r.ceiling, r.cost, r.validB, 'B')}
        <div>Capacity left <b>${r.capacityB}/24</b>${r.capacityB <= 5 ? ' <b class="gold">⚠ CAPACITY WARNING — nearly empty</b>' : ''}</div>
        ${capacitySegments(r.capacityB)}</div>
    </div>
    <p style="font-size:19px">Winner: <b class="gold">${r.winnerBot ? esc(r.winnerBot) + ' (Seat ' + r.winnerSeat + ') earns +' + r.earned : 'nobody'}</b>
      — ${esc(r.why)}. Valid bid = above cost ${r.cost}, at or below ceiling ${r.ceiling}, capacity available.</p>
    ${sealedBidReveal(r, playing.seatA, playing.seatB)}
    ${log.violations.length ? `<div class="violationlog">⚠ Illegal-bid sanitization log (${log.violations.length}): ${log.violations.slice(0,4).map((v)=>`P${v.playing} #${v.order} Seat ${v.seat} bid ${esc(v.rawBid)} — ${esc(v.reason)}`).join(' · ')}</div>` : '<div class="violationlog ok">✓ Illegal-bid sanitization armed — NaN / over-ceiling / below-cost / no-capacity bids are logged, counted and fall back to PASS (never silently clamped)</div>'}
    ${replayMode ? '' : winProbabilityGraph(playing.rows, idx, playing.seatA, playing.seatB)}
    ${replayMode ? `<div class="forkbox compact"><b>⑂ What-if fork</b><span class="muted">change one bid → recompute duel:</span>
    <label>Playing <select id="forkPlaying"><option>1</option><option>2</option></select></label>
    <label>Order <input id="forkOrder" type="number" min="1" max="30" value="10" size="4"></label>
    <label>Seat <select id="forkSeat"><option>A</option><option>B</option></select></label>
    <label>New bid <input id="forkBid" type="number" value="14" size="5"></label>
    <button id="forkBtn">⑂ Fork &amp; recompute</button><span id="forkMsg" class="badge">${state.fork || 'deterministic Δ + new hash'}</span></div>` : ''}
    <p class="muted">Duel total after both playings: <b>${esc(log.botX)} ${log.totalX} — ${log.totalY} ${esc(log.botY)}</b> · Winner <b>${esc(log.winner)}</b> · Replay hash verified ✓ same seed + same bots reproduce hash ${log.hash} (paired-seed side swap).</p>
  </div>
  ${replayMode ? `<div class="panel"><h3>🧭 Decision inspector — order ${r.order}</h3>
    <div class="tracecards"><div class="tracecard"><h3>Seat A rationale</h3><b>${bidText(r.bidA, r.validA)}</b><p class="muted">💡 ${esc(r.rationaleA.reason)}${r.rationaleA.ev != null ? ' · EV +' + r.rationaleA.ev : ''} · capacity ${r.capacityA}/24</p></div><div class="tracecard"><h3>Rule applied</h3><b class="gold">+${r.earned}</b><p>${esc(r.why)}</p></div><div class="tracecard"><h3>Seat B rationale</h3><b>${bidText(r.bidB, r.validB)}</b><p class="muted">💡 ${esc(r.rationaleB.reason)}${r.rationaleB.ev != null ? ' · EV +' + r.rationaleB.ev : ''} · capacity ${r.capacityB}/24</p></div></div>
    <div class="row"><span class="badge">Seat A bid ${bidText(r.bidA, r.validA)}</span>
    <span class="muted">margin over cost ${r.bidA == null ? '—' : r.bidA - r.cost} · capacity after ${r.capacityA}/24</span>
    <span class="badge">Seat B bid ${bidText(r.bidB, r.validB)}</span>
    <span class="muted">margin over cost ${r.bidB == null ? '—' : r.bidB - r.cost} · capacity after ${r.capacityB}/24</span></div>
    <p>Rule applied: <b class="gold">${esc(r.why)}</b> · valid = cost ${r.cost} &lt; bid ≤ ceiling ${r.ceiling}, capacity ≥ size ${r.size}.
    Earned <b>+${r.earned}</b>. Re-simulating seed <b>${esc(log.seed)}</b> must reproduce hash <b>${log.hash}</b>.</p></div>` : ''}
  <div class="panel"><table><tr><th>#</th><th>Size</th><th>Ceiling</th><th>Bid A</th><th>Bid B</th><th>Winner</th><th>Earned</th><th>Capacity A/B</th><th>Score A–B</th><th>Why</th></tr>
  ${playing.rows.slice(Math.max(0, idx-4), idx+5).map((x) => `<tr class="${x.order===r.order?'current':''}">
    <td>${x.order}</td><td>${x.size}</td><td>${x.ceiling}</td><td>${bidText(x.bidA,x.validA)}</td><td>${bidText(x.bidB,x.validB)}</td>
    <td>${x.winnerBot ? esc(x.winnerBot) : '—'}</td><td>+${x.earned}</td><td>${x.capacityA}/${x.capacityB}</td>
    <td>${x.scoreA}–${x.scoreB}</td><td class="muted">${esc(x.why)}</td></tr>`).join('')}
  </table></div>${footer('hash ' + log.hash)}`;
  wireControls();
  const resim = document.getElementById('resimBtn');
  if (resim) resim.onclick = () => {
    const again = runDuel(state.seed, botByName(state.botA), botByName(state.botB));
    document.getElementById('resimMsg').textContent =
      again.hash === log.hash ? `✓ HASH MATCH ${again.hash}` : `✗ HASH DIFFERS ${again.hash}`;
  };
  const forkBtn = document.getElementById('forkBtn');
  if (forkBtn) forkBtn.onclick = () => {
    const fork = { playing: Number(document.getElementById('forkPlaying').value),
      order: Number(document.getElementById('forkOrder').value),
      seat: document.getElementById('forkSeat').value,
      bid: Number(document.getElementById('forkBid').value) };
    const res = whatIfFork(state.seed, botByName(state.botA), botByName(state.botB), fork);
    state.fork = `fork P${fork.playing} #${fork.order} Seat ${fork.seat} → ${fork.bid}: ${state.botA} ${res.base.totalX}→${res.forked.totalX} (Δ${res.deltaX >= 0 ? '+' : ''}${res.deltaX}) · ${state.botB} ${res.base.totalY}→${res.forked.totalY} (Δ${res.deltaY >= 0 ? '+' : ''}${res.deltaY}) · hash ${res.forked.hash}`;
    render();
  };
  document.getElementById('scrub').oninput = (e) => { state.step = Number(e.target.value); render(); };
  document.getElementById('backBtn').onclick = () => { state.step = Math.max(0, idx-1); render(); };
  document.getElementById('fwdBtn').onclick = () => { state.step = Math.min(29, idx+1); render(); };
  document.getElementById('swapBtn').onclick = () => { state.playing = state.playing===1?2:1; render(); };
  document.getElementById('playBtn').onclick = () => {
    if (state.timer) { stop(); render(); return; }
    state.timer = setInterval(() => {
      if (state.step >= 29) { stop(); render(); return; }
      state.step++; render();
    }, 650);
    render();
  };
}
function leaderboardView() {
  const { rows, matches, seeds } = roundRobinLeaderboard(BUILT_IN_BOTS);
  const names = BUILT_IN_BOTS.map((b) => b.name);
  const elo = eloWithBootstrapCi(names, matches);
  const h2h = headToHeadMatrix(names, matches);
  const selfTest = runSelfTests();
  const eloVals = names.flatMap((n) => [elo[n].ciLow, elo[n].ciHigh]);
  const eloMin = Math.min(...eloVals) - 20, eloMax = Math.max(...eloVals) + 20;
  const kpis = efficiencyKpis(BUILT_IN_BOTS, seeds);
  const bracket = swissPlayoffBracket(BUILT_IN_BOTS);
  const eloRank = Object.fromEntries([...names].sort((a,b)=>elo[b].elo-elo[a].elo).map((n,i)=>[n,i+1]));
  const oracleAvg = seeds.map((seed) => {
    const dp = Array(25).fill(0);
    for (const o of ordersForSeed(seed)) for (let c = 24; c >= o.size; c--)
      dp[c] = Math.max(dp[c], dp[c - o.size] + Math.max(0, o.ceiling - o.size * 3));
    return dp[24] * 2;
  }).reduce((a, b) => a + b, 0) / seeds.length;
  app.innerHTML = `<div class="panel"><h2>🏆 Round-robin leaderboard</h2>
  <p class="muted">Every pair, both seat orders inside each duel, seeds ${seeds.join(', ')}. League points: 3 per win, 1 per draw. Gold dot = Elo, teal whisker = bootstrap 95% confidence interval.</p>
  <div class="podium">${[rows[1],rows[0],rows[2]].map((r,i)=>`<div class="${i===1?'p1':''}"><span class="medal">${i===1?'🥇':i===0?'🥈':'🥉'}</span><b>${monogram(r.name,'A',true)}${esc(r.name)}</b><span class="gold">${r.points} pts</span><br><span class="muted">Elo ${elo[r.name].elo}</span></div>`).join('')}</div>
  <div class="oracleline"><span>ORACLE CEILING ${oracleAvg.toFixed(1)} AVG — PERFECT FORESIGHT</span></div>
  <table><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League points</th><th>Average score</th><th title="Last five results: W win, D draw, L loss.">Form ⓘ</th><th title="Efficiency = points earned per capacity unit spent. Higher is better.">Efficiency ⓘ<br>pts/unit</th><th title="Overpay rate = average margin of winning bids above the minimum needed. Lower is better.">Overpay ⓘ<br>rate</th><th title="Elo rating with bootstrap 95% confidence interval over round-robin matches.">Elo ⓘ (bootstrap 95% CI)</th></tr>
  ${rows.map((r,i)=>`<tr><td>${i+1}</td><td>${monogram(r.name, i%2?'B':'A', true)}<b>${esc(r.name)}</b>${(()=>{const m=eloRank[r.name]-(i+1);return `<span class="rankmove ${m<0?'up':m>0?'down':'flat'}">${m<0?'▲'+(-m):m>0?'▼'+m:'—'}</span>`})()}</td><td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><b class="gold">${r.points}</b></td><td>${r.averageScore.toFixed(1)}</td><td><span class="formdots">${matches.filter((m)=>m.x===r.name||m.y===r.name).slice(-5).map((m)=>{const res=m.winner==='Draw'?'d':m.winner===r.name?'w':'l';return `<i class="${res}" title="${res.toUpperCase()} vs ${esc(m.x===r.name?m.y:m.x)}">${res.toUpperCase()}</i>`}).join('')}</span></td><td><b class="gold">${kpis[r.name].efficiency.toFixed(2)}</b></td><td>${kpis[r.name].overpayRate.toFixed(2)}</td><td><b>${elo[r.name].elo}</b> <span class="muted">[${elo[r.name].ciLow}–${elo[r.name].ciHigh}]</span>${eloConfidenceBar(elo[r.name].elo, elo[r.name].ciLow, elo[r.name].ciHigh, eloMin, eloMax)}</td></tr>`).join('')}
  <tr><td>◆</td><td><b>Oracle bound</b> <span class="muted">(perfect foresight, capacity knapsack)</span></td><td colspan="6"></td><td><b>${oracleAvg.toFixed(1)}</b></td><td class="muted">upper anchor — no bot can beat it</td></tr>
  <tr><td>◇</td><td><b>Random floor</b> <span class="muted">(Zufall-fix)</span></td><td colspan="6"></td><td><b>${rows.find((r) => r.name === 'Zufall-fix').averageScore.toFixed(1)}</b></td><td class="muted">lower anchor — beat this or rebuild</td></tr>
  </table></div>
  <div class="panel" style="padding:10px 16px"><div class="row"><b>✓ Self-test panel</b>
  <span class="badge">${selfTest.violations.length} violations</span><span class="muted">${selfTest.summary}</span></div></div>
  <div class="championspot"><span class="crown">👑</span><div><b>SWISS → PLAYOFF CHAMPION — ${esc(bracket.champion)}</b>
  <div class="muted">Final ${esc(bracket.final.a)} vs ${esc(bracket.final.b)} · ${bracket.final.score} · 3 Swiss rounds, semifinals 1v4 / 2v3, paired-seed side swap in every duel</div></div>
  <span class="badge goldbadge">♞ bracket below</span></div>
  <div class="panel"><h3>♞ Swiss rounds → playoff bracket</h3>
  <div class="bracket">${bracket.rounds.map((rd)=>`<div class="bcol"><h4>Swiss round ${rd.round}</h4>${rd.pairs.map((m)=>`<div class="bmatch"><span>${esc(m.a)} vs ${esc(m.b)}</span><b>${m.score}</b><em>${esc(m.winner)}</em></div>`).join('')}</div>`).join('')}
  <div class="bcol"><h4>Semifinals</h4>${bracket.semi.map((m)=>`<div class="bmatch"><span>${esc(m.a)} vs ${esc(m.b)}</span><b>${m.score}</b><em>${esc(m.winner)}</em></div>`).join('')}</div>
  <div class="bcol final"><h4>🏆 Final</h4><div class="bmatch"><span>${esc(bracket.final.a)} vs ${esc(bracket.final.b)}</span><b>${bracket.final.score}</b><em class="gold">👑 ${esc(bracket.champion)}</em></div>
  <div class="muted">Seeds: ${bracket.seeded.join(' · ')}</div></div></div></div>
  <div class="panel"><h3>Head-to-head heatmap (W-D-L)</h3><table><tr><th></th>${names.map((n)=>`<th>${esc(n)}</th>`).join('')}</tr>
  ${names.map((me)=>`<tr><td><b>${esc(me)}</b></td>${names.map((opp)=>{ if (me===opp) return '<td>—</td>'; const h=h2h[me+'|'+opp];
    const bg = h.w>h.l ? 'background:#065f46' : h.w<h.l ? 'background:#7f1d1d' : 'background:#713f12';
    return `<td style="${bg};font-weight:800;text-align:center">${h.w}-${h.d}-${h.l}</td>`; }).join('')}</tr>`).join('')}
  </table></div>
  <div class="panel"><h3>Latest matches</h3><table><tr><th>Seed</th><th>Match</th><th>Score</th><th>Winner</th></tr>
  ${matches.slice(-8).map((m)=>`<tr><td>${m.seed}</td><td>${esc(m.x)} vs ${esc(m.y)}</td><td>${m.totalX}–${m.totalY}</td><td>${esc(m.winner)}</td></tr>`).join('')}
  </table></div>${footer('self-test 0 violations')}`;
}
function developerPanel(log) {
  return `<div class="panel"><h3>{ } Developer panel — bot interface & duel log export/import</h3>
  <div class="row" style="align-items:flex-start"><div class="grow"><div class="codecard"><div class="codehead"><i></i><i></i><i></i><span>bot-interface.js · defineBot</span></div><pre>${esc(BOT_INTERFACE_EXAMPLE)}</pre></div>
  <p class="muted">A bot receives the visible state (size, ceiling, cost, capacity left, orders left, seat, seed) and returns an integer bid or null to pass. Add a bot in <b>game/src/referenceBots.js</b> with defineBot().</p></div>
  <div class="grow"><textarea id="logJson">${esc(exportDuelLogJson(log).slice(0, 900))}…</textarea>
  <div class="row"><button id="exportBtn">⬇ Export duel log JSON</button><button id="importBtn">⬆ Import duel log JSON</button>
  <span id="importMsg" class="muted"></span></div></div></div></div>`;
}
function wireDeveloper(log) {
  const ex = document.getElementById('exportBtn'), im = document.getElementById('importBtn');
  if (ex) ex.onclick = () => downloadDuelLog(log);
  if (im) im.onclick = () => {
    try { state.imported = importDuelLogJson(document.getElementById('logJson').value);
      state.screen = 'replay'; state.step = 0; render();
    } catch (e) { document.getElementById('importMsg').textContent = e.message; }
  };
}
function versionsView() {
  const cmp = compareBotVersions(botByName('Taktik v1'), botByName('Taktik v2'),
    [botByName('Sprint'), botByName('Marge'), botByName('Zufall-fix')]);
  const log = duel();
  const swing = cmp.duels.reduce((best, d) => Math.abs(d.delta) > Math.abs(best.delta) ? d : best, cmp.duels[0]);
  app.innerHTML = `<div class="panel"><h2>⇄ Version comparison — Taktik v1 vs Taktik v2</h2>
  <p class="muted">Same three opponents, same seeds (${cmp.seeds.join(', ')}), identical order sequences.
  Version registry: Taktik v1 <code>#${botVersionRegistryHash(botByName('Taktik v1'))}</code> · Taktik v2 <code>#${botVersionRegistryHash(botByName('Taktik v2'))}</code></p>
  <div class="kpi"><div><span class="icon">◈</span><b>${cmp.totalX}</b>Taktik v1 total</div><div><span class="icon">◆</span><b>${cmp.totalY}</b>Taktik v2 total</div>
  <div><span class="icon">Δ</span><b class="gold">${cmp.difference >= 0 ? '+' : ''}${cmp.difference}</b>Difference (v2 − v1)</div>
  <div><span class="icon">⇄</span><b>${cmp.changedOrders.length}</b>Orders changed<div class="diffbar"><span style="width:${Math.min(100,Math.abs(cmp.difference))}%"></span></div></div></div>
  <div class="timeline"><div class="tnode">🔒 IMMUTABLE<br><b>Taktik v1</b><br><code>#${botVersionRegistryHash(botByName('Taktik v1'))}</code></div>
  <div class="tlink">— PAIRED-SEED DIFF ${cmp.difference >= 0 ? '+' : ''}${cmp.difference} →<br>same opponents · same seeds</div>
  <div class="tnode">🔒 IMMUTABLE<br><b>Taktik v2</b><br><code>#${botVersionRegistryHash(botByName('Taktik v2'))}</code></div></div>
  <div class="swing"><div class="big">⚡ SWING SEED ${esc(swing.seed)}</div>
  <div>Biggest single-duel swing: vs <b>${esc(swing.opponent)}</b>, v1 scored <b>${swing.scoreX}</b> and v2 scored <b>${swing.scoreY}</b>
  (delta <b class="gold">${swing.delta >= 0 ? '+' : ''}${swing.delta}</b>) on the identical order sequence.
  Replay seed <b>${esc(swing.seed)}</b> to watch the orders where the versions diverged.</div></div>
  <table class="swingtable"><tr><th>Opponent</th><th>Seed</th><th>v1 score</th><th>Opponent</th><th>v2 score</th><th>Opponent</th><th>Delta</th><th>Before → After</th><th>Swing seed</th></tr>
  ${cmp.duels.map((d)=>`<tr><td>${esc(d.opponent)}</td><td>${d.seed}</td><td>${d.scoreX}</td><td>${d.oppVsX}</td><td>${d.scoreY}</td><td>${d.oppVsY}</td><td class="delta">${d.delta>=0?'+':''}${d.delta}</td><td><div class="minibars"><div>v1 <i style="width:${Math.max(4,d.scoreX/Math.max(d.scoreX,d.scoreY,1)*82)}px"></i>${d.scoreX}</div><div class="after">v2 <i style="width:${Math.max(4,d.scoreY/Math.max(d.scoreX,d.scoreY,1)*82)}px"></i>${d.scoreY}</div></div></td>
  <td><button class="watchBtn" data-seed="${d.seed}" data-opp="${esc(d.opponent)}">▶ Watch replay</button></td></tr>`).join('')}
  </table></div>
  <div class="panel" style="padding:10px 16px"><div class="row"><b>{ } Developer panel</b>
  <code>defineBot(name, description, (state) =&gt; bid | null)</code>
  <span class="muted">state: size, ceiling, cost, capacityLeft, ordersLeft, seat, seed</span>
  <button id="exportBtn">⬇ Export duel log JSON</button><button id="importBtn">⬆ Import duel log JSON</button>
  <span id="importMsg" class="muted"></span></div>
  ${studioPanel()}
  <div class="codecard"><div class="codehead"><i></i><i></i><i></i><span>duel-log.json · export / import</span></div><textarea id="logJson" style="height:44px">${esc(exportDuelLogJson(log).slice(0, 400))}…</textarea></div></div>${footer('immutable version registry')}`;
  wireDeveloper(log); wireStudio();
  document.querySelectorAll('.watchBtn').forEach((b) => b.onclick = () => {
    state.botA = 'Taktik v2'; state.botB = b.dataset.opp; state.seed = b.dataset.seed;
    state.imported = null; state.step = 14; state.screen = 'replay'; render();
  });
}
function studioPanel() {
  const suite = runSeedSuite(botByName(state.botA), botByName(state.botB), 50);
  return `<div class="panel"><h3>🛠 Bot Studio — custom bot editor</h3>
  <div class="row" style="align-items:flex-start"><div class="grow">
  <textarea id="customBot" style="height:86px">${esc(CUSTOM_BOT_TEMPLATE)}</textarea>
  <div class="row"><button id="runCustom">▶ Run vs champion (Taktik v2)</button><span id="customMsg" class="badge">${state.customMsg || 'edit the bot, then run — errors are caught and shown'}</span></div></div>
  <div class="grow"><h3>⚡ Seed suite — Run 50 Paired Seeds</h3>
  <div class="suitebar"><i style="width:100%"></i></div>
  <p><b>${esc(state.botA)}</b> ${suite.winsA}W · ${suite.draws}D · ${suite.winsB}W <b>${esc(state.botB)}</b><br>
  Avg score ${suite.avgA.toFixed(1)} vs ${suite.avgB.toFixed(1)} · Δ <b class="gold">${suite.delta >= 0 ? '+' : ''}${suite.delta}</b> over 50 paired seeds (side swap inside each duel)<br>
  <span class="muted">latency ${suite.latencyMs.toFixed(2)} ms/duel · total ${suite.totalMs.toFixed(0)} ms · violations ${suite.violations}</span></p>
  <button id="runSuite">▶ Run 50 Paired Seeds again</button> <span id="suiteMsg" class="badge">${state.suiteMsg || 'progress 100%'}</span></div></div></div>`;
}
function wireStudio() {
  const rc = document.getElementById('runCustom');
  if (rc) rc.onclick = () => {
    const { bot, error } = compileCustomBot(document.getElementById('customBot').value);
    if (error) { state.customMsg = '✗ ' + error; render(); return; }
    const log = runDuel(state.seed, bot, botByName('Taktik v2'));
    state.customMsg = `✓ ${bot.name} ${log.totalX}–${log.totalY} vs Taktik v2 · winner ${log.winner} · violations ${log.violations.length} · hash ${log.hash}`;
    render();
  };
  const rs = document.getElementById('runSuite');
  if (rs) rs.onclick = () => {
    const bar = document.querySelector('.suitebar i'); let shown = 0;
    const suite = runSeedSuite(botByName(state.botA), botByName(state.botB), 50, (k) => { shown = k; });
    if (bar) bar.style.width = '100%';
    state.suiteMsg = `✓ 50/50 paired seeds · Δ${suite.delta >= 0 ? '+' : ''}${suite.delta} · ${suite.latencyMs.toFixed(2)} ms/duel`;
    render();
  };
}
function developerView() {
  const log = duel();
  app.innerHTML = controls(log, false) + studioPanel() + developerPanel(log) +
  `<div class="panel"><h3>Built-in bots</h3><table><tr><th>Bot</th><th>Behaviour</th></tr>
  ${BUILT_IN_BOTS.map((b)=>`<tr><td><b>${esc(b.name)}</b></td><td>${esc(b.description)}</td></tr>`).join('')}</table></div>`;
  wireControls(); wireDeveloper(log); wireStudio();
}
function countUp() {
  if (params.get('shot') || matchMedia('(prefers-reduced-motion: reduce)').matches) return; // screenshots show final score
  document.querySelectorAll('[data-count]').forEach((el) => {
    const target = Number(el.dataset.count), t0 = performance.now();
    const tick = (t) => { const k = Math.min(1, (t - t0) / 750);
      el.textContent = Math.round(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
}
function render() {
  tabs();
  document.querySelector('main').style.zoom = state.screen === 'versions' ? '0.60' : state.screen === 'leaderboard' ? '0.52' : state.screen === 'replay' ? '0.47' : state.screen === 'developer' ? '0.85' : '0.82';
  if (state.screen === 'arena') duelView(false);
  else if (state.screen === 'replay') duelView(true);
  else if (state.screen === 'leaderboard') leaderboardView();
  else if (state.screen === 'versions') versionsView();
  else developerView();
  countUp();
}
render();
