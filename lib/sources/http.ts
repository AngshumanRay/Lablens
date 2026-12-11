/** Small fetch helper: timeout, polite user agent, and per-host spacing so public APIs are not hammered. */
const lastCall = new Map<string, number>();

export async function getText(url: string, opts: { minGapMs?: number; timeoutMs?: number } = {}): Promise<string> {
  const host = new URL(url).host;
  const gap = opts.minGapMs ?? 250;
  const wait = (lastCall.get(host) ?? 0) + gap - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall.set(host, Date.now());
  const res = await fetch(url, {
    headers: { "User-Agent": "LabLens/1.0 (health education app; contact via repository)", Accept: "application/json, application/xml, text/xml, */*" },
    signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
  });
  if (!res.ok) throw new Error(`${host} HTTP ${res.status}`);
  return res.text();
}

export const stripTags = (s: string) =>
  s.replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&apos;|&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();

export const xmlTag = (xml: string, name: string) => {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml);
  return m ? m[1] : undefined;
};
