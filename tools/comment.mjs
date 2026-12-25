// The comment on a submission after its checks (the "report" job, which may write to issues but runs
// no submitted code). Reads out/result.json from the test job and writes out/comment.md, plus
// out/labels.txt: the labels to add, then to remove ("+checks-passed -needs-changes").
// Everything taken from the result is treated as untrusted text: no markup, links or mentions.
import fs from "node:fs";
import path from "node:path";
import { readJson, outDir, isMain } from "./util.mjs";

// Plain text that can't become markup, a link (addresses lose their "://"), a mention or a code fence.
export const plain = (v, max = 300) =>
  String(v ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").replace(/[`<>[\]()*_~|#!@\\]/g, "").replace(/:\/\//g, " ").replace(/\bwww\./gi, "www ").replace(/\s+/g, " ").trim().slice(0, max);
const num = (v) => (Number.isFinite(v) ? v : null);
const pct = (v) => (num(v) == null ? "–" : `${v > 0 ? "+" : ""}${v}%`);

export function commentFor(result, { edited = false } = {}) {
  if (!result || typeof result !== "object") return { body: "The checks didn't finish, so there's no result to show. A maintainer will look at the run.", add: ["needs-changes"], remove: ["checks-passed"] };
  const lines = [];
  if (result.ok) {
    lines.push(`**The checks passed.** This would be listed as \`${plain(result.id, 64)}\`, version ${num(result.version) ?? 1}${result.update ? ", an update of your script" : ""}.`);
    lines.push("", `- Kind: ${result.kind === "strategy" ? "strategy" : "indicator"}`, `- Lines of code: ${num(result.lines) ?? "–"}`);
    const outs = (Array.isArray(result.outputs) ? result.outputs : []).slice(0, 12).map((o) => `${plain(o.key, 40)} (${num(o.values) ?? 0} values)`);
    if (outs.length) lines.push(`- Outputs on the test data: ${outs.join(", ")}`);
    const s = result.stats;
    if (s && typeof s === "object")
      lines.push("", `On the library's test data (${plain(s.data, 60)}): net result ${pct(num(s.netPct))}, ${num(s.trades) ?? 0} trades, ${num(s.winPct) == null ? "–" : `${s.winPct}%`} winning, largest fall ${num(s.maxDrawdownPct) == null ? "–" : `${s.maxDrawdownPct}%`}, profit factor ${num(s.profitFactor) ?? "–"}.`);
    lines.push("", "A maintainer reads the code next and publishes it with the approved label. Editing the issue runs the checks again.");
  } else {
    lines.push("**It needs a change before it can be published:**", "");
    for (const p of (Array.isArray(result.problems) ? result.problems : []).slice(0, 10)) lines.push(`- ${plain(p)}`);
    lines.push("", "Edit the issue to fix it, and the checks run again.");
  }
  if (edited) lines.push("", "The issue was edited, so any earlier approval was taken off.");
  return { body: lines.join("\n"), add: [result.ok ? "checks-passed" : "needs-changes"], remove: [result.ok ? "needs-changes" : "checks-passed", ...(edited ? ["approved"] : [])] };
}

if (isMain(import.meta.url)) {
  const out = outDir();
  const result = readJson(path.join(out, "result.json"), null);
  const c = commentFor(result, { edited: process.env.OW_ACTION === "edited" });
  fs.writeFileSync(path.join(out, "comment.md"), c.body + "\n");
  fs.writeFileSync(path.join(out, "labels.txt"), [...c.add.map((l) => `+${l}`), ...c.remove.map((l) => `-${l}`)].join(" ") + "\n");
}
