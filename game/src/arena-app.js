// BotArena app: Arena / Replay / Leaderboard / Version compare / Developer.
// Every screen is driven by the real duel engine — no hard-coded results.
import { runDuel, flatRows } from "./duel-engine.js";
import { BUILTIN_BOTS, botById, botLabel } from "./builtin-bots.js";
import { exportDuelLogJson, importDuelLogJson, downloadDuelLog } from "./replay-log-export-import.js";
import { runRoundRobinLeaderboard } from "./leaderboard-round-robin.js";
import { compareBotVersions } from "./version-comparison.js";
import { BOT_INTERFACE_EXAMPLE } from "./developer-bot-interface.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const params = new URLSearchParams(location.search);

const state = {
  screen: params.get("shot") || "arena",
  botA: params.get("a") || "taktik-v2",
  botB: params.get("b") || "sprint",
  seed: params.get("seed") || "42",
  step: Number(params.get("step") || 37),
  playing: false,
  timer: null,
  log: null,
  compareX: "taktik", compareY: "taktik-v2",
  importMsg: "",
};
if (!["arena", "replay", "leaderboard", "compare", "developer"].includes(state.screen)) state.screen = "arena";

function recompute() {
  state.log = runDuel(state.seed, botById(state.botA), botById(state.botB));
  state.step = Math.max(0, Math.min(60, state.step));
}
function botOptions(selected) {
  return BUILTIN_BOTS.map((b) => `<option value="${b.id}" ${b.id === selected ? "selected" : ""}>${esc(botLabel(b))}</option>`).join("");
}
function totalsAt(step) {
  const rows = flatRows(state.log).slice(0, step);
  const t = { [state.log.botX]: 0, [state.log.botY]: 0 };
  for (const r of rows) if (r.winner) t[r.winner] += r.profit;
  return t;
}

function renderSeedbar() {
  $("#seedbar").innerHTML =
    `<span><span class="lbl">Seed</span><br><span class="big">${esc(state.log.seed)}</span></span>` +
    `<span><span class="lbl">Duel-log hash</span><br><span class="big">${esc(state.log.hash)}</span></span>` +
    `<span><span class="lbl">Match</span><br><span class="big" style="font-size:24px">${esc(botLabel(botById(state.log.botX)))} vs ${esc(botLabel(botById(state.log.botY)))}</span></span>` +
    `<span class="pill">same seed + same bots = same log, every time</span>`;
}

function orderTable(step, limit = 60) {
  const rows = flatRows(state.log);
  const shown = rows.slice(Math.max(0, Math.min(step, 60) - 8), Math.max(0, Math.min(step, 60) - 8) + 16);
  return `<table><tr><th>Leg·#</th><th>Size</th><th>Ceil</th><th>Cost</th><th>Bid A</th><th>Bid B</th><th>Winner</th><th>Profit</th><th>Cap A/B</th></tr>` +
    shown.map((r) => {
      const pos = (r.leg - 1) * 30 + r.index;
      return `<tr class="${pos === step ? "current" : pos > step ? "future" : ""}"><td>L${r.leg}·${r.index}</td><td>${r.order.size}</td><td>${r.order.ceiling}</td><td>${r.order.cost}</td>` +
        `<td>${r.bidA ?? "pass"}</td><td>${r.bidB ?? "pass"}</td><td class="win">${r.winner ? esc(botLabel(botById(r.winner))) : "— nobody"}</td><td>${r.profit ? "+" + r.profit : "0"}</td><td>${r.capacityAfter.A}/${r.capacityAfter.B}</td></tr>`;
    }).join("") + `</table><p class="muted">Showing orders around the current step (of 60 = 30 orders × 2 legs, seats swapped).</p>`;
}

