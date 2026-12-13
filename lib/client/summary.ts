import type { Answer } from "../agents/ask-types";
import type { Key } from "../i18n/dict";

type T = (k: Key, v?: Record<string, string | number>) => string;

/** Plain-text summary to paste into WhatsApp, email or notes for a doctor or family member. */
export function doctorSummary(a: Answer, turns: { role: string; content: string }[], person: { age?: string; sex?: string; pregnant?: boolean; question?: string }, t: T): string {
  const L: string[] = [];
  L.push(`LabLens Bio — ${new Date(a.created_at).toLocaleString()}`);
  L.push(`${t("ask.age")}: ${person.age ?? "—"} · ${t("profile.sex")}: ${person.sex ? t(`sex.${person.sex}` as Key) : "—"}${person.pregnant ? ` · ${t("profile.pregnant")}` : ""}`);
  if (person.question || a.question) L.push("", `Q: ${person.question || a.question}`);
  L.push("", a.headline, a.summary);
  if (a.possibilities.length) {
    L.push("", `${t("ask.likely_title")}:`);
    a.possibilities.forEach((p) => L.push(`• ${p.name}: ~${p.mid}% (${p.low}–${p.high})`));
    L.push(`• ${t("ask.other")}: ~${a.other}%`);
  }
  if (a.findings.length) { L.push("", `${t("res.all_results")}:`); a.findings.forEach((f) => L.push(`• ${f.test_name}: ${f.value} ${f.unit} (${f.reference_range}) ${t(`flag.${f.flag}` as Key)}`)); }
  if (a.helpers.length) { L.push("", `${t("ask.help_title")}:`); a.helpers.forEach((h) => L.push(`• ${h.name}: ${t(`ask.v.${h.verdict}` as Key)} (${t(`res.strength.${h.strength}` as Key)})${h.caution ? ` — ${h.caution}` : ""}`)); }
  if (a.next_steps.length) { L.push("", `${t("ask.next")}:`); a.next_steps.forEach((x) => L.push(`• ${x}`)); }
  if (a.ask_doctor.length) { L.push("", `${t("res.questions")}:`); a.ask_doctor.forEach((x) => L.push(`• ${x}`)); }
  if (turns.length) { L.push("", `${t("chat.title")}:`); turns.forEach((m) => L.push(`${m.role === "user" ? t("chat.you") : "LabLens Bio"}: ${m.content}`)); }
  L.push("", t("footer.short"));
  return L.join("\n");
}
