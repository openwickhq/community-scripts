// NR7 and inside bars: marks bars whose high-to-low range is the narrowest of the last 7 (NR7), and
// inside bars, whose high and low both sit within the bar before. Both are quiet bars, and a move out
// of their range is often watched as a breakout. An orange dot marks an NR7 bar and a grey square an
// inside bar. Alerts can use the hidden NR7 and Inside signals (1 on a marked bar, 0 otherwise).
export default {
  name: "NR7 and inside bars",
  overlay: true,
  inputs: [{ key: "lookback", label: "Narrowest of", type: "int", default: 7, min: 3, max: 50 }],
  outputs: [
    { key: "nr", label: "NR7", hidden: true },
    { key: "inside", label: "Inside", hidden: true },
  ],
  calc(bars, p) {
    const range = bars.map((b) => b.high - b.low);
    const nr = bars.map((_, i) => {
      if (i < p.lookback - 1) return NaN;
      for (let j = i - p.lookback + 1; j < i; j++) if (range[j] <= range[i]) return 0;
      return 1;
    });
    const inside = bars.map((b, i) => (i === 0 ? NaN : b.high <= bars[i - 1].high && b.low >= bars[i - 1].low ? 1 : 0));
    const markers = [];
    bars.forEach((b, i) => {
      if (nr[i] === 1) markers.push({ time: b.time, position: "aboveBar", shape: "circle", color: "#f7a600" });
      else if (inside[i] === 1) markers.push({ time: b.time, position: "aboveBar", shape: "square", color: "#787b86" });
    });
    return { nr, inside, markers };
  },
};