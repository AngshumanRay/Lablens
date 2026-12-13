import type { IngestedPart } from "../ingest";
import { languageRule } from "../i18n/script";
import { S, structuredCall, type ContentBlock } from "./claude";
import { partsToContent } from "./extract";

export interface MedicineInfo {
  name_as_written: string;
  generic_name: string;
  strength: string;
  instructions_as_written: string;
  plain_instructions: string;
  used_for: string;
  how_to_take: string[];
  common_side_effects: string[];
  get_help_if: string[];
  cautions: string[];
  schedule: { times: string[]; food: "before_food" | "after_food" | "with_food" | "any" | "unknown"; days: number | null } | null;
}

export interface MedicineReport {
  medicines: MedicineInfo[];
  interactions: { medicines: string[]; concern: string; severity: "major" | "moderate" | "minor" }[];
  pharmacist_questions: string[];
  unreadable: string[];
}

const schema = S.obj({
  medicines: S.arr(S.obj({
    name_as_written: S.str("brand/name exactly as written or typed"),
    generic_name: S.str("active ingredient(s); '' if unknown — never guess a brand you cannot read"),
    strength: S.str("e.g. '500 mg' if written, else ''"),
    instructions_as_written: S.str("verbatim instructions from the prescription, e.g. '1-0-1 x 5 days after food'; '' if none"),
    plain_instructions: S.str("those instructions explained simply, e.g. '1 tablet in the morning and 1 at night, after food, for 5 days'. ONLY from what is written; '' if nothing written"),
    used_for: S.str("what this medicine is commonly used for"),
    how_to_take: S.arr(S.str(), "general tips, e.g. 'swallow whole', 'finish the full course for antibiotics'"),
    common_side_effects: S.arr(S.str()),
    get_help_if: S.arr(S.str(), "serious side effects that need a doctor promptly"),
    cautions: S.arr(S.str(), "e.g. avoid alcohol, pregnancy caution, drowsiness"),
    schedule: {
      anyOf: [
        { type: "null" },
        S.obj({
          times: S.arr(S.str(), "24-h HH:MM; map morning=08:00, afternoon=14:00, evening=18:00, night=21:00, bedtime=22:00"),
          food: S.enum(["before_food", "after_food", "with_food", "any", "unknown"]),
          days: S.num("course length in days if written"),
        }),
      ],
      description: "ONLY if the prescription states how often (e.g. 1-0-1, BD, TDS, OD, HS). null when typed by the user without instructions.",
    },
  })),
  interactions: S.arr(S.obj({
    medicines: S.arr(S.str()),
    concern: S.str(),
    severity: S.enum(["major", "moderate", "minor"]),
  }), "clinically meaningful interactions between these medicines, the person's conditions or allergies; empty if none known"),
  pharmacist_questions: S.arr(S.str(), "3-5 useful questions to ask the pharmacist or doctor"),
  unreadable: S.arr(S.str(), "anything on the prescription you could not read reliably"),
});

const SYSTEM = `You are the medicine-explainer agent of a health app used in India and Bangladesh.
You read prescriptions (often handwritten, using Indian notation like 1-0-1, OD, BD, TDS, QID, HS, SOS, AC/PC) and typed medicine names, then explain each medicine.
Rules:
- Never invent or change a dose. Report instructions only as written. If handwriting is unclear, say so in "unreadable" rather than guessing — a wrong medicine name can harm someone.
- Many Indian brands combine ingredients; list all active ingredients when you are confident.
- Do not tell anyone to start, stop or change a medicine. Point them to their doctor or pharmacist.
- Flag allergy conflicts with the person's listed allergies as "major" interactions.
- Do not copy patient or doctor names, phone numbers or registration numbers.
- Write in the requested language, simply. Keep medicine names in their original (Latin) spelling.`;

export async function explainMedicines(opts: {
  language: string;
  names: string[];
  parts: IngestedPart[];
  profile: { age?: number | null; sex?: string; pregnant?: boolean; conditions?: string[]; allergies?: string[] };
}): Promise<MedicineReport> {
  const content: ContentBlock[] = [
    ...partsToContent(opts.parts),
    {
      type: "text",
      text: `Write in: ${opts.language}\nMedicines typed by the user: ${opts.names.join(", ") || "none"}\nPerson: ${JSON.stringify(opts.profile)}\nExplain every medicine on the prescription(s) and in the typed list.`,
    },
  ];
  const out = await structuredCall<MedicineReport>({
    system: `${languageRule(opts.language)}\n\n${SYSTEM}\n\n${languageRule(opts.language)}`,
    content,
    toolName: "explain_medicines",
    toolDescription: "Return an explanation of each medicine and any interactions.",
    schema,
    maxTokens: 16000,
  });
  out.medicines ??= [];
  out.interactions ??= [];
  out.pharmacist_questions ??= [];
  out.unreadable ??= [];
  for (const m of out.medicines) {
    if (m.schedule) m.schedule.times = (m.schedule.times ?? []).filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t));
  }
  return out;
}
