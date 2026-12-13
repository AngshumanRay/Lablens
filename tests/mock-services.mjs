// Offline stand-ins for Claude and the public research APIs, for end-to-end tests and demos.
// Every study, trial and title here is DEMO DATA and says so.
// Usage: node tests/mock-services.mjs 4010   then run the app with:
//   ANTHROPIC_BASE_URL=http://127.0.0.1:4010 LABLENS_EUTILS_BASE=http://127.0.0.1:4010/eutils
//   LABLENS_CTGOV_BASE=http://127.0.0.1:4010 LABLENS_MEDLINEPLUS_BASE=http://127.0.0.1:4010 LABLENS_ODS_BASE=http://127.0.0.1:4010
import http from "node:http";

const L = (body) => (/Hindi/.test(body) ? "hi" : /Bengali/.test(body) ? "bn" : "en");

const assess = {
  en: {
    urgency: "soon", urgency_reason: "Low iron stores with tiredness and hair loss should be checked by a doctor, but nothing suggests an emergency.",
    understood: ["Woman, 32", "Tired all the time for about 3 months", "Hair falling more than usual", "Breathless on stairs", "Report: haemoglobin 10.9 g/dL (low), ferritin 8 ng/mL (low)"],
    possibilities: [
      { name: "Iron deficiency anaemia", name_en: "Iron deficiency anemia", low: 55, high: 75, why_for: ["Ferritin 8 ng/mL is clearly low", "Haemoglobin 10.9 is below the range", "Tiredness, hair loss and breathlessness are typical"], why_against: ["Cause of iron loss not yet known"], confirm_with: ["Repeat CBC with ferritin", "Ask about heavy periods or stomach bleeding"], pubmed_query: "iron deficiency anemia women diagnosis" },
      { name: "Underactive thyroid", name_en: "Hypothyroidism", low: 8, high: 20, why_for: ["Tiredness and hair loss also fit"], why_against: ["Low ferritin already explains most symptoms"], confirm_with: ["TSH blood test"], pubmed_query: "hypothyroidism fatigue" },
      { name: "Vitamin B12 deficiency", name_en: "Vitamin B12 deficiency", low: 5, high: 15, why_for: ["Common in vegetarians"], why_against: ["Red cell size not reported"], confirm_with: ["Vitamin B12 level", "MCV on the blood count"], pubmed_query: "vitamin B12 deficiency fatigue" },
      { name: "Stress or low mood", name_en: "Depression", low: 4, high: 12, why_for: ["Long-lasting tiredness"], why_against: ["Blood results point elsewhere"], confirm_with: ["A conversation with a doctor"], pubmed_query: "depression fatigue" },
    ],
    helpers: [
      { name: "Iron tablets (prescribed)", name_en: "Iron supplementation", kind: "medical", for_what: "iron deficiency anaemia", pubmed_query: "iron supplementation fatigue women" },
      { name: "Iron-rich food with vitamin C", name_en: "Dietary iron", kind: "food", for_what: "iron stores", pubmed_query: "dietary iron vitamin C absorption" },
      { name: "Ashwagandha", name_en: "Ashwagandha", kind: "supplement", for_what: "stress and tiredness", pubmed_query: "ashwagandha stress fatigue randomized" },
      { name: "Biotin for hair", name_en: "Biotin", kind: "supplement", for_what: "hair loss", pubmed_query: "biotin hair loss" },
    ],
    next_steps: ["See a doctor this week and show this report", "Ask what is causing the iron loss", "Do not start iron tablets without a doctor's advice", "Recheck blood in 8–12 weeks after treatment starts"],
    ask_doctor: ["What is causing my low iron?", "Should my thyroid (TSH) and B12 be checked?", "How long until my iron is back to normal?"],
    clarify: ["Are your periods heavy or longer than 7 days?", "Do you eat meat, fish or eggs?"],
  },
  hi: {
    urgency: "soon", urgency_reason: "थकान और बाल झड़ने के साथ आयरन का कम भंडार डॉक्टर को दिखाना चाहिए, पर आपात स्थिति का कोई संकेत नहीं है।",
    understood: ["महिला, 32 वर्ष", "लगभग 3 महीने से हर समय थकान", "सामान्य से ज़्यादा बाल झड़ना", "सीढ़ियाँ चढ़ते समय साँस फूलना", "रिपोर्ट: हीमोग्लोबिन 10.9 g/dL (कम), फ़ेरिटिन 8 ng/mL (कम)"],
    possibilities: [
      { name: "आयरन की कमी से ख़ून की कमी (एनीमिया)", name_en: "Iron deficiency anemia", low: 55, high: 75, why_for: ["फ़ेरिटिन 8 ng/mL साफ़ तौर पर कम है", "हीमोग्लोबिन 10.9 सीमा से नीचे है", "थकान, बाल झड़ना और साँस फूलना इसके आम लक्षण हैं"], why_against: ["आयरन कम होने का कारण अभी पता नहीं"], confirm_with: ["फ़ेरिटिन के साथ CBC दोबारा", "ज़्यादा माहवारी या पेट से ख़ून जाने के बारे में पूछें"], pubmed_query: "iron deficiency anemia women diagnosis" },
      { name: "थायरॉइड का कम काम करना", name_en: "Hypothyroidism", low: 8, high: 20, why_for: ["थकान और बाल झड़ना इससे भी हो सकता है"], why_against: ["कम फ़ेरिटिन ज़्यादातर लक्षणों को पहले ही समझा देता है"], confirm_with: ["TSH ख़ून जाँच"], pubmed_query: "hypothyroidism fatigue" },
      { name: "विटामिन B12 की कमी", name_en: "Vitamin B12 deficiency", low: 5, high: 15, why_for: ["शाकाहारियों में आम"], why_against: ["रिपोर्ट में लाल कोशिकाओं का आकार नहीं है"], confirm_with: ["विटामिन B12 स्तर", "ब्लड काउंट में MCV"], pubmed_query: "vitamin B12 deficiency fatigue" },
      { name: "तनाव या उदासी", name_en: "Depression", low: 4, high: 12, why_for: ["लंबे समय से थकान"], why_against: ["ख़ून की रिपोर्ट दूसरी ओर इशारा करती है"], confirm_with: ["डॉक्टर से बातचीत"], pubmed_query: "depression fatigue" },
    ],
    helpers: [
      { name: "आयरन की गोलियाँ (डॉक्टर की सलाह से)", name_en: "Iron supplementation", kind: "medical", for_what: "आयरन की कमी से एनीमिया", pubmed_query: "iron supplementation fatigue women" },
      { name: "विटामिन C के साथ आयरन वाला भोजन", name_en: "Dietary iron", kind: "food", for_what: "आयरन भंडार", pubmed_query: "dietary iron vitamin C absorption" },
      { name: "अश्वगंधा (Ashwagandha)", name_en: "Ashwagandha", kind: "supplement", for_what: "तनाव और थकान", pubmed_query: "ashwagandha stress fatigue randomized" },
      { name: "बालों के लिए बायोटिन (Biotin)", name_en: "Biotin", kind: "supplement", for_what: "बाल झड़ना", pubmed_query: "biotin hair loss" },
    ],
    next_steps: ["इस हफ़्ते डॉक्टर को दिखाएँ और यह रिपोर्ट साथ ले जाएँ", "पूछें कि आयरन कम क्यों हो रहा है", "डॉक्टर की सलाह के बिना आयरन की गोलियाँ शुरू न करें", "इलाज शुरू होने के 8–12 हफ़्ते बाद ख़ून दोबारा जाँचें"],
    ask_doctor: ["मेरा आयरन कम क्यों है?", "क्या मेरा थायरॉइड (TSH) और B12 भी जाँचना चाहिए?", "आयरन सामान्य होने में कितना समय लगेगा?"],
    clarify: ["क्या आपकी माहवारी ज़्यादा या 7 दिन से लंबी होती है?", "क्या आप मांस, मछली या अंडा खाती हैं?"],
  },
};
assess.bn = assess.en;

