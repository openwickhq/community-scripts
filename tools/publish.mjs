// Publishing an approved submission (the "publish" job: it may push to this repository, so it never
// runs a submitted script). The code comes from the issue itself, as GitHub's event gives it, and is
// checked again here by format. From the test job's result (out/result.json), which ran the code, only
// plain values are taken, and only when its fingerprint matches this code: the kind and a strategy's
// numbers. Writes scripts/<id>.js and index.json, and out/comment.md, out/commit.txt and, when it
// was published, out/published.json.
import fs from "node:fs";
import path from "node:path";
import { readSubmission, readIndex, writeIndex, readEvent, readJson, outDir, libraryDir, today, isMain } from "./lib.mjs";

const num = (v, max = 1e9) => (Number.isFinite(v) && Math.abs(v) <= max ? Math.round(v * 100) / 100 : null);

export function publish(event, result, { index = readIndex(), now = new Date() } = {}) {
  const issue = event?.issue;
  if (!issue) throw new Error("No issue in the event");
  const author = issue.user?.login || "";
  const sub = readSubmission(issue.body, { author, index });
  const refuse = (why) => ({ ok: false, comment: `**It wasn't published:** ${why}\n\nThe approved label was taken off. Edit the issue to fix it, and the checks run again.` });
  if (sub.problems.length) return refuse(sub.problems.join(" "));
  if (!result?.ok) return refuse("its checks didn't pass.");
  if (result.sha256 !== sub.sha256 || result.issue !== issue.number || result.id !== sub.id)
    return refuse("the checks ran on other code than the issue has now. The issue may have been edited during the run.");

  const kind = result.kind === "strategy" ? "strategy" : "indicator";
  const s = kind === "strategy" && result.stats && typeof result.stats === "object" ? result.stats : null;
  const prev = sub.existing;
  const entry = {
    id: sub.id,
    name: sub.name,
    kind,
    author,
    version: prev ? prev.version + 1 : 1,
    sha256: sub.sha256,
    description: sub.description,
    tags: sub.tags,
    created: prev?.created || today(now),
    updated: today(now),
    likes: prev?.likes || 0,
    // Likes stay with the script's first issue.
    issue: prev?.issue || issue.number,
    lines: sub.code.split("\n").length,
    ...(s ? { stats: { data: String(s.data || "").slice(0, 60), netPct: num(s.netPct), trades: num(s.trades), winPct: num(s.winPct), maxDrawdownPct: num(s.maxDrawdownPct), profitFactor: num(s.profitFactor) } } : {}),
  };
  const dir = libraryDir();
  fs.mkdirSync(path.join(dir, "scripts"), { recursive: true });
  fs.writeFileSync(path.join(dir, "scripts", `${entry.id}.js`), sub.code);
  index.scripts = index.scripts.filter((e) => e.id !== entry.id).concat(entry);
  writeIndex(index);
  const link = `${process.env.GITHUB_SERVER_URL || "https://github.com"}/${process.env.GITHUB_REPOSITORY || "openwickhq/community-scripts"}/blob/main/scripts/${entry.id}.js`;
  return {
    ok: true,
    entry,
    commit: prev ? `Update ${entry.id} to version ${entry.version}` : `Add ${entry.id}`,
    comment: `**Published** as [\`${entry.id}\`](${link}), version ${entry.version}${prev ? ` (an update; likes stay on #${entry.issue})` : ""}. It shows in OpenWick's community library within the hour.\n\nThank you for sharing it. A thumbs-up on ${prev ? `#${entry.issue}` : "this issue"} is a like.`,
  };
}

if (isMain(import.meta.url)) {
  const out = outDir();
  const r = publish(readEvent(), readJson(path.join(out, "result.json"), null));
  fs.writeFileSync(path.join(out, "comment.md"), r.comment + "\n");
  if (r.ok) {
    fs.writeFileSync(path.join(out, "commit.txt"), r.commit + "\n");
    fs.writeFileSync(path.join(out, "published.json"), JSON.stringify(r.entry));
  }
  console.log(r.ok ? r.commit : r.comment);
}
