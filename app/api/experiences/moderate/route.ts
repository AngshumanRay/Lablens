import { timingSafeEqual } from "node:crypto";
import { listExperiences, setStatus } from "@/lib/store/experiences";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorised(req: Request): boolean {
  const expected = process.env.LABLENS_ADMIN_TOKEN;
  const given = req.headers.get("x-admin-token") ?? "";
  if (!expected || expected.length < 16 || expected === "change-me-to-a-long-random-string") return false;
  const a = Buffer.from(expected), b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request): Promise<Response> {
  if (!authorised(req)) return new Response("Unauthorised", { status: 401 });
  const status = new URL(req.url).searchParams.get("status") ?? "pending";
  const items = await listExperiences(status as "pending");
  return Response.json({ items });
}

export async function POST(req: Request): Promise<Response> {
  if (!authorised(req)) return new Response("Unauthorised", { status: 401 });
  const { id, status } = (await req.json().catch(() => ({}))) as { id?: string; status?: string };
  if (!id || !["approved", "rejected", "pending"].includes(status ?? "")) return new Response("Bad request", { status: 400 });
  const ok = await setStatus(id, status as "approved");
  return Response.json({ ok });
}
