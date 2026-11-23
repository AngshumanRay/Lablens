export const LANGS = ["en", "hi", "bn"] as const;
export type Lang = (typeof LANGS)[number];
export const isLang = (x: unknown): x is Lang => typeof x === "string" && (LANGS as readonly string[]).includes(x);

/** Name used when instructing the AI which language to write in. */
export const AI_LANGUAGE: Record<Lang, string> = { en: "English", hi: "Hindi (Devanagari script)", bn: "Bengali (Bangla script)" };
/** Native names for the language switcher. */
export const NATIVE_NAME: Record<Lang, string> = { en: "English", hi: "हिन्दी", bn: "বাংলা" };
export const HTML_LANG: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", bn: "bn" };
export const LANG_COOKIE = "lablens_lang";
