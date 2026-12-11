"use client";

import { useEffect, useRef, useState } from "react";
import type { DeepDive } from "@/lib/agents/ask-types";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";
import ExperienceForm from "./ExperienceForm";

export interface DeepTarget { topic: string; label: string; kind: "condition" | "helper" | "drug"; context: string }

/** Full-screen sheet with everything known about one condition or one helper. */
export default function DeepSheet({ target, onClose }: { target: DeepTarget; onClose: () => void }) {
  const { t, lang } = useI18n();
  const [data, setData] = useState<DeepDive | null>(null);
  const [error, setError] = useState("");
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    setData(null); setError("");
    fetch("/api/deep", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...target, lang }) })
      .then(async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "generic"); return r.json(); })
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError((e as Error).message));
    return () => { alive = false; };
  }, [target, lang]);

  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);

  const src = new Map((data?.sources ?? []).map((s) => [s.id, s]));

  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={target.label} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div>
            <span className="muted small">{t(target.kind === "condition" ? "deep.kind_condition" : target.kind === "drug" ? "deep.kind_drug" : "deep.kind_helper")}</span>
            <h2>{target.label}</h2>
          </div>
          <button ref={closeBtn} className="x" onClick={onClose} aria-label={t("deep.close")}>×</button>
        </div>

        {!data && !error && (
          <div className="sheet-load" aria-live="polite">
            <div className="pulse" aria-hidden><span /><span /><span /></div>
            <p>{t("deep.loading")}</p>
          </div>
        )}
        {error && <div className="alert urgent">{t(`err.${error}` as Key)}</div>}

        {data && (
          <div className="sheet-body">
            <div className={`bottom conf-${data.confidence}`}>
              <span className="small">{t("deep.bottom")} · {t(`deep.conf.${data.confidence}` as Key)}</span>
              <p>{data.bottom_line}</p>
            </div>
            <p>{data.overview}</p>
            {data.key_points.length > 0 && <ul className="plain-list">{data.key_points.map((k, i) => <li key={i}>{k}</li>)}</ul>}

            {data.studies.length > 0 && (
              <section>
                <h3>{t("deep.studies")}</h3>
                <ResultBar studies={data.studies} />
                <ul className="studies">
                  {data.studies.map((s) => {
                    const ref = src.get(s.source_id);
                    return (
                      <li key={s.source_id} className={`r-${s.result}`}>
                        <span className="dot" aria-hidden />
                        <div>
                          <p>{s.finding}</p>
                          <span className="small muted">{s.design}{s.participants ? ` · ${t("deep.people", { n: s.participants })}` : ""}{ref ? ` · ${ref.journal} ${ref.year}` : ""}</span>
                          {ref && <a className="small" href={ref.url} target="_blank" rel="noopener noreferrer" lang="en">{ref.title}</a>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {data.official_plain && (
              <section>
                <h3>{t("deep.official")}</h3>
                <p>{data.official_plain}</p>
                <p className="small">{data.official.map((o) => <a key={o.url} href={o.url} target="_blank" rel="noopener noreferrer">{o.source}: {o.title}</a>).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, " · ", el] : [el]), [])}</p>
              </section>
            )}

            {data.label && data.label.sections.length > 0 && (
              <section className="fda">
                <h3>{t("deep.fda")}</h3>
                <p className="small muted" lang="en">{[data.label.brand, data.label.generic].filter(Boolean).join(" · ")}</p>
                {data.label.sections.map((sec) => (
                  <details key={sec.key} open={sec.key === "boxed_warning"} className={sec.key === "boxed_warning" ? "boxed" : ""}>
                    <summary>{t(`deep.fda.${sec.key}` as Key)}</summary>
                    <p className="small" lang="en">{sec.text}</p>
                  </details>
                ))}
                <p className="small"><a href={data.label.url} target="_blank" rel="noopener noreferrer">{t("deep.fda_full")} ↗</a> · <span className="muted">{t("deep.fda_note")}</span></p>
              </section>
            )}

            {data.amounts_in_studies && (
              <section><h3>{t("deep.amounts")}</h3><p>{data.amounts_in_studies}</p><p className="small muted">{t("deep.amounts_note")}</p></section>
            )}

            {(data.safety.length > 0 || data.avoid_if.length > 0 || data.interactions.length > 0) && (
              <section className="safety">
                <h3>{t("deep.safety")}</h3>
                {data.safety.length > 0 && <ul>{data.safety.map((x, i) => <li key={i}>{x}</li>)}</ul>}
                {data.avoid_if.length > 0 && <><b>{t("deep.avoid_if")}</b><ul>{data.avoid_if.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
                {data.interactions.length > 0 && <><b>{t("deep.interactions")}</b><ul>{data.interactions.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
              </section>
            )}

            <section>
              <h3>{t("deep.experiences")}</h3>
              {data.people_say ? (
                <>
                  <p>{data.people_say}</p>
                  {data.experiences.slice(0, 3).map((x) => <blockquote key={x.id} className="quote small">“{x.story}” <span className="muted">— {x.age_band}; {x.what_tried}; {t(`exp.outcome.${x.outcome}` as Key)}</span></blockquote>)}
                  <p className="small muted">{t("deep.exp_note")}</p>
                </>
              ) : <p className="muted">{t("deep.no_experiences")}</p>}
              <ExperienceForm topics={[data.topic]} />
            </section>

            {data.trials.length > 0 && (
              <section>
                <h3>{t("deep.trials")}</h3>
                <ul className="trials">
                  {data.trials.map((tr) => (
                    <li key={tr.nct}>
                      <a href={tr.url} target="_blank" rel="noopener noreferrer" lang="en">{tr.title}</a>
                      <span className="small muted">{tr.nct} · {t(`deep.status.${statusKey(tr.status)}` as Key)}{tr.phase ? ` · ${tr.phase}` : ""}{tr.enrollment ? ` · ${t("deep.people", { n: tr.enrollment })}` : ""}{tr.hasResults ? ` · ${t("deep.has_results")}` : ""}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {data.open_questions.length > 0 && <section><h3>{t("deep.open")}</h3><ul>{data.open_questions.map((x, i) => <li key={i}>{x}</li>)}</ul></section>}

            <section>
              <h3>{t("deep.read_more")}</h3>
              <div className="links">{data.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">{l.label} ↗</a>)}</div>
            </section>
            <p className="small muted">{t("deep.note")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

const statusKey = (s: string) => (["RECRUITING", "COMPLETED", "ACTIVE_NOT_RECRUITING", "NOT_YET_RECRUITING"].includes(s) ? s.toLowerCase() : "other");

function ResultBar({ studies }: { studies: DeepDive["studies"] }) {
  const { t } = useI18n();
  const n = studies.length;
  const c = { positive: 0, mixed: 0, neutral: 0, negative: 0 };
  studies.forEach((s) => { c[s.result]++; });
  return (
    <div className="resbar-wrap">
      <div className="resbar" aria-hidden>
        {(["positive", "mixed", "neutral", "negative"] as const).map((k) => c[k] ? <span key={k} className={`r-${k}`} style={{ width: `${(c[k] / n) * 100}%` }} /> : null)}
      </div>
      <div className="resbar-legend small">
        {(["positive", "mixed", "neutral", "negative"] as const).filter((k) => c[k]).map((k) => <span key={k} className={`r-${k}`}><i />{t(`deep.r.${k}` as Key)} {c[k]}</span>)}
      </div>
    </div>
  );
}
