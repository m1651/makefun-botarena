// Developer bot interface: how to write and register your own bot.
// A bot is a plain JavaScript object with a bid(state) function.

export const BOT_INTERFACE_EXAMPLE = `// my-bot.js — a BotArena bot is one function.
// It receives only what a bidder may see, and returns
// an integer bid above cost (3 x size), at or below the
// ceiling, or null to pass. Lowest valid bid wins;
// equal bids go to Seat A.
export const myBot = {
  id: "my-bot", name: "MyBot", version: "v1",
  blurb: "What this strategy tries to do.",
  bid(state) {
    // state: { seed, leg, seat, orderIndex, ordersLeft,
    //          size, ceiling, cost, capacityLeft,
    //          score, rng }  // rng = seeded, deterministic
    if (state.capacityLeft < state.size) return null;
    if (state.ceiling <= state.cost + 1) return null;
    return state.cost + 2; // shade up for margin
  },
};
// Register it: add myBot to BUILTIN_BOTS in
// game/src/builtin-bots.js and it appears in the
// Arena, Replay, Leaderboard and Compare screens.`;

export function validateBotShape(bot) {
  if (!bot || typeof bot.bid !== "function") return "Bot needs a bid(state) function.";
  if (!bot.id || !bot.name) return "Bot needs id and name.";
  const probe = bot.bid({ seed: "1", leg: 1, seat: "A", orderIndex: 1, ordersLeft: 29, size: 2, ceiling: 20, cost: 6, capacityLeft: 24, score: 0, rng: () => 0.5 });
  if (probe !== null && !Number.isInteger(probe)) return "bid() must return an integer or null.";
  return null;
}
