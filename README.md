# LabLens Bio: your 24/7 health guide (English · हिन्दी · বাংলা)

A free, installable web app (PWA) for the whole family. It runs on any phone browser and needs no account.

**The home screen is one question box.** People describe what is going on in their own words (English, Hindi or Bengali) and attach any report. They get one answer:
- **Urgency first.** Rule-based emergency phrases in all three languages and dangerous lab values can only raise it, never lower it.
- **"What could it be".** A likelihood chart with ranges. The code caps any single possibility at 95% and always keeps at least 10% for "something not listed".
- **"What may help".** Supplements, food, lifestyle and medical care, each with a verdict (helps / may help / unclear / doesn't help / avoid) based on PubMed abstracts, plus the strength of the best study type found and counts of reviews and trials.
- **"Go deeper".** A sheet for any condition or helper with study cards (design, size, result), a summary bar of positive vs neutral results, amounts used in studies, safety and interactions, official guidance (MedlinePlus, NIH Office of Dietary Supplements), ClinicalTrials.gov trials, reviewed patient experiences, and links out to Examine.com, Cochrane, PubMed and MedlinePlus.

**Medicines.** Ask about any drug and the deep dive adds the official US FDA label (openFDA): what it is approved for, who must not take it, warnings, interactions and side effects, with a link to the full label on DailyMed. Prescription doses are never given.

**Sources.** openFDA drug labels, PubMed E-utilities, Cochrane reviews via PubMed, ClinicalTrials.gov API v2, the MedlinePlus web service and the NIH ODS fact-sheet API are all public and free. Examine.com's terms limit its content to personal use, so LabLens links to it but never fetches or copies it.

| Feature | What it does | Uses AI? |
|---|---|---|
| **Report explainer** | Any lab/scan report, in almost any format, explained in plain language with PubMed evidence, red-flag alerts, trends across reports | Yes (+ rule-based safety) |
| **Symptom checker** | Emergency signs checklist first (no AI), then guidance on *how urgently* and *where* to get care, follow-up questions | Yes (+ rule-based floor) |
| **Medicines** | Reminders per family member, "mark taken", 7-day adherence, phone-calendar export (.ics), prescription reader that decodes 1-0-1 / BD / TDS, explains each medicine, flags interactions and allergy conflicts | Reader only |
| **Vitals** | BP, sugar (fasting/after meal, mg/dL or mmol/L), weight + BMI (Asian cut-offs), SpO₂, temperature (°C/°F), pulse, all classified instantly against guidelines | No |
| **Doctor visit summary** | One printable page: profile, medicines, adherence, latest vitals, abnormal results, saved questions | No |
| **Emergency (SOS)** | One-tap helplines for India (112, 108, 102, 14416, 181, 1098) and Bangladesh (999, 16263, 109); printable ICE wallet cards; works offline | No |
| **Family vault** | Profiles for each member; all data in the phone's IndexedDB; backup/restore file; delete-everything | No |

**Languages:** the whole interface, every AI answer and every rule-based safety warning is available in English, Hindi and Bengali. The choice is stored in a cookie, so pages render in the right language from the server. Tests fail the build if any string is missing in any language or is not in the right script.

**Privacy by design:** health records never leave the device except for the one request you make (a report, a symptom check, a prescription), which is sent to Claude for processing and not stored.

## What it reads

| Kind | Formats |
|---|---|
| Documents | PDF (incl. scanned), Word `.docx`, legacy `.doc` (best effort), RTF, OpenDocument `.odt/.ods/.odp`, PowerPoint `.pptx`, HTML, plain text, Markdown |
| Photos & scans | JPG, PNG, WebP, GIF, TIFF (multi-page), BMP, AVIF (HEIC: ask users to export JPG; see below) |
| Spreadsheets | Excel `.xlsx`, legacy `.xls` (best effort), CSV/TSV, ODS |
| Health data standards | HL7 v2 (ORU), FHIR R4 JSON (Bundle / Observation / DiagnosticReport), C-CDA / CDA XML, DICOM (metadata + structured-report text) |
| Containers | ZIP (recursive, zip-bomb guarded), email `.eml` with attachments, images embedded in Word/PowerPoint |

Several files from different dates can be uploaded together → LabLens computes trends. Reports saved over time are trended together too.

## Adding a language
1. Copy `lib/i18n/hi.ts` to e.g. `ta.ts` and translate every value (TypeScript refuses to build if any key is missing).
2. Add the code to `LANGS`, `AI_LANGUAGE`, `NATIVE_NAME`, `HTML_LANG` in `lib/i18n/langs.ts` and to `dictionaries` in `lib/i18n/dict.ts`.
3. Add red-flag templates for it in `lib/agents/redflags.ts`, and a script check in `tests/i18n.test.ts`.
4. Have a native speaker who knows medical vocabulary review it.

## How it works

```
upload → ingest (any format) → extractor agent → safety rules (code) → trends (code)
       → evidence agent (PubMed) + experiences store → writer agent → critic agent → citation guard (code) → briefing
```

See [`AGENTS.md`](AGENTS.md) for the contracts and invariants of each agent, and [`skills/`](skills) for the editable clinical reference notes.

## Run locally

```bash
cp .env.example .env.local      # add your ANTHROPIC_API_KEY
npm install
npm run dev                     # http://localhost:3000
npm test                        # 33 unit tests, no network needed

# Offline end-to-end run with stand-ins for Claude and the research APIs (demo data, no cost):
node tests/mock-services.mjs 4010 &
ANTHROPIC_BASE_URL=http://127.0.0.1:4010 ANTHROPIC_API_KEY=test \
LABLENS_EUTILS_BASE=http://127.0.0.1:4010/eutils LABLENS_CTGOV_BASE=http://127.0.0.1:4010 \
LABLENS_MEDLINEPLUS_BASE=http://127.0.0.1:4010 LABLENS_ODS_BASE=http://127.0.0.1:4010 npm run dev
```

## Publish it

### Fastest: one click on Render (free tier)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/AngshumanRay/lablens-bio)

Click the button, sign in to Render, paste your `ANTHROPIC_API_KEY` when asked, and press **Apply**. You get a public `https://lablens-bio.onrender.com` address in a few minutes. Free instances sleep when idle (the first visit after a pause takes ~30 s) and do not keep shared experiences across restarts. Upgrade to a paid instance with a disk at `/data` for a real launch.


### Option A: Docker (recommended: any VPS, Railway, Render, Fly.io, Google Cloud Run, AWS)
```bash
cp .env.example .env            # fill in values
docker compose up -d --build    # serves on :3000, experiences stored in a volume
```
Put it behind HTTPS (Caddy, Cloudflare, or your host's built-in TLS). Long requests stream progress, so make sure your proxy allows responses up to 5 minutes and doesn't buffer (`X-Accel-Buffering: no` is already sent for nginx).

### Option B: Vercel
Works, with two limits to know about:
- **Request bodies are capped at 4.5 MB** on Vercel Functions, so large PDFs/photos will fail. Use Docker hosting if your users upload big files.
- The experiences store writes to disk, which is temporary on Vercel. Swap `lib/store/experiences.ts` for Postgres (Neon / Supabase / Vercel Postgres) before relying on shared experiences.
Set the environment variables from `.env.example` in the Vercel dashboard. `maxDuration` is 300 s (needs a paid plan for over 60 s).

### Before going public: checklist
- [ ] `ANTHROPIC_API_KEY` set; set a monthly spend limit in the Anthropic Console.
- [ ] `NCBI_API_KEY` + `NCBI_EMAIL` set (free; raises PubMed limits).
- [ ] `LABLENS_ADMIN_TOKEN` set to a long random string. Moderate shared experiences at `/admin`.
- [ ] Rate limit (`LABLENS_RATE_LIMIT_PER_HOUR`) suits your budget. For more than one server instance, move `lib/ratelimit.ts` to Redis/Upstash.
- [ ] Add CAPTCHA/Turnstile on the upload form if you see abuse.
- [ ] Edit `/privacy` with your contact address and legal entity.
- [ ] **Regulation:** keep LabLens positioned as education / doctor-visit preparation, not diagnosis. Software that diagnoses or recommends treatment can be a regulated medical device (India: CDSCO medical device rules; US: FDA SaMD; EU: MDR). Data protection: India DPDP Act 2023, GDPR in the EU, HIPAA if you work with US covered entities. Get a lawyer's review before launch.
- [ ] Have a clinician review the `skills/` notes and a sample of briefings.

## Cost per analysis (rough)
Each analysis makes three Claude calls (extract, write, critic). Cost scales with the number of pages uploaded and the length of the briefing. Check current prices at anthropic.com/pricing, measure a few real reports in the Console's usage page, and set a spend limit. Set `LABLENS_CRITIC_MODEL` to a cheaper or stronger model to trade cost against quality.

## Known limitations
- **HEIC** (iPhone default) needs libheif with HEVC support, which most prebuilt `sharp` binaries lack. Users get a clear message asking for JPG. To support it, install `heic-convert` and convert in `lib/ingest/images.ts`.
- **DICOM images** are not interpreted; only metadata and structured-report text. Reading scans needs a radiologist.
- Legacy `.doc`/`.xls` are read by pulling text strings; PDF or modern formats work better.
- Patient experiences start empty. They come only from real users who opt in. Never seed fake testimonials.

## Project layout
```
app/                 Screens (home, reports, symptoms, medicines, vitals, visit, emergency, family) + API routes (analyze, triage, medicines, experiences)
components/          Shell/navigation, results view, forms, reminders
lib/i18n/            en / hi / bn dictionaries and language provider
lib/client/          IndexedDB family vault, medicine schedule logic
lib/health/          Rule-based vitals classification, emergency signs & numbers, .ics reminders
public/              PWA manifest, icons, offline service worker
lib/ingest/          Universal file reader (detect → convert)
lib/agents/          Extractor, safety rules, trends, evidence, writer, critic, pipeline
lib/store/           Experiences store (JSON file; swap for a DB at scale)
skills/              Clinical reference notes the agents load by topic
tests/               node:test unit tests
```
