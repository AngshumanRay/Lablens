import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { findRedFlags } from "../lib/agents/redflags";
import { computeTrends } from "../lib/agents/trends";
import { enforceCitations } from "../lib/agents/writer";
import { grade } from "../lib/agents/evidence";
import { relevantSkills } from "../lib/agents/skills";
import type { Briefing, EvidenceSource, Extraction, Finding } from "../lib/agents/types";

const f = (o: Partial<Finding>): Finding => ({
  test_name: "x", standard_name: "x", loinc: null, category: "other", value: "", numeric_value: null, unit: "",
  reference_range: "", ref_low: null, ref_high: null, flag: "normal", date: null, source_file: "a.pdf", ...o,
});
const ex = (findings: Finding[]): Extraction => ({
  documents: [], patient: { age_years: null, sex: "unknown", known_conditions: [], medications: [] },
  findings, narrative_findings: [], research_topics: [], unreadable: [],
});

test("safety rules catch dangerous values across units", () => {
  const flags = findRedFlags(ex([
    f({ test_name: "Potassium", standard_name: "potassium", numeric_value: 6.8, value: "6.8", unit: "mmol/L" }),
    f({ test_name: "Glucose", standard_name: "glucose", numeric_value: 2.4, value: "2.4", unit: "mmol/L" }),
    f({ test_name: "Platelets", standard_name: "platelets", numeric_value: 15000, value: "15000", unit: "/cumm" }),
    f({ test_name: "Platelets B", standard_name: "platelet count", numeric_value: 0.12, value: "0.12", unit: "lakh/cumm" }),
  ]));
  const titles = flags.map((x) => x.title).join(" | ");
  assert.match(titles, /Very high Potassium/);
  assert.match(titles, /Very low Blood sugar/);
  assert.match(titles, /Very low Platelets/);
  assert.ok(flags.every((x) => x.severity === "urgent"));
});

test("safety rules stay quiet for normal values in odd units", () => {
  const flags = findRedFlags(ex([
    f({ standard_name: "platelets", numeric_value: 2.5, unit: "lakh/cumm" }), // 250 ×10^3
    f({ standard_name: "wbc", numeric_value: 7200, unit: "cells/cumm" }),
    f({ standard_name: "wbc", numeric_value: 800, unit: "/cumm" }), // genuinely low: 0.8
    f({ standard_name: "hemoglobin", numeric_value: 13.5, unit: "g/dL" }),
    f({ standard_name: "glucose", numeric_value: 95, unit: "mg/dL" }),
  ]));
  assert.deepEqual(flags.map((x) => x.title), ["Very low White cells"]);
});

test("trends group by test and unit, ordered by date", () => {
  const t = computeTrends([
    f({ test_name: "HbA1c", standard_name: "hba1c", numeric_value: 7.4, unit: "%", date: "2026-09-01" }),
    f({ test_name: "HbA1c", standard_name: "hba1c", numeric_value: 6.2, unit: "%", date: "2025-09-01" }),
    f({ test_name: "TSH", standard_name: "tsh", numeric_value: 2, unit: "mIU/L", date: "2026-09-01" }),
  ]);
  assert.equal(t.length, 1);
  assert.deepEqual(t[0].points.map((p) => p.value), [6.2, 7.4]);
  assert.equal(t[0].direction, "up");
  assert.equal(t[0].change_pct, 19.4);
});

test("citation guard removes invented sources", () => {
  const src = { id: "E1" } as EvidenceSource;
  const b: Briefing = {
    headline: "", overall_summary: "", trend_comments: [], doctor_questions: [], when_to_seek_care: "", glossary: [],
    sections: [{
      title: "s", tests: [], status: "watch", explanation: "", possible_causes: [],
      evidence: [{ text: "real", source_ids: ["E1", "E9"], strength: "strong" }, { text: "fake", source_ids: ["E7"], strength: "strong" }],
      levers: [{ action: "a", expected_effect: "b", source_ids: ["E8"], strength: "strong" }],
      experiences_summary: "people said", experience_ids: ["X3"],
    }],
  };
  const { briefing, removed } = enforceCitations(b, [src], []);
  const s = briefing.sections[0];
  assert.deepEqual(s.evidence.map((c) => c.text), ["real"]);
  assert.deepEqual(s.evidence[0].source_ids, ["E1"]);
  assert.equal(s.levers[0].strength, "limited"); // downgraded, no valid source
  assert.equal(s.experiences_summary, null);
  assert.ok(removed >= 2);
});

