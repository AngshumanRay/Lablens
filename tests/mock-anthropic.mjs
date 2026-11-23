// Mock of the Anthropic Messages API (streaming, tool_use) for offline end-to-end tests.
// Usage: node tests/mock-anthropic.mjs 4010   then run the app with ANTHROPIC_BASE_URL=http://127.0.0.1:4010
import http from "node:http";

const extraction = {
  documents: [{ source_file: "labs.csv", report_type: "CBC + iron studies", report_date: "2026-11-01", facility: null }],
  patient: { age_years: 34, sex: "female", known_conditions: [], medications: [] },
  findings: [
    { test_name: "Haemoglobin", standard_name: "hemoglobin", loinc: "718-7", category: "blood count", value: "10.9", numeric_value: 10.9, unit: "g/dL", reference_range: "12.0-15.5", ref_low: 12, ref_high: 15.5, flag: "low", date: "2026-11-01", source_file: "labs.csv" },
    { test_name: "Haemoglobin", standard_name: "hemoglobin", loinc: "718-7", category: "blood count", value: "12.4", numeric_value: 12.4, unit: "g/dL", reference_range: "12.0-15.5", ref_low: 12, ref_high: 15.5, flag: "normal", date: "2025-11-01", source_file: "labs.csv" },
    { test_name: "Ferritin", standard_name: "ferritin", loinc: null, category: "iron", value: "8", numeric_value: 8, unit: "ng/mL", reference_range: "15-150", ref_low: 15, ref_high: 150, flag: "low", date: "2026-11-01", source_file: "labs.csv" },
    { test_name: "Potassium", standard_name: "potassium", loinc: null, category: "electrolytes", value: "6.6", numeric_value: 6.6, unit: "mmol/L", reference_range: "3.5-5.1", ref_low: 3.5, ref_high: 5.1, flag: "high", date: "2026-11-01", source_file: "labs.csv" },
  ],
  narrative_findings: [],
  research_topics: [{ topic: "Iron deficiency anaemia", pubmed_query: "\"Anemia, Iron-Deficiency\"[Mesh] AND therapy", related_tests: ["hemoglobin", "ferritin"] }],
  unreadable: [],
};

const briefing = {
  headline: "Your iron is low and your potassium needs checking today.",
  overall_summary: "Your haemoglobin and ferritin are low, a pattern often seen with low iron. Your potassium is high.",
  sections: [{
    title: "Low iron stores", tests: ["Haemoglobin", "Ferritin"], status: "act",
    explanation: "Ferritin shows your stored iron. Yours is 8 ng/mL, below the lab range.",
    possible_causes: ["Heavy periods", "Low dietary iron"],
    evidence: [{ text: "Invented claim that must be removed", source_ids: ["E5"], strength: "strong" }],
    levers: [{ action: "Ask your doctor about an iron plan", expected_effect: "Restores iron stores", source_ids: [], strength: "moderate" }],
    experiences_summary: null, experience_ids: [],
  }],
  trend_comments: [{ test: "Haemoglobin", comment: "Dropped over the past year." }],
  doctor_questions: ["What is causing my low iron?", "Should my potassium be repeated today?"],
  when_to_seek_care: "Your potassium is high: contact a doctor today.",
  glossary: [{ term: "Ferritin", meaning: "A protein that stores iron." }],
};

