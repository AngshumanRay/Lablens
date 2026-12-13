import { languageRule } from "../i18n/script";
import { S, structuredCall } from "./claude";

export type Urgency = "emergency" | "today" | "soon" | "self_care";
export const URGENCY_RANK: Record<Urgency, number> = { self_care: 0, soon: 1, today: 2, emergency: 3 };

export interface TriageInput {
  language: string;
  age?: number | null;
  sex?: string;
  pregnant?: boolean;
  conditions?: string[];
  medications?: string[];
  allergies?: string[];
  symptoms: string;
  duration: string;
  severity: number; // 1-10
  answers?: { question: string; answer: string }[];
}

export interface TriageResult {
  urgency: Urgency;
  summary: string;
  reasons: string[];
  possible_causes: { name: string; note: string; kind: "common" | "less_common" | "serious_to_rule_out" }[];
  self_care: string[];
  warning_signs: string[];
  doctor_type: string;
  questions_for_doctor: string[];
  follow_up_questions: string[];
}

const schema = S.obj({
  urgency: S.enum(["emergency", "today", "soon", "self_care"], "emergency = go to emergency / call ambulance now; today = see a doctor within 24 h; soon = book a doctor in the next few days; self_care = home care is reasonable while watching for warning signs"),
  summary: S.str("one or two sentences restating what the person described"),
  reasons: S.arr(S.str(), "why this urgency level was chosen"),
  possible_causes: S.arr(S.obj({
    name: S.str(),
    note: S.str("one short sentence, no certainty"),
    kind: S.enum(["common", "less_common", "serious_to_rule_out"]),
  }), "2-5 conditions a doctor would commonly consider; these are possibilities, not a diagnosis"),
  self_care: S.arr(S.str(), "safe, general home-care steps; no prescription medicines; no doses"),
  warning_signs: S.arr(S.str(), "specific signs that mean: go to emergency now"),
  doctor_type: S.str("which kind of doctor or service, e.g. 'general physician', 'gynaecologist', 'emergency department'"),
  questions_for_doctor: S.arr(S.str()),
  follow_up_questions: S.arr(S.str(), "0-4 short questions whose answers would most change the advice; empty if already clear"),
});

const SYSTEM = `You are the symptom-guidance agent of a health app used mainly in India and Bangladesh.
You help people decide HOW URGENTLY and WHERE to get care. You do not diagnose and you do not prescribe.
Rules:
- When in doubt, choose the MORE urgent level. Under-triage is the worst error you can make.
- Choose "emergency" for any sign of: heart attack, stroke, severe breathing difficulty, sepsis, anaphylaxis, severe bleeding, seizure, loss of consciousness, severe dehydration, suicidal intent, pregnancy danger signs (bleeding, severe headache with swelling, reduced baby movements, fits), danger signs in infants (not feeding, lethargy, fast breathing, fever under 3 months).
- Consider local context: dengue, malaria, typhoid, TB and heat illness are common; mention when relevant.
- Never give medicine names with doses. You may say "paracetamol is commonly used for fever; ask a pharmacist about the right dose" style general information only.
- Children, pregnancy, older adults (65+), and people with diabetes, heart, kidney or immune problems lower the threshold for seeing a doctor.
- Write everything in the requested language, simply, as if to a worried family member.`;

export async function triage(input: TriageInput): Promise<TriageResult> {
  const out = await structuredCall<TriageResult>({
    system: `${languageRule(input.language)}\n\n${SYSTEM}\n\n${languageRule(input.language)}`,
    content: [{ type: "text", text: `Write in: ${input.language}\n\n${JSON.stringify({ ...input, language: undefined })}` }],
    toolName: "give_guidance",
    toolDescription: "Return care guidance for the described symptoms.",
    schema,
    maxTokens: 6000,
  });
  // Deterministic floor: high severity or vulnerable groups never get "self_care" alone.
  const vulnerable = (input.age != null && (input.age < 1 || input.age >= 75)) || input.pregnant;
  if (out.urgency === "self_care" && (input.severity >= 8 || vulnerable)) out.urgency = "soon";
  if (input.severity >= 9 && URGENCY_RANK[out.urgency] < URGENCY_RANK.today) out.urgency = "today";
  out.follow_up_questions = (out.follow_up_questions ?? []).slice(0, 4);
  return out;
}