const write = {
  en: { headline: "Your tiredness is most likely from low iron, and it is treatable.", summary: "Your ferritin (8) and haemoglobin (10.9) are both low, which fits iron deficiency anaemia. This commonly causes tiredness, hair fall and breathlessness. See a doctor this week to find the cause and start the right treatment.",
    helpers: [
      { name_en: "Iron supplementation", verdict: "helps", summary: "Demo data: trials show iron improves tiredness in women with low ferritin.", caution: "Can upset the stomach; take only as advised by a doctor.", source_ids: ["E1", "E2"] },
      { name_en: "Dietary iron", verdict: "may_help", summary: "Demo data: vitamin C with meals increases iron absorption, but food alone is slow to fix a deficiency.", caution: "", source_ids: ["E4"] },
      { name_en: "Ashwagandha", verdict: "may_help", summary: "Demo data: small trials suggest less stress; it does not treat low iron.", caution: "Avoid in pregnancy and with thyroid medicine unless a doctor agrees.", source_ids: ["E5"] },
      { name_en: "Biotin", verdict: "doesnt_help", summary: "Demo data: no good evidence it helps hair loss unless you lack biotin, and it can distort thyroid blood tests.", caution: "Stop biotin 2–3 days before thyroid tests.", source_ids: ["E7"] },
    ] },
  hi: { headline: "आपकी थकान का सबसे संभावित कारण आयरन की कमी है, और इसका इलाज हो सकता है।", summary: "आपका फ़ेरिटिन (8) और हीमोग्लोबिन (10.9) दोनों कम हैं, जो आयरन की कमी से एनीमिया से मेल खाता है। इससे अक्सर थकान, बाल झड़ना और साँस फूलना होता है। कारण जानने और सही इलाज शुरू करने के लिए इस हफ़्ते डॉक्टर को दिखाएँ।",
    helpers: [
      { name_en: "Iron supplementation", verdict: "helps", summary: "डेमो डेटा: ट्रायल दिखाते हैं कि कम फ़ेरिटिन वाली महिलाओं में आयरन से थकान कम होती है।", caution: "पेट ख़राब हो सकता है; केवल डॉक्टर की सलाह से लें।", source_ids: ["E1", "E2"] },
      { name_en: "Dietary iron", verdict: "may_help", summary: "डेमो डेटा: खाने के साथ विटामिन C आयरन का अवशोषण बढ़ाता है, पर केवल भोजन से कमी धीरे-धीरे दूर होती है।", caution: "", source_ids: ["E4"] },
      { name_en: "Ashwagandha", verdict: "may_help", summary: "डेमो डेटा: छोटे ट्रायल तनाव कम होने का संकेत देते हैं; यह आयरन की कमी का इलाज नहीं है।", caution: "गर्भावस्था में और थायरॉइड की दवा के साथ डॉक्टर की सहमति के बिना न लें।", source_ids: ["E5"] },
      { name_en: "Biotin", verdict: "doesnt_help", summary: "डेमो डेटा: बायोटिन की कमी न हो तो बाल झड़ने में मदद का अच्छा प्रमाण नहीं, और यह थायरॉइड जाँच को ग़लत कर सकता है।", caution: "थायरॉइड जाँच से 2–3 दिन पहले बायोटिन बंद करें।", source_ids: ["E7"] },
    ] },
};
write.bn = write.en;

