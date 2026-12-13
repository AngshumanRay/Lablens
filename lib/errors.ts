/** Errors carry an i18n key so the browser can show them in the user's language. */
export type ErrorCode =
  | "no_key" | "busy" | "rate" | "too_large" | "no_results" | "unreadable" | "generic"
  | "too_many" | "consent" | "no_files" | "file_too_big" | "bad_request" | "need_basics";

export class CodedError extends Error {
  constructor(public code: ErrorCode, message?: string) { super(message ?? code); }
}

export function toCode(err: unknown): ErrorCode {
  if (err instanceof CodedError) return err.code;
  const m = (err as Error)?.message ?? "";
  if (/ANTHROPIC_API_KEY/.test(m)) return "no_key";
  if (/overloaded|529/i.test(m)) return "busy";
  if (/rate.?limit|429/i.test(m)) return "rate";
  if (/too large|413|request_too_large|exceeds|too long/i.test(m)) return "too_large";
  return "generic";
}

export const jsonError = (code: ErrorCode, status: number, extra: Record<string, unknown> = {}) =>
  new Response(JSON.stringify({ error: code, ...extra }), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
