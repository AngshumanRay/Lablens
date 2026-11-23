export type ImageMediaType = "image/png" | "image/jpeg" | "image/webp" | "image/gif";

export type IngestedPart =
  | { kind: "pdf"; name: string; base64: string; bytes: number }
  | { kind: "image"; name: string; mediaType: ImageMediaType; base64: string }
  | { kind: "text"; name: string; format: string; text: string };

export interface IngestResult {
  parts: IngestedPart[];
  warnings: string[];
}

export interface IngestLimits {
  maxDepth: number; // nesting for zip/eml/docx-with-media
  maxImages: number;
  maxTextChars: number; // per text part
  maxUnzippedBytes: number; // zip-bomb guard
  maxZipEntries: number;
  maxPdfBytes: number;
}

export const DEFAULT_LIMITS: IngestLimits = {
  maxDepth: 3,
  maxImages: 20,
  maxTextChars: 200_000,
  maxUnzippedBytes: 150 * 1024 * 1024,
  maxZipEntries: 300,
  maxPdfBytes: 30 * 1024 * 1024,
};
