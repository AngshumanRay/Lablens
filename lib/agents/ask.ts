import { randomUUID } from "node:crypto";
import { ingestFiles, type InputFile } from "../ingest";
import { emergencyPhrases } from "../health/emergency-text";
import { normaliseLikelihoods } from "../health/likelihood";
import { AI_LANGUAGE, type Lang } from "../i18n/langs";
import { CodedError } from "../errors";
import { S, structuredCall, translateJson } from "./claude";
import { languageRule, scriptOk } from "../i18n/script";
import { bestPapers, grade, studyCounts, type Paper } from "./evidence";
import { extractFindings } from "./extract";
import { findRedFlags } from "./redflags";
import { relevantSkills } from "./skills";
import type { EvidenceSource, Extraction, Strength } from "./types";
import { urgencyRank, type Answer, type Helper, type HelperKind, type Urgency, type Verdict } from "./ask-types";

export interface AskInput {
  question: string;
  files: InputFile[];
  lang: Lang;
  profile: { age?: number | null; sex?: string; pregnant?: boolean; conditions?: string[]; medications?: string[] };
}
type Emit = (stage: string) => void;

const URGENCY = S.enum(["emergency", "today", "soon", "routine", "self_care"], "emergency = call ambulance now; today = doctor within 24 h; soon = within a few days; routine = discuss at a normal appointment; self_care = home care with warning signs");

const assessSchema = S.obj({
  urgency: URGENCY,
  urgency_reason: S.str(),
  understood: S.arr(S.str(), "3-8 short bullet points of what you took from the person's words and reports (symptoms, key results, context)"),
  possibilities: S.arr(S.obj({
    name: S.str("in the output language"),
    name_en: S.str("English medical name"),
    low: S.num("lower bound of your rough likelihood estimate, 0-95 percent"),
    high: S.num("upper bound, 0-95 percent"),
    why_for: S.arr(S.str(), "facts from THIS person's information that point towards it"),
    why_against: S.arr(S.str(), "facts that point away from it, or what is missing"),
    confirm_with: S.arr(S.str(), "tests or examinations a doctor would use"),
    pubmed_query: S.str("PubMed query for diagnosis/management evidence"),
  }), "2-6 possibilities including common, benign ones and anything serious that must be ruled out; empty if the person only asked about a supplement or a general question"),
  helpers: S.arr(S.obj({
    name: S.str("in the output language, with the English name in brackets if different"),
    name_en: S.str(),
    kind: S.enum(["supplement", "medicine", "lifestyle", "food", "medical"], "medicine = a specific named drug (the person asked about it or takes it); medical = a treatment only a doctor can give"),
    for_what: S.str("which problem it addresses"),
    pubmed_query: S.str("PubMed query for its effect on that problem, e.g. '(\"Vitamin D\"[Mesh]) AND fatigue'"),
  }), "3-6 things that may help: supplements and medicines the person asked about or that research has tested, lifestyle and food changes, and 'see a doctor for X treatment' items. Include supplements that research says do NOT work if people commonly try them. If the person simply asks about a medicine or supplement, make it the first helper."),
  next_steps: S.arr(S.str(), "3-5 concrete next steps in order"),
  ask_doctor: S.arr(S.str(), "3-6 questions to ask a doctor"),
  clarify: S.arr(S.str(), "0-4 questions whose answers would change the estimates most"),
});

const ASSESS_SYSTEM = `You are the assessment agent of LabLens, a health app for people with no medical training, mainly in India and Bangladesh.
The person tells you what is going on in their own words and may attach reports. Your job: work out what is most likely going on, how urgent it is, and what may help, so they can have a better conversation with a doctor.
Rules:
- Likelihoods are ROUGH estimates for people with this person's age, sex, symptoms and results, not a diagnosis. Give honest ranges; widen them when information is thin. Never put any single possibility above 85% from a text description. Always include serious conditions that need ruling out when relevant, even if unlikely.
- When in doubt about urgency, choose the more urgent level. Emergencies: chest pain, stroke signs, severe breathlessness, fainting, seizures, heavy bleeding, suicidal thoughts, pregnancy danger signs, very sick infants.
- Consider common local causes (iron deficiency, vitamin B12 / D deficiency, thyroid, diabetes, dengue, malaria, typhoid, TB, anaemia from thalassaemia trait).
- Never give prescription drug names with doses. Never tell anyone to stop a prescribed medicine.
- Write every human-readable field in the requested language, simply, for a worried person with no medical training.`;

const finalSchema = S.obj({
  headline: S.str("one calm sentence"),
  summary: S.str("2-4 plain sentences: what is most likely going on, what to do first"),
  helpers: S.arr(S.obj({
    name_en: S.str("must match one of the helper name_en values given"),
    verdict: S.enum(["helps", "may_help", "unclear", "doesnt_help", "avoid"]),
    summary: S.str("1-2 sentences: what the studies found, in plain words"),
    caution: S.str("main safety point, or ''"),
    source_ids: S.arr(S.str(), "E-ids of the supplied papers that support the summary"),
  })),
});

