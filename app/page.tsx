"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Answer } from "@/lib/agents/ask-types";
import { ageOf, db, uid, useActiveProfile, useStore, type SavedAnswer } from "@/lib/client/db";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";
import AnswerView from "@/components/AnswerView";

const STAGES = ["read", "think", "research", "write"] as const;
const EXAMPLES: Key[] = ["ask.ex1", "ask.ex4", "ask.ex3", "ask.ex2"];
const BASIC_KEY = "lablens_basic";

type Phase = { kind: "idle" } | { kind: "running"; stage: string } | { kind: "done"; answer: Answer; saved: SavedAnswer | null } | { kind: "error"; code: string };

export default function Ask() {
  const { t, lang } = useI18n();
  const { profile } = useActiveProfile();
  const saved = [...useStore("answers").items].sort((a, b) => b.savedAt.localeCompare(a.savedAt)).slice(0, 3);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [age, setAge] = useState("");
  const [sex, setSex] = useState("");
  const [pregnant, setPregnant] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [missing, setMissing] = useState(false);
  const ageRef = useRef<HTMLInputElement>(null);
  const sexRef = useRef<HTMLSelectElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  // Prefill age / sex from the family profile, or from what was typed last time.
  useEffect(() => {
    if (profile) {
      const a = ageOf(profile);
      if (a !== null) setAge(String(a));
      if (profile.sex) setSex(profile.sex);
      setPregnant(profile.pregnant);
      return;
    }
    try {
      const b = JSON.parse(localStorage.getItem(BASIC_KEY) ?? "{}");
      if (b.age) setAge(String(b.age));
      if (b.sex) setSex(b.sex);
    } catch { /* ignore */ }
  }, [profile]);

  const addFiles = useCallback((list: FileList | null) => {
    if (!list) return;
    const picked = Array.from(list);
    setFiles((prev) => {
      const seen = new Set(prev.map((f) => f.name + f.size));
      return [...prev, ...picked.filter((f) => !seen.has(f.name + f.size))].slice(0, 10);
    });
  }, []);

  async function run(question: string) {
    setPhase({ kind: "running", stage: files.length ? "read" : "think" });
    window.scrollTo({ top: 0, behavior: "smooth" });
    try { localStorage.setItem(BASIC_KEY, JSON.stringify({ age, sex })); } catch { /* ignore */ }
    const body = new FormData();
    files.forEach((f) => body.append("files", f, f.name));
    body.append("question", question);
    body.append("lang", lang);
    body.append("age", age);
    body.append("sex", sex);
    if (pregnant) body.append("pregnant", "yes");
    if (profile) {
      body.append("conditions", profile.conditions.join(","));
      const meds = (await db.all("meds")).filter((m) => m.profileId === profile.id && m.active).map((m) => m.name);
      body.append("medications", meds.join(","));
    }
    try {
      const res = await fetch("/api/ask", { method: "POST", body });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? "generic");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.type === "progress") setPhase({ kind: "running", stage: ev.stage });
          if (ev.type === "error") throw new Error(ev.message);
          if (ev.type === "result") {
            const answer = ev.data as Answer;
            const rec: SavedAnswer = { id: uid(), profileId: profile?.id ?? "", savedAt: new Date().toISOString(), answer, question, age, sex, pregnant, turns: [] };
            const ok = await db.put("answers", rec).then(() => true).catch(() => false);
            setPhase({ kind: "done", answer, saved: ok ? rec : null });
            return;
          }
        }
      }
      throw new Error("generic");
    } catch (err) {
      setPhase({ kind: "error", code: (err as Error).message });
    }
  }

  if (phase.kind === "done") {
    return (
      <AnswerView
        answer={phase.answer}
        saved={phase.saved}
        onNew={() => { setPhase({ kind: "idle" }); setText(""); setFiles([]); }}
        onRefine={(extra) => { const q = `${text}\n\n${extra}`.trim(); setText(q); run(q); }}
      />
    );
  }

  if (phase.kind === "running") {
    const order = files.length ? STAGES : STAGES.slice(1);
    const cur = order.indexOf(phase.stage as (typeof STAGES)[number]);
    return (
      <section className="ask-wait" aria-live="polite">
        <div className="pulse" aria-hidden><span /><span /><span /></div>
        <h1 className="ask-title">{t(`ask.stage.${phase.stage}` as Key)}</h1>
        <ol className="wait-steps">
          {order.map((s, i) => <li key={s} className={i < cur ? "done" : i === cur ? "now" : ""}>{t(`ask.stage.${s}` as Key)}</li>)}
        </ol>
        <p className="muted small">{t("ask.wait_note")}</p>
      </section>
    );
  }

  const canAsk = text.trim().length >= 3 || files.length > 0;

  return (
    <section className="ask">
      <h1 className="ask-title">{t("ask.title")}</h1>
      <p className="ask-sub">{t("ask.sub")}</p>
      <p className="trust">{t("ask.sources")}</p>

      {phase.kind === "error" && <div className="alert urgent" role="alert">{t(`err.${phase.code}` as Key)}</div>}

      <form
        className={`ask-box${files.length ? " has-files" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!canAsk) return;
          const a = parseInt(age, 10);
          if (age === "" || !(a >= 0 && a < 120) || !sex) {
            setMissing(true);
            setPhase({ kind: "error", code: "need_basics" });
            (age === "" ? ageRef.current : sexRef.current)?.focus();
            return;
          }
          setMissing(false);
          run(text);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
      >
        <label htmlFor="q" className="sr">{t("ask.title")}</label>
        <textarea id="q" ref={box} rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("ask.placeholder")} />
        {files.length > 0 && (
          <ul className="chips">
            {files.map((f) => (
              <li key={f.name + f.size}>{f.name}<button type="button" aria-label={t("common.remove")} onClick={() => setFiles(files.filter((x) => x !== f))}>×</button></li>
            ))}
          </ul>
        )}
        <div className="ask-bar">
          <button type="button" className="attach" onClick={() => fileInput.current?.click()}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M20 11.5 12.4 19a5 5 0 0 1-7.1-7.1l8-8a3.3 3.3 0 0 1 4.7 4.7l-8 8a1.7 1.7 0 0 1-2.4-2.4l7.3-7.3" /></svg>
            {t("ask.attach")}
          </button>
          <input ref={fileInput} type="file" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          <span className={`ask-who${missing ? " need" : ""}`}>
            <input ref={ageRef} aria-required="true" aria-label={t("ask.age")} inputMode="numeric" placeholder={t("ask.age")} value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, "").slice(0, 3))} />
            <select ref={sexRef} aria-required="true" aria-label={t("profile.sex")} value={sex} onChange={(e) => setSex(e.target.value)}>
              <option value="">{t("profile.sex")}</option>
              <option value="female">{t("sex.female")}</option>
              <option value="male">{t("sex.male")}</option>
              <option value="other">{t("sex.other")}</option>
            </select>
          </span>
          <button className="go" type="submit" disabled={!canAsk}>{t("ask.go")}</button>
        </div>
        {sex === "female" && (
          <label className="preg"><input type="checkbox" checked={pregnant} onChange={(e) => setPregnant(e.target.checked)} /> {t("profile.pregnant")}</label>
        )}
      </form>

      <div className="examples">
        {EXAMPLES.map((k) => (
          <button key={k} type="button" onClick={() => { setText(t(k)); box.current?.focus(); }}>{t(k)}</button>
        ))}
      </div>

      {saved.length > 0 && (
        <div className="recent">
          <span className="muted small">{t("ask.recent")}</span>
          {saved.map((s) => <Link key={s.id} href={`/answer?id=${s.id}`}>{s.answer.headline}</Link>)}
        </div>
      )}

      <p className="ask-foot muted small">{t("ask.foot")}</p>
    </section>
  );
}
