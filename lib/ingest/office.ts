import JSZip from "jszip";
import mammoth from "mammoth";
import ExcelJS from "exceljs";
import { markupToText } from "./text";

export interface ZipMedia { name: string; data: Buffer }

/** Word .docx → text, plus any embedded images (scanned reports pasted into Word). */
export async function docxToText(buf: Buffer): Promise<{ text: string; media: ZipMedia[] }> {
  const { value } = await mammoth.extractRawText({ buffer: buf });
  const media = await zipMedia(buf, /^word\/media\//);
  return { text: value, media };
}

/** Excel .xlsx → one pipe-separated table per sheet. */
export async function xlsxToText(buf: Buffer): Promise<string> {
  const wb = new ExcelJS.Workbook();
  // exceljs typings expect its own Buffer type; the runtime accepts a Node Buffer
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const out: string[] = [];
  wb.eachSheet((sheet) => {
    out.push(`### Sheet: ${sheet.name}`);
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell) => cells.push(cellText(cell.value)));
      while (cells.length && cells[cells.length - 1] === "") cells.pop();
      if (cells.length) out.push(cells.join(" | "));
    });
  });
  return out.join("\n");
}

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("result" in v && v.result !== undefined) return cellText(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v) return String(v.text);
    if ("error" in v) return "";
  }
  return String(v).replace(/\s+/g, " ").trim();
}

/** PowerPoint .pptx → slide text in order, plus images. */
export async function pptxToText(buf: Buffer): Promise<{ text: string; media: ZipMedia[] }> {
  const zip = await JSZip.loadAsync(buf);
  const slides = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => num(a) - num(b));
  const out: string[] = [];
  for (const s of slides) {
    out.push(`### Slide ${num(s)}`, markupToText(await zip.files[s].async("string")));
  }
  return { text: out.join("\n"), media: await zipMedia(buf, /^ppt\/media\//) };
}

/** OpenDocument (.odt/.ods/.odp) → text from content.xml. */
export async function odfToText(buf: Buffer): Promise<{ text: string; media: ZipMedia[] }> {
  const zip = await JSZip.loadAsync(buf);
  const content = zip.file("content.xml");
  const xml = content ? await content.async("string") : "";
  const text = markupToText(xml.replace(/<\/table:table-cell>/g, " | ").replace(/<\/table:table-row>/g, "\n"));
  return { text, media: await zipMedia(buf, /^Pictures\//) };
}

const num = (s: string) => parseInt(s.match(/(\d+)\.xml$/)?.[1] ?? "0", 10);

async function zipMedia(buf: Buffer, prefix: RegExp): Promise<ZipMedia[]> {
  const zip = await JSZip.loadAsync(buf);
  const out: ZipMedia[] = [];
  for (const name of Object.keys(zip.files)) {
    if (!prefix.test(name) || zip.files[name].dir) continue;
    if (!/\.(png|jpe?g|gif|webp|tiff?|bmp)$/i.test(name)) continue; // skip emf/wmf logos
    const data = Buffer.from(await zip.files[name].async("uint8array"));
    if (data.length < 15_000) continue; // icons and logos, not scanned pages
    out.push({ name: name.split("/").pop() ?? name, data });
    if (out.length >= 10) break;
  }
  return out;
}
