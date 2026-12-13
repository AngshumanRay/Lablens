"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { db, type SavedAnswer } from "@/lib/client/db";
import { useI18n } from "@/lib/i18n/provider";
import AnswerView from "@/components/AnswerView";

function View() {
  const { t } = useI18n();
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const [s, setS] = useState<SavedAnswer | null | undefined>(undefined);
  useEffect(() => { db.get("answers", id).then((x) => setS(x ?? null)).catch(() => setS(null)); }, [id]);
  if (s === undefined) return <p className="muted">{t("common.loading")}</p>;
  if (s === null) return <p>{t("rep.not_found")}</p>;
  return <AnswerView answer={s.answer} saved={s} onNew={() => router.push("/")} />;
}

export default function Page() {
  return <Suspense><View /></Suspense>;
}
