export const dynamic = "force-dynamic";

export function GET(): Response {
  return Response.json({ ok: true, configured: Boolean(process.env.ANTHROPIC_API_KEY) });
}
