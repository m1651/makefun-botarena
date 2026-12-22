// Built-in deterministic bots. A bot is { id, name, blurb, bid(state) }.
// state: { seed, leg, seat, orderIndex, ordersLeft, size, ceiling, cost,
//          capacityLeft, score, rng }  -> return integer bid or null (pass).

function clampBid(state, wanted) {
  if (state.capacityLeft < state.size) return null;
  if (state.ceiling <= state.cost) return null;
  const bid = Math.max(state.cost + 1, Math.min(state.ceiling, Math.round(wanted)));
  return bid > state.cost ? bid : null;
}

export const sprintBot = {
  id: "sprint", name: "Sprint", version: "v1",
  blurb: "Bids cost+1 (cost+2 on big orders) to win volume before capacity runs out.",
  bid(state) { return clampBid(state, state.cost + (state.size >= 4 ? 2 : 1)); },
};

export const margeBot = {
  id: "marge", name: "Marge", version: "v1",
  blurb: "Bids for margin: near the ceiling, passes thin orders.",
  bid(state) {
    if (state.ceiling - state.cost < 4) return null;
    return clampBid(state, state.ceiling - 1);
  },
};

export const margeV2Bot = {
  id: "marge-v2", name: "Marge", version: "v2",
  blurb: "Margin bot that shades down when capacity is plentiful late in the leg.",
  bid(state) {
    const slack = state.capacityLeft - state.ordersLeft;
    const shade = slack > 6 ? 4 : slack > 2 ? 2 : 1;
    if (state.ceiling - state.cost < 3) return null;
    return clampBid(state, state.ceiling - shade);
  },
};

export const taktikBot = {
  id: "taktik", name: "Taktik", version: "v1",
  blurb: "Adapts markup to remaining capacity versus orders left.",
  bid(state) {
    const pressure = state.capacityLeft / Math.max(1, state.ordersLeft + 1);
    const markup = pressure > 1.4 ? 2 : pressure > 0.8 ? 4 : 7;
    if (state.size >= 4 && state.ceiling - state.cost < markup) return null;
    return clampBid(state, state.cost + markup);
  },
};

export const taktikV2Bot = {
  id: "taktik-v2", name: "Taktik", version: "v2",
  blurb: "Upgrade: passes thin orders to preserve capacity, undercuts margin bots at ceiling-2, shades down only when capacity is abundant.",
  bid(state) {
    const headroom = state.ceiling - state.cost;
    const capacityPerOrder = state.capacityLeft / Math.max(1, state.ordersLeft);
    // Thin orders burn scarce capacity for little profit — skip them
    // unless there is clearly more capacity than orders left to spend it on.
    if (headroom < 6 && capacityPerOrder < 1.2) return null;
    // Rich orders: bid ceiling-2, just under a margin bot's ceiling-1,
    // keeping almost all the headroom as profit when it wins.
    // Abundant capacity late: shade to ceiling-5 to convert units to points.
    return clampBid(state, capacityPerOrder > 1.5 ? state.ceiling - 5 : state.ceiling - 2);
  },
};

export const zufallFixBot = {
  id: "zufall-fix", name: "Zufall-fix", version: "v1",
  blurb: "Seeded pseudo-random bid between cost+1 and the ceiling; same seed, same bids.",
  bid(state) {
    if (state.ceiling <= state.cost || state.capacityLeft < state.size) return null;
    if (state.rng() < 0.12) return null;
    const span = state.ceiling - state.cost;
    return state.cost + 1 + Math.floor(state.rng() * span);
  },
};

export const guardianBot = {
  id: "guardian", name: "Guardian", version: "v1",
  blurb: "Defensive: only contests orders with healthy headroom, mid-range bids.",
  bid(state) {
    const headroom = state.ceiling - state.cost;
    if (headroom < 5) return null;
    return clampBid(state, state.cost + Math.ceil(headroom * 0.45));
  },
};

export const BUILTIN_BOTS = [sprintBot, margeBot, taktikBot, zufallFixBot, taktikV2Bot, margeV2Bot, guardianBot];

export function botById(id) {
  return BUILTIN_BOTS.find((b) => b.id === id) || BUILTIN_BOTS[0];
}
export function botLabel(bot) { return bot.name + " " + bot.version; }
