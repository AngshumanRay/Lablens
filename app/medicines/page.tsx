"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { MedicineInfo, MedicineReport } from "@/lib/agents/medicines";
import { ageOf, db, today, uid, useActiveProfile, useStore, type Medicine } from "@/lib/client/db";
import { adherence, dosesForDay } from "@/lib/client/meds";
import { medicinesToIcs } from "@/lib/health/ics";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";
import Icon from "@/components/Icon";

const PRESETS: { key: Key; time: string }[] = [
  { key: "meds.morning", time: "08:00" }, { key: "meds.afternoon", time: "14:00" },
  { key: "meds.evening", time: "18:00" }, { key: "meds.night", time: "21:00" },
];
const FOODS: Medicine["food"][] = ["after_food", "before_food", "with_food", "any"];

export default function Medicines() {
  const { t, lang } = useI18n();
  const { profile } = useActiveProfile();
  const allMeds = useStore("meds").items;
  const allDoses = useStore("doses").items;
  const meds = useMemo(() => allMeds.filter((m) => m.profileId === profile?.id), [allMeds, profile?.id]);
  const doses = useMemo(() => allDoses.filter((d) => d.profileId === profile?.id), [allDoses, profile?.id]);
  const due = dosesForDay(meds, doses, today());
  const adh = adherence(meds, doses, 7);
  const [editing, setEditing] = useState<Medicine | null>(null);
  const [notif, setNotif] = useState<NotificationPermission>("denied");
  useEffect(() => { if (typeof Notification !== "undefined") setNotif(Notification.permission); }, []);

  const newMed = (p: Partial<Medicine> = {}): Medicine => ({
    id: uid(), profileId: profile?.id ?? "", name: "", dose: "", times: ["08:00"], food: "after_food",
    startDate: today(), endDate: "", notes: "", active: true, ...p,
  });

  async function take(medId: string, time: string) {
    if (!profile) return;
    await db.put("doses", { id: uid(), medId, profileId: profile.id, date: today(), time, takenAt: new Date().toISOString() });
  }

  function exportIcs() {
    const active = meds.filter((m) => m.active);
    const ics = medicinesToIcs(
      active.map((m) => ({ name: m.name, dose: m.dose, times: m.times, startDate: m.startDate, endDate: m.endDate || undefined, withFood: m.food === "any" || m.food === "unknown" ? "" : t(`food.${m.food}` as Key) })),
      t("meds.cal_name", { name: profile?.name ?? "" }),
      t("meds.cal_text"),
    );
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" })), download: "lablens-medicines.ics" });
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function enableNotifications() {
    if (typeof Notification === "undefined") return;
    setNotif(await Notification.requestPermission());
  }

  return (
    <section>
      <h1>{t("meds.title")}</h1>
      <p className="lede">{t("meds.lede")}</p>

      <div className="card">
        <div className="section-head">
          <h3>{t("home.today_meds")}</h3>
          {adh.due > 0 && <span className={`chip ${adh.taken / adh.due >= 0.8 ? "normal" : "watch"}`}>{t("meds.adherence", { pct: Math.round((adh.taken / adh.due) * 100) })}</span>}
        </div>
        {due.length === 0 ? <p className="muted">{meds.length ? t("home.no_doses_today") : t("home.no_meds")}</p> : (
          <ul className="doses">
            {due.map((d) => (
              <li key={d.med.id + d.time} className={d.taken ? "taken" : d.overdue ? "overdue" : ""}>
                <span className="time">{d.time}</span>
                <span className="grow"><strong>{d.med.name}</strong> {d.med.dose && <span className="muted">· {d.med.dose}</span>}</span>
                {d.taken ? <span className="chip normal">{t("meds.taken")}</span> : <button className="btn sm" onClick={() => take(d.med.id, d.time)}>{t("meds.take")}</button>}
              </li>
            ))}
          </ul>
        )}
        {meds.some((m) => m.active) && (
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn ghost" onClick={exportIcs}><Icon name="calendar" size={18} /> {t("meds.add_calendar")}</button>
            {notif !== "granted" && notif !== "denied" && <button className="btn ghost" onClick={enableNotifications}>{t("meds.enable_notif")}</button>}
          </div>
        )}
        {meds.some((m) => m.active) && <p className="small muted">{t("meds.calendar_note")}</p>}
      </div>

      {editing ? (
        <MedForm med={editing} onDone={() => setEditing(null)} />
      ) : (
        <div className="row"><button className="btn" disabled={!profile} onClick={() => setEditing(newMed())}><Icon name="plus" size={18} /> {t("meds.add")}</button></div>
      )}

      {meds.length > 0 && (
        <>
          <h2>{t("meds.list")}</h2>
          <div className="card">
            <ul className="plain">
              {[...meds].sort((a, b) => Number(b.active) - Number(a.active)).map((m) => (
                <li key={m.id} className={`list-row${m.active ? "" : " faded"}`}>
                  <span className="grow">
                    <strong>{m.name}</strong> {m.dose && <span className="muted">· {m.dose}</span>}
                    <br /><span className="small muted">{m.times.join(", ")} · {t(`food.${m.food}` as Key)}{m.endDate ? ` · ${t("meds.until", { date: m.endDate })}` : ""}</span>
                  </span>
                  <button className="icon-btn" aria-label={t("common.edit")} onClick={() => setEditing(m)}><Icon name="edit" size={18} /></button>
                  <button className="btn sm ghost" onClick={() => db.put("meds", { ...m, active: !m.active })}>{m.active ? t("meds.stop") : t("meds.restart")}</button>
                </li>
              ))}
            </ul>
            <p className="small muted">{t("meds.stop_note")}</p>
          </div>
        </>
      )}

      <Explainer
        lang={lang}
        profile={profile ? { age: ageOf(profile), sex: profile.sex, pregnant: profile.pregnant, conditions: profile.conditions, allergies: profile.allergies } : {}}
        currentMeds={meds.filter((m) => m.active).map((m) => m.name)}
        onAdd={(info) => setEditing(newMed({
          name: [info.name_as_written, info.strength].filter(Boolean).join(" "),
          dose: info.plain_instructions || info.instructions_as_written,
          times: info.schedule?.times.length ? info.schedule.times : ["08:00"],
          food: info.schedule && info.schedule.food !== "unknown" ? info.schedule.food : "any",
          endDate: info.schedule?.days ? addDays(today(), info.schedule.days - 1) : "",
        }))}
      />
    </section>
  );
}

const addDays = (d: string, n: number) => { const x = new Date(`${d}T00:00:00`); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

function MedForm({ med, onDone }: { med: Medicine; onDone: () => void }) {
  const { t } = useI18n();
  const [m, setM] = useState(med);
  const [custom, setCustom] = useState("");
  const set = <K extends keyof Medicine>(k: K, v: Medicine[K]) => setM({ ...m, [k]: v });
  const toggleTime = (time: string) => set("times", m.times.includes(time) ? m.times.filter((x) => x !== time) : [...m.times, time].sort());

  return (
    <form className="card stack" onSubmit={async (e) => { e.preventDefault(); if (!m.times.length) return; await db.put("meds", { ...m, name: m.name.trim() }); onDone(); }}>
      <h3>{med.name ? t("meds.edit") : t("meds.add")}</h3>
      <div className="grid2">
        <label className="field">{t("meds.name")}<input required value={m.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Metformin 500" /></label>
        <label className="field">{t("meds.dose")}<input value={m.dose} onChange={(e) => set("dose", e.target.value)} placeholder={t("meds.dose_ph")} /></label>
      </div>
      <fieldset className="fs">
        <legend>{t("meds.when")}</legend>
        <div className="row">
          {PRESETS.map((p) => (
            <button type="button" key={p.time} className={`pill${m.times.includes(p.time) ? " on" : ""}`} aria-pressed={m.times.includes(p.time)} onClick={() => toggleTime(p.time)}>{t(p.key)} · {p.time}</button>
          ))}
          {m.times.filter((x) => !PRESETS.some((p) => p.time === x)).map((x) => (
            <button type="button" key={x} className="pill on" onClick={() => toggleTime(x)}>{x} ×</button>
          ))}
          <input type="time" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label={t("meds.custom_time")} />
          <button type="button" className="btn sm ghost" disabled={!custom} onClick={() => { if (!m.times.includes(custom)) toggleTime(custom); setCustom(""); }}>{t("common.add")}</button>
        </div>
        {!m.times.length && <p className="err small">{t("meds.need_time")}</p>}
      </fieldset>
      <div className="grid2">
        <label className="field">{t("meds.food")}
          <select value={m.food} onChange={(e) => set("food", e.target.value as Medicine["food"])}>{FOODS.map((f) => <option key={f} value={f}>{t(`food.${f}` as Key)}</option>)}</select>
        </label>
        <label className="field">{t("meds.start")}<input type="date" value={m.startDate} onChange={(e) => set("startDate", e.target.value)} /></label>
        <label className="field">{t("meds.end")}<input type="date" value={m.endDate} onChange={(e) => set("endDate", e.target.value)} /></label>
      </div>
      <label className="field">{t("meds.notes")}<input value={m.notes} onChange={(e) => set("notes", e.target.value)} /></label>
      <div className="row">
        <button className="btn" type="submit">{t("common.save")}</button>
        <button className="btn ghost" type="button" onClick={onDone}>{t("common.cancel")}</button>
        {med.name && <button className="btn ghost danger" type="button" onClick={async () => { if (confirm(t("meds.delete_confirm"))) { await db.del("meds", m.id); onDone(); } }}>{t("common.delete")}</button>}
      </div>
    </form>
  );
}

function Explainer({ lang, profile, currentMeds, onAdd }: { lang: string; profile: Record<string, unknown>; currentMeds: string[]; onAdd: (m: MedicineInfo) => void }) {
  const { t } = useI18n();
  const [names, setNames] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<MedicineReport | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  async function run(includeCurrent: boolean) {
    setBusy(true); setError(""); setReport(null);
    const body = new FormData();
    files.forEach((f) => body.append("files", f, f.name));
    body.append("names", [names, includeCurrent ? currentMeds.join(",") : ""].filter(Boolean).join(","));
    body.append("lang", lang);
    body.append("profile", JSON.stringify(profile));
    const res = await fetch("/api/medicines", { method: "POST", body });
    setBusy(false);
    if (!res.ok) { setError(t(`err.${(await res.json().catch(() => ({}))).error ?? "generic"}` as Key)); return; }
    setReport(await res.json());
  }

  return (
    <>
      <h2>{t("meds.explain_title")}</h2>
      <div className="card stack">
        <p className="muted" style={{ margin: 0 }}>{t("meds.explain_lede")}</p>
        <div className="row">
          <button className="btn ghost" onClick={() => fileInput.current?.click()}><Icon name="camera" size={18} /> {t("meds.scan")}</button>
          <input ref={fileInput} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { setFiles(Array.from(e.target.files ?? []).slice(0, 5)); e.target.value = ""; }} />
          {files.map((f) => <span key={f.name} className="pill on">{f.name} <button className="link" onClick={() => setFiles(files.filter((x) => x !== f))}>×</button></span>)}
        </div>
        <label className="field">{t("meds.type_names")}<input value={names} onChange={(e) => setNames(e.target.value)} placeholder="Telma 40, Glycomet GP 1, Dolo 650" /></label>
        {error && <p className="err">{error}</p>}
        <div className="row">
          <button className="btn" disabled={busy || (!names.trim() && !files.length)} onClick={() => run(false)}>{busy ? t("common.thinking") : t("meds.explain")}</button>
          {currentMeds.length > 1 && <button className="btn ghost" disabled={busy} onClick={() => run(true)}>{t("meds.check_mine")}</button>}
        </div>
      </div>

      {report && (
        <>
          {report.interactions.length > 0 && (
            <div className={`alert ${report.interactions.some((i) => i.severity === "major") ? "urgent" : "soon"}`}>
              <h3>{t("meds.interactions")}</h3>
              <ul>{report.interactions.map((i, k) => <li key={k}><strong>{i.medicines.join(" + ")}</strong> <span className={`chip ${i.severity === "major" ? "act" : "watch"}`}>{t(`meds.sev.${i.severity}` as Key)}</span> — {i.concern}</li>)}</ul>
              <p className="small" style={{ marginBottom: 0 }}>{t("meds.interactions_note")}</p>
            </div>
          )}
          {report.unreadable.length > 0 && <div className="alert soon"><h3>{t("meds.unreadable")}</h3><ul>{report.unreadable.map((u, i) => <li key={i}>{u}</li>)}</ul></div>}
          {report.medicines.map((m, i) => (
            <div key={i} className="card">
              <div className="section-head">
                <h3 lang="en">{m.name_as_written} {m.strength && <span className="muted small">{m.strength}</span>}</h3>
                <button className="btn sm" onClick={() => onAdd(m)}><Icon name="plus" size={16} /> {t("meds.add_to_list")}</button>
              </div>
              {m.generic_name && <p className="small muted" style={{ marginTop: 0 }} lang="en">{m.generic_name}</p>}
              {m.plain_instructions && <p className="instr"><strong>{t("meds.prescribed")}</strong> {m.plain_instructions} {m.instructions_as_written && <span className="muted small" lang="en">({m.instructions_as_written})</span>}</p>}
              <p><strong>{t("meds.used_for")}</strong> {m.used_for}</p>
              <MedList title={t("meds.how_to_take")} items={m.how_to_take} />
              <MedList title={t("meds.side_effects")} items={m.common_side_effects} />
              <MedList title={t("meds.get_help")} items={m.get_help_if} danger />
              <MedList title={t("meds.cautions")} items={m.cautions} />
            </div>
          ))}
          {report.pharmacist_questions.length > 0 && <div className="card"><h3>{t("meds.ask_pharmacist")}</h3><ol>{report.pharmacist_questions.map((q, i) => <li key={i}>{q}</li>)}</ol></div>}
          <p className="small muted">{t("meds.ai_note")}</p>
        </>
      )}
    </>
  );
}

function MedList({ title, items, danger }: { title: string; items: string[]; danger?: boolean }) {
  if (!items.length) return null;
  return <><strong className={danger ? "danger-text" : ""}>{title}</strong><ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul></>;
}
