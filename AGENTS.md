# AGENTS.md — LabLens

Guidance for AI coding agents (Claude Code, Codex, Cursor…) and humans working on this repo.

## What this is
LabLens turns any medical report into a plain-language, evidence-backed briefing. Next.js 16 (App Router) + TypeScript, Anthropic Claude for reading and writing, PubMed E-utilities for evidence.

## Agent pipeline (`lib/agents/pipeline.ts`)
| # | Agent | File | Deterministic? | Contract |
|---|-------|------|----------------|----------|
| 1 | Ingest | `lib/ingest/*` | yes | any file → `IngestedPart[]` (pdf / image / text). Never throws per file; returns warnings. |
| 2 | Extractor | `lib/agents/extract.ts` | LLM, tool-forced JSON | parts → `Extraction` (findings, narrative findings, research topics) |
| 3 | Safety rules | `lib/agents/redflags.ts` | yes | `Extraction` → `RedFlag[]`. Runs independently of any LLM output. |
| 4 | Trends | `lib/agents/trends.ts` | yes | findings → `Trend[]` |
| 5 | Evidence | `lib/agents/evidence.ts` | yes (HTTP) | research topics → `EvidenceSource[]` with E-ids and graded strength |
| 6 | Experiences | `lib/store/experiences.ts` | yes | topics → approved `ExperienceDigest[]` with X-ids |
| 7 | Writer | `lib/agents/writer.ts#writeBriefing` | LLM | everything → `Briefing` |
| 8 | Critic | `lib/agents/writer.ts#critiqueBriefing` | LLM (separate prompt / optional separate model) | draft → corrected `Briefing` + issues |
| 9 | Citation guard | `lib/agents/writer.ts#enforceCitations` | yes | drops any E/X id not in the source lists |

## Other agents
| Agent | File | Contract |
|---|---|---|
| Symptom triage | `lib/agents/triage.ts` | symptoms + profile → urgency (emergency/today/soon/self_care) + guidance. The UI runs a rule-based emergency checklist *before* calling it; code raises the urgency for severity ≥ 8, infants, people 75 and over, and pregnancy. |
| Medicine explainer | `lib/agents/medicines.ts` | prescription image/PDF and/or names → per-medicine explanation, schedule **only if written**, interactions. Never invents doses. |
| Experience moderation | `lib/agents/moderate.ts` | optional pre-moderation (approve / reject / human_review) |

All AI routes take `lang` (`en`/`hi`/`bn`); the model is told the output language via `AI_LANGUAGE`.

## Invariants — do not break these
1. **Red flags are rule-based and shown first.** Never route them through an LLM that could soften them.
2. **No citation without a real source.** The writer may cite only E-ids it was given; `enforceCitations` enforces it in code.
3. **Experiences ≠ evidence.** They are shown in a separate, labelled box and never upgrade a strength rating.
4. **No diagnosis, no prescribing, no doses.** These rules live in `RULES` in `writer.ts`; keep them in both writer and critic prompts.
5. **No storage of reports.** Uploads live in memory for one request. Don't add logging of file contents or findings.
6. **Rule-based safety stays rule-based**: vitals (`lib/health/vitals.ts`) and the emergency checklist never depend on an LLM.
7. **Every UI string goes through `t()`** and exists in all three dictionaries (enforced by `tests/i18n.test.ts`).
8. **No patient identifiers** in prompts' outputs, logs or the experiences store (`scrubPII`).

## Skills (`skills/<name>/SKILL.md`)
Clinical reference notes injected into the writer/critic prompts when their `matches:` front-matter matches a finding's category or name (`*` = always). Clinicians can edit these without touching code. Each claim in a skill should come from a named guideline. Keep them short.

## Adding a file format
1. Detect it in `lib/ingest/detect.ts` (magic bytes first, extension second).
2. Convert it in a small module under `lib/ingest/` to text, PNG/JPEG, or native PDF.
3. Add a case in `lib/ingest/index.ts` and a test in `tests/ingest.test.ts`.

## Commands
- `npm run dev` — local dev on :3000 (needs `ANTHROPIC_API_KEY` in `.env.local`)
- `npm test` — unit tests (ingest, safety rules, trends, citation guard); no network needed
- `npm run typecheck` / `npm run build`
