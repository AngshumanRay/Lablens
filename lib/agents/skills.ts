import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Clinical knowledge lives in /skills/<name>/SKILL.md so clinicians can edit it without
 * touching code. Each skill's front-matter lists the finding categories / test names it covers.
 */
interface Skill { name: string; matches: string[]; body: string }

let cache: Skill[] | null = null;

async function loadSkills(): Promise<Skill[]> {
  if (cache && process.env.NODE_ENV === "production") return cache;
  const root = path.join(process.cwd(), "skills");
  const out: Skill[] = [];
  let dirs: string[] = [];
  try { dirs = await fs.readdir(root); } catch { return []; }
  for (const d of dirs) {
    try {
      const raw = await fs.readFile(path.join(root, d, "SKILL.md"), "utf8");
      const fm = /^---\n([\s\S]*?)\n---\n?/.exec(raw);
      const matches = (/^matches:\s*(.+)$/m.exec(fm?.[1] ?? "")?.[1] ?? "")
        .split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
      out.push({ name: d, matches, body: fm ? raw.slice(fm[0].length) : raw });
    } catch { /* not a skill folder */ }
  }
  cache = out;
  return out;
}

/** Return the bodies of every skill relevant to these categories / test names. "*" skills always apply. */
export async function relevantSkills(keys: string[]): Promise<string> {
  const k = keys.map((s) => s.toLowerCase());
  const skills = (await loadSkills()).filter((s) =>
    s.matches.includes("*") || s.matches.some((m) => k.some((x) => x === m || x.includes(m))),
  );
  return skills.map((s) => `<skill name="${s.name}">\n${s.body.trim()}\n</skill>`).join("\n\n");
}
