import { randomUUID } from "node:crypto";
import { ingestFiles, type InputFile } from "../ingest";
import { findExperiences } from "../store/experiences";
import { MODEL } from "./claude";
import { gatherEvidence } from "./evidence";
import { extractFindings } from "./extract";
import { findRedFlags } from "./redflags";
import { relevantSkills } from "./skills";
import { computeTrends } from "./trends";
import type { AnalysisResult, ProgressEvent } from "./types";
import { AI_LANGUAGE, type Lang } from "../i18n/langs";
import { CodedError } from "../errors";
import { critiqueBriefing, enforceCitations, writeBriefing } from "./writer";

export interface AnalyzeInput {
  files: InputFile[];
  lang: Lang;
  context: { age?: string; sex?: string; conditions?: string; medications?: string; question?: string };
}

/**
 * The LabLens agent pipeline:
 *   ingest → extract → red flags (rules) → trends → evidence (PubMed) + experiences → write → critic → citation guard
 * Emits progress events so the UI can show what is happening.
 */
export async function analyze(input: AnalyzeInput, emit: (e: ProgressEvent) => void): Promise<AnalysisResult> {
  const step = (stage: string, message: string) => emit({ type: "progress", stage, message });

  step("ingest", `Reading ${input.files.length} file(s)…`);
  const ingested = await ingestFiles(input.files);
  const warnings = [...ingested.warnings];
  if (!ingested.parts.length) throw new CodedError("unreadable", warnings.join(" "));

  step("extract", "Finding every test result in your reports…");
  const c = input.context;
  const userContext = [
    c.age && `age ${c.age}`, c.sex && `sex ${c.sex}`, c.conditions && `conditions: ${c.conditions}`,
    c.medications && `medications: ${c.medications}`, c.question && `the user's question: ${c.question}`,
  ].filter(Boolean).join("; ");
  const extraction = await extractFindings(ingested.parts, userContext);
  if (!extraction.findings.length && !extraction.narrative_findings.length) {
    throw new CodedError("no_results");
  }
  if (extraction.unreadable.length) warnings.push(`Some parts could not be read clearly: ${extraction.unreadable.join("; ")}`);

  step("safety", "Checking for values that need urgent attention…");
  const redFlags = findRedFlags(extraction, input.lang);
  const trends = computeTrends(extraction.findings);

  step("evidence", `Searching medical research for ${extraction.research_topics.length} topic(s)…`);
  const keys = [
    ...new Set([
      ...extraction.findings.filter((f) => f.flag !== "normal").map((f) => f.standard_name),
      ...extraction.findings.map((f) => f.category),
      ...extraction.research_topics.map((t) => t.topic),
    ]),
  ];
  const [evidence, experiences, skills] = await Promise.all([
    gatherEvidence(extraction.research_topics),
    findExperiences([...extraction.research_topics.map((t) => t.topic), ...extraction.findings.filter((f) => f.flag !== "normal").map((f) => f.standard_name)]).catch(() => []),
    relevantSkills(keys),
  ]);
  warnings.push(...evidence.warnings);

  step("write", "Writing your personal briefing…");
  const writerInput = { extraction, redFlags, trends, evidence: evidence.sources, experiences, language: AI_LANGUAGE[input.lang], skills };
  const draft = await writeBriefing(writerInput);

  step("critic", "Independent fact-check of every claim…");
  let briefing = draft;
  let criticNotes: string[] = [];
  try {
    const checked = await critiqueBriefing(writerInput, draft);
    briefing = checked.briefing;
    criticNotes = checked.issues;
  } catch (err) {
    warnings.push(`The fact-check step could not finish (${(err as Error).message}); showing the unchecked draft with citations verified automatically.`);
  }
  const guarded = enforceCitations(briefing, evidence.sources, experiences);
  if (guarded.removed) criticNotes.push(`${guarded.removed} unsupported citation(s) or claim(s) without a real source were removed automatically.`);

  for (const tc of guarded.briefing.trend_comments ?? []) {
    const t = trends.find((x) => x.test.toLowerCase() === tc.test.toLowerCase());
    if (t) t.comment = tc.comment;
  }

  return {
    id: randomUUID(),
    created_at: new Date().toISOString(),
    language: input.lang,
    extraction,
    red_flags: redFlags,
    trends,
    evidence: evidence.sources,
    experiences,
    briefing: guarded.briefing,
    critic_notes: criticNotes,
    warnings,
    model: MODEL(),
  };
}
