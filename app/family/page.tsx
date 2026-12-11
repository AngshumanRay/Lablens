"use client";

import { useRef, useState } from "react";
import { ageOf, db, exportAll, importAll, setActiveProfile, useActiveProfile, wipeAll, type Profile, type StoreName } from "@/lib/client/db";
import { useI18n } from "@/lib/i18n/provider";
import type { Key } from "@/lib/i18n/dict";
import ProfileForm from "@/components/ProfileForm";
import { LangSwitcher } from "@/components/Shell";
import Icon from "@/components/Icon";

export default function Family() {
  const { t } = useI18n();
  const { profile: active, profiles } = useActiveProfile();
  const [editing, setEditing] = useState<Profile | "new" | null>(null);
  const [msg, setMsg] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  async function remove(p: Profile) {
    if (!confirm(t("family.delete_confirm", { name: p.name }))) return;
    for (const s of ["reports", "meds", "doses", "vitals", "questions", "answers"] as StoreName[]) {
      for (const item of await db.all(s)) if ((item as { profileId?: string }).profileId === p.id) await db.del(s, item.id);
    }
    await db.del("profiles", p.id);
  }

  async function backup() {
    const a = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(new Blob([await exportAll()], { type: "application/json" })),
      download: `lablens-backup-${new Date().toISOString().slice(0, 10)}.json`,
    });
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function restore(f: File) {
    try { const n = await importAll(await f.text()); setMsg(t("family.restored", { n })); }
    catch { setMsg(t("family.restore_failed")); }
  }

  return (
    <section>
      <h1>{t("family.title")}</h1>
      <p className="lede">{t("family.lede")}</p>

      {editing ? (
        <div className="card">
          <h3>{editing === "new" ? t("family.add") : t("family.edit", { name: editing.name })}</h3>
          <ProfileForm initial={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} />
          <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => setEditing(null)}>{t("common.cancel")}</button>
        </div>
      ) : (
        <>
          <div className="card">
            <ul className="plain">
              {profiles.map((p) => (
                <li key={p.id} className="list-row">
                  <span className="grow">
                    <strong>{p.name}</strong> {active?.id === p.id && <span className="chip normal">{t("family.active")}</span>}
                    <br /><span className="small muted">{[t(`rel.${p.relation}` as Key), ageOf(p) !== null && t("visit.age", { n: ageOf(p)! }), p.bloodGroup].filter(Boolean).join(" · ")}</span>
                  </span>
                  {active?.id !== p.id && <button className="btn sm ghost" onClick={() => setActiveProfile(p.id)}>{t("family.select")}</button>}
                  <button className="icon-btn" aria-label={t("common.edit")} onClick={() => setEditing(p)}><Icon name="edit" size={18} /></button>
                  <button className="icon-btn" aria-label={t("common.delete")} onClick={() => remove(p)}><Icon name="trash" size={18} /></button>
                </li>
              ))}
            </ul>
            <button className="btn" onClick={() => setEditing("new")}><Icon name="plus" size={18} /> {t("family.add")}</button>
          </div>

          <h2>{t("common.language")}</h2>
          <div className="card"><LangSwitcher big /></div>

          <h2>{t("family.data")}</h2>
          <div className="card stack">
            <p className="muted" style={{ margin: 0 }}>{t("family.data_lede")}</p>
            <div className="row">
              <button className="btn ghost" onClick={backup}><Icon name="download" size={18} /> {t("family.backup")}</button>
              <button className="btn ghost" onClick={() => fileInput.current?.click()}>{t("family.restore")}</button>
              <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) restore(f); e.target.value = ""; }} />
              <button className="btn ghost danger" onClick={async () => { if (confirm(t("family.wipe_confirm"))) { await wipeAll(); setMsg(t("family.wiped")); } }}>{t("family.wipe")}</button>
            </div>
            {msg && <p className="small">{msg}</p>}
            <p className="small muted" style={{ margin: 0 }}>{t("family.backup_note")}</p>
          </div>
        </>
      )}
    </section>
  );
}
