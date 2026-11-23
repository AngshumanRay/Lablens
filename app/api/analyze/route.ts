import { analyze } from "@/lib/agents/pipeline";
import type { ProgressEvent } from "@/lib/agents/types";
import { isLang } from "@/lib/i18n/langs";
import { jsonError, toCode } from "@/lib/errors";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { readUploads } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // seconds; extraction + research + writing + critic

export async function POST(req: Request): Promise<Response> {
  const limit = rateLimit(`analyze:${clientIp(req)}`, Number(process.env.LABLENS_RATE_LIMIT_PER_HOUR || 10));
  if (!limit.ok) return jsonError("rate", 429, { retryAfterSec: limit.retryAfterSec });

  let form: FormData;
  try { form = await req.formData(); } catch { return jsonError("bad_request", 400); }
  if (form.get("consent") !== "yes") return jsonError("consent", 400);

  const up = await readUploads(form);
  if ("error" in up) return jsonError(up.error, 400, { file: up.file });
  if (!up.files.length) return jsonError("no_files", 400);

  const lang = isLang(form.get("lang")) ? (form.get("lang") as "en") : "en";
  const field = (k: string) => String(form.get(k) ?? "").slice(0, 500).trim();

  // Stream newline-delimited JSON so the browser can show live progress.
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: ProgressEvent) => {
        try { controller.enqueue(encoder.encode(JSON.stringify(e) + "\n")); } catch { /* client went away */ }
      };
      const keepAlive = setInterval(() => emit({ type: "progress", stage: "tick", message: "" }), 15_000);
      try {
        const result = await analyze(
          { files: up.files, lang, context: { age: field("age"), sex: field("sex"), conditions: field("conditions"), medications: field("medications"), question: field("question") } },
          emit,
        );
        emit({ type: "result", data: result });
      } catch (err) {
        console.error("[lablens] analysis failed:", (err as Error).message);
        emit({ type: "error", message: toCode(err) });
      } finally {
        clearInterval(keepAlive);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
