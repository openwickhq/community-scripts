// RSI(2) pullback: a long-only mean-reversion strategy. In an uptrend (close above its 200-bar average)
// it buys after a sharp short dip, when the 2-bar RSI falls below 10, and sells when the close gets back
// above its 5-bar average. Trades are short and frequent; a long downtrend keeps it out. Fees matter a
// lot at this pace, so set them to what you pay.
export default {
  name: "RSI(2) pullback",
  overlay: false,
  strategy: { initialCapital: 10000, positionPct: 100, feePct: 0.1, slippagePct: 0.05 },
  inputs: [
    { key: "rsiLength", label: "RSI length", type: "int", default: 2, min: 2, max: 20 },
    { key: "buyBelow", label: "Buy below RSI", type: "float", default: 10, min: 1, max: 50 },
    { key: "trend", label: "Trend average", type: "int", default: 200, min: 20, max: 400 },
    { key: "exitLength", label: "Exit average", type: "int", default: 5, min: 2, max: 50 },
  ],
  outputs: [
    { key: "rsi", label: "RSI", color: "#7e57c2" },
    { key: "position", label: "Position", hidden: true },
  ],
  levels: [10, 90],
  calc(bars, p, ta) {
    const close = ta.source(bars, "close");
    const rsi = ta.rsi(close, p.rsiLength);
    const trend = ta.sma(close, p.trend);
    const exitAvg = ta.sma(close, p.exitLength);
    const position = [];
    let pos = 0;
    for (let i = 0; i < bars.length; i++) {
      if (!Number.isFinite(trend[i]) || !Number.isFinite(rsi[i])) {
        position.push(NaN);
        continue;
      }
      if (pos === 0 && close[i] > trend[i] && rsi[i] < p.buyBelow) pos = 1;
      else if (pos === 1 && close[i] > exitAvg[i]) pos = 0;
      position.push(pos);
    }
    return { rsi, position };
  },
};