const deep = {
  en: { overview: "Demo data. Iron tablets are the standard first treatment for iron deficiency anaemia. Most people feel less tired within a few weeks, while iron stores take about three months to refill.", key_points: ["Taking iron every other day may be absorbed as well as daily and cause fewer stomach problems (demo)", "Tea and coffee with meals reduce absorption", "The cause of iron loss must be found"], studies: [
      { source_id: "E1", finding: "Women with low ferritin who took iron reported less tiredness than those on placebo.", design: "Systematic review of randomised trials", participants: 1170, result: "positive" },
      { source_id: "E2", finding: "Iron improved fatigue scores after 12 weeks.", design: "Randomised trial", participants: 198, result: "positive" },
      { source_id: "E3", finding: "Benefit was unclear in women whose ferritin was normal.", design: "Randomised trial", participants: 90, result: "neutral" },
      { source_id: "E4", finding: "Side effects were mostly stomach upset; alternate-day dosing reduced them.", design: "Randomised trial", participants: 150, result: "mixed" } ],
    amounts_in_studies: "Demo data: studies used 60–120 mg of elemental iron per day or on alternate days, for 8–12 weeks.", safety: ["Stomach upset, constipation, dark stools"], avoid_if: ["You have a condition that causes iron overload"], interactions: ["Thyroid medicine and some antibiotics should be taken hours apart from iron"],
    people_say: null, experience_ids: [], official_plain: "Demo data: MedlinePlus explains that anaemia means your blood has fewer healthy red cells than normal, and that iron deficiency is the most common cause.", bottom_line: "Demo data: iron treatment works well for low iron; find the cause with your doctor.", confidence: "high", open_questions: ["Best dosing schedule for people with stomach side effects"] },
  hi: { overview: "डेमो डेटा। आयरन की कमी से एनीमिया का पहला मानक इलाज आयरन की गोलियाँ हैं। ज़्यादातर लोगों को कुछ हफ़्तों में कम थकान महसूस होती है, जबकि आयरन का भंडार भरने में लगभग तीन महीने लगते हैं।", key_points: ["हर दूसरे दिन आयरन लेना भी रोज़ जितना अवशोषित हो सकता है और पेट की तकलीफ़ कम करता है (डेमो)", "खाने के साथ चाय और कॉफ़ी अवशोषण घटाती हैं", "आयरन कम होने का कारण पता करना ज़रूरी है"], studies: [
      { source_id: "E1", finding: "कम फ़ेरिटिन वाली जिन महिलाओं ने आयरन लिया, उन्हें प्लेसीबो वालों से कम थकान हुई।", design: "रैंडमाइज़्ड ट्रायल की व्यवस्थित समीक्षा", participants: 1170, result: "positive" },
      { source_id: "E2", finding: "12 हफ़्ते बाद आयरन से थकान के अंक सुधरे।", design: "रैंडमाइज़्ड ट्रायल", participants: 198, result: "positive" },
      { source_id: "E3", finding: "सामान्य फ़ेरिटिन वाली महिलाओं में फ़ायदा स्पष्ट नहीं था।", design: "रैंडमाइज़्ड ट्रायल", participants: 90, result: "neutral" },
      { source_id: "E4", finding: "साइड इफ़ेक्ट ज़्यादातर पेट से जुड़े थे; हर दूसरे दिन लेने से कम हुए।", design: "रैंडमाइज़्ड ट्रायल", participants: 150, result: "mixed" } ],
    amounts_in_studies: "डेमो डेटा: अध्ययनों में रोज़ या हर दूसरे दिन 60–120 mg एलिमेंटल आयरन, 8–12 हफ़्ते तक इस्तेमाल हुआ।", safety: ["पेट ख़राब, क़ब्ज़, काला मल"], avoid_if: ["अगर आपको शरीर में आयरन ज़्यादा जमा होने की बीमारी है"], interactions: ["थायरॉइड की दवा और कुछ एंटीबायोटिक आयरन से कुछ घंटे अलग लें"],
    people_say: null, experience_ids: [], official_plain: "डेमो डेटा: MedlinePlus बताता है कि एनीमिया में ख़ून में स्वस्थ लाल कोशिकाएँ सामान्य से कम होती हैं, और आयरन की कमी इसका सबसे आम कारण है।", bottom_line: "डेमो डेटा: कम आयरन में आयरन का इलाज अच्छा काम करता है; कारण डॉक्टर के साथ पता करें।", confidence: "high", open_questions: ["पेट की तकलीफ़ वाले लोगों के लिए सबसे अच्छा तरीका"] },
};
deep.bn = deep.en;

