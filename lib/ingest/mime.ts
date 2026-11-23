import { markupToText } from "./text";

export interface MimePart { filename?: string; contentType: string; body: Buffer }

/** Minimal MIME parser for .eml files: returns text bodies and attachments. */
export function parseMime(raw: string, depth = 0): MimePart[] {
  const split = raw.search(/\r?\n\r?\n/);
  const headerText = split >= 0 ? raw.slice(0, split) : raw;
  const body = split >= 0 ? raw.slice(split).replace(/^\r?\n\r?\n/, "") : "";
  const headers = parseHeaders(headerText);
  const ctype = headers["content-type"] ?? "text/plain";
  const boundary = /boundary="?([^";\r\n]+)"?/i.exec(ctype)?.[1];

  if (/^multipart\//i.test(ctype) && boundary && depth < 5) {
    const pieces = body.split(new RegExp(`\\r?\\n?--${escapeRe(boundary)}(?:--)?\\s*`, "g"));
    return pieces.filter((p) => p.trim()).flatMap((p) => parseMime(p, depth + 1));
  }

  const enc = (headers["content-transfer-encoding"] ?? "").toLowerCase();
  let data: Buffer;
  if (enc === "base64") data = Buffer.from(body.replace(/\s+/g, ""), "base64");
  else if (enc === "quoted-printable") data = Buffer.from(decodeQP(body), "latin1");
  else data = Buffer.from(body, "utf8");

  const disp = headers["content-disposition"] ?? "";
  const filename = /filename\*?="?([^";\r\n]+)"?/i.exec(disp)?.[1] ?? /name="?([^";\r\n]+)"?/i.exec(ctype)?.[1];
  const type = ctype.split(";")[0].trim().toLowerCase();

  if (!filename && type === "text/html") return [{ contentType: "text/plain", body: Buffer.from(markupToText(data.toString("utf8"))) }];
  return [{ filename, contentType: type, body: data }];
}

function parseHeaders(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0) out[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return out;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const decodeQP = (s: string) =>
  s.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
