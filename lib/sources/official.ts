import { getText, stripTags, xmlTag } from "./http";

export interface OfficialSummary { source: "MedlinePlus" | "NIH ODS"; title: string; summary: string; url: string }

/** MedlinePlus health-topic search (U.S. National Library of Medicine, public web service). */
export async function medlinePlus(term: string): Promise<OfficialSummary | null> {
  const xml = await getText(`${process.env.LABLENS_MEDLINEPLUS_BASE || "https://wsearch.nlm.nih.gov"}/ws/query?${new URLSearchParams({ db: "healthTopics", term, retmax: "1" })}`);
  return parseMedlinePlus(xml);
}

export function parseMedlinePlus(xml: string): OfficialSummary | null {
  const doc = /<document\s+[^>]*url="([^"]+)"[^>]*>([\s\S]*?)<\/document>/.exec(xml);
  if (!doc) return null;
  const field = (name: string) => {
    const m = new RegExp(`<content name="${name}">([\\s\\S]*?)</content>`).exec(doc[2]);
    return m ? stripTags(m[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">")) : "";
  };
  const summary = field("FullSummary") || field("snippet");
  if (!summary) return null;
  return { source: "MedlinePlus", title: field("title") || "MedlinePlus", summary: summary.slice(0, 2500), url: doc[1] };
}

/** "omega-3 fatty acids" → "Omega3FattyAcids", the resource names the NIH ODS fact-sheet API uses. */
export function odsResourceName(name: string): string {
  return name.replace(/[^A-Za-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join("");
}

/** NIH Office of Dietary Supplements fact sheet (official public API, consumer reading level). */
export async function odsFactSheet(supplement: string): Promise<OfficialSummary | null> {
  const resource = odsResourceName(supplement);
  if (!resource) return null;
  const qs = new URLSearchParams({ resourcename: resource, readinglevel: "Consumer", outputformat: "XML" });
  const xml = await getText(`${process.env.LABLENS_ODS_BASE || "https://ods.od.nih.gov"}/api/?${qs}`);
  return parseOds(xml, resource);
}

export function parseOds(xml: string, resource: string): OfficialSummary | null {
  const content = xmlTag(xml, "Content");
  if (!content) return null;
  const title = stripTags(xmlTag(xml, "Title") ?? resource);
  const text = stripTags(content.replace(/<!\[CDATA\[|\]\]>/g, ""));
  if (text.length < 80) return null;
  return { source: "NIH ODS", title, summary: text.slice(0, 3500), url: `https://ods.od.nih.gov/factsheets/${resource}-Consumer/` };
}

/** Outbound "read more" links. Examine.com is linked, never fetched: its terms limit use to personal use. */
export function readMoreLinks(topic: string, kind: "condition" | "helper" | "drug") {
  const q = encodeURIComponent(topic);
  const links = [
    { label: "PubMed", url: `https://pubmed.ncbi.nlm.nih.gov/?term=${q}&filter=pubt.meta-analysis&filter=pubt.systematicreview` },
    { label: "Cochrane Library", url: `https://www.cochranelibrary.com/search?q=${q}` },
    { label: "ClinicalTrials.gov", url: `https://clinicaltrials.gov/search?${kind === "condition" ? "cond" : "intr"}=${q}` },
    { label: "MedlinePlus", url: `https://medlineplus.gov/search/?query=${q}` },
    { label: "WHO", url: `https://www.who.int/publications/b/search?term=${q}` },
  ];
  if (kind === "drug") {
    links.unshift({ label: "DailyMed (FDA label)", url: `https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=${q}` });
    links.push({ label: "MedlinePlus drug information", url: `https://medlineplus.gov/druginformation.html` });
  }
  if (kind === "helper") {
    links.unshift({ label: "Examine.com", url: `https://examine.com/search/?q=${q}` });
    links.push({ label: "NIH Office of Dietary Supplements", url: `https://ods.od.nih.gov/search.aspx?q=${q}` });
  }
  return links;
}
