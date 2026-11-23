import type { DoseLog, Medicine } from "./db";

export interface DueDose { med: Medicine; time: string; taken: DoseLog | undefined; overdue: boolean }

/** Medicines scheduled for a given date, with taken / overdue status. Pure; unit-tested. */
export function dosesForDay(meds: Medicine[], logs: DoseLog[], date: string, now = new Date()): DueDose[] {
  const nowHM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const isToday = date === localDate(now);
  const out: DueDose[] = [];
  for (const med of meds) {
    if (!med.active || med.startDate > date || (med.endDate && med.endDate < date)) continue;
    for (const time of [...med.times].sort()) {
      const taken = logs.find((l) => l.medId === med.id && l.date === date && l.time === time);
      // Overdue = more than 60 minutes past the scheduled time and not taken
      out.push({ med, time, taken, overdue: !taken && isToday && minutes(nowHM) - minutes(time) > 60 });
    }
  }
  return out.sort((a, b) => a.time.localeCompare(b.time));
}

/** Share of scheduled doses taken over the last `days` days (excluding today's future doses). */
export function adherence(meds: Medicine[], logs: DoseLog[], days = 7, now = new Date()): { taken: number; due: number } {
  let taken = 0, due = 0;
  for (let i = 0; i < days; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    for (const x of dosesForDay(meds, logs, localDate(d), now)) {
      if (i === 0 && !x.overdue && !x.taken) continue; // not yet due
      due++;
      if (x.taken) taken++;
    }
  }
  return { taken, due };
}

const minutes = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };
export const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
