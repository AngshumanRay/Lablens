"use client";

import { useState } from "react";
import type { TriageResult } from "@/lib/agents/triage";
import { ageOf, db, uid, useActiveProfile } from "@/lib/client/db";
import { EMERGENCY_NUMBERS, EMERGENCY_SIGNS, type EmergencySign } from "@/lib/health/emergency";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";
import Icon from "@/components/Icon";

const DURATIONS = ["hours", "1_3_days", "4_7_days", "1_4_weeks", "months"] as const;

export default function Symptoms() {
  const { t, lang } = useI18n();
  const { profile } = useActiveProfile();
  const [signs, setSigns] = useState<Set<EmergencySign>>(new Set());
  const [cleared, setCleared] = useState(false);
  const [symptoms, setSymptoms] = useState("");
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]>("1_3_days");
  const [severity, setSeverity] = useState(5);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<TriageResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const toggle = (s: EmergencySign) => { const n = new Set(signs); if (n.has(s)) n.delete(s); else n.add(s); setSigns(n); };

  async function ask() {
    setBusy(true); setError("");
    const meds = (await db.all("meds")).filter((m) => m.profileId === profile?.id && m.active).map((m) => m.name);
    const res = await fetch("/api/triage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lang, symptoms, severity, duration: t(`sym.dur.${duration}` as Key),
        age: ageOf(profile), sex: profile?.sex, pregnant: profile?.pregnant ?? false,
        conditions: profile?.conditions ?? [], allergies: profile?.allergies ?? [], medications: meds,
        answers: Object.entries(answers).filter(([, a]) => a.trim()).map(([question, answer]) => ({ question, answer })),
      }),
    });
    setBusy(false);
    if (!res.ok) { setError(t(`err.${(await res.json().catch(() => ({}))).error ?? "generic"}` as Key)); return; }
    setResult(await res.json());
    setSaved(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveQuestions() {
    if (!profile || !result) return;
    for (const q of result.questions_for_doctor) await db.put("questions", { id: uid(), profileId: profile.id, text: q, createdAt: new Date().toISOString(), done: false });
    setSaved(true);
  }

  if (signs.size > 0) return <EmergencyNow onBack={() => setSigns(new Set())} />;

  if (result) {
    return (
      <section>
        <div className={`urgency u-${result.urgency}`} role={result.urgency === "emergency" ? "alert" : undefined}>
          <span className="small">{t("sym.result_level")}</span>
          <strong>{t(`sym.u.${result.urgency}` as Key)}</strong>
          <span>{t(`sym.u.${result.urgency}_t` as Key)}</span>
        </div>
        {result.urgency === "emergency" && <CallButtons />}
        <div className="card">
          <p style={{ marginTop: 0 }}>{result.summary}</p>
          {result.reasons.length > 0 && <><strong>{t("sym.why")}</strong><ul>{result.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul></>}
          <p><strong>{t("sym.who_to_see")}</strong> {result.doctor_type}</p>
        </div>
        {result.warning_signs.length > 0 && (
          <div className="alert urgent"><h3>{t("sym.go_now_if")}</h3><ul>{result.warning_signs.map((w, i) => <li key={i}>{w}</li>)}</ul></div>
        )}
        {result.self_care.length > 0 && <div className="card"><h3>{t("sym.self_care")}</h3><ul>{result.self_care.map((s, i) => <li key={i}>{s}</li>)}</ul></div>}
        {result.possible_causes.length > 0 && (
          <div className="card">
            <h3>{t("sym.causes")}</h3>
            <p className="muted small">{t("sym.causes_note")}</p>
            <ul>{result.possible_causes.map((c, i) => <li key={i}><strong>{c.name}</strong> <span className={`chip ${c.kind === "serious_to_rule_out" ? "act" : c.kind === "common" ? "normal" : "limited"}`}>{t(`sym.kind.${c.kind}` as Key)}</span><br /><span className="small">{c.note}</span></li>)}</ul>
          </div>
        )}
        {result.follow_up_questions.length > 0 && (
          <div className="card">
            <h3>{t("sym.more_q")}</h3>
            {result.follow_up_questions.map((q) => (
              <label key={q} className="field" style={{ marginBottom: 10 }}>{q}<input value={answers[q] ?? ""} onChange={(e) => setAnswers({ ...answers, [q]: e.target.value })} /></label>
            ))}
            <button className="btn" disabled={busy} onClick={ask}>{busy ? t("common.thinking") : t("sym.update")}</button>
          </div>
        )}
        {result.questions_for_doctor.length > 0 && (
          <div className="card">
            <h3>{t("res.questions")}</h3>
            <ol>{result.questions_for_doctor.map((q, i) => <li key={i}>{q}</li>)}</ol>
            <button className="btn ghost" disabled={saved || !profile} onClick={saveQuestions}>{saved ? t("res.questions_saved") : t("res.save_questions")}</button>
          </div>
        )}
        <div className="row"><button className="btn ghost" onClick={() => { setResult(null); setAnswers({}); }}>← {t("sym.start_over")}</button></div>
        <p className="muted small">{t("sym.disclaimer")}</p>
      </section>
    );
  }

  return (
    <section>
      <h1>{t("sym.title")}</h1>
      <p className="lede">{t("sym.lede")}</p>

      <div className="card red-card">
        <h3>{t("sym.red_q")}</h3>
        <div className="checks">
          {EMERGENCY_SIGNS.map((s) => (
            <label key={s} className="check"><input type="checkbox" checked={signs.has(s)} onChange={() => toggle(s)} /> {t(`sym.red.${s}` as Key)}</label>
          ))}
        </div>
        {!cleared && <button className="btn ghost" onClick={() => setCleared(true)}>{t("sym.none_of_these")}</button>}
      </div>

      {cleared && (
        <div className="card">
          {profile && <p className="small muted" style={{ marginTop: 0 }}>{t("sym.for_profile", { name: profile.name })}</p>}
          <label className="field">{t("sym.describe")}
            <textarea rows={4} value={symptoms} onChange={(e) => setSymptoms(e.target.value)} placeholder={t("sym.describe_ph")} />
          </label>
          <div className="grid2" style={{ marginTop: 12 }}>
            <label className="field">{t("sym.duration")}
              <select value={duration} onChange={(e) => setDuration(e.target.value as typeof duration)}>
                {DURATIONS.map((d) => <option key={d} value={d}>{t(`sym.dur.${d}` as Key)}</option>)}
              </select>
            </label>
            <label className="field">{t("sym.severity", { n: severity })}
              <input type="range" min={1} max={10} value={severity} onChange={(e) => setSeverity(Number(e.target.value))} />
              <span className="row small muted" style={{ justifyContent: "space-between" }}><span>{t("sym.mild")}</span><span>{t("sym.worst")}</span></span>
            </label>
          </div>
          {error && <p className="err">{error}</p>}
          <button className="btn" disabled={busy || symptoms.trim().length < 3} onClick={ask}>{busy ? t("common.thinking") : t("sym.get_guidance")}</button>
        </div>
      )}
    </section>
  );
}

function CallButtons() {
  const { t } = useI18n();
  const country = typeof window !== "undefined" && (() => { try { return localStorage.getItem("lablens_country"); } catch { return null; } })() === "BD" ? "BD" : "IN";
  const [main, amb] = EMERGENCY_NUMBERS[country];
  return (
    <div className="call-row">
      <a className="btn call" href={`tel:${main.number}`}><Icon name="phone" size={20} /> {t(`em.num.${main.key}` as Key)} · {main.number}</a>
      {amb && <a className="btn call alt" href={`tel:${amb.number}`}><Icon name="phone" size={20} /> {t(`em.num.${amb.key}` as Key)} · {amb.number}</a>}
    </div>
  );
}

function EmergencyNow({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  return (
    <section>
      <div className="urgency u-emergency" role="alert">
        <strong>{t("sym.emergency_now")}</strong>
        <span>{t("sym.emergency_now_t")}</span>
      </div>
      <CallButtons />
      <div className="card">
        <h3>{t("sym.while_waiting")}</h3>
        <ul>{(["sym.wait1", "sym.wait2", "sym.wait3", "sym.wait4"] as Key[]).map((k) => <li key={k}>{t(k)}</li>)}</ul>
      </div>
      <button className="btn ghost" onClick={onBack}>← {t("sym.mistake")}</button>
    </section>
  );
}
