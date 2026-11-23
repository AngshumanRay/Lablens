/**
 * Emergency warning signs that skip the AI entirely. Keys map to i18n "sym.red.<key>".
 * Based on widely used public guidance (heart attack, stroke "BE FAST", sepsis, anaphylaxis,
 * severe dehydration, pregnancy danger signs, suicidal crisis).
 */
export const EMERGENCY_SIGNS = [
  "chest_pain",
  "breathing",
  "stroke",
  "unconscious",
  "seizure",
  "bleeding",
  "allergy",
  "confusion",
  "poison",
  "pregnancy",
  "child_danger",
  "suicide",
] as const;
export type EmergencySign = (typeof EMERGENCY_SIGNS)[number];

export type Country = "IN" | "BD";

/** Emergency numbers. Keys map to i18n "em.num.<key>". */
export const EMERGENCY_NUMBERS: Record<Country, { key: string; number: string }[]> = {
  IN: [
    { key: "all", number: "112" },
    { key: "ambulance", number: "108" },
    { key: "mother_child", number: "102" },
    { key: "mental", number: "14416" },
    { key: "women", number: "181" },
    { key: "child", number: "1098" },
  ],
  BD: [
    { key: "all", number: "999" },
    { key: "health_line", number: "16263" },
    { key: "women_child", number: "109" },
  ],
};