function duelStage(step) {
  const rows = flatRows(state.log);
  const r = step > 0 ? rows[step - 1] : rows[0];
  const totals = totalsAt(step);
  const aBot = botById(r.seatA), bBot = botById(r.seatB);
  const card = (bot, seat, bid, cap) => `
    <div class="botcard ${r.winnerSeat === seat && step > 0 ? "winner" : step > 0 && r.winnerSeat && r.winnerSeat !== seat ? "loser" : ""}">
      <div class="pill">SEAT ${seat}${seat === "A" ? " · tie priority" : ""}</div>
      <div class="botname ${seat === "A" ? "seatA" : "seatB"}">${esc(botLabel(bot))}</div>
      <div class="muted">${esc(bot.blurb)}</div>
      <div class="bid ${seat === "A" ? "seatA" : "seatB"}">${step === 0 ? "?" : bid ?? "pass"}</div>
      <div>capacity left <b>${cap}</b> / 24</div>
      <div class="bar ${seat === "B" ? "pink" : ""}"><i style="width:${cap / 24 * 100}%"></i></div>
      <div class="score">total score ${totals[bot.id]}</div>
      ${step > 0 && r.winnerSeat === seat ? `<div class="win">★ wins this order +${r.profit}</div>` : ""}
    </div>`;
  return `<div class="duelgrid">
    ${card(aBot, "A", r.bidA, r.capacityAfter.A)}
    <div class="panel ordercard" style="margin:0">
      <div class="num">Leg ${r.leg} of 2 · Order ${r.index} of 30 · step ${step}/60</div>
      <div class="size">📦 size ${r.order.size}</div>
      <div class="score">ceiling ${r.order.ceiling} · cost ${r.order.cost}</div>
      <p class="muted">Sealed bids: both bots bid blind. Lowest valid bid (above cost, ≤ ceiling) wins and earns bid − cost.</p>
      <div class="progress"><i style="width:${step / 60 * 100}%"></i></div>
      ${step > 0 ? `<p class="why">${esc(r.why)}</p>` : `<p class="why">Press ▶ Play or Step to reveal the first sealed bids.</p>`}
      ${step === 60 ? `<p class="score">${state.log.winner ? "🏆 " + esc(botLabel(botById(state.log.winner))) + " wins the duel " : "🤝 Draw "}${state.log.scoreX} – ${state.log.scoreY}</p>` : ""}
    </div>
    ${card(bBot, "B", r.bidB, r.capacityAfter.B)}
  </div>`;
}

function controlsHtml(prefix) {
  return `<div class="panel controls">
    <label>Bot A<select id="${prefix}-a">${botOptions(state.botA)}</select></label>
    <label>Bot B<select id="${prefix}-b">${botOptions(state.botB)}</select></label>
    <label>Seed<input id="${prefix}-seed" type="text" value="${esc(state.seed)}" size="8"></label>
    <button class="btn primary" id="${prefix}-load">Load duel</button>
    <button class="btn" id="${prefix}-back">⏮ Step back</button>
    <button class="btn amber" id="${prefix}-play">${state.playing ? "⏸ Pause" : "▶ Play"}</button>
    <button class="btn" id="${prefix}-fwd">Step forward ⏭</button>
    <button class="btn" id="${prefix}-restart">↺ Restart</button>
  </div>`;
}
function wireControls(prefix) {
  const load = () => {
    state.botA = $("#" + prefix + "-a").value;
    state.botB = $("#" + prefix + "-b").value;
    state.seed = $("#" + prefix + "-seed").value.trim() || "42";
    state.step = 0; stopPlay(); recompute(); render();
  };
  $("#" + prefix + "-load").onclick = load;
  $("#" + prefix + "-back").onclick = () => { stopPlay(); state.step = Math.max(0, state.step - 1); render(); };
  $("#" + prefix + "-fwd").onclick = () => { stopPlay(); state.step = Math.min(60, state.step + 1); render(); };
  $("#" + prefix + "-restart").onclick = () => { stopPlay(); state.step = 0; render(); };
  $("#" + prefix + "-play").onclick = () => state.playing ? (stopPlay(), render()) : startPlay();
}
function startPlay() {
  if (state.step >= 60) state.step = 0;
  state.playing = true;
  state.timer = setInterval(() => {
    state.step++;
    if (state.step >= 60) stopPlay();
    render();
  }, 650);
  render();
}
function stopPlay() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }

