"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";

/** Opt-in: users can anonymously share what they tried, to help others with similar results. */
export default function ExperienceForm({ topics }: { topics: string[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState(topics[0] ?? "");
  const [form, setForm] = useState({ what_tried: "", outcome: "improved", story: "", age_band: "prefer not to say", sex: "" });
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  if (!topics.length) return null;
  if (state === "sent") return <div className="card">{t("exp.thanks")}</div>;

  async function submit() {
    setState("sending");
    const res = await fetch("/api/experiences", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, topics: [topic], consent }) });
    setState(res.ok ? "sent" : "error");
  }

  return (
    <div className="card">
      <h3>{t("exp.title")}</h3>
      {!open ? (
        <><p className="muted">{t("exp.lede")}</p><button className="btn ghost" onClick={() => setOpen(true)}>{t("exp.open")}</button></>
      ) : (
        <>
          <div className="grid2">
            <label className="field">{t("exp.which")}<select value={topic} onChange={(e) => setTopic(e.target.value)}>{topics.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field">{t("exp.outcome")}
              <select value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })}>
                {["improved", "no_change", "worse", "mixed"].map((o) => <option key={o} value={o}>{t(`exp.outcome.${o}` as Key)}</option>)}
              </select>
            </label>
            <label className="field">{t("exp.age")}
              <select value={form.age_band} onChange={(e) => setForm({ ...form, age_band: e.target.value })}>
                {["prefer not to say", "under 18", "18-29", "30-44", "45-59", "60-74", "75+"].map((a) => <option key={a} value={a}>{a === "prefer not to say" ? t("common.prefer_not") : a}</option>)}
              </select>
            </label>
            <label className="field">{t("profile.sex")}
              <select value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value })}>
                <option value="">{t("common.prefer_not")}</option><option value="female">{t("sex.female")}</option><option value="male">{t("sex.male")}</option><option value="other">{t("sex.other")}</option>
              </select>
            </label>
          </div>
          <label className="field" style={{ marginTop: 12 }}>{t("exp.tried")}<input maxLength={200} value={form.what_tried} onChange={(e) => setForm({ ...form, what_tried: e.target.value })} /></label>
          <label className="field" style={{ marginTop: 12 }}>{t("exp.story")}<textarea rows={4} maxLength={1200} value={form.story} onChange={(e) => setForm({ ...form, story: e.target.value })} placeholder={t("exp.story_ph")} /></label>
          <label className="consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>{t("exp.consent")}</span></label>
          {state === "error" && <p className="err">{t("err.generic")}</p>}
          <button className="btn" disabled={!consent || state === "sending" || form.story.length < 30 || !form.what_tried} onClick={submit}>{state === "sending" ? t("common.sending") : t("exp.submit")}</button>
        </>
      )}
    </div>
  );
}
