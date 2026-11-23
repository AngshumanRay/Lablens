import type { Extraction, Finding, RedFlag } from "./types";
import type { Lang } from "../i18n/langs";

const L: Record<string, Record<Lang, string>> = {
  "Potassium": { en: "Potassium", hi: "पोटैशियम", bn: "পটাশিয়াম" },
  "Sodium": { en: "Sodium", hi: "सोडियम", bn: "সোডিয়াম" },
  "Blood sugar": { en: "Blood sugar", hi: "ब्लड शुगर", bn: "রক্তে শর্করা" },
  "Haemoglobin": { en: "Haemoglobin", hi: "हीमोग्लोबिन", bn: "হিমোগ্লোবিন" },
  "Platelets": { en: "Platelets", hi: "प्लेटलेट्स", bn: "প্লেটলেট" },
  "White cells": { en: "White cells", hi: "श्वेत रक्त कोशिकाएँ (WBC)", bn: "শ্বেত রক্তকণিকা (WBC)" },
  "Neutrophils": { en: "Neutrophils", hi: "न्यूट्रोफिल", bn: "নিউট্রোফিল" },
  "Calcium": { en: "Calcium", hi: "कैल्शियम", bn: "ক্যালসিয়াম" },
  "INR (blood clotting)": { en: "INR (blood clotting)", hi: "INR (खून जमने की जाँच)", bn: "INR (রক্ত জমাট বাঁধার পরীক্ষা)" },
  "Creatinine (kidney)": { en: "Creatinine (kidney)", hi: "क्रिएटिनिन (किडनी)", bn: "ক্রিয়েটিনিন (কিডনি)" },
  "Kidney function (eGFR)": { en: "Kidney function (eGFR)", hi: "किडनी की कार्यक्षमता (eGFR)", bn: "কিডনির কার্যক্ষমতা (eGFR)" },
  "Magnesium": { en: "Magnesium", hi: "मैग्नीशियम", bn: "ম্যাগনেসিয়াম" },
  "Bilirubin": { en: "Bilirubin", hi: "बिलीरुबिन", bn: "বিলিরুবিন" },
};

