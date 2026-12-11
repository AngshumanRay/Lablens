import { getText } from "./http";

export interface Trial {
  nct: string;
  title: string;
  status: string;
  phase: string;
  enrollment: number | null;
  type: string;
  start: string;
  hasResults: boolean;
  url: string;
}

/**
 * ClinicalTrials.gov API v2 (public, no key). Returns completed-with-results and recruiting studies
 * for a condition, optionally narrowed to an intervention (e.g. a supplement).
 */
export async function searchTrials(condition: string, intervention?: string, pageSize = 6): Promise<Trial[]> {
  const qs = new URLSearchParams({ "query.cond": condition, pageSize: String(pageSize), format: "json", sort: "@relevance" });
  if (intervention) qs.set("query.intr", intervention);
  const json = JSON.parse(await getText(`${process.env.LABLENS_CTGOV_BASE || "https://clinicaltrials.gov"}/api/v2/studies?${qs}`, { minGapMs: 300 }));
  return parseTrials(json);
}

export function parseTrials(json: unknown): Trial[] {
  const studies = ((json as { studies?: unknown[] })?.studies ?? []) as Record<string, any>[];
  return studies.map((s) => {
    const p = s.protocolSection ?? {};
    const id = p.identificationModule ?? {};
    const st = p.statusModule ?? {};
    const d = p.designModule ?? {};
    const nct = String(id.nctId ?? "");
    return {
      nct,
      title: String(id.briefTitle ?? id.officialTitle ?? ""),
      status: String(st.overallStatus ?? "UNKNOWN"),
      phase: Array.isArray(d.phases) ? d.phases.filter((x: string) => x !== "NA").join(", ").replace(/PHASE/g, "Phase ") : "",
      enrollment: typeof d.enrollmentInfo?.count === "number" ? d.enrollmentInfo.count : null,
      type: String(d.studyType ?? ""),
      start: String(st.startDateStruct?.date ?? ""),
      hasResults: Boolean(s.hasResults),
      url: `https://clinicaltrials.gov/study/${nct}`,
    };
  }).filter((t) => t.nct);
}
