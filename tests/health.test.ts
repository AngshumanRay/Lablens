import { test } from "node:test";
import assert from "node:assert/strict";
import { bmiOf, classify, fToC, mmolToMg, plausible } from "../lib/health/vitals";
import { medicinesToIcs } from "../lib/health/ics";
import { adherence, dosesForDay } from "../lib/client/meds";
import { findRedFlags } from "../lib/agents/redflags";
import type { Medicine, DoseLog } from "../lib/client/db";

test("blood pressure categories", () => {
  assert.equal(classify({ kind: "bp", v1: 118, v2: 76 }).key, "bp_normal");
  assert.equal(classify({ kind: "bp", v1: 125, v2: 78 }).key, "bp_elevated");
  assert.equal(classify({ kind: "bp", v1: 128, v2: 84 }).key, "bp_stage1");
  assert.equal(classify({ kind: "bp", v1: 150, v2: 85 }).level, "doctor");
  assert.equal(classify({ kind: "bp", v1: 170, v2: 125 }).level, "urgent");
  assert.equal(classify({ kind: "bp", v1: 185, v2: 95 }).key, "bp_crisis");
});

test("glucose depends on context and catches hypoglycaemia", () => {
  assert.equal(classify({ kind: "glucose", v1: 110, context: "fasting" }).key, "glu_prediabetes_range");
  assert.equal(classify({ kind: "glucose", v1: 110, context: "after_meal" }).key, "glu_normal");
  assert.equal(classify({ kind: "glucose", v1: 50, context: "random" }).level, "urgent");
  assert.equal(mmolToMg(7), 126);
});

test("BMI uses Asian cut-offs; temperature and oxygen thresholds", () => {
  assert.equal(bmiOf(65, 165), 23.9);
  assert.equal(classify({ kind: "weight", v1: 65, v2: 165 }).key, "bmi_over"); // 23.9 is overweight for Asians
  assert.equal(classify({ kind: "spo2", v1: 89 }).level, "urgent");
  assert.equal(classify({ kind: "temp", v1: fToC(102.2) }).key, "temp_high_fever");
  assert.equal(plausible("bp", 1200, 80), false);
  assert.equal(plausible("bp", 80, 120), false); // diastolic above systolic
});

test("calendar reminders are valid iCalendar", () => {
  const ics = medicinesToIcs([{ name: "Metformin 500", dose: "1 गोली", times: ["08:00", "21:00"], startDate: "2026-11-22", endDate: "2026-12-01", withFood: "খাওয়ার পরে" }], "दवाइयाँ — आशा", "দওয়া; সময়, এখন");
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, 2);
  assert.match(ics, /DTSTART:20261122T210000/);
  assert.match(ics, /RRULE:FREQ=DAILY;UNTIL=20261201T235959/);
  assert.match(ics, /\;/); // escaped semicolon
  for (const line of ics.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75, `line too long: ${line}`);
});

test("today's doses, overdue detection and adherence", () => {
  const med: Medicine = { id: "m1", profileId: "p", name: "A", dose: "", times: ["08:00", "21:00"], food: "any", startDate: "2026-11-01", endDate: "", notes: "", active: true };
  const now = new Date(2026, 10, 22, 10, 0); // 22 Nov 10:00 local
  const logs: DoseLog[] = [{ id: "l", medId: "m1", profileId: "p", date: "2026-11-21", time: "08:00", takenAt: "" }];
  const due = dosesForDay([med], logs, "2026-11-22", now);
  assert.deepEqual(due.map((d) => [d.time, d.overdue]), [["08:00", true], ["21:00", false]]);
  const a = adherence([med], logs, 2, now); // yesterday 2 due (1 taken) + today 1 overdue
  assert.deepEqual(a, { taken: 1, due: 3 });
});

test("red flags are written in the chosen language", () => {
  const ex = { documents: [], patient: { age_years: null, sex: "unknown" as const, known_conditions: [], medications: [] }, narrative_findings: [], research_topics: [], unreadable: [],
    findings: [{ test_name: "Potassium", standard_name: "potassium", loinc: null, category: "", value: "6.9", numeric_value: 6.9, unit: "mmol/L", reference_range: "", ref_low: null, ref_high: null, flag: "high" as const, date: null, source_file: "" }] };
  assert.match(findRedFlags(ex, "hi")[0].title, /पोटैशियम बहुत अधिक/);
  assert.match(findRedFlags(ex, "bn")[0].detail, /আজই ডাক্তারের/);
});
