// 52-week range: where today's close sits between the lowest low and the highest high of the past
// year, from 0% (at the low) to 100% (at the high). Readings near
// 100% are stocks at or close to new highs; near 0%, close to new lows. Counts trading days, so it
// works the same on stocks (252 days) and crypto (set the length to 365). Meant for daily charts. The
// distance below the high, in %, is a hidden output for alerts.
export default {
  name: "52-week range",
  overlay: false,
  inputs: [{ key: "length", label: "Days in a year", type: "int", default: 252, min: 20, max: 400 }],
  outputs: [
    { key: "position", label: "Position in range %", color: "#2962ff", lineWidth: 2 },
    { key: "fromHigh", label: "Below the high %", hidden: true },
  ],
  levels: [0, 50, 100],
  calc(bars, p, ta) {
    const hi = ta.highest(ta.source(bars, "high"), p.length);
    const lo = ta.lowest(ta.source(bars, "low"), p.length);
    const position = bars.map((b, i) => (hi[i] > lo[i] ? ((b.close - lo[i]) / (hi[i] - lo[i])) * 100 : NaN));
    const fromHigh = bars.map((b, i) => (hi[i] > 0 ? ((b.close - hi[i]) / hi[i]) * 100 : NaN));
    return { position, fromHigh };
  },
};