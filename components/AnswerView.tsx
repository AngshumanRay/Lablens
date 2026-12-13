"use client";

import { useEffect, useState } from "react";
import type { Answer, Helper, Possibility } from "@/lib/agents/ask-types";
import { EMERGENCY_NUMBERS } from "@/lib/health/emergency";
import { useI18n } from "@/lib/i18n/provider";
import type { SavedAnswer } from "@/lib/client/db";
import { db } from "@/lib/client/db";
import { doctorSummary } from "@/lib/client/summary";
import FollowUp from "./FollowUp";
import type { Key } from "@/lib/i18n/dict";
import DeepSheet, { type DeepTarget } from "./DeepSheet";

type Turn = { role: "user" | "assistant"; content: string };

export default function AnswerView({ answer: original, saved = null, onNew, onRefine }: { answer: Answer; saved?: SavedAnswer | null; onNew: () => void; onRefine?: (extra: string) => void }) {
  const { t, lang } = useI18n();
  // Strict language: an answer (and its chat) is always shown in the selected language, translating if needed.
  const [shown, setShown] = useState<Answer>(original);
  const [turns, setTurns] = useState<Turn[]>(saved?.turns ?? []);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState<"" | "done" | "manual">("");
  useEffect(() => { setShown(original); setTurns(saved?.turns ?? []); setFailed(false); }, [original, saved]);
  useEffect(() => {
    if (shown.lang === lang) return;
    let alive = true;
    setBusy(true); setFailed(false);
    fetch("/api/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answer: shown, turns, lang }) })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((x: { answer: Answer; turns: Turn[] }) => {
        if (!alive) return;
        setShown(x.answer); setTurns(x.turns);
        if (saved) db.put("answers", { ...saved, answer: x.answer, turns: x.turns, updatedAt: new Date().toISOString() }).catch(() => undefined);
      })
      .catch(() => { if (alive) setFailed(true); })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, shown]);
  const summaryText = () => doctorSummary(shown, turns, { age: saved?.age, sex: saved?.sex, pregnant: saved?.pregnant, question: saved?.question }, t);
  async function copySummary() {
    try { await navigator.clipboard.writeText(summaryText()); setCopied("done"); }
    catch { setCopied("manual"); }
  }
  const a = shown;
  const [deep, setDeep] = useState<DeepTarget | null>(null);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const top = a.possibilities[0];
  const sources = new Map(a.sources.map((s) => [s.id, s]));
  const urgentFlags = a.red_flags.filter((f) => f.severity === "urgent");

  if (busy) {
    return (
      <section className="ask-wait" aria-live="polite">
        <div className="pulse" aria-hidden><span /><span /><span /></div>
        <h1 className="ask-title">{t("ask.translating")}</h1>
      </section>
    );
  }

  return (
    <article className="answer">
      {failed && <div className="alert soon small">{t("err.generic")}</div>}
      <div className="answer-top">
        <button className="link-btn" onClick={onNew}>← {t("ask.new")}</button>
      </div>

      {a.urgency !== "self_care" && a.urgency !== "routine" && (
        <div className={`urge u-${a.urgency}`} role={a.urgency === "emergency" ? "alert" : "status"}>
          <strong>{t(`ask.u.${a.urgency}` as Key)}</strong>
          <span>{a.urgency_reason}</span>
          {a.urgency === "emergency" && (
            <span className="urge-calls">
              {EMERGENCY_NUMBERS.IN.slice(0, 2).map((n) => <a key={n.number} href={`tel:${n.number}`}>{n.number}</a>)}
              <a href="tel:999">999 (BD)</a>
            </span>
          )}
        </div>
      )}
      {urgentFlags.length > 0 && (
        <ul className="flags">{urgentFlags.map((f) => <li key={f.title}><strong>{f.title}.</strong> {f.detail}</li>)}</ul>
      )}

      <h1 className="answer-head">{a.headline}</h1>
      <p className="answer-sum">{a.summary}</p>

      {a.possibilities.length > 0 && (
        <section className="block">
          <h2>{t("ask.likely_title")}</h2>
          <p className="muted small">{t("ask.likely_note")}</p>
          <div className="lk" role="list">
            {a.possibilities.map((p, i) => <LikelyRow key={p.name_en + i} p={p} top={i === 0} onOpen={() => setDeep({ topic: p.name_en, label: p.name, kind: "condition", context: "" })} />)}
            <div className="lk-row other" role="listitem">
              <span className="lk-name">{t("ask.other")}</span>
              <span className="lk-track"><span className="lk-mid" style={{ width: `${a.other}%` }} /></span>
              <span className="lk-val">~{a.other}%</span>
            </div>
          </div>
          {top && (top.why_for.length > 0 || top.confirm_with.length > 0) && (
            <details className="why">
              <summary>{t("ask.why_top", { name: top.name })}</summary>
              {top.why_for.length > 0 && <><b>{t("ask.points_for")}</b><ul>{top.why_for.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
              {top.why_against.length > 0 && <><b>{t("ask.points_against")}</b><ul>{top.why_against.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
              {top.confirm_with.length > 0 && <><b>{t("ask.confirm_with")}</b><ul>{top.confirm_with.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
            </details>
          )}
        </section>
      )}

      {a.helpers.length > 0 && (
        <section className="block">
          <h2>{t("ask.help_title")}</h2>
          <ul className="helpers">
            {a.helpers.map((h) => <HelperRow key={h.name_en} h={h} cites={h.source_ids.map((id) => sources.get(id)).filter((s) => s !== undefined)} onOpen={() => setDeep({ topic: h.name_en, label: h.name, kind: h.kind === "medicine" ? "drug" : "helper", context: h.for_what })} />)}
          </ul>
          <p className="muted small">{t("ask.help_note")}</p>
        </section>
      )}

      {(a.next_steps.length > 0 || a.ask_doctor.length > 0) && (
        <section className="block two-col">
          {a.next_steps.length > 0 && <div><h2>{t("ask.next")}</h2><ol className="steps-list">{a.next_steps.map((s, i) => <li key={i}>{s}</li>)}</ol></div>}
          {a.ask_doctor.length > 0 && <div><h2>{t("res.questions")}</h2><ul className="plain-list">{a.ask_doctor.map((s, i) => <li key={i}>{s}</li>)}</ul></div>}
        </section>
      )}

      {a.clarify.length > 0 && onRefine && (
        <section className="block refine">
          <h2>{t("ask.refine")}</h2>
          {a.clarify.map((q) => (
            <label key={q} className="field">{q}<input value={replies[q] ?? ""} onChange={(e) => setReplies({ ...replies, [q]: e.target.value })} /></label>
          ))}
          <button className="go" disabled={!Object.values(replies).some((v) => v.trim())}
            onClick={() => onRefine(Object.entries(replies).filter(([, v]) => v.trim()).map(([q, v]) => `${q} ${v}`).join("\n"))}>{t("ask.update")}</button>
        </section>
      )}

      {a.understood.length > 0 && (
        <details className="block understood">
          <summary>{t("ask.understood")}</summary>
          <ul>{a.understood.map((x, i) => <li key={i}>{x}</li>)}</ul>
          {a.findings.length > 0 && (
            <div className="table-wrap"><table className="findings"><tbody>
              {a.findings.map((f, i) => <tr key={i}><td>{f.test_name}</td><td className="num">{f.value} {f.unit}</td><td className="num muted">{f.reference_range}</td><td><span className={`chip ${f.flag}`}>{t(`flag.${f.flag}` as Key)}</span></td></tr>)}
            </tbody></table></div>
          )}
        </details>
      )}

      <div className="tools no-print">
        <button className="go ghost" onClick={copySummary}>{t("copy.doctor")}</button>
        {saved && <span className="saved">✓ {t("saved.note")}</span>}
      </div>
      {copied === "done" && <p className="saved">{t("copy.done")}</p>}
      {copied === "manual" && <><p className="small">{t("copy.manual")}</p><textarea className="copybox" readOnly value={summaryText()} onFocus={(e) => e.currentTarget.select()} /></>}

      <FollowUp answer={shown} saved={saved} turns={turns} setTurns={setTurns} />

      <p className="muted small disclaimer">{t("ask.disclaimer")}</p>
      {deep && <DeepSheet target={deep} onClose={() => setDeep(null)} />}
    </article>
  );
}

function LikelyRow({ p, top, onOpen }: { p: Possibility; top: boolean; onOpen: () => void }) {
  const { t } = useI18n();
  return (
    <button className={`lk-row${top ? " top" : ""}`} role="listitem" onClick={onOpen} aria-label={t("ask.lk_aria", { name: p.name, mid: p.mid, low: p.low, high: p.high })}>
      <span className="lk-name">{p.name}</span>
      <span className="lk-track" aria-hidden>
        <span className="lk-range" style={{ left: `${p.low}%`, width: `${Math.max(1, p.high - p.low)}%` }} />
        <span className="lk-mid" style={{ width: `${p.mid}%` }} />
      </span>
      <span className="lk-val">~{p.mid}%<small>{p.low}–{p.high}</small></span>
    </button>
  );
}

function HelperRow({ h, cites, onOpen }: { h: Helper; cites: { id: string; url: string; title: string }[]; onOpen: () => void }) {
  const { t } = useI18n();
  const dots = { strong: 3, moderate: 2, limited: 1 }[h.strength];
  return (
    <li className={`helper v-${h.verdict}`}>
      <button className="helper-main" onClick={onOpen}>
        <span className="helper-top">
          <span className="helper-name">{h.name}</span>
          <span className={`verdict v-${h.verdict}`}>{t(`ask.v.${h.verdict}` as Key)}</span>
        </span>
        <span className="helper-sum">{h.summary}</span>
        <span className="helper-meta">
          <span className="dots" aria-label={t(`res.strength.${h.strength}` as Key)}>{[1, 2, 3].map((d) => <i key={d} className={d <= dots ? "on" : ""} />)}</span>
          <span>{t(`res.strength.${h.strength}` as Key)}</span>
          {(h.reviews > 0 || h.trials > 0) && <span className="muted">· {t("ask.counts", { r: h.reviews, t: h.trials })}</span>}
          <span className="muted">· {t(`ask.kind.${h.kind}` as Key)}</span>
        </span>
        {h.caution && <span className="helper-caution">{h.caution}</span>}
        <span className="deeper">{t("ask.go_deeper")} →</span>
      </button>
      {cites.length > 0 && (
        <span className="cites">{cites.map((c) => <a key={c.id} href={c.url} target="_blank" rel="noopener noreferrer" title={c.title}>{c.id}</a>)}</span>
      )}
    </li>
  );
}
