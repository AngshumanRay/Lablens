import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Experience, ExperienceDigest } from "../agents/types";

/**
 * Opt-in patient experiences ("testimonials"). Stored as a JSON file so the app runs with zero
 * infrastructure; swap this module for Postgres/Supabase when you scale past one instance.
 * Nothing is shown publicly until it is approved.
 */
const DIR = () => process.env.LABLENS_DATA_DIR || path.join(process.cwd(), "data");
const FILE = () => path.join(DIR(), "experiences.json");

let lock: Promise<unknown> = Promise.resolve();
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = lock.then(fn, fn);
  lock = run.catch(() => undefined);
  return run;
}

async function readAll(): Promise<Experience[]> {
  try { return JSON.parse(await fs.readFile(FILE(), "utf8")); }
  catch (err) { if ((err as NodeJS.ErrnoException).code === "ENOENT") return []; throw err; }
}

async function writeAll(items: Experience[]): Promise<void> {
  await fs.mkdir(DIR(), { recursive: true });
  const tmp = `${FILE()}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(items, null, 1));
  await fs.rename(tmp, FILE());
}

/** Strip anything that could identify someone before it is ever stored. */
export function scrubPII(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email removed]")
    .replace(/https?:\/\/\S+|www\.\S+/gi, "[link removed]")
    .replace(/(\+?\d[\d\s().-]{7,}\d)/g, "[number removed]")
    .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, "[id removed]") // Aadhaar-like
    .replace(/\b(?:[Dd]r\.?|[Dd]octor)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?/g, "a doctor")
    .slice(0, 1200);
}

export const normTopic = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ()-]/g, "").replace(/\s+/g, " ").trim();

export async function addExperience(input: Omit<Experience, "id" | "created_at" | "status">, status: Experience["status"] = "pending"): Promise<Experience> {
  const exp: Experience = {
    ...input,
    topics: [...new Set(input.topics.map(normTopic).filter(Boolean))].slice(0, 8),
    story: scrubPII(input.story),
    what_tried: scrubPII(input.what_tried).slice(0, 200),
    id: randomUUID(),
    created_at: new Date().toISOString(),
    status,
  };
  await withLock(async () => writeAll([...(await readAll()), exp]));
  return exp;
}

export async function listExperiences(status?: Experience["status"]): Promise<Experience[]> {
  const items = await readAll();
  return status ? items.filter((e) => e.status === status) : items;
}

export async function setStatus(id: string, status: Experience["status"]): Promise<boolean> {
  return withLock(async () => {
    const items = await readAll();
    const e = items.find((x) => x.id === id);
    if (!e) return false;
    e.status = status;
    await writeAll(items);
    return true;
  });
}

/** Approved experiences that share a topic with the user's results, newest first. */
export async function findExperiences(topics: string[], perTopic = 4): Promise<ExperienceDigest[]> {
  const wanted = topics.map(normTopic);
  const approved = (await readAll()).filter((e) => e.status === "approved").reverse();
  const out: ExperienceDigest[] = [];
  const used = new Set<string>();
  for (const t of wanted) {
    let n = 0;
    for (const e of approved) {
      if (n >= perTopic || used.has(e.id)) continue;
      if (e.topics.some((x) => x === t || x.includes(t) || t.includes(x))) {
        used.add(e.id);
        n++;
        out.push({ id: `X${out.length + 1}`, topic: t, what_tried: e.what_tried, outcome: e.outcome, story: e.story, age_band: e.age_band, sex: e.sex });
      }
    }
  }
  return out;
}