const ex = {
  documents: [{ source_file: "blood-test.csv", report_type: "Blood count + iron", report_date: "2026-12-01", facility: null }],
  patient: { age_years: 32, sex: "female", known_conditions: [], medications: [] },
  findings: [
    { test_name: "Haemoglobin", standard_name: "hemoglobin", loinc: null, category: "blood count", value: "10.9", numeric_value: 10.9, unit: "g/dL", reference_range: "12.0-15.5", ref_low: 12, ref_high: 15.5, flag: "low", date: "2026-12-01", source_file: "blood-test.csv" },
    { test_name: "Ferritin", standard_name: "ferritin", loinc: null, category: "iron", value: "8", numeric_value: 8, unit: "ng/mL", reference_range: "15-150", ref_low: 15, ref_high: 150, flag: "low", date: "2026-12-01", source_file: "blood-test.csv" },
    { test_name: "TSH", standard_name: "tsh", loinc: null, category: "thyroid", value: "2.1", numeric_value: 2.1, unit: "mIU/L", reference_range: "0.4-4.0", ref_low: 0.4, ref_high: 4, flag: "normal", date: "2026-12-01", source_file: "blood-test.csv" },
  ],
  narrative_findings: [], research_topics: [], unreadable: [],
};
// Medicine question scenario (English)
const telmaAssess = {
  urgency: "routine", urgency_reason: "A question about a regular blood-pressure medicine; nothing urgent.",
  understood: ["Asking about Telma 40", "Telma 40 contains telmisartan 40 mg, a blood-pressure medicine"],
  possibilities: [],
  helpers: [
    { name: "Telma 40 (telmisartan)", name_en: "Telmisartan", kind: "medicine", for_what: "high blood pressure", pubmed_query: "telmisartan hypertension" },
    { name: "Cutting down salt", name_en: "Salt reduction", kind: "food", for_what: "blood pressure", pubmed_query: "salt reduction blood pressure" },
    { name: "Regular walking", name_en: "Aerobic exercise", kind: "lifestyle", for_what: "blood pressure", pubmed_query: "aerobic exercise blood pressure" },
  ],
  next_steps: ["Take it at the same time every day", "Check your BP at home and note the readings", "Ask your doctor before adding potassium supplements or painkillers like ibuprofen"],
  ask_doctor: ["What BP should I aim for?", "Do I need a kidney and potassium blood test?", "What should I do if I feel dizzy?"],
  clarify: [],
};
const telmaWrite = { headline: "Telma 40 is a common blood-pressure medicine (telmisartan).", summary: "Telmisartan relaxes blood vessels to lower blood pressure. It must not be taken in pregnancy, and some painkillers and potassium supplements can cause problems with it. Keep taking it as prescribed and ask your doctor before adding anything new.",
  helpers: [
    { name_en: "Telmisartan", verdict: "helps", summary: "Demo data: large trials show it lowers blood pressure and reduces heart and stroke risk.", caution: "Not for use in pregnancy.", source_ids: ["E1", "E2"] },
    { name_en: "Salt reduction", verdict: "helps", summary: "Demo data: eating less salt lowers blood pressure, more in people who already have high BP.", caution: "", source_ids: ["E3"] },
    { name_en: "Aerobic exercise", verdict: "helps", summary: "Demo data: 30 minutes of brisk walking most days lowers blood pressure.", caution: "", source_ids: ["E4"] },
  ] };
