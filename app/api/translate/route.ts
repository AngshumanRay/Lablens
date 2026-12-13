import { translateJson } from "@/lib/agents/claude";
import type { Answer } from "@/lib/agents/ask-types";
import { AI_LANGUAGE, isLang } from "@/lib/i18n/langs";
import { jsonError } from "@/lib/errors";
import { clientIp, rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Show a saved answer in the language the person has now selected. Only the text fields are
 * sent and merged back by position, so numbers, likelihoods, verdicts and citations never change.
 */
export async function POST(req: Request): Promise<Response> {
  if (!rateLimit(`tr:${clientIp(req)}`, 30).ok) return jsonError("rate", 429);
  let b: { answer?: Answer; lang?: unknown; turns?: { role: "user" | "assistant"; content: string }[] };
  try { b = await req.json(); } catch { return jsonError("bad_request", 400); }
  const a = b.answer;
  if (!a || !isLang(b.lang) || JSON.stringify(a).length > 200_000) return jsonError("bad_request", 400);

  const bundle = {
    headline: a.headline, summary: a.summary, urgency_reason: a.urgency_reason,
    understood: a.understood, next_steps: a.next_steps, ask_doctor: a.ask_doctor, clarify: a.clarify,
    possibilities: a.possibilities.map((p) => ({ name: p.name, why_for: p.why_for, why_against: p.why_against, confirm_with: p.confirm_with })),
    helpers: a.helpers.map((h) => ({ name: h.name, for_what: h.for_what, summary: h.summary, caution: h.caution })),
    chat: (Array.isArray(b.turns) ? b.turns : []).slice(-40).map((m) => String(m.content ?? "")),
  };
  const turnsIn = (Array.isArray(b.turns) ? b.turns : []).slice(-40);
  const tb = await translateJson(bundle, AI_LANGUAGE[b.lang]);
  const arr = (x: unknown, fb: string[]) => (Array.isArray(x) && x.length === fb.length ? x.map(String) : fb);
  const str = (x: unknown, fb: string) => (typeof x === "string" && x.trim() ? x : fb);
  const out: Answer = {
    ...a,
    lang: b.lang,
    headline: str(tb.headline, a.headline), summary: str(tb.summary, a.summary), urgency_reason: str(tb.urgency_reason, a.urgency_reason),
    understood: arr(tb.understood, a.understood), next_steps: arr(tb.next_steps, a.next_steps), ask_doctor: arr(tb.ask_doctor, a.ask_doctor), clarify: arr(tb.clarify, a.clarify),
    possibilities: a.possibilities.map((p, i) => { const q = tb.possibilities?.[i]; return q ? { ...p, name: str(q.name, p.name), why_for: arr(q.why_for, p.why_for), why_against: arr(q.why_against, p.why_against), confirm_with: arr(q.confirm_with, p.confirm_with) } : p; }),
    helpers: a.helpers.map((h, i) => { const q = tb.helpers?.[i]; return q ? { ...h, name: str(q.name, h.name), for_what: str(q.for_what, h.for_what), summary: str(q.summary, h.summary), caution: typeof q.caution === "string" ? q.caution : h.caution } : h; }),
  };
  const chat = Array.isArray(tb.chat) && tb.chat.length === turnsIn.length ? tb.chat.map(String) : null;
  const turns = turnsIn.map((m, i) => ({ role: m.role, content: chat ? chat[i] : m.content }));
  return Response.json({ answer: out, turns });
}
