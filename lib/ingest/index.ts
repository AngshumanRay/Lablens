import JSZip from "jszip";
import { detectFormat, decodeText, type DetectedFormat } from "./detect";
import { imageToParts } from "./images";
import { docxToText, xlsxToText, pptxToText, odfToText, type ZipMedia } from "./office";
import { hl7ToText, fhirToText, dicomToText } from "./health";
import { parseMime } from "./mime";
import { markupToText, rtfToText, extractBinaryStrings, clip } from "./text";
import { DEFAULT_LIMITS, type IngestLimits, type IngestResult } from "./types";

export * from "./types";
export { detectFormat };

export interface InputFile { name: string; data: Buffer }

/**
 * Turn any uploaded files into model-ready parts: native PDFs, normalised images, or text.
 * Never throws for a bad file: problems are reported as warnings so the rest still runs.
 */
export async function ingestFiles(files: InputFile[], limits: IngestLimits = DEFAULT_LIMITS): Promise<IngestResult> {
  const result: IngestResult = { parts: [], warnings: [] };
  const budget = { unzipped: 0, images: 0 };
  for (const f of files) await ingestOne(f, 0, result, limits, budget);
  if (!result.parts.length && !result.warnings.length) result.warnings.push("No readable content found in the uploaded files.");
  return result;
}

async function ingestOne(
  file: InputFile, depth: number, out: IngestResult, limits: IngestLimits, budget: { unzipped: number; images: number },
): Promise<void> {
  const { name, data } = file;
  if (!data.length) { out.warnings.push(`${name}: file is empty.`); return; }
  let format: DetectedFormat;
  try { format = detectFormat(data, name); } catch { format = "unknown"; }

  const pushText = (text: string, fmt: string) => {
    const t = text.trim();
    if (!t) { out.warnings.push(`${name}: no readable text found.`); return; }
    const c = clip(t, limits.maxTextChars);
    if (c.clipped) out.warnings.push(`${name}: very long, only the first ${limits.maxTextChars.toLocaleString()} characters were read.`);
    out.parts.push({ kind: "text", name, format: fmt, text: c.text });
  };
  const pushMedia = async (media: ZipMedia[]) => {
    for (const m of media) await ingestOne({ name: `${name} › ${m.name}`, data: m.data }, depth + 1, out, limits, budget);
  };

  try {
    switch (format) {
      case "pdf":
        if (data.length > limits.maxPdfBytes) {
          out.warnings.push(`${name}: PDF is larger than ${Math.round(limits.maxPdfBytes / 1048576)} MB. Please split it or upload only the result pages.`);
          return;
        }
        out.parts.push({ kind: "pdf", name, base64: data.toString("base64"), bytes: data.length });
        return;

      case "png": case "jpeg": case "gif": case "webp": case "tiff": case "bmp": case "heic": case "avif": {
        if (budget.images >= limits.maxImages) { out.warnings.push(`${name}: skipped, too many images (max ${limits.maxImages}).`); return; }
        const r = await imageToParts(data, name, format);
        budget.images += r.parts.length;
        out.parts.push(...r.parts);
        out.warnings.push(...r.warnings);
        return;
      }

      case "docx": { const r = await docxToText(data); pushText(r.text, "Word document"); if (depth < limits.maxDepth) await pushMedia(r.media); return; }
      case "pptx": { const r = await pptxToText(data); pushText(r.text, "PowerPoint"); if (depth < limits.maxDepth) await pushMedia(r.media); return; }
      case "odt": case "ods": case "odp": { const r = await odfToText(data); pushText(r.text, "OpenDocument"); if (depth < limits.maxDepth) await pushMedia(r.media); return; }
      case "xlsx": pushText(await xlsxToText(data), "spreadsheet"); return;

      case "ole":
        pushText(extractBinaryStrings(data), "legacy Office file");
        out.warnings.push(`${name}: old Office format (.doc/.xls/.ppt) was read on a best-effort basis. Saving it as PDF or .docx/.xlsx gives better results.`);
        return;

      case "dicom": {
        const r = dicomToText(data);
        pushText(r.text, "DICOM");
        if (!r.isStructuredReport) out.warnings.push(`${name}: this is a medical image (scan). LabLens reads written reports, not the images themselves. Upload the radiologist's report for an explanation.`);
        return;
      }

      case "zip": {
        if (depth >= limits.maxDepth) { out.warnings.push(`${name}: archive nested too deeply, skipped.`); return; }
        const zip = await JSZip.loadAsync(data);
        const entries = Object.values(zip.files).filter((e) => !e.dir && !/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)/.test(e.name));
        if (entries.length > limits.maxZipEntries) { out.warnings.push(`${name}: archive has too many files (${entries.length}).`); return; }
        // DICOM studies: many slices, one series → read metadata from the first file only
        let dicomSeen = 0;
        for (const e of entries) {
          const buf = Buffer.from(await e.async("uint8array"));
          budget.unzipped += buf.length;
          if (budget.unzipped > limits.maxUnzippedBytes) { out.warnings.push(`${name}: archive too large when unpacked, stopped reading.`); return; }
          if (detectFormat(buf, e.name) === "dicom" && ++dicomSeen > 1) continue;
          await ingestOne({ name: `${name} › ${e.name}`, data: buf }, depth + 1, out, limits, budget);
        }
        return;
      }

      case "rtf": pushText(rtfToText(data.toString("latin1")), "RTF"); return;
      case "hl7": pushText(hl7ToText(decodeText(data) ?? ""), "HL7 v2"); return;
      case "fhir-json": pushText(fhirToText(decodeText(data) ?? ""), "FHIR"); return;
      case "ccda": pushText(markupToText(decodeText(data) ?? ""), "CDA/C-CDA"); return;
      case "html": case "xml": pushText(markupToText(decodeText(data) ?? ""), format.toUpperCase()); return;

      case "eml": {
        const parts = parseMime(decodeText(data) ?? "");
        for (const p of parts) {
          if (p.filename && depth < limits.maxDepth) await ingestOne({ name: `${name} › ${p.filename}`, data: p.body }, depth + 1, out, limits, budget);
          else if (p.contentType.startsWith("text/")) pushText(p.body.toString("utf8"), "email");
        }
        return;
      }

      case "json": case "csv": case "text":
        pushText(decodeText(data) ?? "", format === "csv" ? "table (CSV)" : format);
        return;

      default: {
        const strings = extractBinaryStrings(data, 6);
        if (strings.length > 200) {
          pushText(strings, "unknown binary");
          out.warnings.push(`${name}: unrecognised format, readable text was pulled out on a best-effort basis.`);
        } else {
          out.warnings.push(`${name}: unsupported file type. Try PDF, a photo, Word, Excel, CSV, HL7, FHIR or plain text.`);
        }
      }
    }
  } catch (err) {
    out.warnings.push(`${name}: could not be read (${(err as Error).message}).`);
  }
}
