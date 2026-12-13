import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { dictionaries } from "../lib/i18n/dict";
import { classify, type VitalKind } from "../lib/health/vitals";
import { EMERGENCY_NUMBERS, EMERGENCY_SIGNS } from "../lib/health/emergency";

const en = dictionaries.en as Record<string, string>;

test("every language has every key, non-empty, with the same {placeholders}", () => {
  for (const [lang, dict] of Object.entries(dictionaries)) {
    for (const [k, v] of Object.entries(en)) {
      const s = (dict as Record<string, string>)[k];
      assert.ok(s && s.trim(), `${lang} missing ${k}`);
      const ph = (x: string) => (x.match(/\{\w+\}/g) ?? []).sort().join();
      assert.equal(ph(s), ph(v), `${lang} placeholder mismatch in ${k}`);
    }
  }
});

test("Hindi and Bengali are actually translated (script check)", () => {
  const deva = /[ऀ-ॿ]/, beng = /[ঀ-৿]/;
  const skip = new Set(["nav.emergency"]); // "SOS" is universal
  for (const k of Object.keys(en)) {
    if (skip.has(k)) continue;
    assert.ok(deva.test((dictionaries.hi as Record<string, string>)[k]), `hi not Devanagari: ${k}`);
    assert.ok(beng.test((dictionaries.bn as Record<string, string>)[k]), `bn not Bengali: ${k}`);
  }
});

test("all dynamically built keys exist", () => {
  const dyn: string[] = [];
  const kinds: VitalKind[] = ["bp", "glucose", "weight", "spo2", "temp", "pulse"];
  kinds.forEach((k) => dyn.push(`vital.kind.${k}`));
  // every classification key any reading can produce
  const samples: [VitalKind, number, number?, string?][] = [
    ["bp", 190, 100], ["bp", 85, 55], ["bp", 75, 50], ["bp", 145, 85], ["bp", 132, 78], ["bp", 125, 75], ["bp", 115, 75],
    ["glucose", 40], ["glucose", 65], ["glucose", 450], ["glucose", 130, undefined, "fasting"], ["glucose", 110, undefined, "fasting"], ["glucose", 90, undefined, "fasting"],
    ["glucose", 210, undefined, "after_meal"], ["glucose", 150, undefined, "after_meal"], ["glucose", 120, undefined, "after_meal"], ["glucose", 250, undefined, "random"], ["glucose", 120, undefined, "random"],
    ["weight", 60], ["weight", 40, 170], ["weight", 60, 170], ["weight", 70, 170], ["weight", 90, 170],
    ["spo2", 85], ["spo2", 92], ["spo2", 94], ["spo2", 98],
    ["temp", 41], ["temp", 34], ["temp", 39.2], ["temp", 38.2], ["temp", 37],
    ["pulse", 160], ["pulse", 130], ["pulse", 110], ["pulse", 55], ["pulse", 75],
  ];
  const keys = new Set(samples.map(([kind, v1, v2, context]) => classify({ kind, v1, v2, context: context as "fasting" }).key));
  keys.forEach((k) => dyn.push(`vital.cls.${k}`));
  ["ok", "watch", "doctor", "urgent"].forEach((l) => dyn.push(`vit.advice.${l}`));
  ["fasting", "after_meal", "random"].forEach((c) => dyn.push(`vit.ctx.${c}`));
  ["glucose", "spo2", "temp", "pulse"].forEach((k) => dyn.push(`vit.input.${k}`));
  EMERGENCY_SIGNS.forEach((s) => dyn.push(`sym.red.${s}`));
  Object.values(EMERGENCY_NUMBERS).flat().forEach((n) => dyn.push(`em.num.${n.key}`));
  ["emergency", "today", "soon", "self_care"].forEach((u) => dyn.push(`sym.u.${u}`, `sym.u.${u}_t`));
  ["common", "less_common", "serious_to_rule_out"].forEach((k) => dyn.push(`sym.kind.${k}`));
  ["hours", "1_3_days", "4_7_days", "1_4_weeks", "months"].forEach((d) => dyn.push(`sym.dur.${d}`));
  ["self", "spouse", "mother", "father", "child", "grandparent", "sibling", "other"].forEach((r) => dyn.push(`rel.${r}`));
  ["female", "male", "other"].forEach((s) => dyn.push(`sex.${s}`));
  ["before_food", "after_food", "with_food", "any", "unknown"].forEach((f) => dyn.push(`food.${f}`));
  ["ingest", "extract", "safety", "evidence", "write", "critic"].forEach((s) => dyn.push(`rep.stage.${s}`));
  ["normal", "watch", "act"].forEach((s) => dyn.push(`res.status.${s}`));
  ["strong", "moderate", "limited"].forEach((s) => dyn.push(`res.strength.${s}`));
  ["low", "high", "critical_low", "critical_high", "abnormal", "normal", "unknown"].forEach((f) => dyn.push(`flag.${f}`));
  ["improved", "no_change", "worse", "mixed"].forEach((o) => dyn.push(`exp.outcome.${o}`));
  ["major", "moderate", "minor"].forEach((s) => dyn.push(`meds.sev.${s}`));
  ["no_key", "busy", "rate", "too_large", "no_results", "unreadable", "generic", "too_many", "consent", "no_files", "file_too_big", "bad_request"].forEach((e) => dyn.push(`err.${e}`));
  for (let i = 1; i <= 6; i++) dyn.push(`how.s${i}`, `how.s${i}_t`, `priv.p${i}`);
  ["morning", "afternoon", "evening"].forEach((g) => dyn.push(`home.${g}`));
  for (const k of dyn) assert.ok(k in en, `missing dynamic key ${k}`);
});

test("every static t(\"…\") key used in the code exists", () => {
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = path.join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) files.push(p); } };
  ["app", "components", "lib"].forEach(walk);
  const missing: string[] = [];
  for (const f of files) {
    for (const m of readFileSync(f, "utf8").matchAll(/\bt\("([a-z0-9_.]+)"/g)) if (!(m[1] in en)) missing.push(`${f}: ${m[1]}`);
  }
  assert.deepEqual(missing, []);
});

test("script check enforces the selected language", async () => {
  const { scriptOk } = await import("../lib/i18n/script");
  assert.equal(scriptOk("Your ferritin is low (8 ng/mL). See a doctor this week.", "en"), true);
  assert.equal(scriptOk("आपका फ़ेरिटिन कम है। इस हफ़्ते डॉक्टर को दिखाएँ।", "en"), false);
  assert.equal(scriptOk("आपका फ़ेरिटिन (ferritin) कम है, HbA1c 6.1%। डॉक्टर को दिखाएँ।", "hi"), true);
  assert.equal(scriptOk("Your ferritin is low. See a doctor this week.", "hi"), false);
  assert.equal(scriptOk("আপনার ফেরিটিন কম। এই সপ্তাহে ডাক্তার দেখান।", "bn"), true);
  assert.equal(scriptOk("आपका फ़ेरिटिन कम है।", "bn"), false);
});
