import dicomParser from "dicom-parser";
import { markupToText } from "./text";

/** HL7 v2 (ORU^R01 etc.) → readable result lines, keeping the raw message as a fallback. */
export function hl7ToText(msg: string): string {
  const segments = msg.split(/\r\n|\r|\n/).filter(Boolean);
  const out: string[] = [];
  const comp = (f = "") => f.split("^").filter(Boolean);
  for (const seg of segments) {
    const f = seg.split("|");
    switch (f[0]) {
      case "PID": {
        const dob = f[7] ? `${f[7].slice(0, 4)}-${f[7].slice(4, 6)}-${f[7].slice(6, 8)}` : "";
        out.push(`Patient: sex ${f[8] || "?"}${dob ? `, born ${dob}` : ""}`);
        break;
      }
      case "OBR":
        out.push(`\n## ${comp(f[4]).slice(1, 2).join("") || comp(f[4])[0] || "Order"} (collected ${fmtTs(f[7])})`);
        break;
      case "OBX": {
        const name = comp(f[3])[1] || comp(f[3])[0] || "Result";
        const code = comp(f[3])[2] === "LN" ? ` [LOINC ${comp(f[3])[0]}]` : "";
        const value = (f[5] || "").replace(/\^/g, " ");
        const unit = comp(f[6])[0] || "";
        const range = f[7] ? ` (ref ${f[7]})` : "";
        const flag = f[8] ? ` FLAG:${f[8]}` : "";
        const when = f[14] ? ` @${fmtTs(f[14])}` : "";
        out.push(`${name}${code}: ${value} ${unit}${range}${flag}${when}`.replace(/\s+/g, " ").trim());
        break;
      }
      case "NTE":
        if (f[3]) out.push(`  Note: ${f[3]}`);
        break;
    }
  }
  return out.length ? out.join("\n") : msg;
}

const fmtTs = (ts = "") => (ts.length >= 8 ? `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}` : ts || "?");

/* ---------------------------------- FHIR ---------------------------------- */

type Json = Record<string, unknown>;
const asArr = (v: unknown): Json[] => (Array.isArray(v) ? (v as Json[]) : v ? [v as Json] : []);
const str = (v: unknown) => (typeof v === "string" ? v : v === undefined || v === null ? "" : String(v));

function codeText(cc: unknown): string {
  const c = cc as Json | undefined;
  if (!c) return "";
  if (c.text) return str(c.text);
  const coding = asArr(c.coding)[0];
  return coding ? `${str(coding.display) || str(coding.code)}${coding.system && str(coding.system).includes("loinc") ? ` [LOINC ${str(coding.code)}]` : ""}` : "";
}

function quantity(q: unknown): string {
  const v = q as Json | undefined;
  return v ? `${str(v.comparator)}${str(v.value)} ${str(v.unit) || str(v.code)}`.trim() : "";
}

function observationLine(o: Json): string {
  let value = "";
  if (o.valueQuantity) value = quantity(o.valueQuantity);
  else if (o.valueString) value = str(o.valueString);
  else if (o.valueCodeableConcept) value = codeText(o.valueCodeableConcept);
  else if (o.valueBoolean !== undefined) value = str(o.valueBoolean);
  const rr = asArr(o.referenceRange)[0];
  const range = rr ? ` (ref ${rr.text ? str(rr.text) : `${quantity(rr.low)} – ${quantity(rr.high)}`})` : "";
  const interp = asArr(o.interpretation).map(codeText).filter(Boolean).join(", ");
  const when = str(o.effectiveDateTime || (o.effectivePeriod as Json | undefined)?.start || o.issued).slice(0, 10);
  const comps = asArr(o.component).map((c) => `  - ${codeText(c.code)}: ${quantity(c.valueQuantity) || str(c.valueString)}`).join("\n");
  return `${codeText(o.code)}: ${value}${range}${interp ? ` FLAG:${interp}` : ""}${when ? ` @${when}` : ""}${comps ? `\n${comps}` : ""}`;
}

