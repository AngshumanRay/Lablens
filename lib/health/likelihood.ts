/**
 * Turn the model's rough likelihood estimates into numbers that are safe to draw.
 * Guarantees: 0 ≤ low ≤ mid ≤ high ≤ 95, at most 6 rows, sorted by mid, and the mids sum to
 * at most 90 so "something not listed" always keeps at least 10%. No single possibility is ever
 * shown as certain, because a chat cannot examine or test anyone.
 */
export interface RawPossibility { name: string; low: number; high: number }
export interface Likelihood<T extends RawPossibility = RawPossibility> { item: T; low: number; mid: number; high: number }

export const MAX_SINGLE = 95;
export const MIN_OTHER = 10;

export function normaliseLikelihoods<T extends RawPossibility>(items: T[], max = 6): { rows: Likelihood<T>[]; other: number } {
  const clean = items
    .filter((x) => x && x.name && Number.isFinite(x.low) && Number.isFinite(x.high))
    .map((item) => {
      let low = clamp(Math.min(item.low, item.high), 0, MAX_SINGLE);
      let high = clamp(Math.max(item.low, item.high), 0, MAX_SINGLE);
      if (high - low < 2) { low = clamp(low - 1, 0, MAX_SINGLE); high = clamp(high + 1, 0, MAX_SINGLE); }
      return { item, low, high, mid: (low + high) / 2 };
    })
    .sort((a, b) => b.mid - a.mid)
    .slice(0, max);

  const total = clean.reduce((s, r) => s + r.mid, 0);
  const budget = 100 - MIN_OTHER;
  const scale = total > budget ? budget / total : 1;
  const rows = clean.map((r) => ({
    item: r.item,
    low: round(r.low * scale),
    mid: round(r.mid * scale),
    high: round(r.high * scale),
  }));
  const other = round(100 - rows.reduce((s, r) => s + r.mid, 0));
  return { rows, other };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v);
