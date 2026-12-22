// BotArena duel engine: sealed-bid delivery orders, exactly as specified.
// 30 orders (size 1-5, ceiling 8-28), 24 capacity each, cost 3 per unit,
// bid must be an integer above cost and at or below the ceiling.
// Lowest valid bid wins; equal bids go to Seat A (fixed, shown in the UI).
// The same 30 orders are played twice with seats swapped; totals decide.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_SEAT = "A";

export function hashSeed(seed) {
  const text = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRandom(seed) {
  let state = hashSeed(seed) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rand = seededRandom("orders:" + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rand() * 5);
    const ceiling = 8 + Math.floor(rand() * 21);
    orders.push({ index: i + 1, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && capacityLeft >= order.size;
}

export function explainOrder(row) {
  const { order, bidA, bidB, winnerSeat } = row;
  if (winnerSeat === null) {
    if (order.ceiling <= order.cost) return "No winner: ceiling " + order.ceiling + " is not above cost " + order.cost + ", so no valid bid exists.";
    return "No winner: neither bot made a valid bid (pass, over ceiling, at/below cost, or not enough capacity).";
  }
  const winBid = winnerSeat === "A" ? bidA : bidB;
  const loseBid = winnerSeat === "A" ? bidB : bidA;
  if (loseBid === null || loseBid === undefined) return "Seat " + winnerSeat + " wins unopposed at " + winBid + " (opponent passed / invalid). Profit " + (winBid - order.cost) + ".";
  if (winBid === loseBid) return "Equal bids " + winBid + " — fixed Seat A priority decides. Profit " + (winBid - order.cost) + ".";
  return "Lowest valid bid wins: " + winBid + " beats " + loseBid + ". Profit " + (winBid - order.cost) + " (bid minus cost " + order.cost + ").";
}

function askBot(bot, state) {
  try {
    const bid = bot.bid(state);
    return bid === null || bid === undefined ? null : bid;
  } catch {
    return null;
  }
}

export function playLeg(seed, orders, seatABot, seatBBot, leg) {
  const capacity = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const rows = [];
  for (const order of orders) {
    const bids = {};
    for (const seat of ["A", "B"]) {
      const bot = seat === "A" ? seatABot : seatBBot;
      const state = {
        seed, leg, seat,
        orderIndex: order.index,
        ordersLeft: ORDERS_PER_DUEL - order.index,
        size: order.size,
        ceiling: order.ceiling,
        cost: order.cost,
        capacityLeft: capacity[seat],
        score: score[seat],
        rng: seededRandom(seed + ":" + leg + ":" + order.index + ":" + bot.id),
      };
      const raw = askBot(bot, state);
      bids[seat] = isValidBid(raw, order, capacity[seat]) ? raw : null;
      bids[seat + "Raw"] = raw;
    }
    let winnerSeat = null;
    if (bids.A !== null && bids.B !== null) winnerSeat = bids.A <= bids.B ? "A" : "B";
    else if (bids.A !== null) winnerSeat = "A";
    else if (bids.B !== null) winnerSeat = "B";
    let profit = 0;
    if (winnerSeat) {
      profit = bids[winnerSeat] - order.cost;
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    const row = {
      leg, index: order.index, order,
      seatA: seatABot.id, seatB: seatBBot.id,
      bidA: bids.A, bidB: bids.B,
      rawBidA: bids.ARaw, rawBidB: bids.BRaw,
      winnerSeat,
      winner: winnerSeat === "A" ? seatABot.id : winnerSeat === "B" ? seatBBot.id : null,
      profit,
      capacityAfter: { A: capacity.A, B: capacity.B },
      scoreAfter: { A: score.A, B: score.B },
    };
    row.why = explainOrder(row);
    rows.push(row);
  }
  return { leg, seatA: seatABot.id, seatB: seatBBot.id, rows, score, capacityLeft: capacity };
}

export function runDuel(seed, botX, botY) {
  const orders = generateOrders(seed);
  const leg1 = playLeg(seed, orders, botX, botY, 1);
  const leg2 = playLeg(seed, orders, botY, botX, 2);
  const totalX = leg1.score.A + leg2.score.B;
  const totalY = leg1.score.B + leg2.score.A;
  const log = {
    format: "botarena-duel-log/v1",
    seed: String(seed),
    botX: botX.id, botY: botY.id,
    tieSeat: TIE_SEAT,
    orders,
    legs: [leg1, leg2],
    totals: { [botX.id]: totalX, [botY.id]: totalY },
    scoreX: totalX, scoreY: totalY,
    winner: totalX === totalY ? null : totalX > totalY ? botX.id : botY.id,
    result: totalX === totalY ? "draw" : "win",
  };
  log.hash = duelLogHash(log);
  return log;
}

export function duelLogHash(log) {
  const canonical = JSON.stringify({
    seed: log.seed, botX: log.botX, botY: log.botY,
    rows: log.legs.flatMap((l) => l.rows.map((r) => [r.leg, r.index, r.order.size, r.order.ceiling, r.bidA, r.bidB, r.winner, r.profit])),
    totals: log.totals,
  });
  let h1 = 2166136261 >>> 0, h2 = 42424242 >>> 0;
  for (let i = 0; i < canonical.length; i++) {
    h1 ^= canonical.charCodeAt(i); h1 = Math.imul(h1, 16777619);
    h2 = (Math.imul(h2, 31) + canonical.charCodeAt(i)) >>> 0;
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + "-" + (h2 >>> 0).toString(16).padStart(8, "0");
}

export function flatRows(log) {
  return log.legs.flatMap((l) => l.rows);
}
