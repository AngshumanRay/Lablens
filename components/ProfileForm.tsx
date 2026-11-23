"use client";

import { useState } from "react";
import { db, newProfile, setActiveProfile, type Profile } from "@/lib/client/db";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";

const RELATIONS: Profile["relation"][] = ["self", "spouse", "mother", "father", "child", "grandparent", "sibling", "other"];
const BLOOD = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const splitList = (s: string) => s.split(/[,،\n]/).map((x) => x.trim()).filter(Boolean);

export default function ProfileForm({ initial, onDone, compact = false }: { initial?: Profile; onDone?: (p: Profile) => void; compact?: boolean }) {
  const { t } = useI18n();
  const [p, setP] = useState<Profile>(initial ?? newProfile());
  const [conditions, setConditions] = useState(p.conditions.join(", "));
  const [allergies, setAllergies] = useState(p.allergies.join(", "));
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP({ ...p, [k]: v });
  const year = new Date().getFullYear();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const saved: Profile = { ...p, name: p.name.trim(), conditions: splitList(conditions), allergies: splitList(allergies), emergencyContacts: p.emergencyContacts.filter((c) => c.name || c.phone) };
    await db.put("profiles", saved);
    if (!initial) setActiveProfile(saved.id);
    onDone?.(saved);
  }

  return (
    <form onSubmit={save} className="stack">
      <div className="grid2">
        <label className="field">{t("profile.name")}
          <input required value={p.name} onChange={(e) => set("name", e.target.value)} placeholder={t("profile.name_ph")} autoComplete="off" />
        </label>
        <label className="field">{t("profile.relation")}
          <select value={p.relation} onChange={(e) => set("relation", e.target.value as Profile["relation"])}>
            {RELATIONS.map((r) => <option key={r} value={r}>{t(`rel.${r}` as Key)}</option>)}
          </select>
        </label>
        <label className="field">{t("profile.birth_year")}
          <input inputMode="numeric" value={p.birthYear ?? ""} placeholder={String(year - 35)}
            onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, "").slice(0, 4), 10); set("birthYear", Number.isFinite(n) ? n : null); }} />
        </label>
        <label className="field">{t("profile.sex")}
          <select value={p.sex} onChange={(e) => set("sex", e.target.value as Profile["sex"])}>
            <option value="">{t("common.prefer_not")}</option>
            <option value="female">{t("sex.female")}</option>
            <option value="male">{t("sex.male")}</option>
            <option value="other">{t("sex.other")}</option>
          </select>
        </label>
      </div>
      {p.sex === "female" && (
        <label className="check"><input type="checkbox" checked={p.pregnant} onChange={(e) => set("pregnant", e.target.checked)} /> {t("profile.pregnant")}</label>
      )}
      {!compact && (
        <>
          <div className="grid2">
            <label className="field">{t("profile.blood_group")}
              <select value={p.bloodGroup} onChange={(e) => set("bloodGroup", e.target.value)}>
                {BLOOD.map((b) => <option key={b} value={b}>{b || t("common.unknown")}</option>)}
              </select>
            </label>
            <label className="field">{t("profile.conditions")}
              <input value={conditions} onChange={(e) => setConditions(e.target.value)} placeholder={t("profile.conditions_ph")} />
            </label>
            <label className="field">{t("profile.allergies")}
              <input value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder={t("profile.allergies_ph")} />
            </label>
          </div>
          <fieldset className="fs">
            <legend>{t("profile.contacts")}</legend>
            {[0, 1].map((i) => {
              const c = p.emergencyContacts[i] ?? { name: "", phone: "" };
              const upd = (k: "name" | "phone", v: string) => {
                const list = [...p.emergencyContacts];
                list[i] = { ...c, [k]: v };
                set("emergencyContacts", list);
              };
              return (
                <div className="grid2" key={i}>
                  <label className="field">{t("profile.contact_name")}<input value={c.name} onChange={(e) => upd("name", e.target.value)} /></label>
                  <label className="field">{t("profile.phone")}<input type="tel" inputMode="tel" value={c.phone} onChange={(e) => upd("phone", e.target.value)} /></label>
                </div>
              );
            })}
          </fieldset>
          <div className="grid2">
            <label className="field">{t("profile.doctor_name")}<input value={p.doctor.name} onChange={(e) => set("doctor", { ...p.doctor, name: e.target.value })} /></label>
            <label className="field">{t("profile.doctor_phone")}<input type="tel" value={p.doctor.phone} onChange={(e) => set("doctor", { ...p.doctor, phone: e.target.value })} /></label>
          </div>
        </>
      )}
      <div><button className="btn" type="submit">{t("common.save")}</button></div>
    </form>
  );
}