const triage = {
  en: { urgency: "today", summary: "Fever for 3 days with body ache and pain behind the eyes.", reasons: ["Fever lasting 3 days with eye pain can be dengue, which needs a blood test.", "Dengue is common at this time of year."], possible_causes: [{ name: "Dengue", note: "Common in monsoon; needs a platelet count.", kind: "common" }, { name: "Viral fever", note: "Usually settles in a few days.", kind: "common" }, { name: "Malaria", note: "Needs a blood test to rule out.", kind: "serious_to_rule_out" }], self_care: ["Drink plenty of fluids (ORS, coconut water)", "Rest", "Paracetamol is commonly used for fever; ask a pharmacist about the right dose. Avoid ibuprofen and aspirin until dengue is ruled out."], warning_signs: ["Bleeding gums or nose, or black stools", "Severe stomach pain or repeated vomiting", "Feeling very drowsy or restless"], doctor_type: "General physician", questions_for_doctor: ["Should I get a dengue NS1 / platelet test?", "How often should my platelets be checked?"], follow_up_questions: ["Do you have a rash?", "Any bleeding from gums or nose?"] },
  hi: { urgency: "today", summary: "3 दिन से बुख़ार, बदन दर्द और आँखों के पीछे दर्द।", reasons: ["3 दिन का बुख़ार और आँखों में दर्द डेंगू हो सकता है, जिसके लिए ख़ून की जाँच ज़रूरी है।"], possible_causes: [{ name: "डेंगू", note: "बरसात में आम; प्लेटलेट जाँच ज़रूरी।", kind: "common" }, { name: "मलेरिया", note: "ख़ून की जाँच से ख़ारिज करना ज़रूरी।", kind: "serious_to_rule_out" }], self_care: ["ख़ूब पानी, ORS, नारियल पानी पिएँ", "आराम करें"], warning_signs: ["मसूड़ों या नाक से ख़ून, या काला मल", "पेट में तेज़ दर्द या बार-बार उल्टी"], doctor_type: "जनरल फ़िज़िशियन", questions_for_doctor: ["क्या मुझे डेंगू NS1 / प्लेटलेट जाँच करानी चाहिए?"], follow_up_questions: ["क्या शरीर पर दाने हैं?"] },
  bn: { urgency: "today", summary: "৩ দিন ধরে জ্বর, গা ব্যথা আর চোখের পেছনে ব্যথা।", reasons: ["৩ দিনের জ্বর ও চোখে ব্যথা ডেঙ্গি হতে পারে, যার জন্য রক্ত পরীক্ষা দরকার।"], possible_causes: [{ name: "ডেঙ্গি", note: "বর্ষায় সাধারণ; প্লেটলেট পরীক্ষা দরকার।", kind: "common" }, { name: "ম্যালেরিয়া", note: "রক্ত পরীক্ষা করে বাদ দেওয়া দরকার।", kind: "serious_to_rule_out" }], self_care: ["প্রচুর পানি, ORS, ডাবের পানি খান", "বিশ্রাম নিন"], warning_signs: ["মাড়ি বা নাক থেকে রক্ত, বা কালো পায়খানা", "পেটে তীব্র ব্যথা বা বারবার বমি"], doctor_type: "জেনারেল ফিজিশিয়ান", questions_for_doctor: ["আমার কি ডেঙ্গি NS1 / প্লেটলেট পরীক্ষা করা উচিত?"], follow_up_questions: ["গায়ে কি র‍্যাশ আছে?"] },
};

const meds = {
  medicines: [
    { name_as_written: "Glycomet GP 1", generic_name: "Metformin 500 mg + Glimepiride 1 mg", strength: "", instructions_as_written: "1-0-1 after food", plain_instructions: "1 tablet morning and 1 at night, after food", used_for: "Type 2 diabetes", how_to_take: ["Take after meals to reduce stomach upset"], common_side_effects: ["Stomach upset", "Low sugar (shaky, sweaty)"], get_help_if: ["Very low sugar that does not improve with sugar or juice"], cautions: ["Do not skip meals"], schedule: { times: ["08:00", "21:00"], food: "after_food", days: null } },
    { name_as_written: "Telma 40", generic_name: "Telmisartan 40 mg", strength: "40 mg", instructions_as_written: "1-0-0", plain_instructions: "1 tablet in the morning", used_for: "High blood pressure", how_to_take: ["Same time every day"], common_side_effects: ["Dizziness"], get_help_if: ["Swelling of face or lips"], cautions: ["Not for use in pregnancy"], schedule: { times: ["08:00"], food: "any", days: null } },
  ],
  interactions: [{ medicines: ["Telma 40", "Pregnancy"], concern: "Telmisartan should not be used in pregnancy.", severity: "major" }],
  pharmacist_questions: ["Should I check my sugar at home while on Glycomet GP?"],
  unreadable: [],
};

const responses = {
  give_guidance: (body) => triage[/Hindi/.test(body) ? "hi" : /Bengali/.test(body) ? "bn" : "en"],
  explain_medicines: () => meds,
  record_findings: extraction,
  write_briefing: briefing,
  return_checked_briefing: { issues: ["Removed an unsupported strength label."], briefing },
};

const port = Number(process.argv[2] || 4010);
http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const parsed = JSON.parse(body || "{}");
    const name = parsed.tool_choice?.name;
    const r = responses[name];
    const input = typeof r === "function" ? r(body) : r ?? {};
    console.log(`[mock] ${req.method} ${req.url} tool=${name} blocks=${parsed.messages?.[0]?.content?.length}`);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    send("message_start", { type: "message_start", message: { id: "msg_mock", type: "message", role: "assistant", model: parsed.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } });
    send("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "toolu_mock", name, input: {} } });
    send("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } });
    send("content_block_stop", { type: "content_block_stop", index: 0 });
    send("message_delta", { type: "message_delta", delta: { stop_reason: "tool_use", stop_sequence: null }, usage: { output_tokens: 50 } });
    send("message_stop", { type: "message_stop" });
    res.end();
  });
}).listen(port, () => console.log(`[mock] listening on ${port}`));
