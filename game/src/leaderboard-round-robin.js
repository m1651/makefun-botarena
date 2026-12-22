// Leaderboard: round-robin of every built-in bot. Each pair plays both
// seat orders (A-vs-B and B-vs-A, each duel itself swaps seats per leg),
// on fixed league seeds, so the table is identical on every load.
import { runDuel } from "./duel-engine.js";
import { BUILTIN_BOTS } from "./builtin-bots.js";

export const LEAGUE_SEEDS = [101, 202];

export function runRoundRobinLeaderboard(bots = BUILTIN_BOTS, seeds = LEAGUE_SEEDS) {
  const table = new Map(bots.map((b) => [b.id, {
    id: b.id, name: b.name, version: b.version,
    wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, duels: 0,
  }]));
  const matches = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = 0; j < bots.length; j++) {
      if (i === j) continue;
      for (const seed of seeds) {
        const log = runDuel(seed, bots[i], bots[j]);
        matches.push(log);
        const x = table.get(bots[i].id), y = table.get(bots[j].id);
        x.duels++; y.duels++;
        x.scoreFor += log.scoreX;
        y.scoreFor += log.scoreY;
        if (log.winner === null) { x.draws++; y.draws++; x.points++; y.points++; }
        else if (log.winner === bots[i].id) { x.wins++; y.losses++; x.points += 3; }
        else { y.wins++; x.losses++; y.points += 3; }
      }
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, avgScore: r.duels ? +(r.scoreFor / r.duels).toFixed(1) : 0 }))
    .sort((a, b) => b.points - a.points || b.avgScore - a.avgScore || a.id.localeCompare(b.id));
  return { rows, matches };
}