/** FHIR R4 Bundle / Observation / DiagnosticReport / Patient JSON → readable text. */
export function fhirToText(raw: string): string {
  let root: Json;
  try { root = JSON.parse(raw); } catch { return raw; }
  const resources: Json[] = root.resourceType === "Bundle"
    ? asArr(root.entry).map((e) => e.resource as Json).filter(Boolean)
    : [root];
  const out: string[] = [];
  for (const r of resources) {
    switch (r.resourceType) {
      case "Patient":
        out.push(`Patient: sex ${str(r.gender) || "?"}, born ${str(r.birthDate) || "?"}`);
        break;
      case "Observation":
        out.push(observationLine(r));
        break;
      case "DiagnosticReport":
        out.push(`\n## ${codeText(r.code)} (${str(r.effectiveDateTime || r.issued).slice(0, 10)})${r.conclusion ? `\nConclusion: ${str(r.conclusion)}` : ""}`);
        for (const pf of asArr(r.presentedForm)) {
          if (pf.data && str(pf.contentType).startsWith("text")) out.push(Buffer.from(str(pf.data), "base64").toString("utf8"));
        }
        break;
      case "Condition":
        out.push(`Condition: ${codeText(r.code)}`);
        break;
      case "MedicationStatement":
      case "MedicationRequest":
        out.push(`Medication: ${codeText(r.medicationCodeableConcept) || str((r.medicationReference as Json | undefined)?.display)}`);
        break;
      case "AllergyIntolerance":
        out.push(`Allergy: ${codeText(r.code)}`);
        break;
      default:
        if (r.text && (r.text as Json).div) out.push(markupToText(str((r.text as Json).div)));
    }
  }
  return out.length ? out.join("\n") : raw;
}

/* ---------------------------------- DICOM --------------------------------- */

const TAGS: Record<string, string> = {
  x00080060: "Modality", x00081030: "Study description", x0008103e: "Series description",
  x00180015: "Body part", x00080020: "Study date", x00101010: "Patient age", x00100040: "Patient sex",
  x00080080: "Institution", x00321060: "Requested procedure", x00400254: "Procedure description",
  x00200011: "Series number", x00280010: "Rows", x00280011: "Columns",
};

/**
 * DICOM → metadata plus any structured-report (SR) text. Pixel data is NOT interpreted:
 * reading scans needs a radiologist; we tell the user to upload the written report.
 */
export function dicomToText(buf: Buffer): { text: string; isStructuredReport: boolean } {
  const ds = dicomParser.parseDicom(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength), { untilTag: "x7fe00010" });
  const lines: string[] = [];
  for (const [tag, label] of Object.entries(TAGS)) {
    const v = ds.string(tag);
    if (v) lines.push(`${label}: ${v.trim()}`);
  }
  const modality = ds.string("x00080060") ?? "";
  // Walk SR content sequences for TextValue / concept names / numeric measurements
  const srText: string[] = [];
  const walk = (set: dicomParser.DataSet, depth: number) => {
    if (depth > 12) return;
    const concept = set.elements.x0040a043?.items?.[0]?.dataSet?.string("x00080104");
    const text = set.string("x0040a160");
    if (text) srText.push(`${concept ? `${concept}: ` : ""}${text}`);
    const mv = set.elements.x0040a300?.items?.[0]?.dataSet;
    if (mv) {
      const unit = mv.elements.x004008ea?.items?.[0]?.dataSet?.string("x00080100") ?? "";
      srText.push(`${concept ?? "Measurement"}: ${mv.string("x0040a30a") ?? ""} ${unit}`.trim());
    }
    for (const el of Object.values(set.elements)) {
      for (const item of el.items ?? []) if (item.dataSet) walk(item.dataSet, depth + 1);
    }
  };
  walk(ds, 0);
  if (srText.length) lines.push("\nReport text:", ...srText);
  return { text: lines.join("\n"), isStructuredReport: modality === "SR" || srText.length > 0 };
}