const drugDeep = { overview: "Demo data. Telmisartan belongs to a group of blood-pressure medicines called angiotensin receptor blockers (ARBs). It relaxes blood vessels so the heart pumps more easily. Telma is an Indian brand; in the US the same medicine is sold as Micardis.", key_points: ["Usually taken once a day", "Can raise potassium levels, so doctors check blood tests", "Dizziness when standing up is common at first"], studies: [
    { source_id: "E1", finding: "Telmisartan lowered blood pressure as well as other ARBs.", design: "Meta-analysis", participants: 9000, result: "positive" },
    { source_id: "E2", finding: "Reduced heart attacks and strokes in high-risk patients.", design: "Randomised trial", participants: 25620, result: "positive" } ],
  amounts_in_studies: null, safety: ["Dizziness, tiredness, back pain"], avoid_if: ["Pregnancy or planning pregnancy", "Severe liver problems"], interactions: ["Potassium supplements and salt substitutes can raise potassium too high", "Painkillers like ibuprofen can reduce its effect and strain the kidneys", "Lithium levels may rise"],
  people_say: null, experience_ids: [], official_plain: "Demo data: the official US label says telmisartan treats high blood pressure and lowers heart risk, carries a serious warning against use in pregnancy, and lists interactions with lithium, painkillers and potassium.", bottom_line: "Demo data: an effective, widely used BP medicine; avoid in pregnancy and check with your doctor before adding painkillers or potassium.", confidence: "high", open_questions: [] };

