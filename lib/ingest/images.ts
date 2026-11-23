import sharp from "sharp";
import type { IngestedPart, ImageMediaType } from "./types";

const MAX_EDGE = 2000; // keeps small print readable while staying within model limits
const MAX_BYTES = 4.5 * 1024 * 1024; // API caps base64 images around 5 MB

/** Normalise any raster image (TIFF, BMP, HEIC*, AVIF, huge PNGs...) into PNG/JPEG parts. */
export async function imageToParts(buf: Buffer, name: string, format: string): Promise<{ parts: IngestedPart[]; warnings: string[] }> {
  const warnings: string[] = [];
  let input: Buffer = buf;
  if (format === "bmp") {
    try { input = await bmpToPng(buf); }
    catch (err) { return { parts: [], warnings: [`${name}: ${(err as Error).message}. Please convert it to PNG or JPEG.`] }; }
  }

  let pages = 1;
  try {
    const meta = await sharp(input, { failOn: "none" }).metadata();
    pages = Math.min(meta.pages ?? 1, 20); // multi-page TIFF/GIF scans
  } catch (err) {
    if (format === "heic") {
      return { parts: [], warnings: [`${name}: HEIC photos are not supported on this server. Please re-export as JPEG (iPhone: Settings → Camera → Formats → Most Compatible) or take a screenshot.`] };
    }
    return { parts: [], warnings: [`${name}: could not read image (${(err as Error).message}).`] };
  }

  const parts: IngestedPart[] = [];
  for (let page = 0; page < pages; page++) {
    try {
      const out = await normalise(input, format === "gif" ? 0 : page);
      parts.push({ kind: "image", name: pages > 1 ? `${name} (page ${page + 1})` : name, ...out });
    } catch (err) {
      warnings.push(`${name} page ${page + 1}: ${(err as Error).message}`);
    }
    if (format === "gif") break;
  }
  return { parts, warnings };
}

async function normalise(input: Buffer, page: number): Promise<{ mediaType: ImageMediaType; base64: string }> {
  const base = () =>
    sharp(input, { page, failOn: "none" })
      .rotate() // honour EXIF orientation of phone photos
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true });

  // Documents compress well as PNG; photos of paper as JPEG. Try PNG, fall back to JPEG.
  let out = await base().png({ compressionLevel: 9 }).toBuffer();
  if (out.length <= MAX_BYTES) return { mediaType: "image/png", base64: out.toString("base64") };
  for (const quality of [90, 80, 65]) {
    out = await base().jpeg({ quality, mozjpeg: true }).toBuffer();
    if (out.length <= MAX_BYTES) return { mediaType: "image/jpeg", base64: out.toString("base64") };
  }
  out = await sharp(input, { page }).rotate().resize({ width: 1400, height: 1400, fit: "inside" }).jpeg({ quality: 70 }).toBuffer();
  return { mediaType: "image/jpeg", base64: out.toString("base64") };
}

/** Minimal BMP decoder (uncompressed 24/32-bit and 8-bit palette), since libvips lacks BMP. */
export async function bmpToPng(buf: Buffer): Promise<Buffer> {
  const dataOffset = buf.readUInt32LE(10);
  const headerSize = buf.readUInt32LE(14);
  const width = buf.readInt32LE(18);
  let height = buf.readInt32LE(22);
  const bpp = buf.readUInt16LE(28);
  const compression = buf.readUInt32LE(30);
  if (compression !== 0 && compression !== 3) throw new Error("compressed BMP not supported");
  const topDown = height < 0;
  height = Math.abs(height);
  const rowSize = Math.floor((bpp * width + 31) / 32) * 4;
  const raw = Buffer.alloc(width * height * 3);
  const palette: number[][] = [];
  if (bpp === 8) {
    const pStart = 14 + headerSize;
    for (let i = 0; i < 256 && pStart + i * 4 + 3 < dataOffset; i++) {
      palette.push([buf[pStart + i * 4 + 2], buf[pStart + i * 4 + 1], buf[pStart + i * 4]]);
    }
  } else if (bpp !== 24 && bpp !== 32) {
    throw new Error(`${bpp}-bit BMP not supported`);
  }
  for (let y = 0; y < height; y++) {
    const srcRow = dataOffset + (topDown ? y : height - 1 - y) * rowSize;
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 3;
      if (bpp === 8) {
        const c = palette[buf[srcRow + x]] ?? [0, 0, 0];
        raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2];
      } else {
        const s = srcRow + x * (bpp / 8);
        raw[o] = buf[s + 2]; raw[o + 1] = buf[s + 1]; raw[o + 2] = buf[s];
      }
    }
  }
  return sharp(raw, { raw: { width, height, channels: 3 } }).png().toBuffer();
}
