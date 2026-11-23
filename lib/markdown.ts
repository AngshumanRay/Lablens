import type { AnalysisResult } from "./agents/types";
import type { Key } from "./i18n/dict";

type T = (k: Key, v?: Record<string, string | number>) => string;

/** Export a briefing as Markdown (in the user's language) to keep, print or send to a doctor. */
export function toMarkdown(r: AnalysisResult, t: T): string {
  const b = r.briefing;
  const cite = (ids: string[]) => ids.map((id) => `[${id}]`).join("");
  const out: string[] = [`# LabLens`, `_${r.created_at.slice(0, 10)} · ${t("footer.short")}_`, ""];
  if (r.red_flags.length) out.push(`## ⚠ ${t("res.urgent")}`, ...r.red_flags.map((f) => `- **${f.title}** — ${f.detail}`), "");
  out.push(`## ${b.headline}`, "", b.overall_summary, "");
  for (const s of b.sections) {
    out.push(`### ${s.title} (${t(`res.status.${s.status}` as Key)})`, "", s.explanation, "");
    if (s.possible_causes.length) out.push(`**${t("res.causes")}:**`, ...s.possible_causes.map((c) => `- ${c}`), "");
    if (s.evidence.length) out.push(`**${t("res.research")}:**`, ...s.evidence.map((c) => `- ${c.text} ${cite(c.source_ids)} _(${t(`res.strength.${c.strength}` as Key)})_`), "");
    if (s.levers.length) out.push(`**${t("res.levers")}:**`, ...s.levers.map((l) => `- ${l.action} — ${l.expected_effect} ${cite(l.source_ids)}`), "");
    if (s.experiences_summary) out.push(`**${t("res.experiences")}:** ${s.experiences_summary}`, "");
  }
  out.push(`## ${t("res.all_results")}`, "", `| ${t("res.col.test")} | ${t("res.col.value")} | ${t("res.col.range")} | ${t("res.col.status")} | ${t("res.col.date")} |`, "|---|---|---|---|---|");
  for (const f of r.extraction.findings) out.push(`| ${f.test_name} | ${f.value} ${f.unit} | ${f.reference_range} | ${t(`flag.${f.flag}` as Key)} | ${f.date ?? ""} |`);
  if (r.trends.length) out.push("", `## ${t("res.trends")}`, ...r.trends.map((x) => `- **${x.test}**: ${x.points.map((p) => `${p.value} (${p.date})`).join(" → ")} ${x.unit}${x.comment ? ` — ${x.comment}` : ""}`));
  out.push("", `## ${t("res.questions")}`, ...b.doctor_questions.map((q, i) => `${i + 1}. ${q}`));
  out.push("", `## ${t("res.when_help")}`, b.when_to_seek_care);
  if (r.evidence.length) out.push("", `## ${t("res.sources")}`, ...r.evidence.map((e) => `- [${e.id}] ${e.title}. _${e.journal}_ ${e.year}. ${e.design}. ${e.url}`));
  return out.join("\n");
}
