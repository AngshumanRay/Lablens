"use client";

import Link from "next/link";
import { useState } from "react";
import { db, useStore } from "@/lib/client/db";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";

/** Every question, answer and follow-up chat, saved on this device. */
export default function History() {
  const { t, fmtDate } = useI18n();
  const { items, loaded } = useStore("answers");
  const [armed, setArmed] = useState<string | null>(null);
  const list = [...items].sort((a, b) => (b.updatedAt ?? b.savedAt).localeCompare(a.updatedAt ?? a.savedAt));

  return (
    <section>
      <h1 className="answer-head">{t("hist.title")}</h1>
      <p className="muted small">{t("hist.local")}</p>
      {loaded && !list.length && <p>{t("hist.empty")}</p>}
      <ul className="hlist">
        {list.map((x) => (
          <li key={x.id} className="hitem">
            <Link className="hopen" href={`/answer?id=${x.id}`}>
              <b>{x.answer.headline}</b>
              <span className="small muted">
                {fmtDate(x.updatedAt ?? x.savedAt, true)}
                {x.age ? ` · ${t("ask.age")} ${x.age}` : ""}
                {x.sex ? ` · ${t(`sex.${x.sex}` as Key)}` : ""}
                {x.turns?.length ? ` · ${t("hist.messages", { n: x.turns.length })}` : ""}
              </span>
            </Link>
            <button className={`hdel${armed === x.id ? " arm" : ""}`}
              onClick={async () => {
                if (armed !== x.id) { setArmed(x.id); setTimeout(() => setArmed((a) => (a === x.id ? null : a)), 4000); return; }
                await db.del("answers", x.id); setArmed(null);
              }}>
              {armed === x.id ? t("hist.delete_again") : t("hist.delete")}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
