const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", deg: "°", micro: "µ", plusmn: "±",
  le: "≤", ge: "≥", times: "×", middot: "·", ndash: "–", mdash: "—",
};

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

function safeCodePoint(n: number): string {
  try { return String.fromCodePoint(n); } catch { return ""; }
}

/** HTML / XML → readable text, keeping table rows and paragraphs on separate lines. */
export function markupToText(markup: string): string {
  return decodeEntities(
    markup
      .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<\/(td|th)>/gi, " | ")
      .replace(/<(br|\/p|\/div|\/tr|\/li|\/h[1-6]|\/table|\/section|\/paragraph|\/title|\/text:p|\/text:h|\/a:p|\/w:p)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Very small RTF → text converter (good enough for lab/discharge letters). */
export function rtfToText(rtf: string): string {
  let out = rtf
    .replace(/\{\\\*[^{}]*\}/g, "") // ignorable destinations
    .replace(/\{\\(fonttbl|colortbl|stylesheet|info|pict)[\s\S]*?\}\s*\}/g, "")
    .replace(/\\par[d]?\b/g, "\n")
    .replace(/\\line\b/g, "\n")
    .replace(/\\tab\b/g, "\t")
    .replace(/\\cell\b/g, " | ")
    .replace(/\\row\b/g, "\n")
    .replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u(-?\d+)\??/g, (_, d) => String.fromCharCode((parseInt(d, 10) + 65536) % 65536))
    .replace(/\\[a-z]+-?\d* ?/gi, "")
    .replace(/[{}]/g, "");
  out = out.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n");
  return out.trim();
}

/** Pull readable strings from legacy binary Office files (.doc/.xls/.ppt). */
export function extractBinaryStrings(buf: Buffer, minLen = 4): string {
  const found: string[] = [];
  // UTF-16LE runs (Word 97+ stores most text this way)
  let run = "";
  for (let i = 0; i + 1 < buf.length; i += 2) {
    const code = buf[i] | (buf[i + 1] << 8);
    if ((code >= 0x20 && code < 0xd800 && code !== 0xfffd) || code === 0x0d || code === 0x09) run += String.fromCharCode(code);
    else { if (run.trim().length >= minLen) found.push(run); run = ""; }
  }
  if (run.trim().length >= minLen) found.push(run);
  // Single-byte runs (Excel BIFF SST often stores compressed 8-bit strings)
  run = "";
  for (const b of buf) {
    if ((b >= 0x20 && b < 0x7f) || b === 0x0d || b === 0x09) run += String.fromCharCode(b);
    else { if (run.trim().length >= minLen) found.push(run); run = ""; }
  }
  const noise = /^(Microsoft|Times New Roman|Arial|Calibri|Normal|Default Paragraph|Root Entry|SummaryInformation|WordDocument|Workbook|_+|[A-Za-z]{1,3})$/;
  const seen = new Set<string>();
  return found
    .map((s) => s.replace(/\r/g, "\n").trim())
    .filter((s) => /[A-Za-z0-9]/.test(s) && !noise.test(s) && !seen.has(s) && (seen.add(s), true))
    .join("\n");
}

export function clip(text: string, max: number): { text: string; clipped: boolean } {
  return text.length > max ? { text: text.slice(0, max) + "\n…[truncated]", clipped: true } : { text, clipped: false };
}
