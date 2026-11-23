"use client";

import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";

export default function Privacy() {
  const { t } = useI18n();
  return (
    <article>
      <h1>{t("priv.title")}</h1>
      <p className="lede">{t("priv.lede")}</p>
      <div className="card">
        {[1, 2, 3, 4, 5, 6].map((i) => <p key={i}>{t(`priv.p${i}` as Key)}</p>)}
      </div>
    </article>
  );
}
