"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { LANGS, NATIVE_NAME } from "@/lib/i18n/langs";
import { setActiveProfile, useActiveProfile } from "@/lib/client/db";
import type { Key } from "@/lib/i18n/dict";
import Icon from "./Icon";
import Reminders from "./Reminders";

const NAV: { href: string; icon: string; label: Key }[] = [
  { href: "/", icon: "home", label: "nav.home" },
  { href: "/reports", icon: "report", label: "nav.reports" },
  { href: "/symptoms", icon: "symptom", label: "nav.symptoms" },
  { href: "/medicines", icon: "pill", label: "nav.medicines" },
  { href: "/vitals", icon: "vitals", label: "nav.vitals" },
  { href: "/emergency", icon: "sos", label: "nav.emergency" },
];

export function LangSwitcher({ big = false }: { big?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div className={`seg${big ? " big" : ""}`} role="group" aria-label={t("common.language")}>
      {LANGS.map((l) => (
        <button key={l} lang={l} aria-pressed={lang === l} className={lang === l ? "on" : ""} onClick={() => setLang(l)}>
          {NATIVE_NAME[l]}
        </button>
      ))}
    </div>
  );
}

function ProfileSwitcher() {
  const { t } = useI18n();
  const { profile, profiles } = useActiveProfile();
  if (profiles.length < 2) return profile ? <Link href="/family" className="who">{profile.name || t("family.me")}</Link> : null;
  return (
    <select className="who" aria-label={t("family.switch")} value={profile?.id ?? ""} onChange={(e) => setActiveProfile(e.target.value)}>
      {profiles.map((p) => <option key={p.id} value={p.id}>{p.name || t(`rel.${p.relation}` as Key)}</option>)}
    </select>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const path = usePathname();

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  return (
    <>
      <header className="site-header">
        <Link href="/" className="brand" aria-label="LabLens">
          <span className="brand-mark" aria-hidden>◐</span> LabLens
        </Link>
        <div className="header-right">
          <ProfileSwitcher />
          <LangSwitcher />
        </div>
      </header>
      <nav className="tabs" aria-label={t("nav.main")}>
        {NAV.map((n) => {
          const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} className={`${active ? "on" : ""}${n.href === "/emergency" ? " sos" : ""}`} aria-current={active ? "page" : undefined}>
              <Icon name={n.icon} />
              <span>{t(n.label)}</span>
            </Link>
          );
        })}
      </nav>
      <Reminders />
      <main>{children}</main>
      <footer className="site-footer">
        <p>{t("footer.disclaimer")}</p>
        <p className="row">
          <Link href="/family">{t("nav.family")}</Link> · <Link href="/visit">{t("nav.visit")}</Link> · <Link href="/how-it-works">{t("nav.how")}</Link> · <Link href="/privacy">{t("nav.privacy")}</Link>
        </p>
      </footer>
    </>
  );
}
