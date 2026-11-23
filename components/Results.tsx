"use client";

import { useMemo, useState } from "react";
import type { AnalysisResult, EvidenceSource, Finding, Trend } from "@/lib/agents/types";
import { toMarkdown } from "@/lib/markdown";
import { db, uid } from "@/lib/client/db";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";
import ExperienceForm from "./ExperienceForm";

export default function Results({ result, profileId, onBack, onDelete }: { result: AnalysisResult; profileId: string; onBack: () => void; onDelete: () => void }) {
  const { t, fmtDate } = useI18n();
  const b = result.briefing;
  const sources = useMemo(() => new Map(result.evidence.map((e) => [e.id, e])), [result.evidence]);
  const exps = useMemo(() => new Map(result.experiences.map((x) => [x.id, x])), [result.experiences]);
  const [saved, setSaved] = useState(false);
  const urgent = result.red_flags.filter((f) => f.severity === "urgent");
  const soon = result.red_flags.filter((f) => f.severity === "soon");

  const download = () => {
    const blob = new Blob([toMarkdown(result, t)], { type: "text/markdown;charset=utf-8" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `lablens-${result.created_at.slice(0, 10)}.md` });
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const saveQuestions = async () => {
    for (const q of b.doctor_questions) await db.put("questions", { id: uid(), profileId, text: q, createdAt: new Date().toISOString(), done: false });
    setSaved(true);
  };

  return (
    <article>
      <div className="toolbar">
        <button className="btn ghost" onClick={onBack}>← {t("common.back")}</button>
        <button className="btn ghost" onClick={() => window.print()}>{t("common.print")}</button>
        <button className="btn ghost" onClick={download}>{t("common.download")}</button>
        <button className="btn ghost danger" onClick={onDelete}>{t("common.delete")}</button>
      </div>
      <p className="muted small">{fmtDate(result.created_at)}</p>

      {urgent.length > 0 && (
        <div className="alert urgent" role="alert">
          <h3>{t("res.urgent")}</h3>
          <ul>{urgent.map((f) => <li key={f.title}><strong>{f.title}.</strong> {f.detail}</li>)}</ul>
        </div>
      )}
      {soon.length > 0 && (
        <div className="alert soon">
          <h3>{t("res.followup")}</h3>
          <ul>{soon.map((f) => <li key={f.title}><strong>{f.title}.</strong> {f.detail}</li>)}</ul>
        </div>
      )}

      <p className="headline">{b.headline}</p>
      <p>{b.overall_summary}</p>

      {b.sections.map((s, i) => (
        <section key={i} className={`card section-card ${s.status}`}>
          <div className="section-head">
            <h3>{s.title}</h3>
            <span className={`chip ${s.status}`}>{t(`res.status.${s.status}` as Key)}</span>
          </div>
          {s.tests.length > 0 && <p className="muted small" style={{ marginTop: 0 }}>{s.tests.join(" · ")}</p>}
          <p>{s.explanation}</p>
          {s.possible_causes.length > 0 && (<><strong>{t("res.causes")}</strong><ul>{s.possible_causes.map((c, j) => <li key={j}>{c}</li>)}</ul></>)}
          {s.evidence.length > 0 && (
            <>
              <strong>{t("res.research")}</strong>
              <div>
                {s.evidence.map((c, j) => (
                  <div key={j} className="claim">{c.text} <Cites ids={c.source_ids} sources={sources} /> <span className={`chip ${c.strength}`}>{t(`res.strength.${c.strength}` as Key)}</span></div>
                ))}
              </div>
            </>
          )}
          {s.levers.length > 0 && (
            <>
              <strong style={{ display: "block", marginTop: 12 }}>{t("res.levers")}</strong>
              <ul>{s.levers.map((l, j) => <li key={j}><strong>{l.action}</strong> — {l.expected_effect} <Cites ids={l.source_ids} sources={sources} /> <span className={`chip ${l.strength}`}>{t(`res.strength.${l.strength}` as Key)}</span></li>)}</ul>
            </>
          )}
          {s.experiences_summary && (
            <div className="experience">
              <div className="tag">{t("res.experiences")}</div>
              <p style={{ margin: "6px 0" }}>{s.experiences_summary}</p>
              {s.experience_ids.map((id) => exps.get(id)).filter((x) => x !== undefined).slice(0, 3).map((x) => (
                <blockquote key={x.id} className="small quote">“{x.story}” <span className="muted">— {x.age_band}; {x.what_tried}; {t(`exp.outcome.${x.outcome}` as Key)}</span></blockquote>
              ))}
            </div>
          )}
        </section>
      ))}

      {result.trends.length > 0 && (<><h2>{t("res.trends")}</h2><div className="card">{result.trends.map((tr) => <TrendRow key={tr.test + tr.unit} t={tr} />)}</div></>)}

      <h2>{t("res.questions")}</h2>
      <div className="card">
        <ol className="questions">{b.doctor_questions.map((q, i) => <li key={i}>{q}</li>)}</ol>
        <button className="btn ghost no-print" disabled={saved} onClick={saveQuestions}>{saved ? t("res.questions_saved") : t("res.save_questions")}</button>
      </div>

      <h2>{t("res.when_help")}</h2>
      <div className="card"><p style={{ margin: 0 }}>{b.when_to_seek_care}</p></div>

      {result.extraction.findings.length > 0 && (<><h2>{t("res.all_results")}</h2><div className="card table-wrap"><FindingsTable findings={result.extraction.findings} /></div></>)}

      {result.extraction.narrative_findings.length > 0 && (
        <>
          <h2>{t("res.written")}</h2>
          <div className="card">
            {result.extraction.narrative_findings.map((n, i) => (
              <p key={i}><span className={`chip ${n.significance === "urgent" ? "act" : n.significance === "needs_follow_up" ? "watch" : "normal"}`}>{n.section}</span> {n.text}</p>
            ))}
          </div>
        </>
      )}

      {b.glossary.length > 0 && (
        <><h2>{t("res.glossary")}</h2><div className="card"><dl>{b.glossary.map((g) => <div key={g.term}><dt><strong>{g.term}</strong></dt><dd style={{ margin: "0 0 10px" }}>{g.meaning}</dd></div>)}</dl></div></>
      )}

      {result.evidence.length > 0 && (
        <>
          <h2>{t("res.sources")}</h2>
          <ol className="card sources" style={{ listStyle: "none" }}>
            {result.evidence.map((e) => (
              <li key={e.id}>
                <span className="cite">{e.id}</span> <a href={e.url} target="_blank" rel="noopener noreferrer" lang="en">{e.title}</a>
                <div className="muted small">{e.journal} {e.year} · {e.design} · <span className={`chip ${e.strength}`}>{t(`res.strength.${e.strength}` as Key)}</span></div>
              </li>
            ))}
          </ol>
          <p className="small muted">{t("res.sources_note")}</p>
        </>
      )}

      {(result.warnings.length > 0 || result.critic_notes.length > 0) && (
        <details className="card small">
          <summary>{t("res.checked", { fixes: result.critic_notes.length, notes: result.warnings.length })}</summary>
          {result.critic_notes.length > 0 && <ul>{result.critic_notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          {result.warnings.length > 0 && <ul lang="en">{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
        </details>
      )}

      <div className="no-print"><ExperienceForm topics={[...new Set(result.extraction.research_topics.map((x) => x.topic))]} /></div>
      <p className="muted small">{t("res.ai_note")}</p>
    </article>
  );
}

function Cites({ ids, sources }: { ids: string[]; sources: Map<string, EvidenceSource> }) {
  return <>{ids.map((id) => { const s = sources.get(id); return s ? <a key={id} className="cite" href={s.url} target="_blank" rel="noopener noreferrer" title={s.title}>{id}</a> : null; })}</>;
}

const rank = (flag: string) => ({ critical_low: 0, critical_high: 0, low: 1, high: 1, abnormal: 1, unknown: 2, normal: 3 } as Record<string, number>)[flag] ?? 2;

function FindingsTable({ findings }: { findings: Finding[] }) {
  const { t } = useI18n();
  const sorted = [...findings].sort((a, b) => rank(a.flag) - rank(b.flag) || (b.date ?? "").localeCompare(a.date ?? ""));
  return (
    <table className="findings">
      <thead><tr><th>{t("res.col.test")}</th><th>{t("res.col.value")}</th><th>{t("res.col.range")}</th><th aria-hidden></th><th>{t("res.col.status")}</th><th>{t("res.col.date")}</th></tr></thead>
      <tbody>
        {sorted.map((f, i) => (
          <tr key={i}>
            <td>{f.test_name}</td>
            <td className="num">{f.value} {f.unit}</td>
            <td className="num muted">{f.reference_range}</td>
            <td><RangeBar f={f} /></td>
            <td><span className={`chip ${f.flag}`}>{t(`flag.${f.flag}` as Key)}</span></td>
            <td className="muted small">{f.date ?? ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RangeBar({ f }: { f: Finding }) {
  if (f.numeric_value === null || f.ref_low === null || f.ref_high === null || f.ref_high <= f.ref_low) return null;
  const span = f.ref_high - f.ref_low;
  const min = f.ref_low - span * 0.6, max = f.ref_high + span * 0.6;
  const pos = (v: number) => Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100));
  return (
    <div className="range-bar" title={`${f.ref_low}–${f.ref_high}`}>
      <div className="norm" style={{ left: `${pos(f.ref_low)}%`, width: `${pos(f.ref_high) - pos(f.ref_low)}%` }} />
      <div className="pin" style={{ left: `calc(${pos(f.numeric_value)}% - 2px)` }} />
    </div>
  );
}

export function Sparkline({ values, refLow, refHigh, w = 160, h = 44 }: { values: number[]; refLow?: number | null; refHigh?: number | null; w?: number; h?: number }) {
  const pad = 4;
  if (!values.length) return null;
  const lo = Math.min(...values, refLow ?? Infinity), hi = Math.max(...values, refHigh ?? -Infinity);
  const y = (v: number) => (hi === lo ? h / 2 : h - pad - ((v - lo) / (hi - lo)) * (h - pad * 2));
  const x = (i: number) => pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2);
  const path = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg width={w} height={h} aria-hidden style={{ flex: "none" }}>
      {refLow != null && refHigh != null && <rect x={0} width={w} y={y(refHigh)} height={Math.max(1, y(refLow) - y(refHigh))} fill="#e6f2ea" />}
      <path d={path} fill="none" stroke="#0d6b61" strokeWidth={2} />
      {values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={3} fill="#0d6b61" />)}
    </svg>
  );
}

export function TrendRow({ t: tr }: { t: Trend }) {
  const { t, fmtDate } = useI18n();
  return (
    <div className="trend">
      <Sparkline values={tr.points.map((p) => p.value)} refLow={tr.ref_low} refHigh={tr.ref_high} />
      <div>
        <strong>{tr.test}</strong>{" "}
        <span className="muted small">
          {tr.points.map((p) => p.value).join(" → ")} {tr.unit} ({tr.direction === "stable" ? t("res.stable") : `${tr.change_pct > 0 ? "+" : ""}${tr.change_pct}%`}, {fmtDate(tr.points[0].date)} – {fmtDate(tr.points[tr.points.length - 1].date)})
        </span>
        {tr.comment && <div className="small">{tr.comment}</div>}
      </div>
    </div>
  );
}
