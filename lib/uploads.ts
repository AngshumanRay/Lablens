import type { InputFile } from "./ingest";
import type { ErrorCode } from "./errors";

const MAX_FILE_MB = Number(process.env.LABLENS_MAX_FILE_MB || 25);
const MAX_FILES = Number(process.env.LABLENS_MAX_FILES || 10);

/** Read and validate the "files" fields of a multipart form. */
export async function readUploads(form: FormData): Promise<{ files: InputFile[] } | { error: ErrorCode; file?: string }> {
  const uploads = form.getAll("files").filter((f): f is File => typeof f === "object" && f !== null && "arrayBuffer" in f);
  if (uploads.length > MAX_FILES) return { error: "too_many" };
  const big = uploads.find((f) => f.size > MAX_FILE_MB * 1024 * 1024);
  if (big) return { error: "file_too_big", file: big.name };
  const files = await Promise.all(uploads.map(async (f) => ({ name: f.name.slice(0, 200) || "upload", data: Buffer.from(await f.arrayBuffer()) })));
  return { files };
}
