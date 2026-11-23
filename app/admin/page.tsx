"use client";

import { useState } from "react";
import type { Experience } from "@/lib/agents/types";

/** Minimal moderation queue for shared experiences. Protected by LABLENS_ADMIN_TOKEN. */
export default function Admin() {
  const [token, setToken] = useState("");
  const [items, setItems] = useState<Experience[] | null>(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    const res = await fetch("/api/experiences/moderate?status=pending", { headers: { "x-admin-token": token } });
    if (!res.ok) { setError("Wrong token or admin token not configured."); return; }
    setItems((await res.json()).items);
  }

  async function decide(id: string, status: "approved" | "rejected") {
    await fetch("/api/experiences/moderate", { method: "POST", headers: { "x-admin-token": token, "Content-Type": "application/json" }, body: JSON.stringify({ id, status }) });
    setItems((list) => list?.filter((x) => x.id !== id) ?? null);
  }

  return (
    <article>
      <h1>Moderation</h1>
      <div className="card row">
        <input type="password" placeholder="Admin token" value={token} onChange={(e) => setToken(e.target.value)} style={{ flex: 1, padding: 10, borderRadius: 10, border: "1px solid var(--line)" }} />
        <button className="btn" onClick={load}>Load pending</button>
      </div>
      {error && <p style={{ color: "var(--act)" }}>{error}</p>}
      {items?.length === 0 && <p className="muted">Nothing waiting for review.</p>}
      {items?.map((x) => (
        <div key={x.id} className="card">
          <p className="muted small">{x.topics.join(", ")} · {x.sex}, {x.age_band} · {x.outcome} · {new Date(x.created_at).toLocaleString()}</p>
          <p><strong>Tried:</strong> {x.what_tried}</p>
          <p>{x.story}</p>
          <div className="row">
            <button className="btn" onClick={() => decide(x.id, "approved")}>Approve</button>
            <button className="btn ghost" onClick={() => decide(x.id, "rejected")}>Reject</button>
          </div>
        </div>
      ))}
    </article>
  );
}
