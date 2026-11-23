import { CRITIC_MODEL, S, structuredCall } from "./claude";
import type { Briefing, EvidenceSource, ExperienceDigest, Extraction, RedFlag, Trend } from "./types";

const STRENGTH = S.enum(["strong", "moderate", "limited"]);

export const briefingSchema = S.obj({
  headline: S.str("one calm sentence summarising the overall picture"),
  overall_summary: S.str("3-6 sentences in plain language, no jargon"),
  sections: S.arr(S.obj({
    title: S.str("e.g. 'Your iron stores are low'"),
    tests: S.arr(S.str(), "test names this section covers"),
    status: S.enum(["normal", "watch", "act"], "normal = fine; watch = mildly off / recheck; act = discuss with doctor soon"),
    explanation: S.str("what the test measures and what the user's value means, at a 12-year-old reading level"),
    possible_causes: S.arr(S.str(), "common, non-alarming causes first; never diagnose"),
    evidence: S.arr(S.obj({ text: S.str(), source_ids: S.arr(S.str(), "E-ids from the evidence list ONLY"), strength: STRENGTH })),
    levers: S.arr(S.obj({
      action: S.str("something the user can discuss or do, e.g. 'Ask about checking ferritin again in 3 months'"),
      expected_effect: S.str(),
      source_ids: S.arr(S.str()),
      strength: STRENGTH,
    }), "lifestyle or follow-up actions ranked by evidence strength; no drug doses"),
    experiences_summary: S.nstr("what people with similar results reported, clearly framed as personal experiences; null if none supplied"),
    experience_ids: S.arr(S.str(), "X-ids used"),
  })),
  trend_comments: S.arr(S.obj({ test: S.str(), comment: S.str() })),
  doctor_questions: S.arr(S.str(), "5-8 specific questions to ask the doctor"),
  when_to_seek_care: S.str("clear guidance on symptoms or results that need prompt care"),
  glossary: S.arr(S.obj({ term: S.str(), meaning: S.str() })),
});

const RULES = `Non-negotiable rules:
1. You EXPLAIN and EDUCATE. You never diagnose, never prescribe, never give medicine doses, never tell anyone to stop or change a medicine.
2. Every evidence claim must cite one or more E-ids from the supplied evidence list. If no supplied source supports a claim, either drop it or state it as general knowledge without a strength rating of "strong".
3. Patient experiences (X-ids) are anecdotes, not evidence. Always frame them as "people reported…", never as proof, and point out when they disagree with the research.
4. Never write patient names or ID numbers.
5. Red flags supplied to you must be reflected in when_to_seek_care and must never be softened.
6. Use the reference ranges from the user's own lab; note that ranges differ between labs.
7. Be warm, calm and specific. No fear-mongering, no false reassurance.
8. Write the whole briefing in the requested output language. Keep test names recognisable (add the English name in brackets if you translate them).`;

export interface WriterInput {
  extraction: Extraction;
  redFlags: RedFlag[];
  trends: Trend[];
  evidence: EvidenceSource[];
  experiences: ExperienceDigest[];
  language: string;
  skills: string;
}

function payload(i: WriterInput): string {
  return JSON.stringify({
    output_language: i.language,
    patient: i.extraction.patient,
    documents: i.extraction.documents,
    findings: i.extraction.findings.map(({ source_file: _s, loinc: _l, ...f }) => f),
    narrative_findings: i.extraction.narrative_findings,
    red_flags: i.redFlags,
    trends: i.trends.map(({ test, unit, points, change_pct, direction }) => ({ test, unit, points, change_pct, direction })),
    evidence: i.evidence.map(({ id, title, journal, year, design, strength, abstract, topic }) => ({ id, topic, title, journal, year, design, strength, abstract })),
    patient_experiences: i.experiences,
  });
}

export async function writeBriefing(i: WriterInput): Promise<Briefing> {
  return structuredCall<Briefing>({
    system: `You are the writer agent of LabLens. Turn extracted medical results into a personal, evidence-backed briefing.\n\n${RULES}\n\nClinical reference notes (skills):\n${i.skills || "none"}`,
    content: [{ type: "text", text: `Write the briefing from this data. Group related tests into sections; put abnormal or noteworthy sections first, then one combined section for results that are normal.\n\n${payload(i)}` }],
    toolName: "write_briefing",
    toolDescription: "Return the user's personal health briefing.",
    schema: briefingSchema,
    maxTokens: 24000,
  });
}

const criticSchema = S.obj({
  issues: S.arr(S.str(), "each problem found and how it was fixed"),
  briefing: briefingSchema,
});

/** Critic agent: an independent pass that fact-checks the draft against sources and safety rules. */
export async function critiqueBriefing(i: WriterInput, draft: Briefing): Promise<{ briefing: Briefing; issues: string[] }> {
  const out = await structuredCall<{ issues: string[]; briefing: Briefing }>({
    model: CRITIC_MODEL(),
    system: `You are the critic agent of LabLens. You did not write the draft. Check it line by line against the source data and these rules, then return a corrected version.\n\n${RULES}\n\nCheck especially: values and units match the findings exactly; every cited E-id exists and its abstract actually supports the claim; strength labels are not inflated; nothing diagnoses or prescribes; red flags are not softened; experiences are framed as anecdotes; the language is the requested one.`,
    content: [{ type: "text", text: `SOURCE DATA:\n${payload(i)}\n\nDRAFT BRIEFING:\n${JSON.stringify(draft)}` }],
    toolName: "return_checked_briefing",
    toolDescription: "Return the list of issues found and the corrected briefing.",
    schema: criticSchema,
    maxTokens: 28000,
  });
  return { briefing: out.briefing, issues: out.issues ?? [] };
}

/** Deterministic last line of defence: drop citations to sources that don't exist. */
export function enforceCitations(b: Briefing, evidence: EvidenceSource[], experiences: ExperienceDigest[]): { briefing: Briefing; removed: number } {
  const eIds = new Set(evidence.map((e) => e.id));
  const xIds = new Set(experiences.map((x) => x.id));
  let removed = 0;
  const sections = b.sections.map((s) => {
    const evidenceClaims = s.evidence
      .map((c) => {
        const ids = c.source_ids.filter((id) => eIds.has(id));
        removed += c.source_ids.length - ids.length;
        return { ...c, source_ids: ids };
      })
      .filter((c) => c.source_ids.length > 0 || (removed++, false));
    const levers = s.levers.map((l) => {
      const ids = l.source_ids.filter((id) => eIds.has(id));
      return { ...l, source_ids: ids, strength: ids.length ? l.strength : ("limited" as const) };
    });
    const experience_ids = s.experience_ids.filter((id) => xIds.has(id));
    return { ...s, evidence: evidenceClaims, levers, experience_ids, experiences_summary: experience_ids.length ? s.experiences_summary : null };
  });
  return { briefing: { ...b, sections }, removed };
}