const FINAL_SYSTEM = `You are the evidence writer of LabLens. For each helper, read ONLY the supplied paper abstracts and decide the verdict:
helps = good-quality studies consistently show benefit for this problem; may_help = some positive evidence but small or mixed; unclear = too little evidence; doesnt_help = good studies show no benefit; avoid = risks outweigh benefits for this person.
Cite only E-ids you were given. Never invent study results. If the abstracts do not address the question, say the evidence is unclear.
Write in the requested language, simply. Keep supplement names recognisable (English name in brackets).`;

interface RawAssess {
  urgency: Urgency; urgency_reason: string; understood: string[];
  possibilities: { name: string; name_en: string; low: number; high: number; why_for: string[]; why_against: string[]; confirm_with: string[]; pubmed_query: string }[];
  helpers: { name: string; name_en: string; kind: HelperKind; for_what: string; pubmed_query: string }[];
  next_steps: string[]; ask_doctor: string[]; clarify: string[];
}

export async function ask(input: AskInput, emit: Emit): Promise<Answer> {
  const language = AI_LANGUAGE[input.lang];
  const warnings: string[] = [];

  // 1. Read any reports
  let extraction: Extraction | null = null;
  if (input.files.length) {
    emit("read");
    const ingested = await ingestFiles(input.files);
    warnings.push(...ingested.warnings);
    if (ingested.parts.length) {
      const p = input.profile;
      extraction = await extractFindings(ingested.parts, [p.age && `age ${p.age}`, p.sex && `sex ${p.sex}`, input.question && `they say: ${input.question}`].filter(Boolean).join("; "));
    } else if (!input.question.trim()) {
      throw new CodedError("unreadable");
    }
  }

  // 2. Rule-based safety, before any AI judgement
  const redFlags = extraction ? findRedFlags(extraction, input.lang) : [];
  const phrases = emergencyPhrases(input.question);

  // 3. Assessment
  emit("think");
  const skills = await relevantSkills([
    ...(extraction?.findings.map((f) => f.category) ?? []),
    ...(extraction?.findings.filter((f) => f.flag !== "normal").map((f) => f.standard_name) ?? []),
  ]);
  const raw = await structuredCall<RawAssess>({
    system: `${languageRule(language)}\n\n${ASSESS_SYSTEM}\n\nClinical reference notes:\n${skills || "none"}\n\n${languageRule(language)}`,
    content: [{ type: "text", text: JSON.stringify({
      output_language: language,
      person: input.profile,
      their_words: input.question || "(no text — explain the attached reports)",
      report_results: extraction?.findings.map(({ source_file: _s, loinc: _l, ...f }) => f) ?? [],
      written_findings: extraction?.narrative_findings ?? [],
      rule_based_alerts: redFlags.map((f) => f.title),
    }) }],
    toolName: "assess",
    toolDescription: "Return the assessment.",
    schema: assessSchema,
    maxTokens: 12000,
  });
  const possibilitiesRaw = (raw.possibilities ?? []).slice(0, 6);
  const helpersRaw = (raw.helpers ?? []).slice(0, 6);

  // 4. Evidence from PubMed for each helper (and the top possibilities)
  emit("research");
  const sources: EvidenceSource[] = [];
  const add = (p: Paper, topic: string) => {
    const existing = sources.find((s) => s.pmid === p.pmid);
    if (existing) return existing.id;
    const id = `E${sources.length + 1}`;
    sources.push({ ...p, id, topic });
    return id;
  };
  const helperEvidence = new Map<string, { ids: string[]; best: Strength; reviews: number; trials: number }>();
  for (const h of helpersRaw) {
    try {
      const [papers, counts] = await Promise.all([bestPapers(h.pubmed_query, 3), studyCounts(h.pubmed_query).catch(() => ({ reviews: 0, trials: 0 }))]);
      const ids = papers.map((p) => add(p, h.name_en));
      const best = papers.reduce<Strength>((acc, p) => (rankStrength(grade(p.publication_types).strength) > rankStrength(acc) ? grade(p.publication_types).strength : acc), "limited");
      helperEvidence.set(h.name_en, { ids, best, ...counts });
    } catch (err) {
      warnings.push(`Research lookup failed for ${h.name_en} (${(err as Error).message}).`);
      helperEvidence.set(h.name_en, { ids: [], best: "limited", reviews: 0, trials: 0 });
    }
  }
  for (const p of possibilitiesRaw.slice(0, 3)) {
    try { for (const paper of await bestPapers(p.pubmed_query, 2)) add(paper, p.name_en); }
    catch { /* optional */ }
  }

  // 5. Evidence-grounded verdicts and the plain-language summary
  emit("write");
  const final = await structuredCall<{ headline: string; summary: string; helpers: { name_en: string; verdict: Verdict; summary: string; caution: string; source_ids: string[] }[] }>({
    system: `${languageRule(language)}\n\n${FINAL_SYSTEM}\n\n${languageRule(language)}`,
    content: [{ type: "text", text: JSON.stringify({
      output_language: language,
      their_words: input.question,
      assessment: { urgency: raw.urgency, possibilities: possibilitiesRaw.map((p) => ({ name: p.name, low: p.low, high: p.high })) },
      helpers: helpersRaw.map((h) => ({ name_en: h.name_en, for_what: h.for_what, papers: helperEvidence.get(h.name_en)?.ids ?? [] })),
      papers: sources.map(({ id, title, design, year, abstract }) => ({ id, title, design, year, abstract })),
    }) }],
    toolName: "write_answer",
    toolDescription: "Return the headline, summary and helper verdicts.",
    schema: finalSchema,
    maxTokens: 8000,
  });

  // 5b. Strict language: if any text drifted into another language, translate it (never numbers or enums)
  let assessed = raw;
  if (!scriptOk([raw.urgency_reason, ...(raw.next_steps ?? []), ...(raw.understood ?? [])].join(" "), input.lang)) {
    assessed = await translateJson(raw, language);
  }
  let written = final;
  if (!scriptOk([final.headline, final.summary, ...(final.helpers ?? []).map((h) => h.summary)].join(" "), input.lang)) {
    written = await translateJson(final, language);
  }
  Object.assign(raw, { urgency_reason: assessed.urgency_reason, understood: assessed.understood, next_steps: assessed.next_steps, ask_doctor: assessed.ask_doctor, clarify: assessed.clarify });
  raw.possibilities?.forEach((p, i) => { const q = assessed.possibilities?.[i]; if (q) Object.assign(p, { name: q.name, why_for: q.why_for, why_against: q.why_against, confirm_with: q.confirm_with }); });
  raw.helpers?.forEach((h, i) => { const q = assessed.helpers?.[i]; if (q) Object.assign(h, { name: q.name, for_what: q.for_what }); });
  Object.assign(final, { headline: written.headline, summary: written.summary });
  final.helpers?.forEach((h, i) => { const q = written.helpers?.[i]; if (q) Object.assign(h, { summary: q.summary, caution: q.caution }); });

  // 6. Deterministic post-processing: likelihood maths, evidence strength, citations, urgency floor
  const { rows, other } = normaliseLikelihoods(possibilitiesRaw);
  const validIds = new Set(sources.map((s) => s.id));
  const helpers: Helper[] = helpersRaw.map((h) => {
    const ev = helperEvidence.get(h.name_en) ?? { ids: [], best: "limited" as Strength, reviews: 0, trials: 0 };
    const f = final.helpers?.find((x) => x.name_en.toLowerCase() === h.name_en.toLowerCase());
    const ids = (f?.source_ids ?? []).filter((id) => validIds.has(id));
    return {
      name: h.name, name_en: h.name_en, kind: h.kind, for_what: h.for_what,
      verdict: f?.verdict ?? "unclear",
      summary: f?.summary ?? "",
      caution: f?.caution ?? "",
      strength: ids.length ? ev.best : "limited",
      reviews: ev.reviews, trials: ev.trials,
      source_ids: ids,
    };
  });

  let urgency: Urgency = raw.urgency;
  let fromRules = false;
  if (phrases.length && urgencyRank(urgency) < urgencyRank("emergency")) { urgency = "emergency"; fromRules = true; }
  if (redFlags.some((f) => f.severity === "urgent") && urgencyRank(urgency) < urgencyRank("today")) { urgency = "today"; fromRules = true; }
  const age = input.profile.age ?? null;
  if ((input.profile.pregnant || (age !== null && (age < 1 || age >= 75))) && urgency === "self_care") urgency = "soon";

  return {
    id: randomUUID(),
    created_at: new Date().toISOString(),
    lang: input.lang,
    question: input.question,
    urgency,
    urgency_reason: raw.urgency_reason,
    urgency_from_rules: fromRules,
    headline: final.headline,
    summary: final.summary,
    understood: raw.understood ?? [],
    possibilities: rows.map((r) => ({
      name: r.item.name, name_en: r.item.name_en, low: r.low, mid: r.mid, high: r.high,
      why_for: r.item.why_for ?? [], why_against: r.item.why_against ?? [], confirm_with: r.item.confirm_with ?? [],
    })),
    other,
    helpers,
    next_steps: raw.next_steps ?? [],
    ask_doctor: raw.ask_doctor ?? [],
    clarify: (raw.clarify ?? []).slice(0, 4),
    findings: extraction?.findings ?? [],
    red_flags: redFlags,
    sources,
    warnings,
  };
}

const rankStrength = (s: Strength) => ({ limited: 0, moderate: 1, strong: 2 })[s];
