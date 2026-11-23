"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { db, type SavedReport } from "@/lib/client/db";
import { useI18n } from "@/lib/i18n/provider";
import Results from "@/components/Results";

function View() {
  const { t } = useI18n();
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const [rep, setRep] = useState<SavedReport | null | undefined>(undefined);
  useEffect(() => { db.get("reports", id).then((r) => setRep(r ?? null)).catch(() => setRep(null)); }, [id]);

  if (rep === undefined) return <div className="card muted">{t("common.loading")}</div>;
  if (rep === null) return <div className="card">{t("rep.not_found")}</div>;
  return (
    <Results
      result={rep.result}
      profileId={rep.profileId}
      onBack={() => router.push("/reports")}
      onDelete={async () => { if (confirm(t("rep.delete_confirm"))) { await db.del("reports", rep.id); router.push("/reports"); } }}
    />
  );
}

export default function Page() {
  return <Suspense><View /></Suspense>;
}
