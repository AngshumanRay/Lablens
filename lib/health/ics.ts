/**
 * Medicine reminders as a calendar file (.ics). Phone calendars ring reliably even when the
 * app is closed, without us running a push server or storing anyone's data.
 */
export interface MedForIcs { name: string; dose: string; times: string[]; startDate: string; endDate?: string; withFood?: string }

const pad = (n: number) => String(n).padStart(2, "0");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const bytes = (s: string) => new TextEncoder().encode(s).length;
const fold = (line: string) => {
  // RFC 5545: lines over 75 octets must be folded
  const out: string[] = [];
  let rest = line;
  while (bytes(rest) > 74) {
    let cut = 74;
    while (bytes(rest.slice(0, cut)) > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = " " + rest.slice(cut);
  }
  out.push(rest);
  return out.join("\r\n");
};

export function medicinesToIcs(meds: MedForIcs[], title: string, reminderText: string): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LabLens//Medicine reminders//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${esc(title)}`];
  meds.forEach((m, mi) => {
    m.times.forEach((t, ti) => {
      const [h, min] = t.split(":").map(Number);
      if (!Number.isFinite(h) || !Number.isFinite(min)) return;
      const d = m.startDate.replace(/-/g, "");
      const until = m.endDate ? `;UNTIL=${m.endDate.replace(/-/g, "")}T235959` : "";
      lines.push(
        "BEGIN:VEVENT",
        `UID:lablens-${mi}-${ti}-${d}-${pad(h)}${pad(min)}@lablens`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${d}T${pad(h)}${pad(min)}00`, // floating local time: rings at this clock time wherever the phone is
        "DURATION:PT10M",
        `RRULE:FREQ=DAILY${until}`,
        `SUMMARY:${esc(`💊 ${m.name}${m.dose ? ` · ${m.dose}` : ""}`)}`,
        `DESCRIPTION:${esc([reminderText, m.withFood].filter(Boolean).join("\n"))}`,
        "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(m.name)}`, "TRIGGER:PT0M", "END:VALARM",
        "END:VEVENT",
      );
    });
  });
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
