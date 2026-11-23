"use client";

import { useMemo, useState } from "react";
import { ageOf, db, uid, useActiveProfile, useStore } from "@/lib/client/db";
import { adherence } from "@/lib/client/meds";
import { fmtVital, latestByKind } from "@/lib/client/format";
import { classify } from "@/lib/health/vitals";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";
import Icon from "@/components/Icon";

/** One printable page for the doctor: who, conditions, medicines, recent vitals, abnormal results, questions. */
export default function Visit() {
  const { t, fmtDate } = useI18n();
  const { profile } = useActiveProfile();
  const pid = profile?.id;
  const meds = useStore("meds").items.filter((m) => m.profileId === pid && m.active);
  const allMeds = useStore("meds").items.filter((m) => m.profileId === pid);
  const doses = useStore("doses").items.filter((d) => d.profileId === pid);
  const vitals = useStore("vitals").items.filter((v) => v.profileId === pid);
  const reports = useStore("reports").items.filter((r) => r.profileId === pid).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  const questions = useStore("questions").items.filter((q) => q.profileId === pid && !q.done).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const [newQ, setNewQ] = useState("");

  const latest = latestByKind(vitals);
  const abnormal = useMemo(() => {
    const seen = new Set<string>();
    return reports.flatMap((r) => r.result.extraction.findings.filter((f) => f.flag !== "normal" && f.flag !== "unknown"))
      .filter((f) => { const k = f.standard_name; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 20);
  }, [reports]);
  const adh = adherence(allMeds, doses, 14);

  if (!profile) return <div className="card">{t("common.need_profile")}</div>;
  const age = ageOf(profile);

  return (
    <article className="visit">
      <div className="toolbar no-print">
        <button className="btn" onClick={() => window.print()}><Icon name="print" size={18} /> {t("common.print")}</button>
      </div>
      <h1>{t("visit.title")}</h1>
      <p className="muted">{fmtDate(new Date().toISOString())}</p>

      <div className="card">
        <h3>{profile.name}</h3>
        <p style={{ margin: 0 }}>
          {[age !== null && t("visit.age", { n: age }), profile.sex && t(`sex.${profile.sex}` as Key), profile.pregnant && t("profile.pregnant"), profile.bloodGroup && `${t("profile.blood_group")}: ${profile.bloodGroup}`].filter(Boolean).join(" · ")}
        </p>
        <p><strong>{t("profile.conditions")}:</strong> {profile.conditions.join(", ") || "—"}</p>
        <p style={{ marginBottom: 0 }}><strong>{t("profile.allergies")}:</strong> {profile.allergies.join(", ") || "—"}</p>
      </div>

      <div className="card">
        <h3>{t("visit.meds")}</h3>
        {meds.length ? (
          <div className="table-wrap"><table className="findings"><tbody>
            {meds.map((m) => <tr key={m.id}><td lang="en"><strong>{m.name}</strong></td><td>{m.dose}</td><td className="num">{m.times.join(", ")}</td><td className="small">{t(`food.${m.food}` as Key)}</td></tr>)}
          </tbody></table></div>
        ) : <p className="muted">—</p>}
        {adh.due > 0 && <p className="small muted">{t("visit.adherence", { taken: adh.taken, due: adh.due })}</p>}
      </div>

      {Object.keys(latest).length > 0 && (
        <div className="card">
          <h3>{t("home.latest_vitals")}</h3>
          <div className="table-wrap"><table className="findings"><tbody>
            {Object.values(latest).map((v) => <tr key={v.kind}><td>{t(`vital.kind.${v.kind}` as Key)}</td><td className="num">{fmtVital(v)}</td><td>{t(`vital.cls.${classify(v).key}` as Key)}</td><td className="small muted">{fmtDate(v.at, true)}</td></tr>)}
          </tbody></table></div>
        </div>
      )}

      {abnormal.length > 0 && (
        <div className="card">
          <h3>{t("visit.abnormal")}</h3>
          <div className="table-wrap"><table className="findings"><tbody>
            {abnormal.map((f, i) => <tr key={i}><td>{f.test_name}</td><td className="num">{f.value} {f.unit}</td><td className="num muted">{f.reference_range}</td><td><span className={`chip ${f.flag}`}>{t(`flag.${f.flag}` as Key)}</span></td><td className="small muted">{f.date}</td></tr>)}
          </tbody></table></div>
        </div>
      )}

      <div className="card">
        <h3>{t("visit.questions")}</h3>
        {questions.length ? (
          <ol>{questions.map((q) => (
            <li key={q.id}>{q.text} <button className="link no-print" aria-label={t("common.remove")} onClick={() => db.put("questions", { ...q, done: true })}>✓</button></li>
          ))}</ol>
        ) : <p className="muted">{t("visit.no_questions")}</p>}
        <form className="row no-print" onSubmit={async (e) => { e.preventDefault(); if (!newQ.trim()) return; await db.put("questions", { id: uid(), profileId: profile.id, text: newQ.trim(), createdAt: new Date().toISOString(), done: false }); setNewQ(""); }}>
          <input className="grow input" value={newQ} onChange={(e) => setNewQ(e.target.value)} placeholder={t("visit.add_q")} />
          <button className="btn sm" type="submit">{t("common.add")}</button>
        </form>
      </div>
      <div className="card print-only"><h3>{t("visit.notes")}</h3><div className="notes-lines" /></div>
    </article>
  );
}
