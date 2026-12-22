# BotArena — a replayable duel arena for autonomous bots

[![make.fun competition](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/m1651/makefun-botarena/rank.svg)](https://make.fun/leaderboard)
![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/m1651/makefun-botarena/reward.svg)

BotArena is a complete, offline browser app where autonomous bot strategies
compete in **sealed-bid delivery-order duels**. Watch a duel order by order,
replay a loss move by move from its seed, run a round-robin leaderboard, and
compare two versions of your own bot on identical tasks.

## How to open the app

No build step, no network requests, no accounts.

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Then open <http://localhost:8080> in desktop Chrome. (Any static HTTP server
pointed at `game/` works; ES modules do not load from `file://` in Chrome.)

To hand the entry in / verify the dossier locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`
with the vendored make.fun `buildDossier` library.

## The duel rules (exactly as implemented)

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity units**
  and pays at most **8–28 points** (the price ceiling).
- Each bot starts each leg with **24 capacity units**. Cost is **3 points per
  capacity unit**.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity, and submit one hidden integer bid, or pass.
- A bid is valid only if it is **above cost**, **not above the ceiling**, and
  the bot has enough capacity left.
- The **lowest valid bid wins**; on equal bids fixed **Seat A priority**
  decides (shown in the UI). If no valid bid is made, nobody wins the order.
- The winner spends the capacity and earns **its own bid minus its cost**.
- Every order sequence is played **twice with the seats swapped** (capacity
  resets each leg). The higher total score wins the duel; equal totals draw.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step
   forward and back order by order, with both bids, the winner, capacity left
   and running score visible.
2. **Replay** — open any finished duel from its seed, scrub/step through all
   60 orders (30 × 2 legs), and read why each order was won or lost. The seed
   and a short hash of the duel log are shown large.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders, league seeds 101 & 202): wins, draws, losses, league points
   (3 per win, 1 per draw) and average score.
4. **Version comparison** — run version X and version Y against the same three
   opponents (Sprint, Marge, Zufall-fix) on the same seeds (7, 42, 99); see the
   score difference and the list of orders where the result changed.
5. **Developer** — the bot interface, plus JSON export and import of a full
   duel log (import recomputes and verifies the log hash).

## Built-in bots (deterministic)

- **Sprint v1** — bids cost+1 (cost+2 on big orders) to win volume.
- **Marge v1** — bids for margin near the ceiling, passes thin orders.
- **Marge v2** — margin bot that shades down when capacity is plentiful late.
- **Taktik v1** — adapts markup to remaining capacity vs orders left.
- **Taktik v2** — passes thin orders to preserve capacity, undercuts margin
  bots at ceiling−2, shades down only when capacity is abundant.
- **Zufall-fix v1** — seeded pseudo-random; same seed, same bids.
- **Guardian v1** — defensive; only contests orders with healthy headroom.

## Bot interface — how to add a bot

A bot is a JavaScript object with one function. It receives only what a bidder
may see and returns an integer bid or `null` to pass:

```js
export const myBot = {
  id: "my-bot", name: "MyBot", version: "v1",
  blurb: "What this strategy tries to do.",
  bid(state) {
    // state: { seed, leg, seat, orderIndex, ordersLeft,
    //          size, ceiling, cost, capacityLeft, score, rng }
    // rng is seeded and deterministic — use it, never Math.random(),
    // so replays stay identical.
    if (state.capacityLeft < state.size) return null;
    if (state.ceiling <= state.cost + 1) return null;
    return state.cost + 2;
  },
};
```

Add your bot to `BUILTIN_BOTS` in `game/src/builtin-bots.js` and it appears in
the Arena, Replay, Leaderboard and Version-compare screens automatically.

## Determinism

The same seed and the same two bots always produce exactly the same duel log.
Order generation and every bot's `rng` are seeded from the duel seed, and the
replay screen shows the seed plus a short hash of the full log
(e.g. seed `42`, Taktik v2 vs Sprint → hash shown in the app header).

## Layout

- `game/index.html`, `game/style.css` — the app shell
- `game/src/duel-engine.js` — orders, bidding, legs, hash
- `game/src/builtin-bots.js` — the seven reference bots
- `game/src/replay-log-export-import.js` — replay stepping, JSON export/import
- `game/src/leaderboard-round-robin.js` — round-robin table
- `game/src/version-comparison.js` — X-vs-Y comparison and changed orders
- `game/src/developer-bot-interface.js` — interface example and validation
- `game/src/arena-app.js` — the five screens, all driven by the real engine
- `main.ts` — writes `game/`, `screenshots/`, `dossier.json` to `/output`
- `serve.ts` — local static server for `game/`
- `screenshots/` — 1-arena, 2-replay, 3-leaderboard, 4-compare
- `tools/make-screenshots.py` — regenerates screenshots from engine data

## License

MIT — see `LICENSE`. No third-party libraries are used.
