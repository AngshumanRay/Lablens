import type { EvidenceSource, ResearchTopic, Strength } from "./types";

const EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils";
const HIGH_QUALITY = '(practice guideline[pt] OR guideline[pt] OR meta-analysis[pt] OR systematic review[pt] OR randomized controlled trial[pt])';

/**
 * Evidence agent: searches PubMed for guidelines, meta-analyses, systematic reviews and RCTs
 * on each research topic, then fetches abstracts so the writer can only cite real papers.
 */
export async function gatherEvidence(topics: ResearchTopic[], perTopic = 3): Promise<{ sources: EvidenceSource[]; warnings: string[] }> {
  const sources: EvidenceSource[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();

  for (const t of topics) {
    try {
      let ids = await esearch(`(${t.pubmed_query}) AND ${HIGH_QUALITY} AND english[la] AND "last 15 years"[dp]`, perTopic + 2);
      if (ids.length < 2) ids = [...ids, ...(await esearch(`(${t.pubmed_query}) AND english[la]`, perTopic))];
      ids = ids.filter((id) => !seen.has(id)).slice(0, perTopic);
      if (!ids.length) { warnings.push(`No research papers found for "${t.topic}".`); continue; }
      ids.forEach((id) => seen.add(id));
      const papers = await efetch(ids);
      for (const p of papers) sources.push({ ...p, id: `E${sources.length + 1}`, topic: t.topic });
    } catch (err) {
      warnings.push(`Research lookup for "${t.topic}" failed (${(err as Error).message}).`);
    }
  }
  return { sources, warnings };
}

let last = 0;
async function ncbi(path: string, params: Record<string, string>): Promise<string> {
  const key = process.env.NCBI_API_KEY;
  const gap = key ? 110 : 350; // NCBI: 10 req/s with key, 3 without
  const wait = last + gap - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const qs = new URLSearchParams({ ...params, tool: "lablens", ...(process.env.NCBI_EMAIL && { email: process.env.NCBI_EMAIL }), ...(key && { api_key: key }) });
  const res = await fetch(`${EUTILS}/${path}?${qs}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`PubMed HTTP ${res.status}`);
  return res.text();
}

async function esearch(term: string, retmax: number): Promise<string[]> {
  const json = JSON.parse(await ncbi("esearch.fcgi", { db: "pubmed", term, retmax: String(retmax), sort: "relevance", retmode: "json" }));
  return json?.esearchresult?.idlist ?? [];
}

type Paper = Omit<EvidenceSource, "id" | "topic">;

async function efetch(ids: string[]): Promise<Paper[]> {
  const xml = await ncbi("efetch.fcgi", { db: "pubmed", id: ids.join(","), rettype: "abstract", retmode: "xml" });
  const articles = xml.split(/<PubmedArticle>/).slice(1);
  return articles.map((a) => {
    const pmid = tag(a, "PMID") ?? "";
    const pubTypes = all(a, "PublicationType");
    const abstract = all(a, "AbstractText").join(" ").slice(0, 1800);
    const { strength, design } = grade(pubTypes);
    return {
      pmid,
      title: tag(a, "ArticleTitle") ?? "Untitled",
      journal: tag(a, "ISOAbbreviation") ?? tag(a, "Title") ?? "",
      year: tag(a, "Year") ?? "",
      publication_types: pubTypes,
      strength,
      design,
      abstract,
      url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
    };
  }).filter((p) => p.pmid);
}

export function grade(pubTypes: string[]): { strength: Strength; design: string } {
  const has = (s: string) => pubTypes.some((p) => p.toLowerCase() === s);
  if (has("practice guideline") || has("guideline")) return { strength: "strong", design: "Clinical guideline" };
  if (has("meta-analysis")) return { strength: "strong", design: "Meta-analysis" };
  if (has("systematic review")) return { strength: "strong", design: "Systematic review" };
  if (has("randomized controlled trial")) return { strength: "moderate", design: "Randomised trial" };
  if (has("clinical trial")) return { strength: "moderate", design: "Clinical trial" };
  if (has("observational study") || has("cohort studies")) return { strength: "limited", design: "Observational study" };
  if (has("review")) return { strength: "limited", design: "Narrative review" };
  return { strength: "limited", design: "Study" };
}

const clean = (s: string) =>
  s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, " ").trim();
const tag = (xml: string, name: string) => {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml);
  return m ? clean(m[1]) : undefined;
};
const all = (xml: string, name: string) =>
  [...xml.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "g"))].map((m) => clean(m[1]));
