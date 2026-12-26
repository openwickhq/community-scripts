// Donchian breakout: a long-only trend strategy. It buys when the close goes above the highest high of
// the last 20 bars and sells when the close goes below the lowest low of the last 10. It's out of the
// market most of the time and loses on many small false breakouts, and makes its money on the few long
// trends. The channel lines are drawn on the chart.
export default {
  name: "Donchian breakout",
  overlay: true,
  strategy: { initialCapital: 10000, positionPct: 100, feePct: 0.1, slippagePct: 0.05 },
  inputs: [
    { key: "entry", label: "Breakout bars", type: "int", default: 20, min: 2, max: 200 },
    { key: "exit", label: "Exit bars", type: "int", default: 10, min: 2, max: 200 },
  ],
  outputs: [
    { key: "upper", label: "Breakout level", color: "#089981" },
    { key: "lower", label: "Exit level", color: "#f23645" },
    { key: "position", label: "Position", hidden: true },
  ],
  calc(bars, p, ta) {
    // The levels come from the bars before this one, so a close can go above them.
    const hi = ta.highest(ta.source(bars, "high"), p.entry);
    const lo = ta.lowest(ta.source(bars, "low"), p.exit);
    const upper = bars.map((_, i) => (i > 0 ? hi[i - 1] : NaN));
    const lower = bars.map((_, i) => (i > 0 ? lo[i - 1] : NaN));
    const position = [];
    let pos = 0;
    for (let i = 0; i < bars.length; i++) {
      if (!Number.isFinite(upper[i]) || !Number.isFinite(lower[i])) {
        position.push(NaN);
        continue;
      }
      if (pos === 0 && bars[i].close > upper[i]) pos = 1;
      else if (pos === 1 && bars[i].close < lower[i]) pos = 0;
      position.push(pos);
    }
    return { upper, lower, position };
  },
};