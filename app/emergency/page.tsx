"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ageOf, useActiveProfile, useStore } from "@/lib/client/db";
import { EMERGENCY_NUMBERS, type Country } from "@/lib/health/emergency";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";
import Icon from "@/components/Icon";

export default function Emergency() {
  const { t } = useI18n();
  const { profile, profiles } = useActiveProfile();
  const meds = useStore("meds").items;
  const [country, setCountry] = useState<Country>("IN");
  useEffect(() => { try { if (localStorage.getItem("lablens_country") === "BD") setCountry("BD"); } catch { /* ignore */ } }, []);
  const pick = (c: Country) => { setCountry(c); try { localStorage.setItem("lablens_country", c); } catch { /* ignore */ } };
  const ordered = profile ? [profile, ...profiles.filter((p) => p.id !== profile.id)] : profiles;

  return (
    <section>
      <h1>{t("em.title")}</h1>
      <div className="seg no-print" role="group" aria-label={t("em.country")}>
        <button className={country === "IN" ? "on" : ""} aria-pressed={country === "IN"} onClick={() => pick("IN")}>{t("em.india")}</button>
        <button className={country === "BD" ? "on" : ""} aria-pressed={country === "BD"} onClick={() => pick("BD")}>{t("em.bangladesh")}</button>
      </div>

      <div className="numbers">
        {EMERGENCY_NUMBERS[country].map((n, i) => (
          <a key={n.number} href={`tel:${n.number}`} className={`num-card${i === 0 ? " main" : ""}`}>
            <Icon name="phone" size={i === 0 ? 28 : 20} />
            <span className="n">{n.number}</span>
            <span>{t(`em.num.${n.key}` as Key)}</span>
          </a>
        ))}
      </div>
      <p className="small muted">{t("em.offline_note")}</p>

      <h2>{t("em.cards")}</h2>
      {!profiles.length && <div className="card"><Link href="/">{t("common.need_profile")}</Link></div>}
      {ordered.map((p) => {
        const age = ageOf(p);
        const pm = meds.filter((m) => m.profileId === p.id && m.active);
        return (
          <div key={p.id} className="card ice">
            <div className="ice-head"><span>ICE · {t("em.card_title")}</span><span className="blood">{p.bloodGroup || "?"}</span></div>
            <h3>{p.name} <span className="muted small">{[age !== null && t("visit.age", { n: age }), p.sex && t(`sex.${p.sex}` as Key), p.pregnant && t("profile.pregnant")].filter(Boolean).join(" · ")}</span></h3>
            <dl className="ice-dl">
              <dt>{t("profile.allergies")}</dt><dd className={p.allergies.length ? "danger-text" : ""}>{p.allergies.join(", ") || t("em.none_known")}</dd>
              <dt>{t("profile.conditions")}</dt><dd>{p.conditions.join(", ") || "—"}</dd>
              <dt>{t("visit.meds")}</dt><dd lang="en">{pm.map((m) => m.name).join(", ") || "—"}</dd>
              <dt>{t("profile.contacts")}</dt>
              <dd>{p.emergencyContacts.length ? p.emergencyContacts.map((c) => <div key={c.phone + c.name}>{c.name} · <a href={`tel:${c.phone}`}>{c.phone}</a></div>) : "—"}</dd>
              {p.doctor.name && (<><dt>{t("profile.doctor_name")}</dt><dd>{p.doctor.name}{p.doctor.phone && <> · <a href={`tel:${p.doctor.phone}`}>{p.doctor.phone}</a></>}</dd></>)}
            </dl>
            <Link href="/family" className="small no-print">{t("common.edit")}</Link>
          </div>
        );
      })}
      {profiles.length > 0 && <button className="btn ghost no-print" onClick={() => window.print()}><Icon name="print" size={18} /> {t("em.print")}</button>}
    </section>
  );
}
