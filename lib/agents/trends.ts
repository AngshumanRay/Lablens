import type { Finding, Trend } from "./types";

/** Group repeated tests across dates and compute direction of change. Pure and deterministic. */
export function computeTrends(findings: Finding[]): Trend[] {
  const groups = new Map<string, Finding[]>();
  for (const f of findings) {
    if (f.numeric_value === null || !f.date) continue;
    const key = `${f.standard_name}|${normUnit(f.unit)}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  const trends: Trend[] = [];
  for (const list of groups.values()) {
    const byDate = new Map<string, number>();
    for (const f of list) byDate.set(f.date!, f.numeric_value!);
    if (byDate.size < 2) continue;
    const points = [...byDate.entries()].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
    const first = points[0].value;
    const last = points[points.length - 1].value;
    const change = first === 0 ? 0 : ((last - first) / Math.abs(first)) * 100;
    const latest = list.find((f) => f.date === points[points.length - 1].date) ?? list[0];
    trends.push({
      test: latest.test_name,
      unit: latest.unit,
      points,
      change_pct: Math.round(change * 10) / 10,
      direction: Math.abs(change) < 5 ? "stable" : change > 0 ? "up" : "down",
      ref_low: latest.ref_low,
      ref_high: latest.ref_high,
    });
  }
  return trends.sort((a, b) => Math.abs(b.change_pct) - Math.abs(a.change_pct));
}

const normUnit = (u: string) => u.toLowerCase().replace(/\s+/g, "").replace("μ", "µ");
