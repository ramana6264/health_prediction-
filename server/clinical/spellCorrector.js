/**
 * Medical Symptom Spell-Correction & Ambiguous-Word Clarification Engine
 * - Auto-corrects obvious symptom misspellings (e.g. "fevar" -> "fever", "hedache" -> "headache").
 * - For valid English words that closely resemble a symptom in symptom-input context
 *   (e.g. "Never" -> "fever", "rough" -> "cough"), asks confirmation ("Is it fever?")
 *   before assuming, then continues the assessment when the user confirms "Yes".
 */

const DIRECT_TYPO_MAP = {
    fevar: "fever",
    feaver: "fever",
    fevr: "fever",
    fvr: "fever",
    feveer: "fever",
    fiver: "fever",
    febrile: "fever",
    hedache: "headache",
    headche: "headache",
    hedake: "headache",
    hedeache: "headache",
    headach: "headache",
    headake: "headache",
    coff: "cough",
    couph: "cough",
    caugh: "cough",
    cogh: "cough",
    couf: "cough",
    tierd: "tired",
    tyred: "tired",
    tiired: "tired",
    fatige: "fatigue",
    fatgue: "fatigue",
    vomting: "vomiting",
    vomitting: "vomiting",
    vometing: "vomiting",
    nausia: "nausea",
    nosea: "nausea",
    diarhea: "diarrhea",
    diarrea: "diarrhea",
    diarrhoea: "diarrhea",
    dirhea: "diarrhea",
    chils: "chills",
    chillz: "chills",
    shiverng: "shivering",
    rashh: "rash",
    throt: "throat",
    throatt: "throat",
    runy: "runny",
    snezing: "sneezing",
    snezng: "sneezing",
    stomch: "stomach",
    stmoach: "stomach",
    stomak: "stomach",
    abdomnal: "abdominal",
    brething: "breathing",
    breething: "breathing",
    breathng: "breathing",
    dizines: "dizziness",
    dizzyness: "dizziness",
    dizzines: "dizziness",
    urintion: "urination",
    urnation: "urination",
    bodi: "body",
    pan: "pain",
    pani: "pain",
    weezing: "wheezing",
    whezing: "wheezing",
    sorethrot: "sore throat"
};

const CANONICAL_SYMPTOM_WORDS = [
    "fever",
    "headache",
    "cough",
    "throat",
    "runny",
    "nose",
    "sneezing",
    "body",
    "pain",
    "ache",
    "tired",
    "fatigue",
    "chills",
    "rash",
    "vomiting",
    "nausea",
    "diarrhea",
    "stomach",
    "breathing",
    "chest",
    "dizziness",
    "urination",
    "wheezing"
];

// Valid English words that might actually be a symptom typo when entered as a symptom
const AMBIGUOUS_REAL_WORDS = {
    never: "fever",
    lever: "fever",
    sever: "fever",
    rough: "cough",
    tough: "cough",
    cash: "rash",
    wash: "rash",
    hills: "chills",
    bills: "chills",
    rain: "pain",
    main: "pain",
    cake: "ache",
    wired: "tired",
    fired: "tired"
};

const COMMON_ENGLISH_WORDS = new Set([
    "i", "am", "have", "has", "had", "a", "an", "the", "and", "or", "but", "with", "since",
    "yesterday", "today", "days", "day", "feel", "feeling", "very", "mild", "severe", "moderate",
    "my", "in", "on", "at", "for", "from", "to", "of", "no", "not", "none", "yes", "it", "is",
    "are", "was", "been", "being", "also", "some", "more", "than", "week", "hours", "last",
    "night", "morning", "again", "little", "bit", "lot", "much", "high", "low", "got", "getting",
    "bad", "good", "well", "sick", "ill", "hurt", "hurts", "hurting", "just", "only", "really",
    "there", "this", "that", "these", "those", "having", "experiencing", "started", "start",
    "after", "before", "when", "while", "cannot", "cant", "can", "could", "would", "do", "does",
    "did", "dont", "don't", "measured", "temperature", "temp", "heat", "cold", "hot", "warm",
    "eye", "eyes", "behind", "burning", "loss", "smell", "taste", "neck", "stiff", "chest",
    "confusion", "weakness", "fainting", "seizure", "bleeding", "swelling", "skin", "sore",
    "muscle", "joint", "belly", "tummy", "loose", "stools", "motion", "watery", "dry", "wet",
    "travelled", "traveled", "exposed", "someone", "anyone", "nothing", "else", "anything",
    "never", "ever", "always", "sometimes", "often", "rarely", "already", "yet", "still"
]);

