"use client";

import { useMemo, useState } from "react";
import { db, uid, useActiveProfile, useStore } from "@/lib/client/db";
import { fmtVital } from "@/lib/client/format";
import { bmiOf, classify, fToC, mmolToMg, plausible, type GlucoseContext, type VitalEntry, type VitalKind } from "@/lib/health/vitals";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";
import { Sparkline } from "@/components/Results";
import Icon from "@/components/Icon";

const KINDS: VitalKind[] = ["bp", "glucose", "weight", "spo2", "temp", "pulse"];
const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export default function Vitals() {
  const { t, fmtDate } = useI18n();
  const { profile } = useActiveProfile();
  const all = useStore("vitals").items;
  const [kind, setKind] = useState<VitalKind>("bp");
  const entries = useMemo(() => all.filter((v) => v.profileId === profile?.id && v.kind === kind).sort((a, b) => b.at.localeCompare(a.at)), [all, profile?.id, kind]);
  const lastHeight = useMemo(() => all.filter((v) => v.profileId === profile?.id && v.kind === "weight" && v.v2).sort((a, b) => b.at.localeCompare(a.at))[0]?.v2, [all, profile?.id]);

  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [at, setAt] = useState(nowLocal);
  const [ctx, setCtx] = useState<GlucoseContext>("fasting");
  const [unit, setUnit] = useState<"metric" | "alt">("metric"); // mmol/L or °F
  const [error, setError] = useState("");
  const [justSaved, setJustSaved] = useState<VitalEntry | null>(null);

  const reset = (k: VitalKind) => { setKind(k); setA(""); setB(k === "weight" && lastHeight ? String(lastHeight) : ""); setError(""); setJustSaved(null); setUnit("metric"); };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    let v1 = parseFloat(a.replace(",", "."));
    let v2: number | undefined = b ? parseFloat(b.replace(",", ".")) : undefined;
    if (kind === "glucose" && unit === "alt") v1 = mmolToMg(v1);
    if (kind === "temp" && unit === "alt") v1 = fToC(v1);
    if (!plausible(kind, v1, kind === "bp" || kind === "weight" ? v2 : undefined)) { setError(t("vit.implausible")); return; }
    const entry: VitalEntry = { id: uid(), profileId: profile.id, kind, at: new Date(at).toISOString(), v1, ...(v2 !== undefined && (kind === "bp" || kind === "weight") ? { v2 } : {}), ...(kind === "glucose" ? { context: ctx } : {}) };
    await db.put("vitals", entry);
    setJustSaved(entry);
    setA(""); if (kind !== "weight") setB(""); setError(""); setAt(nowLocal());
  }

  const series = [...entries].reverse().slice(-20);
  const c = justSaved ? classify(justSaved) : null;

  return (
    <section>
      <h1>{t("vit.title")}</h1>
      <p className="lede">{t("vit.lede")}</p>

      <div className="kind-tabs" role="tablist">
        {KINDS.map((k) => <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? "on" : ""} onClick={() => reset(k)}>{t(`vital.kind.${k}` as Key)}</button>)}
      </div>

      <form className="card stack" onSubmit={save}>
        <div className="grid2">
          {kind === "bp" ? (
            <>
              <label className="field">{t("vit.systolic")}<input inputMode="numeric" required value={a} onChange={(e) => setA(e.target.value)} placeholder="120" /></label>
              <label className="field">{t("vit.diastolic")}<input inputMode="numeric" required value={b} onChange={(e) => setB(e.target.value)} placeholder="80" /></label>
            </>
          ) : kind === "weight" ? (
            <>
              <label className="field">{t("vit.weight_kg")}<input inputMode="decimal" required value={a} onChange={(e) => setA(e.target.value)} placeholder="65" /></label>
              <label className="field">{t("vit.height_cm")}<input inputMode="decimal" value={b} onChange={(e) => setB(e.target.value)} placeholder="165" /></label>
            </>
          ) : (
            <label className="field">{t(`vit.input.${kind}` as Key)}
              <span className="row nowrap">
                <input inputMode="decimal" required value={a} onChange={(e) => setA(e.target.value)} style={{ flex: 1 }} />
                {kind === "glucose" && <select value={unit} onChange={(e) => setUnit(e.target.value as "metric")} aria-label={t("vit.unit")}><option value="metric">mg/dL</option><option value="alt">mmol/L</option></select>}
                {kind === "temp" && <select value={unit} onChange={(e) => setUnit(e.target.value as "metric")} aria-label={t("vit.unit")}><option value="metric">°C</option><option value="alt">°F</option></select>}
              </span>
            </label>
          )}
          {kind === "glucose" && (
            <label className="field">{t("vit.when_measured")}
              <select value={ctx} onChange={(e) => setCtx(e.target.value as GlucoseContext)}>
                <option value="fasting">{t("vit.ctx.fasting")}</option><option value="after_meal">{t("vit.ctx.after_meal")}</option><option value="random">{t("vit.ctx.random")}</option>
              </select>
            </label>
          )}
          <label className="field">{t("vit.time")}<input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></label>
        </div>
        {kind === "weight" && a && b && !Number.isNaN(parseFloat(a)) && !Number.isNaN(parseFloat(b)) && <p className="small muted" style={{ margin: 0 }}>BMI {bmiOf(parseFloat(a), parseFloat(b))}</p>}
        {error && <p className="err">{error}</p>}
        <div><button className="btn" type="submit" disabled={!profile}><Icon name="plus" size={18} /> {t("common.save")}</button></div>
      </form>

      {justSaved && c && (
        <div className={`alert ${c.level === "urgent" ? "urgent" : c.level === "ok" ? "ok" : "soon"}`} role={c.level === "urgent" ? "alert" : "status"}>
          <h3>{fmtVital(justSaved)} — {t(`vital.cls.${c.key}` as Key)}</h3>
          <p style={{ margin: 0 }}>{t(`vit.advice.${c.level}` as Key)}</p>
          {justSaved.kind === "bp" && c.level !== "ok" && c.level !== "urgent" && <p className="small" style={{ marginBottom: 0 }}>{t("vit.bp_tip")}</p>}
        </div>
      )}

      {entries.length > 0 && (
        <div className="card">
          {series.length > 1 && <div className="chart-wrap"><Sparkline values={series.map((v) => v.v1)} w={600} h={90} /></div>}
          <ul className="plain">
            {entries.slice(0, 50).map((v) => {
              const cl = classify(v);
              return (
                <li key={v.id} className="list-row">
                  <span className="grow"><strong>{fmtVital(v)}</strong>{v.kind === "weight" && v.v2 ? <span className="muted small"> · BMI {bmiOf(v.v1, v.v2)}</span> : null}{v.context ? <span className="muted small"> · {t(`vit.ctx.${v.context}` as Key)}</span> : null}<br /><span className="small muted">{fmtDate(v.at, true)}</span></span>
                  <span className={`chip lvl-${cl.level}`}>{t(`vital.cls.${cl.key}` as Key)}</span>
                  <button className="icon-btn" aria-label={t("common.delete")} onClick={() => db.del("vitals", v.id)}><Icon name="trash" size={16} /></button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <p className="small muted">{t("vit.thresholds")}</p>
    </section>
  );
}