const T = {
  low: { en: (l: string) => `Very low ${l}`, hi: (l: string) => `${l} बहुत कम`, bn: (l: string) => `${l} খুব কম` },
  high: { en: (l: string) => `Very high ${l}`, hi: (l: string) => `${l} बहुत अधिक`, bn: (l: string) => `${l} খুব বেশি` },
  lowDetail: {
    en: (t: string, v: string) => `${t} is ${v}. Values this low can be dangerous. Contact a doctor today.`,
    hi: (t: string, v: string) => `${t} ${v} है। इतना कम स्तर ख़तरनाक हो सकता है। आज ही डॉक्टर से संपर्क करें।`,
    bn: (t: string, v: string) => `${t} ${v}। এত কম মাত্রা বিপজ্জনক হতে পারে। আজই ডাক্তারের সঙ্গে যোগাযোগ করুন।`,
  },
  highDetail: {
    en: (t: string, v: string) => `${t} is ${v}. Values this high can be dangerous. Contact a doctor today.`,
    hi: (t: string, v: string) => `${t} ${v} है। इतना अधिक स्तर ख़तरनाक हो सकता है। आज ही डॉक्टर से संपर्क करें।`,
    bn: (t: string, v: string) => `${t} ${v}। এত বেশি মাত্রা বিপজ্জনক হতে পারে। আজই ডাক্তারের সঙ্গে যোগাযোগ করুন।`,
  },
  trop: { en: "Raised troponin (heart muscle marker)", hi: "ट्रोपोनिन बढ़ा हुआ (हृदय की मांसपेशी का संकेतक)", bn: "ট্রোপোনিন বেশি (হৃদপেশির সূচক)" },
  tropDetail: {
    en: (t: string) => `${t} is above the lab's limit. This can signal heart muscle injury. If you have chest pain, breathlessness or sweating, call emergency services now.`,
    hi: (t: string) => `${t} लैब की सीमा से ऊपर है। यह हृदय की मांसपेशी को नुकसान का संकेत हो सकता है। सीने में दर्द, साँस फूलना या पसीना हो तो तुरंत आपातकालीन सेवा को फ़ोन करें।`,
    bn: (t: string) => `${t} ল্যাবের সীমার বেশি। এটি হৃদপেশির ক্ষতির লক্ষণ হতে পারে। বুকে ব্যথা, শ্বাসকষ্ট বা ঘাম হলে এখনই জরুরি পরিষেবায় ফোন করুন।`,
  },
  critical: { en: (t: string) => `${t} flagged as critical`, hi: (t: string) => `${t} को गंभीर (क्रिटिकल) बताया गया है`, bn: (t: string) => `${t} গুরুতর (ক্রিটিক্যাল) হিসেবে চিহ্নিত` },
  criticalDetail: {
    en: (t: string, v: string) => `The report marks ${t} (${v}) as a critical value. Contact your doctor today.`,
    hi: (t: string, v: string) => `रिपोर्ट में ${t} (${v}) को क्रिटिकल मान बताया गया है। आज ही अपने डॉक्टर से संपर्क करें।`,
    bn: (t: string, v: string) => `রিপোর্টে ${t} (${v}) ক্রিটিক্যাল মান হিসেবে চিহ্নিত। আজই আপনার ডাক্তারের সঙ্গে যোগাযোগ করুন।`,
  },
  urgent: { en: (s: string) => `Urgent finding: ${s}`, hi: (s: string) => `तुरंत ध्यान दें: ${s}`, bn: (s: string) => `জরুরি বিষয়: ${s}` },
  follow: { en: (s: string) => `Follow-up advised: ${s}`, hi: (s: string) => `फ़ॉलो-अप की सलाह: ${s}`, bn: (s: string) => `ফলো-আপের পরামর্শ: ${s}` },
};

/**
 * Deterministic safety net. These thresholds are deliberately conservative "call your doctor
 * today" levels drawn from common laboratory critical-value lists. They run regardless of what
 * the model says, so a dangerous value can never be softened by generated text.
 */
interface Rule {
  names: string[];
  unit: RegExp;
  low?: number;
  high?: number;
  label: string;
  scale?: number; // multiply value before comparing (unit conversion)
}

const COUNT_UNIT = /10\^?3|10\*3|10³|10\^?9|10\*9|10⁹|thou|k\/|lakh|\/µl|\/ul|\/cumm|\/mm3|cells|^$/i;

const RULES: Rule[] = [
  { names: ["potassium", "k"], unit: /mmol|meq/i, low: 2.8, high: 6.2, label: "Potassium" },
  { names: ["sodium", "na"], unit: /mmol|meq/i, low: 120, high: 160, label: "Sodium" },
  { names: ["glucose", "fasting glucose", "blood glucose", "random glucose", "fasting blood sugar", "random blood sugar", "post prandial glucose"], unit: /mg\/?dl/i, low: 54, high: 400, label: "Blood sugar" },
  { names: ["glucose", "fasting glucose", "blood glucose", "random glucose", "fasting blood sugar", "random blood sugar", "post prandial glucose"], unit: /mmol/i, low: 3.0, high: 22.2, label: "Blood sugar" },
  { names: ["hemoglobin", "haemoglobin", "hb"], unit: /g\/?dl/i, low: 7, high: 20, label: "Haemoglobin" },
  { names: ["hemoglobin", "haemoglobin", "hb"], unit: /g\/?l/i, low: 70, high: 200, label: "Haemoglobin" },
  { names: ["platelets", "platelet count"], unit: COUNT_UNIT, low: 20, high: 1000, label: "Platelets" },
  { names: ["wbc", "white blood cells", "total leukocyte count", "tlc", "white blood cell count"], unit: COUNT_UNIT, low: 1.5, high: 30, label: "White cells" },
  { names: ["absolute neutrophil count", "anc", "neutrophils absolute"], unit: COUNT_UNIT, low: 0.5, label: "Neutrophils" },
  { names: ["calcium", "serum calcium", "total calcium"], unit: /mg\/?dl/i, low: 6.5, high: 13, label: "Calcium" },
  { names: ["calcium", "serum calcium", "total calcium"], unit: /mmol/i, low: 1.6, high: 3.25, label: "Calcium" },
  { names: ["inr", "pt inr", "prothrombin time inr"], unit: /.*/, high: 5, label: "INR (blood clotting)" },
  { names: ["creatinine", "serum creatinine"], unit: /mg\/?dl/i, high: 5, label: "Creatinine (kidney)" },
  { names: ["egfr"], unit: /.*/, low: 15, label: "Kidney function (eGFR)" },
  { names: ["magnesium"], unit: /mg\/?dl/i, low: 1.0, high: 4.9, label: "Magnesium" },
  { names: ["bilirubin", "total bilirubin"], unit: /mg\/?dl/i, high: 15, label: "Bilirubin" },
];