function levenshtein(a, b) {
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            dp[i][j] = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + cost
            );
        }
    }
    return dp[m][n];
}

function isNonSymptomUsageOfAmbiguousWord(fullTextLower, word, index) {
    if (word === "never") {
        // Phrases like "never had", "never measured", "never travelled" are genuinely "never"
        const after = fullTextLower.slice(index + word.length, index + word.length + 24);
        if (/^\s+(had|have|been|felt|measured|travel|traveled|travelled|experienced|noticed|took|taken)\b/.test(after)) {
            return true;
        }
        const before = fullTextLower.slice(Math.max(0, index - 16), index);
        if (/\b(i|we|have)\s+$/.test(before) && !/\b(have a|having|got)\s+$/.test(before)) {
            // "I never had..." vs "I have never" (if standalone "never" or "a never", ask!)
            if (/^\s+\w+/.test(after) && !/^\s+(and|or|,|with|since)\b/.test(after)) {
                return true;
            }
        }
    }
    return false;
}

function analyzeAndCorrectSymptomsText(inputText = "", { checkAmbiguous = true } = {}) {
    const raw = String(inputText || "");
    if (!raw.trim()) {
        return {
            originalText: raw,
            correctedText: raw,
            autoCorrections: [],
            ambiguousCandidate: null
        };
    }

    const autoCorrections = [];
    let ambiguousCandidate = null;
    const lowerFull = raw.toLowerCase();

    // Tokenize preserving whitespace/punctuation so corrected text reads naturally
    const tokens = raw.split(/(\b[a-zA-Z]+\b)/);
    let cursor = 0;

    const rebuilt = tokens.map((tok) => {
        const idx = cursor;
        cursor += tok.length;

        if (!/^[a-zA-Z]+$/.test(tok) || tok.length < 3) {
            return tok;
        }

        const lower = tok.toLowerCase();

        // 1. Direct known medical typo -> auto-convert silently & record
        if (DIRECT_TYPO_MAP[lower]) {
            const target = DIRECT_TYPO_MAP[lower];
            autoCorrections.push({ from: tok, to: target });
            return target;
        }

        // 2. Check ambiguous valid English words (e.g. "Never" -> ask "Is it fever?")
        if (
            checkAmbiguous &&
            !ambiguousCandidate &&
            AMBIGUOUS_REAL_WORDS[lower] &&
            !isNonSymptomUsageOfAmbiguousWord(lowerFull, lower, idx)
        ) {
            ambiguousCandidate = {
                originalWord: tok,
                suggestedWord: AMBIGUOUS_REAL_WORDS[lower]
            };
            return tok;
        }

        // 3. Skip already-valid English words or canonical symptoms
        if (COMMON_ENGLISH_WORDS.has(lower) || CANONICAL_SYMPTOM_WORDS.includes(lower)) {
            return tok;
        }

        // 4. Fuzzy Levenshtein auto-correction for unknown misspelled words
        let bestWord = null;
        let bestDist = Infinity;
        for (const symWord of CANONICAL_SYMPTOM_WORDS) {
            const dist = levenshtein(lower, symWord);
            const maxAllowed = symWord.length <= 5 ? 1 : 2;
            if (dist <= maxAllowed && dist < bestDist) {
                bestDist = dist;
                bestWord = symWord;
            }
        }

        if (bestWord && bestWord !== lower) {
            autoCorrections.push({ from: tok, to: bestWord });
            return bestWord;
        }

        return tok;
    });

    return {
        originalText: raw,
        correctedText: rebuilt.join(""),
        autoCorrections,
        ambiguousCandidate
    };
}

module.exports = {
    analyzeAndCorrectSymptomsText
};
