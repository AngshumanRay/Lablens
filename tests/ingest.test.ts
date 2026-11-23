import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import ExcelJS from "exceljs";
import sharp from "sharp";
import { ingestFiles, detectFormat } from "../lib/ingest";

const B = (s: string) => Buffer.from(s, "utf8");
const textOf = async (name: string, data: Buffer) => {
  const r = await ingestFiles([{ name, data }]);
  const t = r.parts.find((p) => p.kind === "text");
  return { r, text: t && t.kind === "text" ? t.text : "" };
};

const HL7 = "MSH|^~\\&|LAB|HOSP|||202611011200||ORU^R01|1|P|2.5\rPID|1||123||Doe^Jane||19800101|F\rOBR|1|||CBC^Complete blood count|||20261101\rOBX|1|NM|718-7^Hemoglobin^LN||10.2|g/dL|12.0-15.5|L|||F|||20261101\r";

test("HL7 v2 results become readable lines", async () => {
  const { text } = await textOf("result.hl7", B(HL7));
  assert.match(text, /Hemoglobin \[LOINC 718-7\]: 10\.2 g\/dL \(ref 12\.0-15\.5\) FLAG:L/);
  assert.doesNotMatch(text, /Doe/); // name is not carried over
});

test("FHIR bundle observations", async () => {
  const bundle = { resourceType: "Bundle", entry: [{ resource: { resourceType: "Observation", code: { text: "TSH" }, valueQuantity: { value: 6.8, unit: "mIU/L" }, referenceRange: [{ low: { value: 0.4 }, high: { value: 4.0 } }], effectiveDateTime: "2026-10-01" } }] };
  const { text } = await textOf("obs.json", B(JSON.stringify(bundle)));
  assert.match(text, /TSH: 6\.8 mIU\/L \(ref 0\.4 – 4\) @2026-10-01/);
});

test("CSV, HTML, RTF, C-CDA", async () => {
  assert.match((await textOf("r.csv", B("test,value\nLDL,162"))).text, /LDL,162/);
  assert.match((await textOf("r.html", B("<html><table><tr><td>HbA1c</td><td>7.1 %</td></tr></table></html>"))).text, /HbA1c \| 7\.1 %/);
  assert.match((await textOf("r.rtf", B("{\\rtf1\\ansi {\\fonttbl{\\f0 Arial;}}\\f0 Creatinine 1.4 mg/dL\\par eGFR 55}"))).text, /Creatinine 1\.4 mg\/dL\neGFR 55/);
  assert.match((await textOf("c.xml", B('<?xml version="1.0"?><ClinicalDocument><title>Labs</title><text>Ferritin 9 ng/mL</text></ClinicalDocument>'))).text, /Ferritin 9/);
});