const pick = (set, body) => {
  if (set === "assess" && /Telma/.test(body)) return telmaAssess;
  if (set === "write_answer" && /Telmisartan/.test(body)) return telmaWrite;
  if (set === "explain_topic" && /"fda_label":\{/.test(body)) return drugDeep;
  return null;
};
const tools = { assess, write_answer: write, explain_topic: deep, record_findings: { en: ex, hi: ex, bn: ex } };

/* ---------- research APIs ---------- */
const PAPERS = [
  ["101", "Demo study: iron supplementation for fatigue in women with low ferritin — a systematic review", "Meta-Analysis"],
  ["102", "Demo study: 12-week trial of oral iron and fatigue", "Randomized Controlled Trial"],
  ["103", "Demo study: iron in non-anaemic women with normal ferritin", "Randomized Controlled Trial"],
  ["104", "Demo study: vitamin C and dietary iron absorption", "Randomized Controlled Trial"],
  ["105", "Demo study: ashwagandha root extract and perceived stress", "Randomized Controlled Trial"],
  ["106", "Demo study: thyroid function and tiredness", "Review"],
  ["107", "Demo study: biotin and hair loss — a review of the evidence", "Systematic Review"],
];
let cursor = 0;
const article = ([pmid, title, type]) => `<PubmedArticle><MedlineCitation><PMID Version="1">${pmid}</PMID><Article><Journal><JournalIssue><PubDate><Year>2024</Year></PubDate></JournalIssue><ISOAbbreviation>Demo J</ISOAbbreviation></Journal><ArticleTitle>${title}</ArticleTitle><Abstract><AbstractText>Demo abstract for offline testing.</AbstractText></Abstract><PublicationTypeList><PublicationType>${type}</PublicationType></PublicationTypeList></Article></MedlineCitation></PubmedArticle>`;

function research(url, res) {
  const u = new URL(url, "http://x");
  if (u.pathname.endsWith("/esearch.fcgi")) {
    if (u.searchParams.get("retmax") === "0") return send(res, "application/json", { esearchresult: { count: String(3 + (u.searchParams.get("term").length % 9)) } });
    const n = Number(u.searchParams.get("retmax") || 3);
    const ids = Array.from({ length: Math.min(n, 2) }, () => PAPERS[cursor++ % PAPERS.length][0]);
    return send(res, "application/json", { esearchresult: { idlist: ids } });
  }
  if (u.pathname.endsWith("/efetch.fcgi")) {
    const ids = (u.searchParams.get("id") || "").split(",");
    return send(res, "text/xml", `<PubmedArticleSet>${PAPERS.filter((p) => ids.includes(p[0])).map(article).join("")}</PubmedArticleSet>`);
  }
  if (u.pathname === "/api/v2/studies") return send(res, "application/json", { studies: [
    { protocolSection: { identificationModule: { nctId: "NCT00000001", briefTitle: "Demo trial: alternate-day oral iron in young women" }, statusModule: { overallStatus: "RECRUITING" }, designModule: { phases: ["PHASE4"], enrollmentInfo: { count: 240 } } } },
    { protocolSection: { identificationModule: { nctId: "NCT00000002", briefTitle: "Demo trial: iron and fatigue in non-anaemic women" }, statusModule: { overallStatus: "COMPLETED" }, designModule: { phases: ["PHASE3"], enrollmentInfo: { count: 198 } } }, hasResults: true },
  ] });
  if (u.pathname === "/ws/query") return send(res, "text/xml", `<nlmSearchResult><list><document url="https://medlineplus.gov/irondeficiencyanemia.html"><content name="title">Iron deficiency anemia (demo)</content><content name="FullSummary">&lt;p&gt;Demo summary of anaemia from iron deficiency.&lt;/p&gt;</content></document></list></nlmSearchResult>`);
  if (u.pathname === "/drug/label.json") return send(res, "application/json", { results: [{ set_id: "demo-set", openfda: { brand_name: ["DEMO BRAND"], generic_name: ["TELMISARTAN"] }, boxed_warning: ["Demo: fetal toxicity warning."], indications_and_usage: ["Demo: treatment of high blood pressure."], drug_interactions: ["Demo: lithium levels may rise."] }] });
  if (u.pathname === "/api/") return send(res, "text/xml", `<Factsheet><Title>Iron (demo)</Title><Content><![CDATA[<p>Demo NIH fact sheet text about iron, long enough to be used as an official summary in the offline demo.</p>]]></Content></Factsheet>`);
  return false;
}

function send(res, type, body) {
  res.writeHead(200, { "Content-Type": type });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
  return true;
}

const port = Number(process.argv[2] || 4010);
http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.method === "GET" && research(req.url, res)) return;
    const parsed = JSON.parse(body || "{}");
    const name = parsed.tool_choice?.name;
    if (!name) { // plain chat message
      const reply = /Hindi/.test(parsed.system || "") ? "• पालक, दाल और गुड़ में आयरन होता है (डेमो)।" : "• Spinach, lentils and jaggery are rich in iron (chat reply (demo)).";
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      const ev = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      ev("message_start", { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: parsed.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
      ev("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
      ev("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: reply } });
      ev("content_block_stop", { type: "content_block_stop", index: 0 });
      ev("message_delta", { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } });
      ev("message_stop", { type: "message_stop" });
      return res.end();
    }
    const set = tools[name];
    const input = pick(name, body) ?? (set ? set[L(body)] : {});
    console.log(`[mock] ${name ?? req.url} ${L(body)}`);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    const ev = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    ev("message_start", { type: "message_start", message: { id: "msg_mock", type: "message", role: "assistant", model: parsed.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } });
    ev("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "toolu_mock", name, input: {} } });
    ev("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } });
    ev("content_block_stop", { type: "content_block_stop", index: 0 });
    ev("message_delta", { type: "message_delta", delta: { stop_reason: "tool_use", stop_sequence: null }, usage: { output_tokens: 50 } });
    ev("message_stop", { type: "message_stop" });
    res.end();
  });
}).listen(port, () => console.log(`[mock] listening on ${port}`));
