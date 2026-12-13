"use client";

/**
 * Local-first health vault. Everything the family records lives in this browser's IndexedDB:
 * no account, no server copy. Users can export / import a backup file (plain JSON: keep it private).
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { AnalysisResult } from "../agents/types";
import type { Answer } from "../agents/ask-types";
import type { VitalEntry } from "../health/vitals";

export interface Profile {
  id: string;
  name: string;
  relation: "self" | "spouse" | "mother" | "father" | "child" | "grandparent" | "sibling" | "other";
  birthYear: number | null;
  sex: "female" | "male" | "other" | "";
  pregnant: boolean;
  bloodGroup: string;
  conditions: string[];
  allergies: string[];
  emergencyContacts: { name: string; phone: string }[];
  doctor: { name: string; phone: string };
  notes: string;
}

export interface SavedReport { id: string; profileId: string; savedAt: string; title: string; result: AnalysisResult }

export interface Medicine {
  id: string;
  profileId: string;
  name: string;
  dose: string; // as prescribed, free text, e.g. "1 tablet"
  times: string[]; // "08:00"
  food: "before_food" | "after_food" | "with_food" | "any" | "unknown";
  startDate: string; // YYYY-MM-DD
  endDate: string; // "" = ongoing
  notes: string;
  active: boolean;
}

export interface DoseLog { id: string; medId: string; profileId: string; date: string; time: string; takenAt: string }
export interface SavedAnswer {
  id: string; profileId: string; savedAt: string; answer: Answer;
  question?: string; age?: string; sex?: string; pregnant?: boolean;
  turns?: { role: "user" | "assistant"; content: string }[];
  updatedAt?: string;
}
export interface Question { id: string; profileId: string; text: string; createdAt: string; done: boolean }

type Stores = { profiles: Profile; reports: SavedReport; meds: Medicine; doses: DoseLog; vitals: VitalEntry; questions: Question; answers: SavedAnswer };
export type StoreName = keyof Stores;
const STORES: StoreName[] = ["profiles", "reports", "meds", "doses", "vitals", "questions", "answers"];

const DB_NAME = "lablens";
const DB_VERSION = 2; // v2 adds "answers"
let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB unavailable"));
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => resolve(r ? (r.result as T) : (undefined as T));
    t.onerror = () => reject(t.error);
  }));
}

/* ---- tiny reactive layer: components re-render when a store changes ---- */
const listeners = new Map<StoreName, Set<() => void>>();
const version = new Map<StoreName, number>();
const notify = (s: StoreName) => { version.set(s, (version.get(s) ?? 0) + 1); listeners.get(s)?.forEach((l) => l()); };

export const db = {
  all: <K extends StoreName>(s: K) => tx<Stores[K][]>(s, "readonly", (st) => st.getAll() as IDBRequest<Stores[K][]>),
  get: <K extends StoreName>(s: K, id: string) => tx<Stores[K] | undefined>(s, "readonly", (st) => st.get(id) as IDBRequest<Stores[K] | undefined>),
  put: async <K extends StoreName>(s: K, v: Stores[K]) => { await tx(s, "readwrite", (st) => st.put(v)); notify(s); },
  del: async (s: StoreName, id: string) => { await tx(s, "readwrite", (st) => st.delete(id)); notify(s); },
  clear: async (s: StoreName) => { await tx(s, "readwrite", (st) => st.clear()); notify(s); },
};

export function useStore<K extends StoreName>(s: K): { items: Stores[K][]; loaded: boolean } {
  const subscribe = useCallback((cb: () => void) => {
    if (!listeners.has(s)) listeners.set(s, new Set());
    listeners.get(s)!.add(cb);
    return () => { listeners.get(s)!.delete(cb); };
  }, [s]);
  const v = useSyncExternalStore(subscribe, () => version.get(s) ?? 0, () => 0);
  const [state, setState] = useState<{ items: Stores[K][]; loaded: boolean }>({ items: [], loaded: false });
  useEffect(() => {
    let alive = true;
    db.all(s).then((items) => alive && setState({ items, loaded: true })).catch(() => alive && setState({ items: [], loaded: true }));
    return () => { alive = false; };
  }, [s, v]);
  return state;
}

export const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const ageOf = (p?: Profile | null) => (p?.birthYear ? new Date().getFullYear() - p.birthYear : null);

export function newProfile(partial: Partial<Profile> = {}): Profile {
  return {
    id: uid(), name: "", relation: "self", birthYear: null, sex: "", pregnant: false, bloodGroup: "",
    conditions: [], allergies: [], emergencyContacts: [], doctor: { name: "", phone: "" }, notes: "", ...partial,
  };
}

/* ---- active profile (which family member is selected) ---- */
const ACTIVE_KEY = "lablens_active_profile";
const activeListeners = new Set<() => void>();
export function setActiveProfile(id: string) {
  try { localStorage.setItem(ACTIVE_KEY, id); } catch { /* private mode */ }
  activeListeners.forEach((l) => l());
}
export function useActiveProfile(): { profile: Profile | null; profiles: Profile[]; loaded: boolean } {
  const { items, loaded } = useStore("profiles");
  const activeId = useSyncExternalStore(
    (cb) => { activeListeners.add(cb); return () => { activeListeners.delete(cb); }; },
    () => { try { return localStorage.getItem(ACTIVE_KEY) ?? ""; } catch { return ""; } },
    () => "",
  );
  const profile = items.find((p) => p.id === activeId) ?? items.find((p) => p.relation === "self") ?? items[0] ?? null;
  return { profile, profiles: items, loaded };
}

/* ---- backup ---- */
export async function exportAll(): Promise<string> {
  const data: Record<string, unknown> = { app: "lablens", version: 1, exportedAt: new Date().toISOString() };
  for (const s of STORES) data[s] = await db.all(s);
  return JSON.stringify(data);
}

export async function importAll(json: string): Promise<number> {
  const data = JSON.parse(json);
  if (data?.app !== "lablens") throw new Error("not a LabLens backup");
  let n = 0;
  for (const s of STORES) {
    for (const item of (data[s] ?? []) as Stores[StoreName][]) {
      if (item && typeof item === "object" && "id" in item) { await tx(s, "readwrite", (st) => st.put(item)); n++; }
    }
    notify(s);
  }
  return n;
}

export async function wipeAll(): Promise<void> {
  for (const s of STORES) await db.clear(s);
}