test("DOCX, XLSX, PPTX", async () => {
  const docx = new JSZip();
  docx.file("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  docx.file("_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  docx.file("word/document.xml", '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Vitamin D 14 ng/mL</w:t></w:r></w:p></w:body></w:document>');
  const docxBuf = await docx.generateAsync({ type: "nodebuffer" });
  assert.equal(detectFormat(docxBuf, "x.docx"), "docx");
  assert.match((await textOf("x.docx", docxBuf)).text, /Vitamin D 14/);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Labs");
  ws.addRow(["Test", "Value", "Unit"]);
  ws.addRow(["Triglycerides", 240, "mg/dL"]);
  const xlsx = Buffer.from(await wb.xlsx.writeBuffer());
  assert.match((await textOf("x.xlsx", xlsx)).text, /Triglycerides \| 240 \| mg\/dL/);

  const pptx = new JSZip();
  pptx.file("ppt/presentation.xml", "<p/>");
  pptx.file("ppt/slides/slide1.xml", "<p:sld><a:p><a:t>Uric acid 8.9</a:t></a:p></p:sld>");
  assert.match((await textOf("x.pptx", await pptx.generateAsync({ type: "nodebuffer" }))).text, /Uric acid 8\.9/);
});

test("images: PNG, multi-page TIFF, BMP", async () => {
  const png = await sharp({ create: { width: 3000, height: 1000, channels: 3, background: "#fff" } }).png().toBuffer();
  const r1 = await ingestFiles([{ name: "photo.png", data: png }]);
  assert.equal(r1.parts[0].kind, "image");
  const meta = await sharp(Buffer.from((r1.parts[0] as { base64: string }).base64, "base64")).metadata();
  assert.equal(meta.width, 2000); // resized

  const tiff = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#eee" } }).tiff().toBuffer();
  const r2 = await ingestFiles([{ name: "scan.tif", data: tiff }]);
  assert.equal(r2.parts.length, 1);

  // 2x2 24-bit BMP
  const w = 2, h = 2, row = 8, size = 54 + row * h;
  const bmp = Buffer.alloc(size);
  bmp.write("BM", 0, "latin1"); bmp.writeUInt32LE(size, 2); bmp.writeUInt32LE(54, 10); bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(w, 18); bmp.writeInt32LE(h, 22); bmp.writeUInt16LE(1, 26); bmp.writeUInt16LE(24, 28);
  const r3 = await ingestFiles([{ name: "old.bmp", data: bmp }]);
  assert.equal(r3.parts[0]?.kind, "image", JSON.stringify(r3.warnings));
});

test("PDF passes through natively", async () => {
  const pdf = B("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
  const r = await ingestFiles([{ name: "report.pdf", data: pdf }]);
  assert.equal(r.parts[0].kind, "pdf");
});

test("ZIP and email attachments are unpacked recursively", async () => {
  const inner = new JSZip();
  inner.file("labs/hba1c.csv", "HbA1c,7.4");
  inner.file("__MACOSX/._junk", "x");
  const zipBuf = await inner.generateAsync({ type: "nodebuffer" });
  const eml = [
    "From: lab@example.com", "Subject: Your results", "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="XX"', "", "--XX", "Content-Type: text/plain", "", "Please find attached.",
    "--XX", 'Content-Type: application/zip; name="results.zip"', 'Content-Disposition: attachment; filename="results.zip"',
    "Content-Transfer-Encoding: base64", "", zipBuf.toString("base64"), "--XX--", "",
  ].join("\r\n");
  const r = await ingestFiles([{ name: "mail.eml", data: B(eml) }]);
  const texts = r.parts.filter((p) => p.kind === "text").map((p) => (p as { text: string }).text).join("\n");
  assert.match(texts, /HbA1c,7\.4/);
  assert.match(texts, /Please find attached/);
  assert.ok(!texts.includes("junk"));
});

test("bad files produce warnings, not crashes", async () => {
  const r = await ingestFiles([{ name: "empty.pdf", data: Buffer.alloc(0) }, { name: "noise.bin", data: Buffer.from([0, 1, 2, 3, 0, 255, 0]) }]);
  assert.equal(r.parts.length, 0);
  assert.equal(r.warnings.length, 2);
});

test("DICOM metadata and structured-report text", async () => {
  // Explicit VR little endian: build elements (group, element, VR, value)
  const el = (g: number, e: number, vr: string, val: string) => {
    let v = Buffer.from(val, "latin1");
    if (v.length % 2) v = Buffer.concat([v, Buffer.from(vr === "UI" ? "\0" : " ")]);
    const h = Buffer.alloc(8);
    h.writeUInt16LE(g, 0); h.writeUInt16LE(e, 2); h.write(vr, 4, "latin1"); h.writeUInt16LE(v.length, 6);
    return Buffer.concat([h, v]);
  };
  const tsuid = el(0x0002, 0x0010, "UI", "1.2.840.10008.1.2.1");
  const metaLen = Buffer.alloc(12);
  metaLen.writeUInt16LE(0x0002, 0); metaLen.writeUInt16LE(0x0000, 2); metaLen.write("UL", 4, "latin1"); metaLen.writeUInt16LE(4, 6); metaLen.writeUInt32LE(tsuid.length, 8);
  const body = Buffer.concat([
    el(0x0008, 0x0060, "CS", "SR"),
    el(0x0008, 0x1030, "LO", "CT CHEST"),
    el(0x0040, 0xa160, "UT".replace("UT", "LT"), "Impression: 6 mm nodule right upper lobe, follow-up advised."),
  ]);
  const dcm = Buffer.concat([Buffer.alloc(128), Buffer.from("DICM"), metaLen, tsuid, body]);
  const r = await ingestFiles([{ name: "study.dcm", data: dcm }]);
  const t = r.parts[0];
  assert.equal(t?.kind, "text", JSON.stringify(r.warnings));
  assert.match((t as { text: string }).text, /Modality: SR[\s\S]*Study description: CT CHEST[\s\S]*6 mm nodule/);
});
