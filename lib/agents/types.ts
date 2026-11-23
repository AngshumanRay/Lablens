export type Flag = "low" | "high" | "critical_low" | "critical_high" | "abnormal" | "normal" | "unknown";
export type Significance = "normal" | "minor" | "needs_follow_up" | "urgent";
export type Strength = "strong" | "moderate" | "limited";

export interface PatientContext {
  age_years: number | null;
  sex: "male" | "female" | "unknown";
  known_conditions: string[];
  medications: string[];
}

export interface Finding {
  test_name: string;
  standard_name: string; // canonical lower-case key, e.g. "hemoglobin", "ldl cholesterol"
  loinc: string | null;
  category: string; // e.g. "blood count", "lipids", "thyroid"
  value: string;
  numeric_value: number | null;
  unit: string;
  reference_range: string;
  ref_low: number | null;
  ref_high: number | null;
  flag: Flag;
  date: string | null; // YYYY-MM-DD
  source_file: string;
}

export interface NarrativeFinding {
  source_file: string;
  section: string; // e.g. "Impression", "Ultrasound abdomen"
  text: string;
  significance: Significance;
}

export interface ResearchTopic {
  topic: string;
  pubmed_query: string;
  related_tests: string[];
}

export interface Extraction {
  documents: { source_file: string; report_type: string; report_date: string | null; facility: string | null }[];
  patient: PatientContext;
  findings: Finding[];
  narrative_findings: NarrativeFinding[];
  research_topics: ResearchTopic[];
  unreadable: string[];
}

export interface RedFlag {
  title: string;
  detail: string;
  severity: "urgent" | "soon";
  source: "rule" | "report";
}

export interface EvidenceSource {
  id: string; // E1, E2...
  pmid: string;
  title: string;
  journal: string;
  year: string;
  publication_types: string[];
  strength: Strength;
  design: string; // human label: "Clinical guideline", "Meta-analysis"...
  abstract: string;
  url: string;
  topic: string;
}

export interface Experience {
  id: string;
  created_at: string;
  topics: string[];
  age_band: string;
  sex: string;
  what_tried: string;
  outcome: "improved" | "no_change" | "worse" | "mixed";
  story: string;
  status: "pending" | "approved" | "rejected";
}

export interface ExperienceDigest {
  id: string; // X1, X2...
  topic: string;
  what_tried: string;
  outcome: Experience["outcome"];
  story: string;
  age_band: string;
  sex: string;
}

export interface TrendPoint { date: string; value: number }
export interface Trend {
  test: string;
  unit: string;
  points: TrendPoint[];
  change_pct: number;
  direction: "up" | "down" | "stable";
  ref_low: number | null;
  ref_high: number | null;
  comment?: string;
}

export interface Claim { text: string; source_ids: string[]; strength: Strength }

export interface BriefingSection {
  title: string;
  tests: string[];
  status: "normal" | "watch" | "act";
  explanation: string;
  possible_causes: string[];
  evidence: Claim[];
  levers: { action: string; expected_effect: string; source_ids: string[]; strength: Strength }[];
  experiences_summary: string | null;
  experience_ids: string[];
}

export interface Briefing {
  headline: string;
  overall_summary: string;
  sections: BriefingSection[];
  trend_comments: { test: string; comment: string }[];
  doctor_questions: string[];
  when_to_seek_care: string;
  glossary: { term: string; meaning: string }[];
}

export interface AnalysisResult {
  id: string;
  created_at: string;
  language: string;
  extraction: Extraction;
  red_flags: RedFlag[];
  trends: Trend[];
  evidence: EvidenceSource[];
  experiences: ExperienceDigest[];
  briefing: Briefing;
  critic_notes: string[];
  warnings: string[];
  model: string;
}

export type ProgressEvent =
  | { type: "progress"; stage: string; message: string }
  | { type: "result"; data: AnalysisResult }
  | { type: "error"; message: string };
