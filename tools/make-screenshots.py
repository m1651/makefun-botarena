#!/usr/bin/env python3
"""Regenerate BotArena screenshots from the real duel engine's data.

Runs the shipped JS engine (game/src/*.js) under Node to get the exact duel
log, leaderboard and version comparison, then renders 1280x800 captures that
mirror the app's layout (same colours, panels and values) with Pillow.
Usage: python3 tools/make-screenshots.py
"""
import json
import pathlib
import subprocess

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "screenshots"
W, H = 1280, 800
BG = (11, 18, 32); PANEL = (16, 29, 51); PANEL2 = (14, 26, 46)
LINE = (34, 56, 92); TEXT = (230, 237, 247); MUTED = (147, 167, 196)
CYAN = (34, 211, 238); PINK = (244, 114, 182); GREEN = (52, 211, 153)
AMBER = (245, 158, 11); RED = (248, 113, 113); DARK = (6, 32, 43)

FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FR = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FM = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"


def font(path, size):
    return ImageFont.truetype(path, size)


def data():
    js = """
import { runDuel, flatRows } from './game/src/duel-engine.js';
import { botById, botLabel, BUILTIN_BOTS } from './game/src/builtin-bots.js';
import { runRoundRobinLeaderboard } from './game/src/leaderboard-round-robin.js';
import { compareBotVersions } from './game/src/version-comparison.js';
const log = runDuel('42', botById('taktik-v2'), botById('sprint'));
const rows = flatRows(log).map(r => ({...r, seatALabel: botLabel(botById(r.seatA)),
  seatBLabel: botLabel(botById(r.seatB)), winnerLabel: r.winner ? botLabel(botById(r.winner)) : null}));
const lb = runRoundRobinLeaderboard();
const cmp = compareBotVersions(botById('taktik'), botById('taktik-v2'),
  ['sprint','marge','zufall-fix'].map(botById));
cmp.perOpponent = cmp.perOpponent.map(p => ({...p, label: botLabel(botById(p.opponent))}));
cmp.changedTotal = cmp.changedOrders.length;
cmp.changedOrders = cmp.changedOrders.slice(0, 8).map(o => ({...o, label: botLabel(botById(o.opponent))}));
console.log(JSON.stringify({ log: {seed: log.seed, hash: log.hash, scoreX: log.scoreX,
  scoreY: log.scoreY, winnerLabel: botLabel(botById(log.winner))}, rows,
  leaderboard: lb.rows, matches: lb.matches.length, compare: cmp,
  bots: BUILTIN_BOTS.map(b => botLabel(b)) }));
"""
    out = subprocess.run(["node", "--input-type=module", "-e", js],
                         cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def rr(d, box, fill, outline=None, radius=16, width=2):
    d.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def text(d, xy, s, f, fill=TEXT, anchor="la"):
    d.text(xy, str(s), font=f, fill=fill, anchor=anchor)


def header(d, active, log):
    d.rectangle([0, 0, W, 74], fill=(15, 27, 49))
    d.rectangle([0, 74, W, 77], fill=CYAN)
    text(d, (22, 16), "⬢ BotArena", font(FB, 34))
    text(d, (268, 30), "sealed-bid delivery duels", font(FR, 16), MUTED)
    tabs = ["Arena", "Replay", "Leaderboard", "Compare", "Developer"]
    x = 560
    for t in tabs:
        w = 18 + int(d.textlength(t, font=font(FB, 16)))
        if t == active:
            rr(d, [x, 18, x + w, 58], CYAN, radius=10)
            text(d, (x + w / 2, 27), t, font(FB, 16), DARK, "ma")
        else:
            rr(d, [x, 18, x + w, 58], (22, 38, 63), LINE, radius=10)
            text(d, (x + w / 2, 27), t, font(FB, 16), TEXT, "ma")
        x += w + 8
    # Seed + hash bar, set large so both stay readable at thumbnail size.
    d.rectangle([0, 77, W, 158], fill=(17, 30, 51))
    text(d, (22, 86), "SEED", font(FB, 13), MUTED)
    text(d, (22, 104), log["seed"], font(FM, 46))
    text(d, (170, 86), "DUEL-LOG HASH", font(FB, 13), MUTED)
    text(d, (170, 104), log["hash"], font(FM, 46), CYAN)
    text(d, (760, 92), "Taktik v2  vs  Sprint", font(FB, 27))
    text(d, (760, 126), "same seed + same bots = same log, every time", font(FR, 16), MUTED)


def totals_at(rows, step):
    t = {}
    for r in rows[:step]:
        if r["winner"]:
            t[r["winner"]] = t.get(r["winner"], 0) + r["profit"]
    return t


def bot_card(d, x, label, seat, bid, cap, total, colour, winner, blurb):
    rr(d, [x, 252, x + 330, 540], PANEL2, GREEN if winner else LINE, width=3 if winner else 2)
    rr(d, [x + 70, 266, x + 260, 296], (22, 38, 63), LINE, radius=14)
    text(d, (x + 165, 272), f"SEAT {seat}" + (" · tie priority" if seat == "A" else ""), font(FB, 13), TEXT, "ma")
    text(d, (x + 165, 304), label, font(FB, 31), colour, "ma")
    # wrap blurb to two lines
    words, lines, cur = blurb.split(), [], ""
    for w in words:
        if d.textlength(cur + " " + w, font=font(FR, 14)) > 300 and cur:
            lines.append(cur); cur = w
        else:
            cur = (cur + " " + w).strip()
    lines.append(cur)
    for i, ln in enumerate(lines[:2]):
        text(d, (x + 165, 344 + i * 19), ln, font(FR, 14), MUTED, "ma")
    text(d, (x + 165, 374), bid if bid is not None else "pass", font(FM, 76), colour, "ma")
    text(d, (x + 165, 454), f"capacity left {cap} / 24", font(FR, 17), TEXT, "ma")
    rr(d, [x + 30, 482, x + 300, 496], (27, 44, 73), radius=8)
    if cap:
        rr(d, [x + 30, 482, x + 30 + 270 * cap / 24, 496], colour, radius=8)
    text(d, (x + 165, 504), f"total score {total}", font(FB, 19), TEXT, "ma")


def stage(d, rows, step):
    r = rows[step - 1]
    t = totals_at(rows, step)
    blurbs = {"Sprint v1": "Bids cost+1 to win volume before capacity runs out.",
              "Taktik v2": "Passes thin orders, undercuts margin bots at ceiling-2."}
    bot_card(d, 22, r["seatALabel"], "A", r["bidA"], r["capacityAfter"]["A"],
             t.get(r["seatA"], 0), CYAN, r["winnerSeat"] == "A", blurbs.get(r["seatALabel"], ""))
    bot_card(d, 928, r["seatBLabel"], "B", r["bidB"], r["capacityAfter"]["B"],
             t.get(r["seatB"], 0), PINK, r["winnerSeat"] == "B", blurbs.get(r["seatBLabel"], ""))
    rr(d, [372, 252, 908, 540], PANEL, LINE)
    text(d, (640, 268), f"LEG {r['leg']} OF 2 · ORDER {r['index']} OF 30 · STEP {step}/60", font(FB, 16), MUTED, "ma")
    text(d, (640, 296), f"size {r['order']['size']} units", font(FB, 54), TEXT, "ma")
    text(d, (640, 364), f"ceiling {r['order']['ceiling']} · cost {r['order']['cost']}", font(FB, 26), TEXT, "ma")
    text(d, (640, 402), "Sealed bids: lowest valid bid wins, earns bid − cost.", font(FR, 16), MUTED, "ma")
    rr(d, [402, 434, 878, 448], (27, 44, 73), radius=7)
    rr(d, [402, 434, 402 + 476 * step / 60, 448], GREEN, radius=7)
    rr(d, [392, 462, 888, 524], (11, 42, 34), (20, 83, 45), radius=12)
    why = r["why"]
    words, lines, cur = why.split(), [], ""
    for w in words:
        if d.textlength(cur + " " + w, font=font(FB, 17)) > 460 and cur:
            lines.append(cur); cur = w
        else:
            cur = (cur + " " + w).strip()
    lines.append(cur)
    for i, ln in enumerate(lines[:2]):
        text(d, (640, 472 + i * 24), ln, font(FB, 17), TEXT, "ma")
    return r


def order_rows(d, rows, step, y=560, count=5):
    rr(d, [22, y, 1258, y + 34 + count * 34], PANEL, LINE)
    cols = [(40, "LEG·#"), (150, "SIZE"), (250, "CEIL"), (350, "COST"),
            (470, "BID A"), (600, "BID B"), (740, "WINNER"), (1020, "PROFIT"), (1140, "CAP A/B")]
    for x, c in cols:
        text(d, (x, y + 9), c, font(FB, 13), MUTED)
    start = max(0, min(step - 3, 60 - count))
    for i, r in enumerate(rows[start:start + count]):
        yy = y + 38 + i * 34
        pos = (r["leg"] - 1) * 30 + r["index"]
        if pos == step:
            d.rectangle([24, yy - 3, 1256, yy + 29], fill=(22, 78, 99))
        vals = [f"L{r['leg']}·{r['index']}", r["order"]["size"], r["order"]["ceiling"],
                r["order"]["cost"], r["bidA"] if r["bidA"] is not None else "pass",
                r["bidB"] if r["bidB"] is not None else "pass",
                r["winnerLabel"] or "— nobody", f"+{r['profit']}" if r["profit"] else "0",
                f"{r['capacityAfter']['A']}/{r['capacityAfter']['B']}"]
        for (x, _), v in zip(cols, vals):
            text(d, (x, yy), v, font(FB if pos == step else FR, 17),
                 GREEN if x == 740 and r["winnerLabel"] else TEXT)


def controls(d, title, step_label):
    text(d, (22, 168), title, font(FB, 27))
    rr(d, [22, 206, 1258, 240], PANEL, LINE, radius=12)
    text(d, (40, 213), step_label, font(FB, 17), CYAN)


def save(img, name):
    OUT.mkdir(exist_ok=True)
    img.save(OUT / name, optimize=True)
    print(name, (OUT / name).stat().st_size)


def main():
    d = data()
    log, rows = d["log"], d["rows"]

    # 1 — Arena, live duel in progress (step 37)
    img = Image.new("RGB", (W, H), BG); dr = ImageDraw.Draw(img)
    header(dr, "Arena", log)
    controls(dr, "Arena — live duel, order by order",
             "Bot A  Taktik v2    Bot B  Sprint    Seed 42    [ Load duel ]  [ Step back ]  [ Play ]  [ Step fwd ]")
    stage(dr, rows, 37)
    order_rows(dr, rows, 37, y=556, count=5)
    text(dr, (22, 762), "Rules: 30 orders · 24 capacity · cost 3/unit · lowest valid bid wins · equal bids → Seat A · seats swapped for leg 2",
         font(FR, 15), MUTED)
    save(img, "1-arena.png")

    # 2 — Replay stepped to a specific order (step 18)
    img = Image.new("RGB", (W, H), BG); dr = ImageDraw.Draw(img)
    header(dr, "Replay", log)
    controls(dr, "Replay — from seed 42, scrub any order",
             f"Scrub 0–60  ·  final {log['scoreX']} – {log['scoreY']}  ·  winner {log['winnerLabel']}  ·  hash {log['hash']}")
    stage(dr, rows, 18)
    # scrub bar
    rr(dr, [22, 556, 1258, 574], (27, 44, 73), radius=9)
    rr(dr, [22, 556, 22 + 1236 * 18 / 60, 574], CYAN, radius=9)
    dr.ellipse([22 + 1236 * 18 / 60 - 13, 550, 22 + 1236 * 18 / 60 + 13, 580], fill=TEXT)
    order_rows(dr, rows, 18, y=592, count=4)
    text(dr, (22, 762), "Why won/lost is shown for every order — replay a loss move by move, deterministically.",
         font(FR, 15), MUTED)
    save(img, "2-replay.png")

    # 3 — Leaderboard
    img = Image.new("RGB", (W, H), BG); dr = ImageDraw.Draw(img)
    header(dr, "Leaderboard", log)
    text(dr, (22, 168), "Leaderboard — round-robin, every pair, both seat orders", font(FB, 27))
    text(dr, (22, 206), f"{d['matches']} duels · league seeds 101 & 202 · 3 pts per win, 1 per draw · avg score per duel",
         font(FR, 17), MUTED)
    rr(dr, [22, 242, 1258, 242 + 46 + 7 * 52], PANEL, LINE)
    cols = [(44, "#"), (100, "BOT"), (470, "W"), (560, "D"), (650, "L"),
            (760, "LEAGUE PTS"), (980, "AVG SCORE"), (1140, "DUELS")]
    for x, c in cols:
        text(dr, (x, 256), c, font(FB, 14), MUTED)
    for i, r in enumerate(d["leaderboard"]):
        yy = 296 + i * 52
        if i == 0:
            d_ = dr; d_.rectangle([24, yy - 6, 1256, yy + 42], fill=(22, 78, 99))
        vals = [i + 1, f"{r['name']} {r['version']}", r["wins"], r["draws"], r["losses"],
                r["points"], r["avgScore"], r["duels"]]
        for (x, _), v in zip(cols, vals):
            col = GREEN if x == 470 else RED if x == 650 else TEXT
            text(dr, (x, yy), v, font(FB, 23 if x == 100 else 21), col)
        # points bar
        rr(dr, [760, yy + 30, 760 + max(6, 180 * r["points"] / 60), yy + 38], CYAN, radius=4) if r["points"] else None
    yy = 242 + 46 + 7 * 52 + 18
    rr(dr, [22, yy, 1258, yy + 74], PANEL, LINE)
    text(dr, (40, yy + 12), "Volume (Sprint) burns capacity early; margin (Marge) harvests rich orders late;",
         font(FR, 17))
    text(dr, (40, yy + 40), "adaptive Taktik v2 prices scarcity and tops the table. Identical seeds = strategy, not luck.",
         font(FR, 17))
    save(img, "3-leaderboard.png")

    # 4 — Version comparison (+ developer strip)
    c = d["compare"]
    img = Image.new("RGB", (W, H), BG); dr = ImageDraw.Draw(img)
    header(dr, "Compare", log)
    text(dr, (22, 168), "Version comparison — same opponents, same seeds", font(FB, 27))
    rr(dr, [22, 206, 1258, 286], PANEL, LINE)
    text(dr, (40, 220), f"Taktik v1  {c['totalX']} pts ({c['winsX']} wins)   →   Taktik v2  {c['totalY']} pts ({c['winsY']} wins)",
         font(FB, 27))
    text(dr, (980, 216), f"+{c['diff']}", font(FM, 44), GREEN)
    text(dr, (40, 256), "vs Sprint · Marge · Zufall-fix on seeds 7 · 42 · 99 — every changed order is caused by the version change alone.",
         font(FR, 16), MUTED)
    # per-opponent mini table (left) + changed orders (right)
    rr(dr, [22, 300, 520, 300 + 40 + 3 * 42], PANEL, LINE)
    text(dr, (40, 312), "OPPONENT", font(FB, 13), MUTED)
    text(dr, (260, 312), "V1", font(FB, 13), MUTED)
    text(dr, (340, 312), "V2", font(FB, 13), MUTED)
    text(dr, (420, 312), "DIFF", font(FB, 13), MUTED)
    for i, p in enumerate(c["perOpponent"]):
        yy = 344 + i * 42
        text(dr, (40, yy), p["label"], font(FB, 19))
        text(dr, (260, yy), p["scoreX"], font(FR, 19))
        text(dr, (340, yy), p["scoreY"], font(FR, 19))
        text(dr, (420, yy), f"+{p['diff']}", font(FB, 19), GREEN)
    rr(dr, [540, 300, 1258, 300 + 40 + 6 * 42], PANEL, LINE)
    text(dr, (560, 312), f"ORDERS WHERE THE RESULT CHANGED ({c['changedTotal']} total, biggest first)",
         font(FB, 13), MUTED)
    for i, o in enumerate(c["changedOrders"][:6]):
        yy = 344 + i * 42
        xb = o["x"]["bid"] if o["x"]["bid"] is not None else "pass"
        yb = o["y"]["bid"] if o["y"]["bid"] is not None else "pass"
        text(dr, (560, yy), f"vs {o['label']} · seed {o['seed']} · L{o['leg']}·{o['index']} · size {o['size']}/ceil {o['ceiling']}",
             font(FR, 17))
        text(dr, (1010, yy), f"{xb}→{o['x']['profit']}  {yb}→{o['y']['profit']}", font(FR, 17))
        text(dr, (1180, yy), f"{o['delta']:+d}", font(FB, 18), GREEN if o["delta"] >= 0 else RED)
    # developer strip
    yy = 632
    rr(dr, [22, yy, 1258, yy + 132], (7, 16, 31), LINE)
    text(dr, (40, yy + 12), "Developer:  bid(state) → integer bid or null (pass)   ·   state = { size, ceiling, cost, capacityLeft, ordersLeft, rng }",
         font(FB, 17), CYAN)
    text(dr, (40, yy + 44), "Add your bot to BUILTIN_BOTS in game/src/builtin-bots.js — it joins Arena, Replay, Leaderboard & Compare.",
         font(FR, 16))
    text(dr, (40, yy + 74), "Export / import the full duel log as JSON (hash verified on import) to share an exact replay.",
         font(FR, 16))
    text(dr, (40, yy + 102), "Built-ins: " + " · ".join(d["bots"]), font(FR, 15), MUTED)
    save(img, "4-compare.png")


if __name__ == "__main__":
    main()
