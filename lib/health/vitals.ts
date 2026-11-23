/**
 * Deterministic vital-sign classification. No AI. Thresholds:
 * - Blood pressure: ACC/AHA 2017 categories; crisis ≥180 systolic or ≥120 diastolic.
 * - Glucose: ADA (fasting 100–125 prediabetes range, ≥126 diabetes range; 2-h/random ≥200);
 *   hypoglycaemia <70 mg/dL (level 1), <54 mg/dL (level 2).
 * - BMI: Asian / Indian consensus cut-offs (overweight ≥23, obesity ≥25).
 * - SpO2 / temperature / pulse: conservative adult home-monitoring thresholds.
 * Levels: ok → watch → doctor (see a doctor soon) → urgent (seek care now).
 */
export type Level = "ok" | "watch" | "doctor" | "urgent";
export type VitalKind = "bp" | "glucose" | "weight" | "spo2" | "temp" | "pulse";
export type GlucoseContext = "fasting" | "after_meal" | "random";

export interface VitalEntry {
  id: string;
  profileId: string;
  kind: VitalKind;
  at: string; // ISO datetime
  v1: number; // systolic | glucose mg/dL | weight kg | spo2 % | temp °C | pulse bpm
  v2?: number; // diastolic | height cm (weight entries)
  context?: GlucoseContext;
  note?: string;
}

export interface Classification { level: Level; key: string } // key → i18n "vital.cls.<key>"

export function classify(e: Pick<VitalEntry, "kind" | "v1" | "v2" | "context">): Classification {
  const { v1, v2 = 0 } = e;
  switch (e.kind) {
    case "bp":
      if (v1 >= 180 || v2 >= 120) return { level: "urgent", key: "bp_crisis" };
      if (v1 < 90 || v2 < 60) return { level: v1 < 80 ? "doctor" : "watch", key: "bp_low" };
      if (v1 >= 140 || v2 >= 90) return { level: "doctor", key: "bp_stage2" };
      if (v1 >= 130 || v2 >= 80) return { level: "watch", key: "bp_stage1" };
      if (v1 >= 120) return { level: "watch", key: "bp_elevated" };
      return { level: "ok", key: "bp_normal" };
    case "glucose": {
      if (v1 < 54) return { level: "urgent", key: "glu_very_low" };
      if (v1 < 70) return { level: "doctor", key: "glu_low" };
      if (v1 > 400) return { level: "urgent", key: "glu_very_high" };
      if (e.context === "fasting") {
        if (v1 >= 126) return { level: "doctor", key: "glu_diabetes_range" };
        if (v1 >= 100) return { level: "watch", key: "glu_prediabetes_range" };
        return { level: "ok", key: "glu_normal" };
      }
      if (e.context === "after_meal") {
        if (v1 >= 200) return { level: "doctor", key: "glu_diabetes_range" };
        if (v1 >= 140) return { level: "watch", key: "glu_prediabetes_range" };
        return { level: "ok", key: "glu_normal" };
      }
      if (v1 >= 200) return { level: "doctor", key: "glu_high_random" };
      return { level: "ok", key: "glu_normal_random" };
    }
    case "weight": {
      if (!v2) return { level: "ok", key: "weight_logged" };
      const bmi = bmiOf(v1, v2);
      if (bmi < 18.5) return { level: "watch", key: "bmi_under" };
      if (bmi < 23) return { level: "ok", key: "bmi_normal" };
      if (bmi < 25) return { level: "watch", key: "bmi_over" };
      return { level: "doctor", key: "bmi_obese" };
    }
    case "spo2":
      if (v1 < 90) return { level: "urgent", key: "spo2_very_low" };
      if (v1 < 94) return { level: "doctor", key: "spo2_low" };
      if (v1 < 95) return { level: "watch", key: "spo2_borderline" };
      return { level: "ok", key: "spo2_normal" };
    case "temp":
      if (v1 >= 40 || v1 < 35) return { level: "urgent", key: v1 < 35 ? "temp_very_low" : "temp_very_high" };
      if (v1 >= 39) return { level: "doctor", key: "temp_high_fever" };
      if (v1 >= 38) return { level: "watch", key: "temp_fever" };
      return { level: "ok", key: "temp_normal" };
    case "pulse":
      if (v1 > 150 || v1 < 40) return { level: "urgent", key: "pulse_extreme" };
      if (v1 > 120 || v1 < 50) return { level: "doctor", key: "pulse_abnormal" };
      if (v1 > 100) return { level: "watch", key: "pulse_fast" };
      if (v1 < 60) return { level: "watch", key: "pulse_slow" };
      return { level: "ok", key: "pulse_normal" };
  }
}

export const bmiOf = (kg: number, cm: number) => Math.round((kg / (cm / 100) ** 2) * 10) / 10;
export const fToC = (f: number) => Math.round(((f - 32) * 5) / 9 * 10) / 10;
export const mmolToMg = (mmol: number) => Math.round(mmol * 18.016);

/** Plausibility guard so typos (e.g. 1200 for BP) are rejected before saving. */
export function plausible(kind: VitalKind, v1: number, v2?: number): boolean {
  const ok = (x: number | undefined, lo: number, hi: number) => x !== undefined && Number.isFinite(x) && x >= lo && x <= hi;
  switch (kind) {
    case "bp": return ok(v1, 50, 300) && ok(v2, 30, 200) && v1 > (v2 ?? 0);
    case "glucose": return ok(v1, 10, 1000);
    case "weight": return ok(v1, 1, 400) && (v2 === undefined || ok(v2, 40, 250));
    case "spo2": return ok(v1, 50, 100);
    case "temp": return ok(v1, 30, 45);
    case "pulse": return ok(v1, 20, 250);
  }
}

export const LEVEL_RANK: Record<Level, number> = { ok: 0, watch: 1, doctor: 2, urgent: 3 };
