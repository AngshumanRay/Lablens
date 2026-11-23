export type DetectedFormat =
  | "pdf" | "png" | "jpeg" | "gif" | "webp" | "tiff" | "bmp" | "heic" | "avif"
  | "docx" | "xlsx" | "pptx" | "odt" | "ods" | "odp" | "zip"
  | "dicom" | "ole" | "rtf"
  | "hl7" | "fhir-json" | "json" | "ccda" | "xml" | "html" | "eml" | "csv" | "text"
  | "unknown";

const startsWith = (b: Buffer, sig: number[], offset = 0) =>
  b.length >= offset + sig.length && sig.every((v, i) => b[offset + i] === v);

const ascii = (b: Buffer, start: number, len: number) =>
  b.subarray(start, start + len).toString("latin1");

/** Detect a file's real format from its bytes first, its extension second. */
export function detectFormat(buf: Buffer, filename: string): DetectedFormat {
  const ext = filename.toLowerCase().split(".").pop() ?? "";

  if (startsWith(buf, [0x25, 0x50, 0x44, 0x46])) return "pdf"; // %PDF
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47])) return "png";
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return "jpeg";
  if (ascii(buf, 0, 4) === "GIF8") return "gif";
  if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 4) === "WEBP") return "webp";
  if (startsWith(buf, [0x49, 0x49, 0x2a, 0x00]) || startsWith(buf, [0x4d, 0x4d, 0x00, 0x2a])) return "tiff";
  if (ascii(buf, 0, 2) === "BM" && (ext === "bmp" || ext === "dib" || buf.length > 54)) {
    if (ext === "bmp" || ext === "dib" || buf.readUInt32LE(2) === buf.length) return "bmp";
  }
  if (ascii(buf, 4, 4) === "ftyp") {
    const brand = ascii(buf, 8, 4);
    if (brand === "avif" || brand === "avis") return "avif";
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1", "heim", "heis"].includes(brand)) return "heic";
  }
  if (buf.length > 132 && ascii(buf, 128, 4) === "DICM") return "dicom";
  if (ext === "dcm" || ext === "dicom") return "dicom"; // some DICOM files lack the preamble
  if (startsWith(buf, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return "ole"; // .doc/.xls/.ppt
  if (startsWith(buf, [0x50, 0x4b, 0x03, 0x04])) {
    // Office Open XML / OpenDocument are zips; sniff the central directory names cheaply
    const head = buf.subarray(0, Math.min(buf.length, 4096)).toString("latin1");
    const all = buf.length < 8 * 1024 * 1024 ? buf.toString("latin1") : head;
    if (head.includes("mimetypeapplication/vnd.oasis.opendocument.text")) return "odt";
    if (head.includes("mimetypeapplication/vnd.oasis.opendocument.spreadsheet")) return "ods";
    if (head.includes("mimetypeapplication/vnd.oasis.opendocument.presentation")) return "odp";
    if (all.includes("word/document.xml") || ext === "docx") return "docx";
    if (all.includes("xl/workbook.xml") || ext === "xlsx") return "xlsx";
    if (all.includes("ppt/presentation.xml") || ext === "pptx") return "pptx";
    return "zip";
  }
  if (ascii(buf, 0, 5) === "{\\rtf") return "rtf";

  // Text-like formats
  const text = decodeText(buf);
  if (text === null) return "unknown";
  const t = text.trimStart();
  if (/^MSH\|/.test(t) || ext === "hl7") return "hl7";
  if (t.startsWith("{") || t.startsWith("[")) {
    if (/"resourceType"\s*:/.test(t.slice(0, 5000))) return "fhir-json";
    return "json";
  }
  if (/^(Received|Return-Path|From|MIME-Version|Date|Subject|Message-ID|Delivered-To):/im.test(t.slice(0, 2000)) &&
      (ext === "eml" || /\nContent-Type:/i.test(t.slice(0, 20000)))) return "eml";
  if (t.startsWith("<")) {
    if (/<ClinicalDocument[\s>]/.test(t.slice(0, 5000))) return "ccda";
    if (/<html[\s>]|<!doctype html/i.test(t.slice(0, 2000))) return "html";
    return "xml";
  }
  if (ext === "csv" || ext === "tsv") return "csv";
  if (ext === "html" || ext === "htm") return "html";
  return "text";
}

/** Decode a buffer as text if it looks like text (UTF-8 / UTF-16 with BOM); null if binary. */
export function decodeText(buf: Buffer): string | null {
  if (buf.length === 0) return "";
  if (startsWith(buf, [0xff, 0xfe])) return buf.subarray(2).toString("utf16le");
  if (startsWith(buf, [0xfe, 0xff])) {
    const swapped = Buffer.from(buf.subarray(2));
    swapped.swap16();
    return swapped.toString("utf16le");
  }
  const sample = buf.subarray(0, Math.min(buf.length, 64 * 1024));
  let bad = 0;
  for (const byte of sample) {
    if (byte === 0) return null;
    if (byte < 0x09 || (byte > 0x0d && byte < 0x20 && byte !== 0x1b)) bad++;
  }
  if (bad / sample.length > 0.05) return null;
  const s = buf.toString("utf8");
  const replacement = (s.match(/�/g) ?? []).length;
  if (replacement > s.length * 0.02) return buf.toString("latin1");
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}
