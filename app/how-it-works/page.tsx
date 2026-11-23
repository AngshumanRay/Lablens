"use client";

import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";

const STEPS = [1, 2, 3, 4, 5, 6];

export default function HowItWorks() {
  const { t } = useI18n();
  return (
    <article>
      <h1>{t("how.title")}</h1>
      <p className="lede">{t("how.lede")}</p>
      {STEPS.map((i) => (
        <div key={i} className="card">
          <h3><span className="muted">{i}.</span> {t(`how.s${i}` as Key)}</h3>
          <p style={{ margin: 0 }}>{t(`how.s${i}_t` as Key)}</p>
        </div>
      ))}
      <div className="card"><h3>{t("how.never")}</h3><p style={{ margin: 0 }}>{t("how.never_t")}</p></div>
    </article>
  );
}
