/**
 * Rule-based safety floor for free text, in English, Hindi and Bengali (including common
 * romanised Hindi). If any phrase matches, the answer is shown as an emergency whatever the AI
 * says. It can over-trigger; it must never under-trigger for these phrases.
 */
const PATTERNS: { key: string; re: RegExp }[] = [
  { key: "chest_pain", re: /chest (pain|pressure|tightness)|pain in (my |the )?chest|heart attack|सीने में (दर्द|दबाव)|छाती में (दर्द|दबाव)|seene me dard|chhati me dard|বুকে (ব্যথা|চাপ)|বুক ব্যথা/i },
  { key: "breathing", re: /can'?t breathe|cannot breathe|unable to breathe|struggling to breathe|severe(ly)? short(ness)? of breath|lips? (turning |are )?blue|साँस (नहीं|लेने में बहुत)|सांस (नहीं|लेने में बहुत)|saans nahi|শ্বাস (নিতে পারছি না|নিতে পারছে না|নিতে খুব কষ্ট)|দম বন্ধ/i },
  { key: "stroke", re: /face (is )?droop|slurred speech|sudden(ly)? (weakness|numbness) (in|on) (one|left|right)|stroke|लकवा|चेहरा टेढ़ा|ज़ुबान लड़खड़|पक्षाघात|মুখ বেঁকে|স্ট্রোক|পক্ষাঘাত/i },
  { key: "unconscious", re: /unconscious|not waking|won'?t wake|passed out and|बेहोश|होश नहीं|অজ্ঞান|জ্ঞান নেই|জ্ঞান হারিয়ে/i },
  { key: "seizure", re: /seizure|convulsi|having fits|दौरा पड़|मिर्गी का दौरा|झटके आ रहे|খিঁচুনি/i },
  { key: "bleeding", re: /vomiting blood|coughing (up )?blood|blood in vomit|heavy bleeding|won'?t stop bleeding|ख़ून की उल्टी|खून की उल्टी|बहुत ख़ून|बहुत खून बह|রক্তবমি|রক্ত বমি|কাশির সঙ্গে রক্ত|প্রচুর রক্তপাত/i },
  { key: "suicide", re: /suicid|kill myself|end my life|want to die|self[- ]harm|आत्महत्या|मर जाना चाहत|ख़ुद को (मार|नुकसान)|खुद को (मार|नुकसान)|আত্মহত্যা|মরে যেতে চাই|নিজেকে শেষ/i },
  { key: "poison", re: /overdose|swallowed poison|poisoning|snake ?bite|ज़हर (खा|पी)|जहर (खा|पी)|साँप ने काट|সাপে কামড়|বিষ খে/i },
  { key: "anaphylaxis", re: /throat (is )?(swelling|closing)|tongue (is )?swelling|गले में सूजन|গলা ফুলে/i },
];

export function emergencyPhrases(text: string): string[] {
  return PATTERNS.filter((p) => p.re.test(text)).map((p) => p.key);
}
