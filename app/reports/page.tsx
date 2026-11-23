"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState } from "react";
import type { AnalysisResult, ProgressEvent } from "@/lib/agents/types";
import { computeTrends } from "@/lib/agents/trends";
import { ageOf, db, uid, useActiveProfile, useStore } from "@/lib/client/db";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";
import { TrendRow } from "@/components/Results";
import Icon from "@/components/Icon";

const FORMATS = ["PDF", "JPG/PNG", "TIFF", "Word", "Excel", "CSV", "PowerPoint", "ODF", "RTF", "HTML", "Email", "ZIP", "HL7", "FHIR", "C-CDA", "DICOM SR", "TXT"];
const STAGES = ["ingest", "extract", "safety", "evidence", "write", "critic"] as const;

type Phase = { kind: "idle" } | { kind: "running"; stage: string } | { kind: "error"; code: string };

export default function Reports() {
  const { t, lang, fmtDate } = useI18n();
  const router = useRouter();
  const { profile } = useActiveProfile();
  const all = useStore("reports").items;
  const reports = useMemo(() => all.filter((r) => r.profileId === profile?.id).sort((a, b) => b.savedAt.localeCompare(a.savedAt)), [all, profile?.id]);
  const trends = useMemo(() => computeTrends(reports.flatMap((r) => r.result.extraction.findings)), [reports]);

  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [consent, setConsent] = useState(false);
  const [question, setQuestion] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((list: FileList | null) => {
    if (!list) return;
    const picked = Array.from(list); // copy now: the input's FileList is cleared right after
    setFiles((prev) => {
      const seen = new Set(prev.map((f) => f.name + f.size));
      return [...prev, ...picked.filter((f) => !seen.has(f.name + f.size))].slice(0, 10);
    });
  }, []);

  async function run() {
    setPhase({ kind: "running", stage: "ingest" });
    const body = new FormData();
    files.forEach((f) => body.append("files", f, f.name));
    body.append("consent", consent ? "yes" : "no");
    body.append("lang", lang);
    const age = ageOf(profile);
    if (age !== null) body.append("age", String(age));
    if (profile?.sex) body.append("sex", profile.sex === "female" && profile.pregnant ? "female (pregnant)" : profile.sex);
    if (profile?.conditions.length) body.append("conditions", profile.conditions.join(", "));
    const meds = (await db.all("meds")).filter((m) => m.profileId === profile?.id && m.active).map((m) => m.name);
    if (meds.length) body.append("medications", meds.join(", "));
    body.append("question", question);

    try {
      const res = await fetch("/api/analyze", { method: "POST", body });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? "generic");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as ProgressEvent;
          if (ev.type === "progress" && ev.stage !== "tick") setPhase({ kind: "running", stage: ev.stage });
          if (ev.type === "error") throw new Error(ev.message);
          if (ev.type === "result") { await save(ev.data); return; }
        }
      }
      throw new Error("generic");
    } catch (err) {
      setPhase({ kind: "error", code: (err as Error).message });
    }
  }

  async function save(result: AnalysisResult) {
    const id = uid();
    const title = result.extraction.documents.map((d) => d.report_type).filter(Boolean).slice(0, 2).join(" + ") || result.briefing.headline.slice(0, 60);
    if (profile) await db.put("reports", { id, profileId: profile.id, savedAt: new Date().toISOString(), title, result });
    router.push(`/reports/view?id=${id}`);
  }

  if (phase.kind === "running") {
    const current = STAGES.indexOf(phase.stage as (typeof STAGES)[number]);
    return (
      <section aria-live="polite">
        <h1>{t("rep.reading")}</h1>
        <p className="lede">{t("rep.reading_t")}</p>
        <div className="card">
          <ol className="steps">
            {STAGES.map((s, i) => (
              <li key={s} className={i < current ? "done" : i === current ? "active" : ""}>
                <span className="dot">{i < current ? "✓" : ""}</span><span>{t(`rep.stage.${s}` as Key)}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    );
  }

  return (
    <section>
      <h1>{t("rep.title")}</h1>
      <p className="lede">{t("rep.lede")}</p>

      {!profile && <div className="alert soon"><Link href="/">{t("common.need_profile")}</Link></div>}
      {phase.kind === "error" && <div className="alert urgent" role="alert"><h3>{t("err.title")}</h3><p style={{ margin: 0 }}>{t(`err.${phase.code}` as Key)}</p></div>}

      <div
        className={`drop${over ? " over" : ""}`} role="button" tabIndex={0}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}
      >
        <strong>{t("rep.drop")}</strong>
        <span className="muted">{t("rep.drop_t")}</span>
        <div className="formats">{FORMATS.map((f) => <span key={f}>{f}</span>)}</div>
        <input ref={input} type="file" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn ghost" onClick={() => camera.current?.click()}><Icon name="camera" size={18} /> {t("rep.photo")}</button>
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      </div>

      {files.length > 0 && (
        <ul className="file-list">
          {files.map((f) => (
            <li key={f.name + f.size}>
              <span>{f.name} <span className="muted small">({(f.size / 1048576).toFixed(1)} MB)</span></span>
              <button aria-label={t("common.remove")} onClick={() => setFiles(files.filter((x) => x !== f))}>×</button>
            </li>
          ))}
        </ul>
      )}

      <div className="card">
        {profile && <p className="small muted" style={{ marginTop: 0 }}>{t("rep.for_profile", { name: profile.name })}</p>}
        <label className="field">{t("rep.question")}
          <textarea rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={t("rep.question_ph")} />
        </label>
        <label className="consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{t("rep.consent")}</span>
        </label>
        <button className="btn" disabled={!files.length || !consent || !profile} onClick={run}>{t("rep.explain")}</button>
      </div>

      {trends.length > 0 && (
        <>
          <h2>{t("rep.trends")}</h2>
          <div className="card">{trends.slice(0, 12).map((tr) => <TrendRow key={tr.test + tr.unit} t={tr} />)}</div>
        </>
      )}

      {reports.length > 0 && (
        <>
          <h2>{t("rep.saved")}</h2>
          <div className="card">
            <ul className="plain">
              {reports.map((r) => {
                const urgent = r.result.red_flags.some((f) => f.severity === "urgent");
                return (
                  <li key={r.id} className="list-row">
                    <Link href={`/reports/view?id=${r.id}`} className="grow">{r.title}</Link>
                    {urgent && <span className="chip act">{t("rep.has_alert")}</span>}
                    <span className="muted small">{fmtDate(r.savedAt)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
