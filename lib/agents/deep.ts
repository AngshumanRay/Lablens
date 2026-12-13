import { AI_LANGUAGE, type Lang } from "../i18n/langs";
import { medlinePlus, odsFactSheet, readMoreLinks, type OfficialSummary } from "../sources/official";
import { searchTrials, type Trial } from "../sources/trials";
import { fdaLabel, type DrugLabel } from "../sources/fda";
import { findExperiences } from "../store/experiences";
import { S, structuredCall, translateJson } from "./claude";
import { languageRule, scriptOk } from "../i18n/script";
import { bestPapers } from "./evidence";
import type { EvidenceSource, ExperienceDigest } from "./types";
import type { DeepDive } from "./ask-types";

export interface DeepInput {
  topic: string; // English name of the condition or helper
  kind: "condition" | "helper" | "drug";
  context: string; // e.g. the problem the helper is for, or the person's situation
  lang: Lang;
}

const schema = S.obj({
  overview: S.str("3-5 plain sentences"),
  key_points: S.arr(S.str(), "4-7 most useful facts"),
  studies: S.arr(S.obj({
    source_id: S.str("E-id"),
    finding: S.str("what this study found, one plain sentence"),
    design: S.str("e.g. 'Cochrane review of 12 trials', 'randomised trial'"),
    participants: S.num("number of people studied if stated in the abstract, else null"),
    result: S.enum(["positive", "negative", "mixed", "neutral"]),
  }), "one card per supplied paper that is relevant; skip irrelevant ones"),
  amounts_in_studies: S.nstr("for supplements only: the amounts and durations used in the supplied studies or official fact sheet, stated as what studies used, not as advice; null otherwise"),
  safety: S.arr(S.str(), "side effects and safety facts"),
  avoid_if: S.arr(S.str(), "who should avoid it or needs a doctor's advice first"),
  interactions: S.arr(S.str(), "known interactions with medicines"),
  people_say: S.nstr("summary of the supplied patient experiences ONLY, framed as personal experiences; null if none supplied"),
  experience_ids: S.arr(S.str()),
  official_plain: S.nstr("the official (MedlinePlus / NIH / FDA label) information rewritten in plain words in the output language; null if none supplied"),
  bottom_line: S.str("one or two sentences"),
  confidence: S.enum(["high", "medium", "low"], "how solid the overall evidence is"),
  open_questions: S.arr(S.str(), "what research has not answered yet"),
});

const SYSTEM = `You are the research agent of LabLens Bio. Explain a health topic to a person with no medical training, using ONLY the supplied papers, trials, official summaries and patient experiences.
- Every study card must come from a supplied E-id. Never invent studies, numbers or participants.
- Patient experiences are anecdotes: summarise them separately and never treat them as proof.
- For supplements, report amounts used in studies as facts about the studies, and say to check with a doctor or pharmacist before taking anything, especially with other medicines, in pregnancy, or for children.
- For medicines, explain the official FDA label sections supplied (what it treats, who must not take it, warnings, interactions, side effects) in plain words. Never give prescription drug doses. Never tell anyone to stop a prescribed medicine.
- Indian and Bangladeshi brand names often differ from US ones; say so when the label found is for the same ingredient under another brand.
- Write in the requested language, simply. Keep scientific names recognisable.`;

export async function deepDive(input: DeepInput): Promise<DeepDive> {
  const warnings: string[] = [];
  const query = input.kind !== "condition" && input.context ? `(${input.topic}) AND (${input.context})` : input.topic;
  const safe = async <T>(label: string, p: Promise<T>, fallback: T): Promise<T> => {
    try { return await p; } catch (err) { warnings.push(`${label}: ${(err as Error).message}`); return fallback; }
  };

  const [papers, trials, official, experiences, label] = await Promise.all([
    safe("PubMed", bestPapers(query, 6, { cochrane: true }), []),
    safe("ClinicalTrials.gov", input.kind === "condition" ? searchTrials(input.topic) : searchTrials(input.context || input.topic, input.topic), [] as Trial[]),
    Promise.all([
      safe("MedlinePlus", medlinePlus(input.topic), null),
      input.kind === "helper" ? safe("NIH ODS", odsFactSheet(input.topic), null) : Promise.resolve(null),
    ]).then((x) => x.filter((o): o is OfficialSummary => o !== null)),
    findExperiences([input.topic, input.context].filter(Boolean)).catch(() => [] as ExperienceDigest[]),
    input.kind === "drug" ? safe("openFDA", fdaLabel(input.topic), null) : Promise.resolve(null as DrugLabel | null),
  ]);

  const sources: EvidenceSource[] = papers.map((p, i) => ({ ...p, id: `E${i + 1}`, topic: input.topic }));

  const out = await structuredCall<Omit<DeepDive, "topic" | "kind" | "sources" | "trials" | "official" | "label" | "experiences" | "links" | "warnings">>({
    system: `${languageRule(AI_LANGUAGE[input.lang])}\n\n${SYSTEM}\n\n${languageRule(AI_LANGUAGE[input.lang])}`,
    content: [{ type: "text", text: JSON.stringify({
      output_language: AI_LANGUAGE[input.lang],
      topic: input.topic, kind: input.kind, context: input.context,
      papers: sources.map(({ id, title, journal, year, design, abstract }) => ({ id, title, journal, year, design, abstract })),
      trials: trials.map(({ nct, title, status, phase, enrollment, hasResults }) => ({ nct, title, status, phase, enrollment, hasResults })),
      official: official.map(({ source, title, summary }) => ({ source, title, summary })),
      fda_label: label ? { brand: label.brand, generic: label.generic, sections: label.sections } : null,
      patient_experiences: experiences,
    }) }],
    toolName: "explain_topic",
    toolDescription: "Return the deep-dive explanation.",
    schema,
    maxTokens: 12000,
  });

  let text = out;
  if (!scriptOk([out.overview, out.bottom_line, ...(out.key_points ?? [])].join(" "), input.lang)) text = await translateJson(out, AI_LANGUAGE[input.lang]);
  Object.assign(out, text);

  // Citation guard: drop study cards and experience references that do not match supplied material
  const ids = new Set(sources.map((s) => s.id));
  const xIds = new Set(experiences.map((x) => x.id));
  const studies = (out.studies ?? []).filter((s) => ids.has(s.source_id));
  const experienceIds = (out.experience_ids ?? []).filter((x) => xIds.has(x));

  return {
    ...out,
    studies,
    experience_ids: experienceIds,
    people_say: experiences.length ? out.people_say : null,
    official_plain: official.length || label ? out.official_plain : null,
    amounts_in_studies: input.kind === "helper" ? out.amounts_in_studies : null, // never for prescription medicines
    topic: input.topic,
    kind: input.kind,
    sources,
    trials,
    official,
    label,
    experiences: experiences.map((x) => ({ id: x.id, story: x.story, what_tried: x.what_tried, outcome: x.outcome, age_band: x.age_band })),
    links: readMoreLinks(input.topic, input.kind),
    warnings,
  };
}
