// Replay + duel-log JSON export/import. Import validates the shape and
// recomputes the hash, so a tampered or truncated log is reported, not trusted.
import { duelLogHash, flatRows } from "./duel-engine.js";

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  let log;
  try { log = JSON.parse(text); } catch { return { ok: false, error: "Not valid JSON." }; }
  if (!log || log.format !== "botarena-duel-log/v1") return { ok: false, error: "Missing format botarena-duel-log/v1." };
  if (!Array.isArray(log.legs) || log.legs.length !== 2) return { ok: false, error: "Log must have exactly 2 legs (seats swapped)." };
  for (const leg of log.legs) {
    if (!Array.isArray(leg.rows) || leg.rows.length !== 30) return { ok: false, error: "Each leg must have 30 order rows." };
  }
  const recomputed = duelLogHash(log);
  return { ok: true, log, hashMatches: recomputed === log.hash, recomputed };
}

export function replayStep(log, step) {
  const rows = flatRows(log);
  const clamped = Math.max(0, Math.min(rows.length, step));
  return {
    step: clamped,
    total: rows.length,
    current: clamped > 0 ? rows[clamped - 1] : null,
    shown: rows.slice(0, clamped),
    done: clamped === rows.length,
  };
}

export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "botarena-" + log.botX + "-vs-" + log.botY + "-seed-" + log.seed + ".json";
  a.click();
  URL.revokeObjectURL(url);
}
