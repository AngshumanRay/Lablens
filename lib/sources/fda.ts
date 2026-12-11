import { getText } from "./http";

/** Official prescribing information from the US FDA drug label database (openFDA, public, no key). */
export interface DrugLabel {
  brand: string;
  generic: string;
  sections: { key: "boxed_warning" | "indications" | "contraindications" | "warnings" | "interactions" | "side_effects" | "pregnancy"; text: string }[];
  url: string; // DailyMed page for the full label
}

const FIELDS: [DrugLabel["sections"][number]["key"], string[]][] = [
  ["boxed_warning", ["boxed_warning"]],
  ["indications", ["indications_and_usage", "purpose"]],
  ["contraindications", ["contraindications", "do_not_use"]],
  ["warnings", ["warnings_and_cautions", "warnings"]],
  ["interactions", ["drug_interactions"]],
  ["side_effects", ["adverse_reactions"]],
  ["pregnancy", ["pregnancy", "pregnancy_or_breast_feeding"]],
];

export async function fdaLabel(name: string): Promise<DrugLabel | null> {
  const n = name.replace(/["\\]/g, "").trim();
  if (!n) return null;
  const search = `openfda.generic_name:"${n}"+openfda.brand_name:"${n}"+openfda.substance_name:"${n}"`;
  const base = process.env.LABLENS_OPENFDA_BASE || "https://api.fda.gov";
  try {
    const json = JSON.parse(await getText(`${base}/drug/label.json?search=${encodeURIComponent(search).replace(/%2B/g, "+")}&limit=1`));
    return parseFdaLabel(json);
  } catch (err) {
    if (/HTTP 404/.test((err as Error).message)) return null; // openFDA answers 404 when nothing matches
    throw err;
  }
}

export function parseFdaLabel(json: unknown): DrugLabel | null {
  const r = ((json as { results?: Record<string, unknown>[] })?.results ?? [])[0];
  if (!r) return null;
  const of = (r.openfda ?? {}) as Record<string, string[]>;
  const first = (v: unknown) => (Array.isArray(v) ? String(v[0] ?? "") : typeof v === "string" ? v : "");
  const sections: DrugLabel["sections"] = [];
  for (const [key, fields] of FIELDS) {
    const text = fields.map((f) => first(r[f])).find((t) => t.trim());
    if (text) sections.push({ key, text: text.replace(/\s+/g, " ").trim().slice(0, 1800) });
  }
  const setId = first(r.set_id);
  return {
    brand: first(of.brand_name),
    generic: first(of.generic_name),
    sections,
    url: setId ? `https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=${encodeURIComponent(setId)}` : "https://dailymed.nlm.nih.gov/",
  };
}
