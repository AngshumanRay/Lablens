import { followUp, type ChatTurn } from "@/lib/agents/chat";
import type { Answer } from "@/lib/agents/ask-types";
import { isLang } from "@/lib/i18n/langs";
import { jsonError, toCode } from "@/lib/errors";
import { clientIp, rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: Request): Promise<Response> {
  if (!rateLimit(`chat:${clientIp(req)}`, Number(process.env.LABLENS_CHAT_PER_HOUR || 60)).ok) return jsonError("rate", 429);
  let b: { answer?: Answer; question?: string; turns?: ChatTurn[]; lang?: unknown; age?: unknown; sex?: unknown; pregnant?: unknown };
  try { b = await req.json(); } catch { return jsonError("bad_request", 400); }
  const turns = (Array.isArray(b.turns) ? b.turns : [])
    .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string" && t.content.trim())
    .map((t) => ({ role: t.role, content: t.content.slice(0, 4000) }));
  if (!b.answer || !turns.length || turns[turns.length - 1].role !== "user" || JSON.stringify(b).length > 300_000) return jsonError("bad_request", 400);
  // The API needs the conversation to start with the person
  while (turns.length && turns[0].role !== "user") turns.shift();
  try {
    const age = Number(b.age);
    const text = await followUp({
      answer: b.answer,
      question: String(b.question ?? "").slice(0, 3000),
      turns,
      lang: isLang(b.lang) ? b.lang : "en",
      person: { age: Number.isFinite(age) ? age : null, sex: String(b.sex ?? "").slice(0, 20), pregnant: b.pregnant === true },
    });
    if (!text) return jsonError("generic", 502);
    return Response.json({ text });
  } catch (err) {
    console.error("[lablens] chat failed:", (err as Error).message);
    return jsonError(toCode(err), 500);
  }
}
