/**
 * Spots messages that need urgent care. Keyword based, so it cannot catch every wording.
 * It leans towards showing urgent advice when unsure. Add a case in tests/evals when changing it.
 */

const face = String.raw`\b(face|facial|cheeks?|eyes?|neck|throat|jaw|lips?)\b`;
const swelling = String.raw`\bsw(ell|oll)\w*`; // swell, swelling, swelled, swollen
const broken = String.raw`\b(broke|broken|fracture\w*|dislocat\w*)\b`;
const jaw = String.raw`\bjaw(\s?bone)?\b`;
const nearby = String.raw`[\s\w']{0,20}`; // same clause only: punctuation ends the match

/** Both parts appear in the message, in either order. */
const both = (a: string, b: string) => `${a}.*${b}|${b}.*${a}`;

const english = [
  String.raw`knock(ed)?[\s-]*out`,
  String.raw`bleed\w*.*(stop|heavy|lot)`,
  String.raw`(heavy|non[\s-]?stop|uncontrolled).*bleed`,
  String.raw`(can'?t|cannot|trouble|difficult\w*|hard to)\s*(to\s+)?(breath|swallow)`,
  both(swelling, face),
  both(swelling, "spread"),
  `${broken}${nearby}${jaw}`,
  `${jaw}${nearby}${broken}`,
  "accident|severe (pain|tooth)|unbearable|fever",
];

// Heavy or non-stop bleeding in Hindi and Gujarati, in their own scripts and typed in English letters.
const hindiBlood = "(खून|रक्त)";
const hindiHeavy = "(बहुत|ज्यादा|अधिक|काफी|लगातार|(बंद|बन्द) (ही )?नहीं|नहीं रुक|रुक (ही )?नहीं)";
const gujaratiBlood = "(લોહી|રક્ત)";
const gujaratiHeavy = "(બહુ|ઘણું|ઘણુ|ખૂબ|વધારે|વધુ|સતત|બંધ (જ )?(નથી|ન)|નથી (અટક|રોકા)|(અટકતું|રોકાતું) નથી)";
const hinglishBlood = String.raw`\b(kh?oon)\b`;
const hinglishHeavy = String.raw`\b(bah?ut|bohot|[jz]yada|lagatar|(band|ruk) (hi )?nah?[iy]n?|nah?[iy]n? ruk\w*)\b`;
const gujlishBlood = String.raw`\blohi\b`;
const gujlishHeavy = String.raw`\b(bahu|ghanu|khub|vadh?are|satat|bandh? (j )?nath[iy]|nath[iy] (atak|rok)\w*)\b`;

const urgentPattern = new RegExp(
  [
    ...english,
    both(hindiBlood, hindiHeavy),
    both(gujaratiBlood, gujaratiHeavy),
    both(hinglishBlood, hinglishHeavy),
    both(gujlishBlood, gujlishHeavy),
  ].join("|"),
  "i",
);

/** Evens out phone-keyboard differences: curly apostrophes, line breaks and the Hindi dot in ख़ / ज़. */
const normalise = (text: string) => text.normalize("NFD").replace(/\u093C/g, "").normalize("NFC").replace(/[‘’]/g, "'").replace(/\s+/g, " ");

export const isUrgent = (text: string) => urgentPattern.test(normalise(text));
