"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { dictionaries, type Key } from "./dict";
import { HTML_LANG, LANG_COOKIE, type Lang } from "./langs";

type Vars = Record<string, string | number>;
interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: (key: Key, vars?: Vars) => string; fmtDate: (iso: string, withTime?: boolean) => string; fmtNum: (n: number) => string }

const I18nContext = createContext<Ctx | null>(null);

const LOCALE: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", bn: "bn-IN" };

export function I18nProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
  }, []);

  useEffect(() => { document.documentElement.lang = HTML_LANG[lang]; }, [lang]);

  const value = useMemo<Ctx>(() => {
    const dict = dictionaries[lang];
    const t = (key: Key, vars?: Vars) => {
      let s: string = dict[key] ?? dictionaries.en[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    };
    const fmtDate = (iso: string, withTime = false) => {
      const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
      if (Number.isNaN(d.getTime())) return iso;
      return d.toLocaleString(LOCALE[lang], withTime
        ? { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }
        : { day: "numeric", month: "short", year: "numeric" });
    };
    const fmtNum = (n: number) => n.toLocaleString(LOCALE[lang]);
    return { lang, setLang, t, fmtDate, fmtNum };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): Ctx {
  const c = useContext(I18nContext);
  if (!c) throw new Error("useI18n outside I18nProvider");
  return c;
}
