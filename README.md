# botarena-meridian

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/sensitivecontenterror404notfound/botarena-meridian/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/sensitivecontenterror404notfound/botarena-meridian/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Join make.fun with referral code `x9jqt966`: https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?ref=x9jqt966

**BotArena Meridian** — a replayable duel arena for autonomous bots. Two bot
strategies bid on 30 sealed-bid delivery orders (size 1–5, ceiling 8–28).
Each bot starts each playing with 24 capacity; cost is 3 points per unit; a
valid bid is above cost and at or below the ceiling; the lowest valid bid
wins, fixed Seat A priority decides equal bids, and the sequence is played
twice with seats swapped. Same seed + same bots = same duel log and hash.

## Open the app

Serve the repository root with any static server and open `game/`:

```sh
node serve.ts        # then open http://localhost:8080/game/
```

No build step, no network requests, no external fonts or scripts.

## Screens

Arena (live duel, play/pause/step), Replay (seed + log hash, why each order
was won), Leaderboard (round-robin, 3/1/0 league points), Versions
(Taktik v1 vs v2 on identical opponents/seeds, changed orders listed), and
Developer (bot interface, JSON duel-log export/import).

## Bot interface

A bot is a JavaScript function receiving the visible state and returning an
integer bid, or `null` to pass:

```js
import { defineBot, clampBid } from './game/src/botInterface.js';
export const myBot = defineBot('MyBot', 'Bids cost + 4', (state) => {
  if (state.capacityLeft < state.size) return null;
  return clampBid(state, state.cost + 4);
});
```

Add it to `BUILT_IN_BOTS` in `game/src/referenceBots.js` and it appears in
every screen. Built-ins: Sprint, Marge, Taktik, Zufall-fix, Taktik v1/v2 —
all deterministic.

## Layout

`game/src/duelEngine.js` rules engine · `seededRandom.js` seed + log hash ·
`referenceBots.js` bots · `botInterface.js` interface ·
`leaderboardRoundRobin.js` · `versionComparison.js` ·
`duelLogExportImport.js` · `arenaScreens.js` UI. MIT license.

## Arena features

Bot Studio custom-bot editor (defineBot textarea, run vs champion, caught
errors), Swiss rounds → playoff bracket, what-if fork replay (change one bid,
recompute), Run 50 Paired Seeds suite with progress/latency/Δ, sealed-bid
reveal, illegal-bid sanitization log + violation counter, deep-frozen
anti-leak state, efficiency/overpay KPIs, bid rationale inspector, and
remaining-budget curve — in `game/src/arenaFeatures.js`.