test("evidence grading", () => {
  assert.equal(grade(["Journal Article", "Meta-Analysis"]).strength, "strong");
  assert.equal(grade(["Randomized Controlled Trial"]).strength, "moderate");
  assert.equal(grade(["Journal Article"]).strength, "limited");
});

test("skills load by topic", async () => {
  const s = await relevantSkills(["thyroid", "tsh"]);
  assert.match(s, /skill name="thyroid"/);
  assert.match(s, /skill name="general-interpretation"/);
  assert.doesNotMatch(s, /skill name="lipids"/);
});

test("experiences store scrubs PII and only returns approved items", async () => {
  process.env.LABLENS_DATA_DIR = mkdtempSync(path.join(tmpdir(), "lablens-"));
  const store = await import("../lib/store/experiences");
  const a = await store.addExperience({ topics: ["Iron deficiency"], age_band: "30-44", sex: "female", what_tried: "iron tablets", outcome: "improved", story: "Call me on +91 98765 43210 or mail a@b.com, Dr Sharma helped. Took 3 months." });
  assert.doesNotMatch(a.story, /98765|a@b\.com|Sharma/);
  assert.equal((await store.findExperiences(["iron deficiency"])).length, 0); // pending
  await store.setStatus(a.id, "approved");
  const found = await store.findExperiences(["iron deficiency"]);
  assert.equal(found.length, 1);
  assert.equal(found[0].id, "X1");
});

test("PubMed evidence agent parses search + abstracts and grades them", async () => {
  const { gatherEvidence } = await import("../lib/agents/evidence");
  const realFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (url: string) => {
    calls.push(String(url));
    if (String(url).includes("esearch")) return new Response(JSON.stringify({ esearchresult: { idlist: ["111", "222"] } }));
    return new Response(`<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID Version="1">111</PMID><Article><Journal><JournalIssue><PubDate><Year>2023</Year></PubDate></JournalIssue><ISOAbbreviation>Lancet</ISOAbbreviation></Journal><ArticleTitle>Iron &amp; anaemia: a <i>meta</i>-analysis</ArticleTitle><Abstract><AbstractText Label="BACKGROUND">Iron helps.</AbstractText><AbstractText>More.</AbstractText></Abstract><PublicationTypeList><PublicationType UI="D1">Meta-Analysis</PublicationType></PublicationTypeList></Article></MedlineCitation></PubmedArticle><PubmedArticle><MedlineCitation><PMID>222</PMID><Article><ArticleTitle>An RCT</ArticleTitle><PublicationTypeList><PublicationType>Randomized Controlled Trial</PublicationType></PublicationTypeList></Article></MedlineCitation></PubmedArticle></PubmedArticleSet>`);
  }) as typeof fetch;
  try {
    const { sources } = await gatherEvidence([{ topic: "Iron", pubmed_query: "iron", related_tests: [] }]);
    assert.equal(sources.length, 2);
    assert.deepEqual(sources.map((s) => [s.id, s.pmid, s.strength]), [["E1", "111", "strong"], ["E2", "222", "moderate"]]);
    assert.equal(sources[0].title, "Iron & anaemia: a meta-analysis");
    assert.equal(sources[0].abstract, "Iron helps. More.");
    assert.equal(sources[0].url, "https://pubmed.ncbi.nlm.nih.gov/111/");
    assert.match(decodeURIComponent(calls[0]), /meta-analysis\[pt\]/);
  } finally {
    globalThis.fetch = realFetch;
  }
});