const TROPONIN = /troponin/i;

/** Bring platelet / white-cell counts to ×10^3 per µL (= ×10^9 per L) whatever unit the lab used. */
export function normaliseCount(f: Finding, value: number): number {
  if (!/platelet|wbc|white|leukocyte|tlc|neutrophil|anc/i.test(f.standard_name)) return value;
  const u = f.unit || "";
  if (/10\^?3|10\*3|10³|10\^?9|10\*9|10⁹|thou|k\//i.test(u)) return value;
  if (/lakh/i.test(u)) return value * 100; // 1.5 lakh/cumm → 150 ×10^3
  if (/cumm|mm3|\/µl|\/ul|cells/i.test(u)) return value / 1000; // raw count per µL
  return value > 1000 ? value / 1000 : value;
}

export function findRedFlags(ex: Extraction, lang: Lang = "en"): RedFlag[] {
  const flags: RedFlag[] = [];
  const seen = new Set<string>();
  const add = (f: RedFlag) => { if (!seen.has(f.title)) { seen.add(f.title); flags.push(f); } };

  for (const f of ex.findings) {
    const name = f.standard_name.toLowerCase();
    if (f.numeric_value !== null && Number.isFinite(f.numeric_value)) {
      const v = normaliseCount(f, f.numeric_value);
      for (const r of RULES) {
        if (!r.names.includes(name) || !r.unit.test(f.unit || "")) continue;
        const label = L[r.label]?.[lang] ?? r.label;
        const val = `${f.value} ${f.unit}`.trim();
        if (r.low !== undefined && v < r.low) add({ title: T.low[lang](label), detail: T.lowDetail[lang](f.test_name, val), severity: "urgent", source: "rule" });
        if (r.high !== undefined && v > r.high) add({ title: T.high[lang](label), detail: T.highDetail[lang](f.test_name, val), severity: "urgent", source: "rule" });
      }
      if (TROPONIN.test(name) && f.ref_high !== null && f.numeric_value > f.ref_high) {
        add({ title: T.trop[lang], detail: T.tropDetail[lang](f.test_name), severity: "urgent", source: "rule" });
      }
    }
    if (f.flag === "critical_low" || f.flag === "critical_high") {
      add({ title: T.critical[lang](f.test_name), detail: T.criticalDetail[lang](f.test_name, `${f.value} ${f.unit}`.trim()), severity: "urgent", source: "report" });
    }
  }
  for (const n of ex.narrative_findings) {
    if (n.significance === "urgent") add({ title: T.urgent[lang](n.section), detail: n.text, severity: "urgent", source: "report" });
  }
  for (const n of ex.narrative_findings) {
    if (n.significance === "needs_follow_up") add({ title: T.follow[lang](n.section), detail: n.text, severity: "soon", source: "report" });
  }
  return flags;
}
