import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ow-library-"));
process.env.OW_LIBRARY_DIR = dir;
fs.writeFileSync(path.join(dir, "index.json"), '{ "scripts": [] }\n');
const lib = await import("./lib.mjs");
const { check } = await import("./check.mjs");
const { commentFor, plain } = await import("./comment.mjs");
const { publish } = await import("./publish.mjs");
const { countLikes } = await import("./likes.mjs");
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const STRATEGY = `// Long while the fast EMA is above the slow one.
export default {
  name: "EMA trend",
  overlay: true,
  inputs: [{ key: "fast", label: "Fast", type: "int", default: 20 }, { key: "slow", label: "Slow", type: "int", default: 50 }],
  outputs: [{ key: "position", label: "Position", hidden: true }],
  strategy: { initialCapital: 10000, feePct: 0.1 },
  calc(bars, p, ta) {
    const c = bars.map((b) => b.close), f = ta.ema(c, p.fast), s = ta.ema(c, p.slow);
    return { position: c.map((_, i) => (f[i] > s[i] ? 1 : 0)) };
  },
};`;
// The body GitHub writes for an issue made with publish.yml.
const body = ({ name = "EMA trend", description = "Long above the slow EMA.", tags = "trend, EMA", code = STRATEGY, agreed = true } = {}) =>
  `### Name\n\n${name}\n\n### Description\n\n${description}\n\n### Tags\n\n${tags || "_No response_"}\n\n### Code\n\n\`\`\`javascript\n${code}\n\`\`\`\n\n### License\n\n- [${agreed ? "X" : " "}] I wrote this script or may share it, and I publish it under the MIT License.`;
const event = (b, { number = 7, login = "alice" } = {}) => ({ action: "opened", issue: { number, body: b, user: { login }, labels: [{ name: "publish" }], state: "open" } });

test("the form's fields are read as GitHub writes them", () => {
  const f = lib.parseIssue(body({ tags: "" }).replace(/\n/g, "\r\n"));
  assert.equal(f.name, "EMA trend");
  assert.equal(f.tags, "");
  assert.equal(f.code, STRATEGY);
  assert.equal(f.agreed, true);
  assert.equal(lib.slug("RSI Divergence (2)!"), "rsi-divergence-2");
  assert.equal(lib.slug("!!!"), null);
  assert.deepEqual(lib.cleanTags("Trend, trend <b>x</b>, a b c d e f g"), ["trend", "x", "a", "b", "c", "d"]);
});

test("a submission is refused for the format, the license box or a name another author has", () => {
  const index = { scripts: [{ id: "ema-trend", author: "bob", version: 1 }] };
  const one = (b, author = "alice", i = { scripts: [] }) => lib.readSubmission(b, { author, index: i }).problems.join(" ");
  assert.equal(one(body()), "");
  assert.match(one(body({ agreed: false })), /MIT License/);
  assert.match(one(body({ code: 'import x from "node:fs";\n' + STRATEGY })), /import/);
  assert.match(one(body({ name: "" })), /needs a name/);
  assert.match(one(body(), "alice", index), /taken by another author/);
  const own = lib.readSubmission(body(), { author: "Bob", index });
  assert.deepEqual([own.problems, own.existing?.id], [[], "ema-trend"]);
});

test("a script runs only in the locked runner, and is stopped when it misbehaves", async () => {
  const { bars } = lib.fixture();
  const ok = await lib.runScript(STRATEGY, bars);
  assert.equal(ok.ok, true);
  assert.equal(ok.meta.kind, "strategy");
  assert.ok(ok.stats.trades > 0);
  const probe = `const got = [];
const t = (k, f) => { try { if (f()) got.push(k); } catch {} };
t("process", () => globalThis.process); t("fetch", () => globalThis.fetch); t("eval", () => globalThis.eval);
t("Function", () => globalThis.Function); t("constructor", () => (() => 1).constructor);
t("async", () => Object.getPrototypeOf(async function () {}).constructor); t("wasm", () => globalThis.WebAssembly);
export default { name: got.join(",") || "none", outputs: [{ key: "value" }], calc(bars) { return { value: bars.map((b) => b.close) }; } };`;
  assert.equal((await lib.runScript(probe, bars)).meta.name, "none");
  const loop = await lib.runScript('export default { name: "x", outputs: [{ key: "value" }], calc() { for (;;) {} } };', bars, { timeoutMs: 1500 });
  assert.match(loop.error, /more than 2 seconds|more than 1 seconds|stopped/);
  const noisy = await lib.runScript('console.log("{\\"ok\\":true}"); export default { name: "x", outputs: [{ key: "value" }], calc() { throw new Error("broken"); } };', bars);
  // A line it prints that looks like an answer isn't taken for one.
  assert.equal(noisy.ok, false);
  assert.match(noisy.error, /broken/);
});

