import { deepDive } from "@/lib/agents/deep";
import { isLang } from "@/lib/i18n/langs";
import { jsonError, toCode } from "@/lib/errors";
import { clientIp, rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

/** Comprehensive research on one condition or helper: studies, trials, official guidance, experiences. */
export async function POST(req: Request): Promise<Response> {
  if (!rateLimit(`deep:${clientIp(req)}`, 30).ok) return jsonError("rate", 429);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return jsonError("bad_request", 400); }
  const topic = String(b.topic ?? "").trim().slice(0, 120);
  if (topic.length < 2) return jsonError("bad_request", 400);
  try {
    const result = await deepDive({
      topic,
      kind: b.kind === "helper" ? "helper" : b.kind === "drug" ? "drug" : "condition",
      context: String(b.context ?? "").slice(0, 160),
      lang: isLang(b.lang) ? b.lang : "en",
    });
    return Response.json(result);
  } catch (err) {
    console.error("[lablens] deep dive failed:", (err as Error).message);
    return jsonError(toCode(err), 500);
  }
}
