import { moderateExperience } from "@/lib/agents/moderate";
import { addExperience } from "@/lib/store/experiences";
import { clientIp, rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OUTCOMES = new Set(["improved", "no_change", "worse", "mixed"]);
const AGE_BANDS = new Set(["under 18", "18-29", "30-44", "45-59", "60-74", "75+", "prefer not to say"]);

/** Opt-in submission of a personal experience. Stored scrubbed and unpublished until approved. */
export async function POST(req: Request): Promise<Response> {
  if (!rateLimit(`exp:${clientIp(req)}`, 5).ok) return json({ error: "Too many submissions, please try later." }, 429);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Invalid request." }, 400); }

  if (body.consent !== true) return json({ error: "Consent is required to share your experience." }, 400);
  const story = String(body.story ?? "").trim();
  const what_tried = String(body.what_tried ?? "").trim();
  const outcome = String(body.outcome ?? "");
  const topics = Array.isArray(body.topics) ? body.topics.map(String).slice(0, 8) : [];
  if (story.length < 30) return json({ error: "Please write at least a couple of sentences." }, 400);
  if (!what_tried || !OUTCOMES.has(outcome) || !topics.length) return json({ error: "Please fill in every field." }, 400);

  let status: "pending" | "approved" | "rejected" = "pending";
  if (process.env.LABLENS_AUTO_MODERATE === "true") {
    try {
      const m = await moderateExperience(story, what_tried);
      status = m.decision === "approve" ? "approved" : m.decision === "reject" ? "rejected" : "pending";
    } catch { status = "pending"; }
  }

  await addExperience({
    topics,
    story,
    what_tried,
    outcome: outcome as "improved",
    age_band: AGE_BANDS.has(String(body.age_band)) ? String(body.age_band) : "prefer not to say",
    sex: ["female", "male", "other"].includes(String(body.sex)) ? String(body.sex) : "not stated",
  }, status);

  return json({ ok: true, status: status === "rejected" ? "pending" : status }); // never reveal rejections to spammers
}

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