function renderArena() {
  $("#screen-arena").innerHTML = `<h2>⚔️ Arena — live duel, order by order</h2>` + controlsHtml("arena") + duelStage(state.step) +
    `<div class="panel"><h3>Order log</h3>${orderTable(state.step)}</div>`;
  wireControls("arena");
}
function renderReplay() {
  $("#screen-replay").innerHTML = `<h2>⏪ Replay — step through a finished duel from its seed</h2>` + controlsHtml("replay") +
    `<div class="panel"><label class="muted"><b>Scrub to any order</b> (0–60)</label>
     <input type="range" id="replay-scrub" min="0" max="60" value="${state.step}">
     <div class="score">Seed ${esc(state.log.seed)} · hash ${esc(state.log.hash)} · final ${state.log.scoreX} – ${state.log.scoreY}${state.log.winner ? " · 🏆 " + esc(botLabel(botById(state.log.winner))) : " · draw"}</div></div>` +
    duelStage(state.step) + `<div class="panel"><h3>Why each order was won or lost</h3>${orderTable(state.step)}</div>`;
  wireControls("replay");
  $("#replay-scrub").oninput = (e) => { stopPlay(); state.step = Number(e.target.value); render(); };
}
function renderLeaderboard() {
  const { rows, matches } = runRoundRobinLeaderboard();
  $("#screen-leaderboard").innerHTML = `<h2>🏆 Leaderboard — round-robin, every pair, both seat orders</h2>
  <div class="panel"><p class="muted">${matches.length} duels (league seeds 101 &amp; 202; each duel = 30 orders × 2 legs, seats swapped). League points: 3 per win, 1 per draw.</p>
  <table><tr><th>#</th><th>Bot</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score / duel</th><th>Duels</th></tr>
  ${rows.map((r, i) => `<tr class="${i === 0 ? "current" : ""}"><td>${i + 1}</td><td><b>${esc(r.name)} ${esc(r.version)}</b></td><td class="win">${r.wins}</td><td>${r.draws}</td><td class="loss">${r.losses}</td><td><b>${r.points}</b></td><td>${r.avgScore}</td><td>${r.duels}</td></tr>`).join("")}
  </table></div>
  <div class="panel"><h3>How to read it</h3><p>Volume bots (Sprint) harvest many small profits but burn capacity early; margin bots (Marge) win fewer, richer orders;
  adaptive bots (Taktik) price scarcity. Because every pair meets in both seat orders on identical seeds, the table measures strategy, not luck or seat priority.</p></div>`;
}
function renderCompare() {
  const opponents = ["sprint", "marge", "zufall-fix"].map(botById);
  const c = compareBotVersions(botById(state.compareX), botById(state.compareY), opponents);
  $("#screen-compare").innerHTML = `<h2>🔬 Version comparison — same opponents, same seeds, what changed?</h2>
  <div class="panel controls">
    <label>Version X<select id="cmp-x">${botOptions(state.compareX)}</select></label>
    <label>Version Y<select id="cmp-y">${botOptions(state.compareY)}</select></label>
    <button class="btn primary" id="cmp-run">Run comparison</button>
    <span class="pill">opponents: Sprint · Marge · Zufall-fix</span><span class="pill">seeds 7 · 42 · 99</span>
  </div>
  <div class="panel"><div class="score">${esc(botLabel(botById(c.botX)))} ${c.totalX} pts (${c.winsX} duel wins) &nbsp;→&nbsp; ${esc(botLabel(botById(c.botY)))} ${c.totalY} pts (${c.winsY} duel wins)
  &nbsp; <span class="${c.diff >= 0 ? "diffpos" : "diffneg"}">${c.diff >= 0 ? "+" : ""}${c.diff} difference</span></div>
  <table><tr><th>Opponent</th><th>${esc(botLabel(botById(c.botX)))}</th><th>${esc(botLabel(botById(c.botY)))}</th><th>Diff (Y−X)</th></tr>
  ${c.perOpponent.map((p) => `<tr><td>${esc(botLabel(botById(p.opponent)))}</td><td>${p.scoreX}</td><td>${p.scoreY}</td><td class="${p.diff >= 0 ? "diffpos" : "diffneg"}">${p.diff >= 0 ? "+" : ""}${p.diff}</td></tr>`).join("")}</table></div>
  <div class="panel"><h3>Orders where the result changed (${c.changedOrders.length}, biggest first)</h3>
  <table><tr><th>Vs</th><th>Seed</th><th>Leg·#</th><th>Size/Ceil</th><th>X bid → profit</th><th>Y bid → profit</th><th>Δ</th></tr>
  ${c.changedOrders.slice(0, 18).map((o) => `<tr><td>${esc(botLabel(botById(o.opponent)))}</td><td>${o.seed}</td><td>L${o.leg}·${o.index}</td><td>${o.size}/${o.ceiling}</td><td>${o.x.bid ?? "pass"} → ${o.x.profit}</td><td>${o.y.bid ?? "pass"} → ${o.y.profit}</td><td class="${o.delta >= 0 ? "diffpos" : "diffneg"}">${o.delta >= 0 ? "+" : ""}${o.delta}</td></tr>`).join("")}
  </table><p class="muted">Identical tasks, so every changed row is caused by the version change alone — replay any seed in the Replay tab to inspect it move by move.</p></div>`;
  $("#cmp-run").onclick = () => { state.compareX = $("#cmp-x").value; state.compareY = $("#cmp-y").value; render(); };
}
function renderDeveloper() {
  $("#screen-developer").innerHTML = `<h2>🧑‍💻 Developer — bot interface &amp; duel-log export / import</h2>
  <div class="panel"><h3>Write a bot (one function)</h3><pre>${esc(BOT_INTERFACE_EXAMPLE)}</pre>
  <p>Built-ins shipped: ${BUILTIN_BOTS.map((b) => `<span class="pill">${esc(botLabel(b))}</span>`).join(" ")}</p></div>
  <div class="panel"><h3>Export this duel log (JSON)</h3>
  <p class="muted">Seed ${esc(state.log.seed)} · hash ${esc(state.log.hash)} — anyone can import this file and replay the identical duel.</p>
  <textarea id="dev-export" readonly>${esc(exportDuelLogJson(state.log))}</textarea>
  <p><button class="btn primary" id="dev-download">⬇ Download duel log JSON</button></p></div>
  <div class="panel"><h3>Import a duel log</h3>
  <textarea id="dev-import" placeholder="Paste a botarena-duel-log/v1 JSON here…"></textarea>
  <p><button class="btn amber" id="dev-import-btn">Import &amp; open in Replay</button> <span id="dev-msg">${esc(state.importMsg)}</span></p></div>`;
  $("#dev-download").onclick = () => downloadDuelLog(state.log);
  $("#dev-import-btn").onclick = () => {
    const res = importDuelLogJson($("#dev-import").value);
    if (!res.ok) { state.importMsg = "✗ " + res.error; render(); return; }
    state.log = res.log; state.botA = res.log.botX; state.botB = res.log.botY; state.seed = res.log.seed;
    state.step = 60; state.screen = "replay";
    state.importMsg = res.hashMatches ? "✓ hash verified" : "⚠ hash mismatch (recomputed " + res.recomputed + ")";
    render();
  };
}

function render() {
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.screen === state.screen));
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === "screen-" + state.screen));
  renderSeedbar();
  if (state.screen === "arena") renderArena();
  else if (state.screen === "replay") renderReplay();
  else if (state.screen === "leaderboard") renderLeaderboard();
  else if (state.screen === "compare") renderCompare();
  else renderDeveloper();
}
document.querySelectorAll("#tabs button").forEach((b) => b.onclick = () => { stopPlay(); state.screen = b.dataset.screen; render(); });
recompute();
render();
