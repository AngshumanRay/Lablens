import { test } from "node:test";
import assert from "node:assert/strict";
import { normaliseLikelihoods } from "../lib/health/likelihood";
import { emergencyPhrases } from "../lib/health/emergency-text";
import { parseTrials } from "../lib/sources/trials";
import { parseMedlinePlus, parseOds, odsResourceName, readMoreLinks } from "../lib/sources/official";

test("likelihoods: sorted, bounded, never certain, always room for 'something else'", () => {
  const { rows, other } = normaliseLikelihoods([
    { name: "B", low: 10, high: 20 },
    { name: "A", low: 90, high: 120 }, // over-confident input
    { name: "C", low: 40, high: 30 }, // reversed bounds
    { name: "bad", low: NaN, high: 5 },
  ]);
  assert.deepEqual(rows.map((r) => r.item.name), ["A", "C", "B"]);
  for (const r of rows) assert.ok(r.low <= r.mid && r.mid <= r.high && r.high <= 95);
  assert.ok(other >= 10, `other=${other}`);
  assert.ok(rows.reduce((s, r) => s + r.mid, 0) + other <= 101);
});

test("likelihoods: small totals are left alone", () => {
  const { rows, other } = normaliseLikelihoods([{ name: "X", low: 20, high: 30 }, { name: "Y", low: 5, high: 15 }]);
  assert.deepEqual(rows.map((r) => r.mid), [25, 10]);
  assert.equal(other, 65);
});

test("emergency phrases are caught in English, Hindi, romanised Hindi and Bengali", () => {
  assert.deepEqual(emergencyPhrases("I have chest pain and sweating"), ["chest_pain"]);
  assert.deepEqual(emergencyPhrases("मेरे पिताजी के सीने में दर्द है"), ["chest_pain"]);
  assert.deepEqual(emergencyPhrases("papa ke seene me dard hai"), ["chest_pain"]);
  assert.deepEqual(emergencyPhrases("মায়ের বুকে ব্যথা হচ্ছে"), ["chest_pain"]);
  assert.deepEqual(emergencyPhrases("আমার শ্বাস নিতে পারছি না"), ["breathing"]);
  assert.ok(emergencyPhrases("I want to kill myself").includes("suicide"));
  assert.deepEqual(emergencyPhrases("I feel tired all the time and my hair is falling"), []);
  assert.deepEqual(emergencyPhrases("थकान रहती है, बाल झड़ रहे हैं"), []);
});

test("ClinicalTrials.gov v2 response parsing", () => {
  const trials = parseTrials({
    studies: [{
      protocolSection: {
        identificationModule: { nctId: "NCT01234567", briefTitle: "Vitamin D for Fatigue" },
        statusModule: { overallStatus: "COMPLETED", startDateStruct: { date: "2019-03" } },
        designModule: { studyType: "INTERVENTIONAL", phases: ["PHASE2", "PHASE3"], enrollmentInfo: { count: 120 } },
      },
      hasResults: true,
    }, { protocolSection: {} }],
  });
  assert.equal(trials.length, 1);
  assert.deepEqual(trials[0], { nct: "NCT01234567", title: "Vitamin D for Fatigue", status: "COMPLETED", phase: "Phase 2, Phase 3", enrollment: 120, type: "INTERVENTIONAL", start: "2019-03", hasResults: true, url: "https://clinicaltrials.gov/study/NCT01234567" });
});

test("MedlinePlus and NIH ODS parsing", () => {
  const mp = parseMedlinePlus(`<nlmSearchResult><list num="1"><document rank="0" url="https://medlineplus.gov/anemia.html"><content name="title">&lt;span class="qt0"&gt;Anemia&lt;/span&gt;</content><content name="FullSummary">&lt;p&gt;Anemia is a condition in which your blood has a lower than normal amount of red blood cells.&lt;/p&gt;</content></document></list></nlmSearchResult>`);
  assert.equal(mp?.title, "Anemia");
  assert.match(mp!.summary, /^Anemia is a condition/);
  assert.equal(mp?.url, "https://medlineplus.gov/anemia.html");

  assert.equal(odsResourceName("omega-3 fatty acids"), "Omega3FattyAcids");
  assert.equal(odsResourceName("Vitamin D"), "VitaminD");
  const ods = parseOds(`<Factsheet><Title>Vitamin D</Title><Content><![CDATA[<h2>What is vitamin D?</h2><p>Vitamin D is a nutrient you need for good health. It helps your body absorb calcium, one of the main building blocks for strong bones.</p>]]></Content></Factsheet>`, "VitaminD");
  assert.equal(ods?.source, "NIH ODS");
  assert.match(ods!.summary, /helps your body absorb calcium/);
  assert.equal(ods?.url, "https://ods.od.nih.gov/factsheets/VitaminD-Consumer/");
});

test("Examine.com is linked for supplements, never fetched", () => {
  const links = readMoreLinks("ashwagandha", "helper");
  assert.equal(links[0].label, "Examine.com");
  assert.equal(links[0].url, "https://examine.com/search/?q=ashwagandha");
  assert.ok(!readMoreLinks("anemia", "condition").some((l) => l.label === "Examine.com"));
});

test("openFDA drug label parsing keeps safety sections and links to DailyMed", async () => {
  const { parseFdaLabel } = await import("../lib/sources/fda");
  const label = parseFdaLabel({ results: [{
    set_id: "abc-123",
    openfda: { brand_name: ["MICARDIS"], generic_name: ["TELMISARTAN"] },
    boxed_warning: ["WARNING: FETAL TOXICITY. When pregnancy is detected, discontinue as soon as possible."],
    indications_and_usage: ["Telmisartan is indicated for the treatment of hypertension."],
    drug_interactions: ["Lithium: increases in serum lithium concentrations."],
  }] });
  assert.equal(label?.brand, "MICARDIS");
  assert.deepEqual(label?.sections.map((s) => s.key), ["boxed_warning", "indications", "interactions"]);
  assert.equal(label?.url, "https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=abc-123");
  assert.equal(parseFdaLabel({ results: [] }), null);
});
