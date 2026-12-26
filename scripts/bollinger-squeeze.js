// Bollinger squeeze: small blue dots under the candles mark bars where the Bollinger Bands sit
// inside the Keltner Channel, a quiet market; where they stop, the squeeze has ended. The histogram
// is the close's distance from the middle of the recent range, smoothed with a linear regression:
// above zero and rising is upward pressure, below zero and falling is downward pressure. A squeeze
// that ends often comes before a bigger move; the histogram suggests its direction. Alerts can use
// the hidden "Squeeze on" and "Squeeze ended" signals (1 or 0).
export default {
  name: "Bollinger squeeze",
  overlay: false,
  inputs: [
    { key: "length", label: "Length", type: "int", default: 20, min: 2, max: 200 },
    { key: "bbMult", label: "Bollinger width", type: "float", default: 2, min: 0.5, max: 5 },
    { key: "kcMult", label: "Keltner width", type: "float", default: 1.5, min: 0.5, max: 5 },
  ],
  outputs: [
    { key: "momentum", label: "Momentum", kind: "histogram", color: "#089981" },
    { key: "squeeze", label: "Squeeze on", hidden: true },
    { key: "fired", label: "Squeeze ended", hidden: true },
  ],
  calc(bars, p, ta) {
    const close = ta.source(bars, "close");
    const high = ta.source(bars, "high"), low = ta.source(bars, "low");
    const basis = ta.sma(close, p.length);
    const dev = ta.stdev(close, p.length);
    const range = ta.sma(ta.tr(bars), p.length);
    const inside = bars.map((_, i) => {
      if (!Number.isFinite(dev[i]) || !Number.isFinite(range[i])) return null;
      return p.bbMult * dev[i] < p.kcMult * range[i];
    });
    const hi = ta.highest(high, p.length), lo = ta.lowest(low, p.length);
    const offset = close.map((c, i) => c - ((hi[i] + lo[i]) / 2 + basis[i]) / 2);
    const momentum = ta.linreg(offset, p.length, 0);
    const colors = momentum.map((m, i) => {
      const prev = momentum[i - 1];
      if (m >= 0) return m >= prev ? "#089981" : "#9be0cf";
      return m <= prev ? "#f23645" : "#f7a9b0";
    });
    const fired = inside.map((v, i) => (i > 0 && v === false && inside[i - 1] === true ? 1 : 0));
    const squeeze = inside.map((v) => (v === null ? NaN : v ? 1 : 0));
    const markers = bars.filter((_, i) => inside[i]).map((b) => ({ time: b.time, position: "belowBar", shape: "circle", color: "#2962ff" }));
    return { momentum, squeeze, fired, colors, markers };
  },
};