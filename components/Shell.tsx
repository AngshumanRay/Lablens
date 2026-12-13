"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { LANGS, NATIVE_NAME, type Lang } from "@/lib/i18n/langs";
import Reminders from "./Reminders";

const SHORT: Record<Lang, string> = { en: "EN", hi: "हि", bn: "বা" };

export function Mark({ size = 26 }: { size?: number }) {
  // A drop that is also a lens: one solid half, one open half, a pulse line across.
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="mark">
      <path d="M16 2.5C16 2.5 5 14 5 20.5a11 11 0 0 0 22 0C27 14 16 2.5 16 2.5z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M16 2.5C16 2.5 27 14 27 20.5a11 11 0 0 1-11 11z" fill="var(--haldi)" />
      <path d="M8.5 21h4l1.8-3.6 3 7 1.9-3.4h4.3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LangSwitcher({ big = false }: { big?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div className={`seg${big ? " big" : ""}`} role="group" aria-label={t("common.language")}>
      {LANGS.map((l) => (
        <button key={l} lang={l} aria-pressed={lang === l} aria-label={NATIVE_NAME[l]} className={lang === l ? "on" : ""} onClick={() => setLang(l)}>
          {big ? NATIVE_NAME[l] : SHORT[l]}
        </button>
      ))}
    </div>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  return (
    <>
      <header className="site-header">
        <Link href="/" className="brand" aria-label="LabLens Bio"><Mark /> <span>LabLens <b className="bio">Bio</b></span><small className="tagline">{t("brand.tagline")}</small></Link>
        <div className="header-right">
          <LangSwitcher />
          <Link href="/history" className="hist" aria-label={t("hist.nav")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" /></svg>
            <span>{t("hist.nav")}</span>
          </Link>
          <Link href="/emergency" className="sos-link">{t("nav.emergency")}</Link>
        </div>
      </header>
      <Reminders />
      <main>{children}</main>
      <footer className="site-footer">
        <p className="row">
          <Link href="/record">{t("nav.record")}</Link> · <Link href="/how-it-works">{t("nav.how")}</Link> · <Link href="/privacy">{t("nav.privacy")}</Link>
        </p>
        <p>{t("footer.disclaimer")}</p>
      </footer>
    </>
  );
}
