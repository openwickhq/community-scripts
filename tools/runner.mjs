// Runs one submitted script, and nothing else. Started by lib.mjs runScript under Node's permission
// model (no network, processes, workers or file writes; reads only OpenWick's indicator code and this
// file). Input on stdin: { code, bars }. Output: one JSON line marked with OW_NONCE.
//
// Before the script's first line, this file takes what it needs (OpenWick's indicator and backtest
// code, a way to print its answer) and then removes the rest from the script's reach: process, the
// network classes, eval, the Function constructors (so no code can be made from strings, which also
// closes off import() built at run time), WebAssembly and timers. The permission model is the hard
// boundary; this just leaves the script less to work with.
const nonce = process.env.OW_NONCE;
const lib = process.env.OW_LIB;
const write = process.stdout.write.bind(process.stdout);
const exit = process.exit.bind(process);
const answer = (v) => {
  write(`\n${JSON.stringify({ ...v, nonce })}\n`, () => exit(0));
};

let input = "";
for await (const chunk of process.stdin) input += chunk;
const { code, bars } = JSON.parse(input);

const ind = await import(new URL(`file://${lib}/indicators.js`).href);
const { backtest } = await import(new URL(`file://${lib}/backtest.js`).href);
const moduleUrl = `data:text/javascript;base64,${Buffer.from(code, "utf8").toString("base64")}`;

// ---- lockdown ----
delete process.env.OW_NONCE;
for (const name of ["process", "fetch", "WebSocket", "EventSource", "XMLHttpRequest", "Request", "Response", "Headers", "FormData", "Blob", "File", "BroadcastChannel", "MessageChannel", "MessagePort", "Worker", "SharedArrayBuffer", "Atomics", "WebAssembly", "eval", "Function", "Buffer", "require", "module", "navigator", "crypto", "caches", "localStorage", "sessionStorage", "setInterval", "setImmediate", "queueMicrotask", "structuredClone", "performance"]) {
  try {
    delete globalThis[name];
  } catch {}
  if (name in globalThis) try { globalThis[name] = undefined; } catch {}
}
for (const f of [function () {}, async function () {}, function* () {}, async function* () {}]) {
  try {
    Object.defineProperty(Object.getPrototypeOf(f), "constructor", { value: undefined, writable: false, configurable: false });
  } catch {}
}

// ---- run ----
try {
  const mod = await import(moduleUrl);
  const def = mod.default;
  if (!def || typeof def !== "object") throw new Error("The script must `export default { ... }`.");
  const full = ind.registerIndicator({ ...def, id: "submission", group: "Community" });
  const params = ind.defaults("submission");
  const t0 = Date.now();
  const res = ind.compute("submission", bars, params);
  const ms = Date.now() - t0;
  const outputs = full.outputs.filter((o) => Array.isArray(res?.[o.key])).map((o) => ({ key: o.key, values: res[o.key].filter(Number.isFinite).length }));
  if (!outputs.length) throw new Error("calc() returned none of the outputs it declares.");
  let stats = null;
  if (full.strategy) {
    if (!Array.isArray(res.position)) throw new Error("A strategy's calc() must return `position`: 1 long, 0 flat or -1 short for each bar.");
    const keys = ["initialCapital", "positionPct", "feePct", "slippagePct", "spreadPct", "stopLossPct", "takeProfitPct", "trailingStopPct", "maxBarsInTrade", "intrabar", "exitMatch"];
    const settings = Object.fromEntries(Object.entries(full.strategy).filter(([k]) => keys.includes(k)));
    const s = backtest(bars, {
      ...settings,
      indicators: { signal: { id: "submission", params, output: "position" } },
      entryLong: [{ left: "signal", op: ">", right: 0 }],
      exitLong: [{ left: "signal", op: "<=", right: 0 }],
      entryShort: [{ left: "signal", op: "<", right: 0 }],
      exitShort: [{ left: "signal", op: ">=", right: 0 }],
    }).stats;
    stats = { netPct: s.netProfitPct, trades: s.totalTrades, winPct: s.winRatePct, maxDrawdownPct: s.maxDrawdownPct, profitFactor: s.profitFactor };
  }
  answer({
    ok: true,
    ms,
    meta: { name: String(full.name || ""), kind: full.strategy ? "strategy" : "indicator", overlay: !!full.overlay, inputs: full.inputs.length, outputs: full.outputs.length },
    outputs,
    stats,
  });
} catch (e) {
  answer({ ok: false, error: String(e?.message || e).slice(0, 500) });
}
