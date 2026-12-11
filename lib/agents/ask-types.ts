import type { EvidenceSource, Finding, RedFlag, Strength } from "./types";
import type { Trial } from "../sources/trials";
import type { OfficialSummary } from "../sources/official";
import type { DrugLabel } from "../sources/fda";

export type Urgency = "emergency" | "today" | "soon" | "routine" | "self_care";
export const URGENCY_ORDER: Urgency[] = ["self_care", "routine", "soon", "today", "emergency"];
export const urgencyRank = (u: Urgency) => URGENCY_ORDER.indexOf(u);

export interface Possibility {
  name: string; // in the user's language
  name_en: string; // English name, for searching
  low: number; mid: number; high: number; // percent, already normalised
  why_for: string[];
  why_against: string[];
  confirm_with: string[];
}

export type Verdict = "helps" | "may_help" | "unclear" | "doesnt_help" | "avoid";
export type HelperKind = "supplement" | "medicine" | "lifestyle" | "food" | "medical";

export interface Helper {
  name: string;
  name_en: string;
  kind: HelperKind;
  for_what: string;
  verdict: Verdict;
  summary: string;
  caution: string;
  strength: Strength; // from the best study design actually found
  reviews: number; // count of systematic reviews / meta-analyses on PubMed
  trials: number; // count of randomised trials on PubMed
  source_ids: string[];
}

export interface Answer {
  id: string;
  created_at: string;
  lang: string;
  question: string;
  urgency: Urgency;
  urgency_reason: string;
  urgency_from_rules: boolean;
  headline: string;
  summary: string;
  understood: string[];
  possibilities: Possibility[];
  other: number;
  helpers: Helper[];
  next_steps: string[];
  ask_doctor: string[];
  clarify: string[];
  findings: Finding[];
  red_flags: RedFlag[];
  sources: EvidenceSource[];
  warnings: string[];
}

export interface StudyCard { source_id: string; finding: string; design: string; participants: number | null; result: "positive" | "negative" | "mixed" | "neutral" }

export interface DeepDive {
  topic: string;
  kind: "condition" | "helper" | "drug";
  overview: string;
  key_points: string[];
  studies: StudyCard[];
  amounts_in_studies: string | null;
  safety: string[];
  avoid_if: string[];
  interactions: string[];
  people_say: string | null;
  experience_ids: string[];
  official_plain: string | null;
  bottom_line: string;
  confidence: "high" | "medium" | "low";
  open_questions: string[];
  sources: EvidenceSource[];
  trials: Trial[];
  official: OfficialSummary[];
  label: DrugLabel | null;
  experiences: { id: string; story: string; what_tried: string; outcome: string; age_band: string }[];
  links: { label: string; url: string }[];
  warnings: string[];
}
