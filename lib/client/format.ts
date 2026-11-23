import type { VitalEntry } from "../health/vitals";

export function latestByKind(vitals: VitalEntry[]): Record<string, VitalEntry> {
  const out: Record<string, VitalEntry> = {};
  for (const v of vitals) if (!out[v.kind] || out[v.kind].at < v.at) out[v.kind] = v;
  return out;
}

export function fmtVital(v: VitalEntry): string {
  switch (v.kind) {
    case "bp": return `${v.v1}/${v.v2} mmHg`;
    case "glucose": return `${v.v1} mg/dL`;
    case "weight": return `${v.v1} kg`;
    case "spo2": return `${v.v1}%`;
    case "temp": return `${v.v1} °C`;
    case "pulse": return `${v.v1} /min`;
  }
}