test("check, comment and publish: a new script, then an update by its author", async () => {
  const r = await check(event(body()));
  assert.equal(r.ok, true, r.problems.join(" "));
  assert.deepEqual([r.id, r.kind, r.version, r.update], ["ema-trend", "strategy", 1, false]);
  assert.match(commentFor(r).body, /The checks passed/);
  assert.deepEqual(commentFor(r).add, ["checks-passed"]);

  const p = publish(event(body()), r, { now: new Date("2027-01-05T10:00:00Z") });
  assert.equal(p.ok, true, p.comment);
  const index = lib.readIndex();
  const e = index.scripts[0];
  assert.deepEqual([e.id, e.author, e.version, e.issue, e.created, e.kind, e.likes], ["ema-trend", "alice", 1, 7, "2027-01-05", "strategy", 0]);
  const file = fs.readFileSync(path.join(dir, "scripts", "ema-trend.js"), "utf8");
  assert.equal(lib.sha256(file), e.sha256, "the file is byte for byte what was checked");
  assert.ok(e.stats.trades > 0);

  // An update by the same author, from a new issue: version 2, likes and the first issue kept.
  index.scripts[0].likes = 4;
  lib.writeIndex(index);
  const v2 = STRATEGY.replace("default: 50", "default: 60");
  const r2 = await check(event(body({ code: v2 }), { number: 12 }));
  const p2 = publish(event(body({ code: v2 }), { number: 12 }), r2, { now: new Date("2027-02-01T10:00:00Z") });
  assert.equal(p2.ok, true, p2.comment);
  const e2 = lib.readIndex().scripts[0];
  assert.deepEqual([e2.version, e2.issue, e2.likes, e2.created, e2.updated], [2, 7, 4, "2027-01-05", "2027-02-01"]);

  // Someone else can't take the name.
  const r3 = await check(event(body(), { number: 13, login: "mallory" }));
  assert.equal(r3.ok, false);
  assert.match(commentFor(r3).body, /taken by another author/);
});

test("publishing refuses code other than what was checked, and checks that didn't pass", async () => {
  const r = await check(event(body({ name: "Other" }), { number: 20 }));
  const edited = body({ name: "Other", code: STRATEGY.replace("0.1", "0.2") });
  assert.match(publish(event(edited, { number: 20 }), r).comment, /other code/);
  assert.match(publish(event(body({ name: "Other" }), { number: 21 }), r).comment, /other code/);
  assert.match(publish(event(body({ name: "Other" }), { number: 20 }), { ...r, ok: false }).comment, /didn't pass/);
  assert.equal(lib.readIndex().scripts.some((e) => e.id === "other"), false);
});

test("comments show untrusted text plainly", () => {
  assert.equal(plain("@octocat [click](https://x.y) <img src=x> `code` **b** www.evil.io"), "octocat clickhttps x.y img src=x code b www evil.io");
  const c = commentFor({ ok: false, problems: ["The name \"@everyone\" is taken"] }, { edited: true });
  assert.ok(!c.body.includes("@everyone"));
  assert.deepEqual(c.remove, ["checks-passed", "approved"]);
  assert.match(commentFor(null).body, /didn't finish/);
});

test("likes are the thumbs-up count on each script's first issue", async () => {
  const fetcher = async (url) => ({ ok: true, json: async () => ({ reactions: { "+1": url.endsWith("/7") ? 9 : 0 } }) });
  assert.equal(await countLikes({ repo: "o/r", fetcher }), 1);
  assert.equal(lib.readIndex().scripts.find((e) => e.id === "ema-trend").likes, 9);
  assert.equal(await countLikes({ repo: "o/r", fetcher }), 0);
});
