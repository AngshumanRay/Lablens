import type { IngestedPart } from "../ingest";
import { S, structuredCall, type ContentBlock } from "./claude";
import type { Extraction } from "./types";

const FLAGS = ["low", "high", "critical_low", "critical_high", "abnormal", "normal", "unknown"];

const schema = S.obj({
  documents: S.arr(S.obj({
    source_file: S.str(),
    report_type: S.str("e.g. 'Complete blood count', 'Lipid profile', 'MRI brain', 'Discharge summary', 'Prescription'"),
    report_date: S.nstr("YYYY-MM-DD sample/report date if shown"),
    facility: S.nstr("lab or hospital name if shown"),
  })),
  patient: S.obj({
    age_years: S.num(),
    sex: S.enum(["male", "female", "unknown"]),
    known_conditions: S.arr(S.str(), "diagnoses stated in the documents or by the user"),
    medications: S.arr(S.str(), "medicines named in the documents or by the user"),
  }),
  findings: S.arr(S.obj({
    test_name: S.str("name exactly as printed"),
    standard_name: S.str("canonical lower-case English name, e.g. 'hemoglobin', 'tsh', 'ldl cholesterol', 'hba1c', 'vitamin d (25-oh)'"),
    loinc: S.nstr("LOINC code if confident, else null"),
    category: S.str("e.g. 'blood count','lipids','diabetes','thyroid','kidney','liver','vitamins','iron','hormones','urine','inflammation','cardiac','electrolytes','other'"),
    value: S.str("value as printed, including < or >"),
    numeric_value: S.num(),
    unit: S.str(),
    reference_range: S.str("as printed, '' if absent"),
    ref_low: S.num(),
    ref_high: S.num(),
    flag: S.enum(FLAGS, "use the lab's flag; if none, compare to the printed range; 'critical_*' only for dangerous values"),
    date: S.nstr("YYYY-MM-DD"),
    source_file: S.str(),
  })),
  narrative_findings: S.arr(S.obj({
    source_file: S.str(),
    section: S.str(),
    text: S.str("the finding in the report's own words, without patient identifiers"),
    significance: S.enum(["normal", "minor", "needs_follow_up", "urgent"]),
  }), "for imaging, pathology, ECG, discharge summaries and other written findings"),
  research_topics: S.arr(S.obj({
    topic: S.str("short plain-English topic, e.g. 'Iron deficiency without anaemia'"),
    pubmed_query: S.str("a precise PubMed query using MeSH terms where possible, e.g. '\"Iron Deficiencies\"[Mesh] AND ferritin AND treatment'"),
    related_tests: S.arr(S.str(), "standard_name values this topic explains"),
  }), "max 6, only for abnormal or noteworthy results, most important first"),
  unreadable: S.arr(S.str(), "parts that could not be read clearly (blurred, cut off, handwriting)"),
});

const SYSTEM = `You are the extraction agent of LabLens, a medical-report explainer.
Read every uploaded document (lab reports, scans reports, prescriptions, discharge summaries, any language) and return ALL results through the tool.
Rules:
- Extract every measured value, even normal ones. Never invent values; if something is unreadable, list it in "unreadable".
- Keep the lab's own units and reference ranges. Parse numbers into numeric_value / ref_low / ref_high when possible.
- Reports from different dates must keep their own dates so trends can be computed.
- Do NOT copy patient names, ID numbers, phone numbers or addresses anywhere in your output.
- Translate non-English test names into English for standard_name, keep test_name as printed.
- Use "critical_low"/"critical_high" only for values that are dangerous enough to need same-day medical attention.
- For written reports (imaging, histopathology, ECG, discharge summaries) put each key statement in narrative_findings.`;

export function partsToContent(parts: IngestedPart[]): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  for (const p of parts) {
    if (p.kind === "pdf") {
      blocks.push({ type: "document", title: p.name, source: { type: "base64", media_type: "application/pdf", data: p.base64 } });
    } else if (p.kind === "image") {
      blocks.push({ type: "text", text: `=== File: ${p.name} (image) ===` });
      blocks.push({ type: "image", source: { type: "base64", media_type: p.mediaType, data: p.base64 } });
    } else {
      blocks.push({ type: "text", text: `=== File: ${p.name} (${p.format}) ===\n${p.text}` });
    }
  }
  return blocks;
}

export async function extractFindings(parts: IngestedPart[], userContext: string): Promise<Extraction> {
  const content: ContentBlock[] = [
    ...partsToContent(parts),
    { type: "text", text: `Context supplied by the user (may be empty): ${userContext || "none"}\nToday's date: ${new Date().toISOString().slice(0, 10)}\nExtract everything now.` },
  ];
  const out = await structuredCall<Extraction>({
    system: SYSTEM,
    content,
    toolName: "record_findings",
    toolDescription: "Record every finding extracted from the user's medical documents.",
    schema,
    maxTokens: 32000,
  });
  // Normalise defensively: models occasionally omit arrays
  out.findings = (out.findings ?? []).map((f) => ({ ...f, standard_name: (f.standard_name || f.test_name).toLowerCase().trim() }));
  out.narrative_findings ??= [];
  out.research_topics = (out.research_topics ?? []).slice(0, 6);
  out.documents ??= [];
  out.unreadable ??= [];
  out.patient ??= { age_years: null, sex: "unknown", known_conditions: [], medications: [] };
  return out;
}
