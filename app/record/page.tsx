"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { db, today, uid, useActiveProfile, useStore, type Profile } from "@/lib/client/db";
import { dosesForDay } from "@/lib/client/meds";
import { classify, LEVEL_RANK } from "@/lib/health/vitals";
import { fmtVital, latestByKind } from "@/lib/client/format";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";
import Icon from "@/components/Icon";
import ProfileForm from "@/components/ProfileForm";
import { LangSwitcher } from "@/components/Shell";

const ACTIONS: { href: string; icon: string; title: Key; text: Key }[] = [
  { href: "/reports", icon: "report", title: "home.a.reports", text: "home.a.reports_t" },
  { href: "/symptoms", icon: "symptom", title: "home.a.symptoms", text: "home.a.symptoms_t" },
  { href: "/medicines", icon: "pill", title: "home.a.meds", text: "home.a.meds_t" },
  { href: "/vitals", icon: "vitals", title: "home.a.vitals", text: "home.a.vitals_t" },
  { href: "/visit", icon: "visit", title: "home.a.visit", text: "home.a.visit_t" },
  { href: "/emergency", icon: "sos", title: "home.a.sos", text: "home.a.sos_t" },
];

export default function Record() {
  const { t } = useI18n();
  const { profile, loaded } = useActiveProfile();
  if (!loaded) return <div className="card muted">{t("common.loading")}</div>;
  if (!profile) return <Welcome />;
  return <Dashboard profile={profile} />;
}

function Welcome() {
  const { t } = useI18n();
  return (
    <section>
      <h1>{t("home.welcome_title")}</h1>
      <p className="lede">{t("home.welcome_lede")}</p>
      <div className="card">
        <h3>{t("home.choose_lang")}</h3>
        <LangSwitcher big />
      </div>
      <div className="card">
        <h3>{t("home.create_profile")}</h3>
        <p className="muted small">{t("home.create_profile_t")}</p>
        <ProfileForm compact />
      </div>
      <ul className="features">
        {(["home.f1", "home.f2", "home.f3", "home.f4", "home.f5", "home.f6"] as Key[]).map((k) => <li key={k}><Icon name="check" size={18} /> {t(k)}</li>)}
      </ul>
    </section>
  );
}

function Dashboard({ profile }: { profile: Profile }) {
  const { t, fmtDate } = useI18n();
  const meds = useStore("meds").items.filter((m) => m.profileId === profile.id);
  const doses = useStore("doses").items.filter((d) => d.profileId === profile.id);
  const vitals = useStore("vitals").items.filter((v) => v.profileId === profile.id);
  const reports = useStore("reports").items.filter((r) => r.profileId === profile.id).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(i); }, []);

  const due = dosesForDay(meds, doses, today(), now);
  const latest = latestByKind(vitals);
  const worrying = Object.values(latest).filter((v) => LEVEL_RANK[classify(v).level] >= LEVEL_RANK.doctor);
  const urgentReports = reports.slice(0, 3).flatMap((r) => r.result.red_flags.filter((f) => f.severity === "urgent").map((f) => ({ r, f })));

  const hour = now.getHours();
  const greet = hour < 12 ? "home.morning" : hour < 17 ? "home.afternoon" : "home.evening";

  async function take(medId: string, time: string) {
    await db.put("doses", { id: uid(), medId, profileId: profile.id, date: today(), time, takenAt: new Date().toISOString() });
  }

  return (
    <section>
      <h1 className="h-greet">{t(greet as Key)}{profile.name ? `, ${profile.name}` : ""}</h1>

      {(worrying.length > 0 || urgentReports.length > 0) && (
        <div className="alert urgent" role="alert">
          <h3>{t("home.attention")}</h3>
          <ul>
            {worrying.map((v) => <li key={v.id}><strong>{t(`vital.kind.${v.kind}` as Key)}:</strong> {fmtVital(v)} — {t(`vital.cls.${classify(v).key}` as Key)}</li>)}
            {urgentReports.map(({ r, f }) => <li key={r.id + f.title}><Link href={`/reports/view?id=${r.id}`}>{f.title}</Link></li>)}
          </ul>
        </div>
      )}

      <div className="card">
        <div className="section-head"><h3>{t("home.today_meds")}</h3><Link href="/medicines" className="small">{t("common.manage")}</Link></div>
        {due.length === 0 ? (
          <p className="muted">{meds.length ? t("home.no_doses_today") : t("home.no_meds")}</p>
        ) : (
          <ul className="doses">
            {due.map((d) => (
              <li key={d.med.id + d.time} className={d.taken ? "taken" : d.overdue ? "overdue" : ""}>
                <span className="time">{d.time}</span>
                <span className="grow"><strong>{d.med.name}</strong> {d.med.dose && <span className="muted">· {d.med.dose}</span>}
                  {d.med.food !== "any" && d.med.food !== "unknown" && <span className="muted small"> · {t(`food.${d.med.food}` as Key)}</span>}</span>
                {d.taken
                  ? <span className="chip normal"><Icon name="check" size={14} /> {t("meds.taken")}</span>
                  : <button className="btn sm" onClick={() => take(d.med.id, d.time)}>{d.overdue ? t("meds.take_late") : t("meds.take")}</button>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="actions">
        {ACTIONS.map((a) => (
          <Link key={a.href} href={a.href} className={`action${a.href === "/emergency" ? " sos" : ""}`}>
            <Icon name={a.icon} size={26} />
            <strong>{t(a.title)}</strong>
            <span>{t(a.text)}</span>
          </Link>
        ))}
      </div>

      {Object.keys(latest).length > 0 && (
        <div className="card">
          <div className="section-head"><h3>{t("home.latest_vitals")}</h3><Link href="/vitals" className="small">{t("common.see_all")}</Link></div>
          <div className="tiles">
            {Object.values(latest).map((v) => {
              const c = classify(v);
              return (
                <div key={v.kind} className={`tile ${c.level}`}>
                  <span className="muted small">{t(`vital.kind.${v.kind}` as Key)}</span>
                  <strong>{fmtVital(v)}</strong>
                  <span className="small">{t(`vital.cls.${c.key}` as Key)}</span>
                  <span className="muted small">{fmtDate(v.at, true)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {reports.length > 0 && (
        <div className="card">
          <div className="section-head"><h3>{t("home.recent_reports")}</h3><Link href="/reports" className="small">{t("common.see_all")}</Link></div>
          <ul className="plain">
            {reports.slice(0, 3).map((r) => (
              <li key={r.id}><Link href={`/reports/view?id=${r.id}`}>{r.title}</Link> <span className="muted small">· {fmtDate(r.savedAt)}</span></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
