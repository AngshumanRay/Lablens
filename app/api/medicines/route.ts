import { explainMedicines } from "@/lib/agents/medicines";
import { ingestFiles } from "@/lib/ingest";
import { AI_LANGUAGE, isLang } from "@/lib/i18n/langs";
import { jsonError, toCode } from "@/lib/errors";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { readUploads } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

/** Explain typed medicine names and/or a photographed / scanned prescription. */
export async function POST(req: Request): Promise<Response> {
  if (!rateLimit(`meds:${clientIp(req)}`, 20).ok) return jsonError("rate", 429);
  let form: FormData;
  try { form = await req.formData(); } catch { return jsonError("bad_request", 400); }

  const up = await readUploads(form);
  if ("error" in up) return jsonError(up.error, 400, { file: up.file });
  const names = String(form.get("names") ?? "").split(/[,\n]/).map((s) => s.trim().slice(0, 80)).filter(Boolean).slice(0, 25);
  if (!names.length && !up.files.length) return jsonError("no_files", 400);

  let profile: Record<string, unknown> = {};
  try { profile = JSON.parse(String(form.get("profile") ?? "{}")); } catch { /* optional */ }
  const lang = isLang(form.get("lang")) ? (form.get("lang") as "en") : "en";

  try {
    const ingested = await ingestFiles(up.files);
    if (up.files.length && !ingested.parts.length && !names.length) return jsonError("unreadable", 422);
    const report = await explainMedicines({
      language: AI_LANGUAGE[lang],
      names,
      parts: ingested.parts,
      profile: {
        age: typeof profile.age === "number" ? profile.age : null,
        sex: String(profile.sex ?? ""),
        pregnant: profile.pregnant === true,
        conditions: Array.isArray(profile.conditions) ? profile.conditions.map(String).slice(0, 20) : [],
        allergies: Array.isArray(profile.allergies) ? profile.allergies.map(String).slice(0, 20) : [],
      },
    });
    return Response.json(report);
  } catch (err) {
    console.error("[lablens] medicines failed:", (err as Error).message);
    return jsonError(toCode(err), 500);
  }
}
