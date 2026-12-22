// Version comparison: bot X vs bot Y against the same three opponents on
// the same seeds. Reports the score difference and every order whose
// outcome for the focal bot changed between the two versions.
import { runDuel, flatRows } from "./duel-engine.js";

export const COMPARE_SEEDS = [7, 42, 99];

function focalOutcome(log, focalId) {
  return flatRows(log).map((r) => ({
    leg: r.leg, index: r.index, size: r.order.size, ceiling: r.order.ceiling,
    won: r.winner === focalId,
    profit: r.winner === focalId ? r.profit : 0,
    bid: r.seatA === focalId ? r.bidA : r.bidB,
  }));
}

export function compareBotVersions(botX, botY, opponents, seeds = COMPARE_SEEDS) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0;
  for (const opp of opponents) {
    let scoreX = 0, scoreY = 0;
    for (const seed of seeds) {
      const logX = runDuel(seed, botX, opp);
      const logY = runDuel(seed, botY, opp);
      scoreX += logX.scoreX;
      scoreY += logY.scoreX; // focal bot Y is seat X in its own duel
      if (logX.winner === botX.id) winsX++;
      if (logY.winner === botY.id) winsY++;
      const outX = focalOutcome(logX, botX.id);
      const outY = focalOutcome(logY, botY.id);
      for (let k = 0; k < outX.length; k++) {
        if (outX[k].won !== outY[k].won || outX[k].profit !== outY[k].profit) {
          changedOrders.push({
            opponent: opp.id, seed, leg: outX[k].leg, index: outX[k].index,
            size: outX[k].size, ceiling: outX[k].ceiling,
            x: outX[k], y: outY[k],
            delta: outY[k].profit - outX[k].profit,
          });
        }
      }
    }
    perOpponent.push({ opponent: opp.id, scoreX, scoreY, diff: scoreY - scoreX });
    totalX += scoreX; totalY += scoreY;
  }
  changedOrders.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return { botX: botX.id, botY: botY.id, seeds, perOpponent, totalX, totalY, diff: totalY - totalX, winsX, winsY, changedOrders };
}
