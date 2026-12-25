// Shared by the library's tools. None of this runs a submitted script: only runner.mjs does, in a
// locked process (see runScript).
//
// The rules for a script's code and text come from OpenWick itself (public/lib/script-check.js), so
// the library and the app always agree. The workflows check OpenWick out into .app; elsewhere set
// OW_APP_DIR to a copy of the app.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { REPO_ROOT, sha256, readJson } from "./util.mjs";

export * from "./util.mjs";
export const APP = path.resolve(process.env.OW_APP_DIR || path.join(REPO_ROOT, ".app"));
export const APP_LIB = path.join(APP, "public", "lib");
export const { scriptProblems, cleanText, cleanId, MAX_SCRIPT_BYTES } = await import(pathToFileURL(path.join(APP_LIB, "script-check.js")).href);

// A script's id from its name: "RSI Divergence 2" -> "rsi-divergence-2".
export function slug(name) {
  const s = String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64).replace(/-+$/, "");
  return cleanId(s);
}

// The fields of an issue made with the publish or report form. GitHub writes each as
// "### Label\n\nvalue", with "_No response_" for an empty one and a fenced block for the code.
export function parseIssue(body) {
  const out = {};
  const parts = String(body || "").replace(/\r\n/g, "\n").split(/^### /m).slice(1);
  for (const part of parts) {
    const nl = part.indexOf("\n");
    const label = (nl < 0 ? part : part.slice(0, nl)).trim().toLowerCase();
    let value = (nl < 0 ? "" : part.slice(nl + 1)).trim();
    if (value === "_No response_") value = "";
    out[label] = value;
  }
  const fenced = /^```[a-z]*\n([\s\S]*)\n```$/.exec(out.code || "");
  return {
    name: out.name || "",
    description: out.description || "",
    tags: out.tags || "",
    code: fenced ? fenced[1] : out.code || "",
    agreed: /- \[x\]/i.test(out.license || ""),
    script: out.script || "",
    reason: out.reason || "",
  };
}

export const cleanTags = (s) =>
  String(s || "").split(/[,\s]+/).map((t) => cleanText(t, 20).toLowerCase()).filter(Boolean).filter((t, i, a) => a.indexOf(t) === i).slice(0, 6);

// A submission as the library would list it, or the reasons it can't be. Doesn't run the code.
// `index` is the current index.json; `author` is the GitHub login of whoever opened the issue.
export function readSubmission(body, { author, index }) {
  const f = parseIssue(body);
  const problems = [];
  const name = cleanText(f.name, 60);
  const id = slug(name);
  if (!name) problems.push("The script needs a name.");
  else if (!id) problems.push("The name needs at least one letter or digit.");
  if (!f.agreed) problems.push("Tick the box that you may share the script under the MIT License.");
  problems.push(...scriptProblems(f.code));
  const existing = id ? (index.scripts || []).find((e) => e.id === id) : null;
  if (existing && existing.author.toLowerCase() !== String(author).toLowerCase())
    problems.push(`The name "${name}" is taken by another author's script. Choose another name.`);
  return {
    problems,
    id,
    name,
    code: f.code,
    sha256: sha256(f.code),
    description: cleanText(f.description, 600, { lines: true }),
    tags: cleanTags(f.tags),
    existing,
  };
}

// The fixed test data strategies are backtested on.
export function fixture() {
  const f = readJson(path.join(REPO_ROOT, "tools", "fixtures", "btc-1d.json"));
  return { name: f.name, bars: f.bars.map(([time, open, high, low, close, volume]) => ({ time, open, high, low, close, volume })) };
}

// Runs a submitted script on bars, in a separate Node process that can't reach the network, start
// processes or workers, write files, or read any file but OpenWick's indicator code and the runner
// (Node's permission model), with 512 MB of memory and a time limit. Resolves to the runner's
// answer: { ok, meta, outputs, stats, ms } or { ok: false, error }.
export function runScript(code, bars, { timeoutMs = 15000 } = {}) {
  const runner = path.join(REPO_ROOT, "tools", "runner.mjs");
  const nonce = crypto.randomBytes(16).toString("hex");
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--permission", `--allow-fs-read=${APP_LIB}${path.sep}*`, `--allow-fs-read=${runner}`, "--max-old-space-size=512", runner], {
      env: { OW_LIB: APP_LIB, OW_NONCE: nonce, PATH: "" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let out = "", err = "", done = false;
    const finish = (v) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.kill("SIGKILL");
      resolve(v);
    };
    const timer = setTimeout(() => finish({ ok: false, error: `It ran for more than ${Math.round(timeoutMs / 1000)} seconds, so it was stopped.` }), timeoutMs);
    child.stdout.on("data", (d) => {
      out += d;
      if (out.length > 4e6) finish({ ok: false, error: "It printed too much output." });
    });
    child.stderr.on("data", (d) => (err = (err + d).slice(-2000)));
    child.on("error", (e) => finish({ ok: false, error: e.message }));
    child.on("close", () => {
      const line = out.split("\n").reverse().find((l) => l.includes(nonce));
      // The process's own error output isn't passed on: the script can write to it.
      if (!line) return finish({ ok: false, error: /heap out of memory|allocation failed/i.test(err) ? "It used more than 512 MB of memory, so it was stopped." : "The script stopped without an answer." });
      try {
        const r = JSON.parse(line);
        delete r.nonce;
        finish(r);
      } catch {
        finish({ ok: false, error: "The script's answer couldn't be read." });
      }
    });
    child.stdin.end(JSON.stringify({ code, bars }));
  });
}
