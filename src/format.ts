/** Millions in, short words out: 216 becomes "$216 million". */
export const money = (m: number) => {
  const a = Math.abs(m);
  const t = a >= 1000 ? `$${(a / 1000).toFixed(2)} billion` : a >= 99.95 ? `$${Math.round(a)} million` : `$${a.toFixed(1)} million`;
  return m < 0 ? `\u2212${t}` : t;
};
export const short = (m: number) =>
  Math.abs(m) < 0.05
    ? "$0"
    : `${m < -0.05 ? "\u2212" : ""}$${Math.abs(m) >= 999.5 ? `${(Math.abs(m) / 1000).toFixed(2)}b` : `${Math.abs(m) >= 99.95 ? Math.round(Math.abs(m)) : Math.abs(m).toFixed(1)}m`}`;
export const pct = (x: number, digits = 1) => `${x < 0 ? "\u2212" : ""}${Math.abs(x * 100).toFixed(digits)}%`;
export const times = (x: number, digits = 1) => (Number.isFinite(x) ? `${x.toFixed(digits)}x` : "no limit");
