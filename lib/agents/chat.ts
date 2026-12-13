import { anthropic, MODEL, translateJson } from "./claude";
import { AI_LANGUAGE, type Lang } from "../i18n/langs";
import { languageRule, scriptOk } from "../i18n/script";
import type { Answer } from "./ask-types";

export interface ChatTurn { role: "user" | "assistant"; content: string }

/** Follow-up conversation about one answer. Same safety rules as the first answer. */
export async function followUp(opts: {
  answer: Answer;
  question: string;
  turns: ChatTurn[];
  lang: Lang;
  person: { age: number | null; sex: string; pregnant: boolean };
}): Promise<string> {
  const language = AI_LANGUAGE[opts.lang];
  const a = opts.answer;
  const brief = {
    headline: a.headline, summary: a.summary, urgency: a.urgency,
    possibilities: a.possibilities.map((p) => ({ name: p.name, likely_percent: p.mid, range: [p.low, p.high] })),
    helpers: a.helpers.map((h) => ({ name: h.name, verdict: h.verdict, evidence: h.strength, caution: h.caution })),
    next_steps: a.next_steps, report_results: a.findings.map((f) => `${f.test_name} ${f.value} ${f.unit} (${f.flag})`),
  };
  const system = `${languageRule(language)}

You are LabLens Bio, a calm health guide for people with no medical training, mainly in India and Bangladesh. You are continuing a conversation about the answer below.
Rules: explain and educate; never diagnose, never prescribe, never give prescription drug doses, never tell anyone to stop a prescribed medicine. When in doubt, advise seeing a doctor. If the person mentions emergency signs (chest pain, stroke signs, severe breathlessness, fainting, seizures, heavy bleeding, suicidal thoughts, pregnancy danger signs, a very sick infant), first tell them to call 112 (India) or 999 (Bangladesh) now.
Do not invent study titles, authors or exact figures. Plain text only (no markdown, no tables): short paragraphs, list items on their own lines starting with "• ". Keep replies under about 180 words unless asked for more.

Person: age ${opts.person.age ?? "not given"}, sex ${opts.person.sex || "not given"}${opts.person.pregnant ? ", pregnant" : ""}.
Their original question: ${opts.question || "(reports only)"}
The answer they were given: ${JSON.stringify(brief)}

${languageRule(language)} This applies to every reply, even if the person writes in another language.`;

  const turns = opts.turns.slice(-20);
  const msg = await anthropic().messages.stream({
    model: MODEL(),
    max_tokens: 1500,
    system,
    messages: turns.map((t) => ({ role: t.role, content: t.content })),
  }).finalMessage();
  let text = msg.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("").trim();
  if (text && !scriptOk(text, opts.lang)) {
    const tr = await translateJson({ text }, language);
    if (typeof tr.text === "string" && tr.text.trim()) text = tr.text;
  }
  return text;
}
