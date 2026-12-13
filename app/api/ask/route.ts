import { ask } from "@/lib/agents/ask";
import { isLang } from "@/lib/i18n/langs";
import { jsonError, toCode } from "@/lib/errors";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { readUploads } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** One question box + any files → one answer. Streams progress as newline-delimited JSON. */
export async function POST(req: Request): Promise<Response> {
  const limit = rateLimit(`ask:${clientIp(req)}`, Number(process.env.LABLENS_RATE_LIMIT_PER_HOUR || 10));
  if (!limit.ok) return jsonError("rate", 429, { retryAfterSec: limit.retryAfterSec });

  let form: FormData;
  try { form = await req.formData(); } catch { return jsonError("bad_request", 400); }
  const up = await readUploads(form);
  if ("error" in up) return jsonError(up.error, 400, { file: up.file });
  const question = String(form.get("question") ?? "").trim().slice(0, 3000);
  if (!question && !up.files.length) return jsonError("no_files", 400);

  const lang = isLang(form.get("lang")) ? (form.get("lang") as "en") : "en";
  const ageNum = parseInt(String(form.get("age") ?? ""), 10);
  const list = (k: string) => String(form.get(k) ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20);
  const sexRaw = String(form.get("sex") ?? "").trim();
  if (!Number.isFinite(ageNum) || ageNum < 0 || ageNum >= 120 || !["female", "male", "other"].includes(sexRaw)) return jsonError("need_basics", 400);
  const profile = {
    age: Number.isFinite(ageNum) && ageNum >= 0 && ageNum < 120 ? ageNum : null,
    sex: String(form.get("sex") ?? "").slice(0, 20),
    pregnant: form.get("pregnant") === "yes",
    conditions: list("conditions"),
    medications: list("medications"),
  };

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (o: unknown) => { try { controller.enqueue(enc.encode(JSON.stringify(o) + "\n")); } catch { /* closed */ } };
      const keepAlive = setInterval(() => send({ type: "tick" }), 15_000);
      try {
        const answer = await ask({ question, files: up.files, lang, profile }, (stage) => send({ type: "progress", stage }));
        send({ type: "result", data: answer });
      } catch (err) {
        console.error("[lablens] ask failed:", (err as Error).message);
        send({ type: "error", message: toCode(err) });
      } finally {
        clearInterval(keepAlive);
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
