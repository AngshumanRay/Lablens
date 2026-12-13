import type { Lang } from "./langs";

/** Deterministic check that text is written in the selected language's script. */
export function scriptOk(text: string, lang: Lang): boolean {
  const deva = (text.match(/[\u0900-\u0963\u0966-\u097F]/g) ?? []).length; // "।" and "॥" are shared with Bengali
  const beng = (text.match(/[ঀ-৿]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  const letters = deva + beng + latin;
  if (letters < 8) return true;
  if (lang === "en") return deva + beng <= 2;
  if (lang === "hi") return beng === 0 && deva / letters >= 0.4;
  return deva === 0 && beng / letters >= 0.4;
}

/** The instruction every AI call carries, first and last. */
export const languageRule = (language: string) =>
  `OUTPUT LANGUAGE: ${language} ONLY. Write every sentence and every text value in ${language}, even if the person wrote in another language or their report is in another language. The only words allowed in another script are medicine and supplement names, lab test abbreviations (e.g. HbA1c, TSH) and units.`;
