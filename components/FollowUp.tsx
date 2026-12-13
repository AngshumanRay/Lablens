"use client";

import { useRef, useState } from "react";
import type { Answer } from "@/lib/agents/ask-types";
import { db, type SavedAnswer } from "@/lib/client/db";
import { emergencyPhrases } from "@/lib/health/emergency-text";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";

type Turn = { role: "user" | "assistant"; content: string };
type Bubble = Turn | { role: "alarm"; content: string };

/** Back-and-forth about one answer. Every turn is saved to the person's history on this device. */
export default function FollowUp({ answer, saved, turns, setTurns }: { answer: Answer; saved: SavedAnswer | null; turns: Turn[]; setTurns: (t: Turn[]) => void }) {
  const { t, lang } = useI18n();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [alarms, setAlarms] = useState<{ after: number; content: string }[]>([]);
  const box = useRef<HTMLTextAreaElement>(null);

  async function send() {
    const msg = text.trim();
    if (!msg || busy) return;
    setText("");
    const next: Turn[] = [...turns, { role: "user", content: msg.slice(0, 2000) }];
    setTurns(next);
    if (emergencyPhrases(msg).length) setAlarms((a) => [...a, { after: next.length - 1, content: t("chat.emergency") }]);
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer, question: saved?.question ?? answer.question, turns: next, lang, age: saved?.age, sex: saved?.sex, pregnant: saved?.pregnant }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.text) throw new Error(j.error ?? "generic");
      const done: Turn[] = [...next, { role: "assistant", content: j.text }];
      setTurns(done);
      if (saved) await db.put("answers", { ...saved, answer, turns: done, updatedAt: new Date().toISOString() }).catch(() => undefined);
    } catch (e) {
      setTurns(turns); // drop the unanswered message so it can be sent again
      setText(msg);
      setAlarms((a) => [...a, { after: turns.length - 1, content: t(`err.${(e as Error).message}` as Key) }]);
    } finally {
      setBusy(false);
    }
  }

  const bubbles: Bubble[] = [];
  turns.forEach((m, i) => { bubbles.push(m); alarms.filter((a) => a.after === i).forEach((a) => bubbles.push({ role: "alarm", content: a.content })); });

  return (
    <section className="chat-block" aria-label={t("chat.title")}>
      <h2>{t("chat.title")}</h2>
      <div className="msgs" aria-live="polite">
        {bubbles.map((m, i) => (
          <div key={i} className={`msg ${m.role === "user" ? "user" : m.role === "alarm" ? "alarm" : "bot"}`}>
            {m.role !== "alarm" && <span className="who-lbl">{m.role === "user" ? t("chat.you") : "LabLens Bio"}</span>}
            <span className="txt">{m.content}</span>
          </div>
        ))}
        {busy && <div className="msg bot"><span className="who-lbl">LabLens Bio</span><span className="txt">{t("common.thinking")}</span></div>}
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <textarea ref={box} rows={2} value={text} aria-label={t("chat.title")} placeholder={t("chat.ph")}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        <button className="go" type="submit" disabled={busy || !text.trim()}>{t("chat.send")}</button>
      </form>
    </section>
  );
}
