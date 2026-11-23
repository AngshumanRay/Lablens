"use client";

import { useEffect } from "react";
import { db, today } from "@/lib/client/db";
import { dosesForDay } from "@/lib/client/meds";
import { useI18n } from "@/lib/i18n/provider";

/**
 * While the app is open, shows a system notification when a dose is due (if the user allowed it).
 * For reminders when the app is closed, the Medicines page exports a calendar file.
 */
export default function Reminders() {
  const { t } = useI18n();
  useEffect(() => {
    if (typeof Notification === "undefined") return;
    const sent = new Set<string>();
    const check = async () => {
      if (Notification.permission !== "granted") return;
      const [meds, logs, profiles] = await Promise.all([db.all("meds"), db.all("doses"), db.all("profiles")]);
      const now = new Date();
      const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      for (const d of dosesForDay(meds, logs, today(), now)) {
        const key = `${today()}|${d.med.id}|${d.time}`;
        if (d.taken || sent.has(key) || d.time !== hm) continue;
        sent.add(key);
        const who = profiles.find((p) => p.id === d.med.profileId)?.name ?? "";
        const title = t("meds.notif_title", { name: d.med.name });
        const body = [who, d.med.dose].filter(Boolean).join(" · ");
        const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
        if (reg) reg.showNotification(title, { body, tag: key, icon: "/icon-192.png" });
        else new Notification(title, { body, tag: key });
      }
    };
    check();
    const i = setInterval(check, 30_000);
    return () => clearInterval(i);
  }, [t]);
  return null;
}
