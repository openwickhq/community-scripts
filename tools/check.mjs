// The checks on a submission (the "test" job: no token, no secrets). Reads the issue from the GitHub
// event, checks the form and the code's format, runs the script on the library's test data in the
// locked runner, and writes out/result.json for the next job, which comments or publishes.
//   node tools/check.mjs            (GITHUB_EVENT_PATH names the event; OW_APP_DIR a copy of OpenWick)
import path from "node:path";
import { readSubmission, runScript, fixture, readIndex, readEvent, outDir, writeJson, isMain } from "./lib.mjs";

export async function check(event, { index = readIndex(), timeoutMs } = {}) {
  const issue = event?.issue;
  if (!issue) throw new Error("No issue in the event");
  const author = issue.user?.login || "";
  const sub = readSubmission(issue.body, { author, index });
  const result = {
    issue: issue.number,
    author,
    id: sub.id,
    name: sub.name,
    sha256: sub.sha256,
    lines: sub.code.split("\n").length,
    update: !!sub.existing,
    version: sub.existing ? sub.existing.version + 1 : 1,
    problems: [...sub.problems],
    kind: null,
    stats: null,
    outputs: [],
    data: null,
  };
  if (!sub.description) result.problems.push("Add a description: what the script shows or trades, and how to read it.");
  if (!sub.problems.length) {
    const { name, bars } = fixture();
    const run = await runScript(sub.code, bars, { timeoutMs });
    if (!run.ok) result.problems.push(`On the test data: ${run.error}`);
    else {
      result.kind = run.meta.kind === "strategy" ? "strategy" : "indicator";
      result.outputs = run.outputs;
      result.ms = run.ms;
      if (!run.outputs.some((o) => o.values > 0)) result.problems.push("On the test data, every output is empty.");
      if (run.stats) result.stats = { data: name, ...run.stats };
      result.data = name;
    }
  }
  result.ok = !result.problems.length;
  return result;
}

if (isMain(import.meta.url)) {
  const result = await check(readEvent());
  writeJson(path.join(outDir(), "result.json"), result);
  console.log(result.ok ? `Passed: ${result.id} version ${result.version}` : `Needs changes:\n- ${result.problems.join("\n- ")}`);
}
