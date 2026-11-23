import { triage } from "@/lib/agents/triage";
import { AI_LANGUAGE, isLang } from "@/lib/i18n/langs";
import { jsonError, toCode } from "@/lib/errors";
import { clientIp, rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const list = (v: unknown, n = 20) => (Array.isArray(v) ? v.map((x) => String(x).slice(0, 120)).slice(0, n) : []);

export async function POST(req: Request): Promise<Response> {
  if (!rateLimit(`triage:${clientIp(req)}`, 30).ok) return jsonError("rate", 429);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return jsonError("bad_request", 400); }
  const symptoms = String(b.symptoms ?? "").trim().slice(0, 2000);
  if (symptoms.length < 3) return jsonError("bad_request", 400);
  const lang = isLang(b.lang) ? b.lang : "en";
  try {
    const result = await triage({
      language: AI_LANGUAGE[lang],
      age: Number.isFinite(Number(b.age)) && b.age !== "" && b.age !== null ? Number(b.age) : null,
      sex: String(b.sex ?? "").slice(0, 20),
      pregnant: b.pregnant === true,
      conditions: list(b.conditions),
      medications: list(b.medications),
      allergies: list(b.allergies),
      symptoms,
      duration: String(b.duration ?? "").slice(0, 60),
      severity: Math.min(10, Math.max(1, Number(b.severity) || 5)),
      answers: Array.isArray(b.answers)
        ? (b.answers as { question?: unknown; answer?: unknown }[]).slice(0, 8).map((a) => ({ question: String(a.question ?? "").slice(0, 300), answer: String(a.answer ?? "").slice(0, 300) }))
        : [],
    });
    return Response.json(result);
  } catch (err) {
    console.error("[lablens] triage failed:", (err as Error).message);
    return jsonError(toCode(err), 500);
  }
}
