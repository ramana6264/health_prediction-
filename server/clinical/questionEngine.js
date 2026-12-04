/**
 * Adaptive Follow-Up Questioning Engine (Feature 2 — Priority #1)
 * - Integrates automatic spell correction ("fevar" -> "fever")
 * - Handles ambiguous real-word confirmation ("Never" -> "Did you mean fever?")
 * - Asks ONE focused question at a time without repeating
 * - Runs emergency screening on every single turn
 */

const { detectEmergency } = require("./emergencyDetector");
const {
    extractSymptomsFromText,
    parseTemperature,
    parseDurationDays,
    SYMPTOM_SYNONYMS
} = require("./knowledgeBase");
const { analyzeAndCorrectSymptomsText } = require("./spellCorrector");

function buildAssociatedSymptomOptions(symptoms = []) {
    const set = new Set(symptoms);

    if (set.has("abdominal_pain") || set.has("vomiting") || set.has("diarrhea")) {
        return [
            { value: "fever", label: "Fever" },
            { value: "vomiting", label: "Nausea or vomiting" },
            { value: "diarrhea", label: "Diarrhea / loose stools" },
            { value: "burning_urination", label: "Burning or frequent urination" },
            { value: "body_pain", label: "Body aches" },
            { value: "none", label: "None of these" }
        ];
    }

    if (set.has("burning_urination")) {
        return [
            { value: "fever", label: "Fever" },
            { value: "chills", label: "Chills or shivering" },
            { value: "abdominal_pain", label: "Lower belly or back discomfort" },
            { value: "vomiting", label: "Nausea or vomiting" },
            { value: "none", label: "None of these" }
        ];
    }

    const candidates = [
        { value: "cough", label: "Cough" },
        { value: "sore_throat", label: "Sore throat" },
        { value: "runny_nose", label: "Runny or blocked nose" },
        { value: "body_pain", label: "Body pain / muscle aches" },
        { value: "chills", label: "Chills" },
        { value: "skin_rash", label: "Skin rash" },
        { value: "vomiting", label: "Nausea / vomiting" },
        { value: "pain_behind_eyes", label: "Pain behind eyes" },
        { value: "burning_urination", label: "Burning urination" }
    ].filter((opt) => !set.has(opt.value));

    candidates.push({ value: "none", label: "None of these" });
    return candidates;
}

function initializeStructuredState({
    initialInput = "",
    selectedSymptoms = [],
    durationText = "",
    severityScore = null,
    bodyLocation = "",
    temperatureInput = "",
    additionalNotes = ""
}) {
    const combinedRaw = `${initialInput} ${additionalNotes}`.trim();
    const spellResult = analyzeAndCorrectSymptomsText(combinedRaw, { checkAmbiguous: true });

    const extracted = extractSymptomsFromText(spellResult.correctedText);
    const mergedSymptoms = [...new Set([...selectedSymptoms, ...extracted])];
    const parsedTemp = parseTemperature(temperatureInput || spellResult.correctedText);
    const parsedDays = parseDurationDays(durationText || spellResult.correctedText);

    return {
        correctedInitialText: spellResult.correctedText,
        autoCorrections: spellResult.autoCorrections,
        pendingAmbiguousWord: spellResult.ambiguousCandidate,
        symptoms: mergedSymptoms,
        durationText: durationText || (parsedDays !== null ? `${parsedDays} day(s)` : ""),
        durationDays: parsedDays,
        temperatureC: parsedTemp ? parsedTemp.tempC : null,
        temperatureF: parsedTemp ? parsedTemp.tempF : null,
        severityScore: severityScore ? Number(severityScore) : null,
        bodyLocation: bodyLocation || "",
        additionalNotes: additionalNotes || "",
        redFlagsChecked: false,
        redFlagsReported: false,
        exposureOrTravel: "",
        pregnancyConfirmed: null,
        hydrationOrOralIntake: ""
    };
}

function applyAnswerToState(state, questionKey, answerPayload, profile = {}) {
    const next = {
        ...state,
        symptoms: [...(state.symptoms || [])],
        autoCorrections: [...(state.autoCorrections || [])]
    };

    const rawAnswerText =
        typeof answerPayload === "string"
            ? answerPayload
            : answerPayload?.text ||
              (Array.isArray(answerPayload?.selectedOptions)
                  ? answerPayload.selectedOptions.join(", ")
                  : String(answerPayload?.value || ""));

    const selectedOptions = Array.isArray(answerPayload?.selectedOptions)
        ? answerPayload.selectedOptions
        : [];

    // Handle ambiguous spelling confirmation (e.g., "You entered Never. Did you mean fever?")
    if (questionKey === "spelling_clarification" && next.pendingAmbiguousWord) {
        const { originalWord, suggestedWord } = next.pendingAmbiguousWord;
        const trimmed = rawAnswerText.trim();
        const confirmedYes =
            /^(yes|yeah|yep|yup|correct|right|ok|okay|sure|haan|ha)\b/i.test(trimmed) ||
            trimmed.toLowerCase().includes(suggestedWord.toLowerCase());

        if (confirmedYes) {
            next.autoCorrections.push({ from: originalWord, to: suggestedWord });
            const extractedSuggested = extractSymptomsFromText(suggestedWord);
            for (const sym of extractedSuggested) {
                if (!next.symptoms.includes(sym)) {
                    next.symptoms.push(sym);
                }
            }
            next.pendingAmbiguousWord = null;
            const emergencyCheck = detectEmergency({
                text: suggestedWord,
                selectedSymptoms: [],
                temperatureC: next.temperatureC,
                age: profile.age,
                existingSymptoms: next.symptoms
            });
            return {
                updatedState: next,
                emergencyCheck,
                answerDisplayText: `Yes (${originalWord} → ${suggestedWord})`
            };
        } else {
            next.pendingAmbiguousWord = null;
            const spellFallback = analyzeAndCorrectSymptomsText(trimmed, { checkAmbiguous: false });
            for (const c of spellFallback.autoCorrections) {
                next.autoCorrections.push(c);
            }
            for (const sym of extractSymptomsFromText(spellFallback.correctedText)) {
                if (!next.symptoms.includes(sym)) next.symptoms.push(sym);
            }
            return {
                updatedState: next,
                emergencyCheck: detectEmergency({
                    text: spellFallback.correctedText,
                    age: profile.age,
                    existingSymptoms: next.symptoms
                }),
                answerDisplayText: rawAnswerText
            };
        }
    }

    // Auto-correct any typos in free-text answers (checkAmbiguous only if symptom clarification)
    const spell = analyzeAndCorrectSymptomsText(rawAnswerText, {
        checkAmbiguous: questionKey === "symptom_clarification"
    });
    const answerText = spell.correctedText;
    for (const c of spell.autoCorrections) {
        next.autoCorrections.push(c);
    }
    if (spell.ambiguousCandidate && questionKey === "symptom_clarification") {
        next.pendingAmbiguousWord = spell.ambiguousCandidate;
    }

    // Extract newly mentioned symptoms from corrected text
    const textExtracted = extractSymptomsFromText(answerText);
    for (const sym of textExtracted) {
        if (!next.symptoms.includes(sym)) {
            next.symptoms.push(sym);
        }
    }

    const parsedTempFromAnswer = parseTemperature(answerText);
    const emergencyCheck = detectEmergency({
        text: answerText,
        selectedSymptoms: selectedOptions,
        temperatureC: parsedTempFromAnswer?.tempC ?? next.temperatureC,
        age: profile.age,
        existingSymptoms: next.symptoms
    });

    if (questionKey === "duration") {
        next.durationText = answerText;
        next.durationDays = parseDurationDays(answerText) ?? 1;
    } else if (questionKey === "temperature") {
        if (/not measured|no thermometer|haven't|didn't|no\b/i.test(answerText) && !parsedTempFromAnswer) {
            next.temperatureMeasured = false;
        } else if (parsedTempFromAnswer) {
            next.temperatureMeasured = true;
            next.temperatureC = parsedTempFromAnswer.tempC;
            next.temperatureF = parsedTempFromAnswer.tempF;
        } else {
            next.temperatureMeasured = false;
        }
    } else if (questionKey === "associated_symptoms") {
        for (const opt of selectedOptions) {
            if (opt && opt !== "none" && !next.symptoms.includes(opt)) {
                next.symptoms.push(opt);
            }
        }
    } else if (questionKey === "red_flag_screening") {
        next.redFlagsChecked = true;
        if (
            !/^(no|none|nope|no warning signs|none of these)$/i.test(answerText.trim()) &&
            emergencyCheck.isEmergency
        ) {
            next.redFlagsReported = true;
        }
    } else if (questionKey === "severity_impact") {
        const num = Number(answerText.match(/\d+/)?.[0]);
        if (!Number.isNaN(num) && num >= 1 && num <= 10) {
            next.severityScore = num;
        } else if (/mild/i.test(answerText)) {
            next.severityScore = 3;
        } else if (/moderate/i.test(answerText)) {
            next.severityScore = 6;
        } else if (/severe|unable/i.test(answerText)) {
            next.severityScore = 8;
        } else {
            next.severityScore = 5;
        }
    } else if (questionKey === "hydration_intake") {
        next.hydrationOrOralIntake = answerText;
    } else if (questionKey === "exposure_travel") {
        next.exposureOrTravel = answerText;
    } else if (questionKey === "pregnancy_check") {
        next.pregnancyConfirmed = /yes|pregnant/i.test(answerText);
    } else if (questionKey === "symptom_clarification") {
        if (next.symptoms.length === 0 && answerText.trim()) {
            next.additionalNotes = `${next.additionalNotes} ${answerText}`.trim();
        }
    }

    return {
        updatedState: next,
        emergencyCheck,
        answerDisplayText: answerText
    };
}

function selectNextQuestion(state, askedKeys = [], profile = {}) {
    const asked = new Set(askedKeys);
    const symptoms = state.symptoms || [];

    // 0a. Ambiguous word confirmation FIRST (e.g. "Never" -> "Is it fever?")
    if (state.pendingAmbiguousWord && !asked.has("spelling_clarification")) {
        const { originalWord, suggestedWord } = state.pendingAmbiguousWord;
        return {
            key: "spelling_clarification",
            inputType: "choice_or_text",
            question: `You entered "${originalWord}". Did you mean "${suggestedWord}"?`,
            hint: "Confirm so I can ask the right follow-up questions for your symptoms.",
            quickReplies: [
                { value: "Yes", label: `Yes, I meant ${suggestedWord}` },
                { value: "No", label: "No, something else" }
            ]
        };
    }

    // 0b. If still no clear symptom extracted yet, ask to clarify primary symptom
    if (symptoms.length === 0 && !asked.has("symptom_clarification")) {
        return {
            key: "symptom_clarification",
            inputType: "text",
            question:
                "Could you describe your main symptoms and where in your body you feel discomfort?",
            hint: "For example: fever, headache, cough, stomach pain, or burning urination.",
            quickReplies: []
        };
    }

    const hasFeverCluster =
        symptoms.includes("fever") ||
        symptoms.includes("chills") ||
        symptoms.includes("body_pain") ||
        typeof state.temperatureC === "number";

    // 1. Duration
    if (!state.durationText && !asked.has("duration")) {
        return {
            key: "duration",
            inputType: "choice_or_text",
            question: "How long have you been experiencing these symptoms?",
            hint: "Duration helps distinguish early viral symptoms from persistent infections.",
            quickReplies: [
                { value: "Today (less than 24 hours)", label: "Started today (<24 hrs)" },
                { value: "Since yesterday (1 day)", label: "Since yesterday (1 day)" },
                { value: "2 to 3 days", label: "2 to 3 days" },
                { value: "4 to 7 days", label: "4 to 7 days" },
                { value: "More than a week", label: "More than 1 week" }
            ]
        };
    }

    // 2. Temperature check
    if (
        hasFeverCluster &&
        state.temperatureC === null &&
        state.temperatureMeasured === undefined &&
        !asked.has("temperature")
    ) {
        return {
            key: "temperature",
            inputType: "choice_or_text",
            question:
                "Have you measured your temperature? You can enter it in °C or °F.",
            hint: "Example: 101°F or 38.3°C",
            quickReplies: [
                { value: "99.5°F (37.5°C)", label: "Mild warmth (~99.5°F / 37.5°C)" },
                { value: "101°F (38.3°C)", label: "101°F (38.3°C)" },
                { value: "102.5°F (39.2°C)", label: "102.5°F (39.2°C)" },
                { value: "Not measured yet", label: "Haven't measured yet" }
            ]
        };
    }

    // 3. Associated symptoms multi-select checklist
    if (!asked.has("associated_symptoms")) {
        return {
            key: "associated_symptoms",
            inputType: "multi_select",
            question: "Do you also have any of the following symptoms?",
            hint: "Select all that apply, or choose 'None of these'.",
            options: buildAssociatedSymptomOptions(symptoms)
        };
    }

    // 4. Red-flag safety screening
    if (!state.redFlagsChecked && !asked.has("red_flag_screening")) {
        return {
            key: "red_flag_screening",
            inputType: "choice_or_text",
            question:
                "Are you experiencing difficulty breathing, chest pain, stiff neck, confusion, or severe weakness?",
            hint: "Safety screening to ensure immediate care if warning signs are present.",
            quickReplies: [
                { value: "No", label: "No, none of these" },
                { value: "Difficulty breathing", label: "Yes — difficulty breathing" },
                { value: "Chest pain", label: "Yes — chest pain" },
                { value: "Confusion or severe weakness", label: "Yes — confusion / severe weakness" }
            ]
        };
    }

    // 5. Severity / daily impact
    if (state.severityScore === null && !asked.has("severity_impact")) {
        return {
            key: "severity_impact",
            inputType: "choice_or_text",
            question:
                "How much are these symptoms affecting your daily activities or ability to drink fluids?",
            hint: "Helps determine whether home monitoring or medical consultation is safer.",
            quickReplies: [
                { value: "Mild (3/10) — able to rest and drink fluids normally", label: "Mild (able to rest & drink fluids)" },
                { value: "Moderate (6/10) — uncomfortable and limiting normal routine", label: "Moderate (limiting routine)" },
                { value: "Severe (8/10) — very intense or hard to keep fluids down", label: "Severe (intense / poor fluid intake)" }
            ]
        };
    }

    // 6. Pregnancy relevance check
    const age = profile.age !== null && profile.age !== undefined ? Number(profile.age) : null;
    if (
        profile.sex === "female" &&
        !profile.isPregnant &&
        age !== null &&
        age >= 13 &&
        age <= 52 &&
        state.pregnancyConfirmed === null &&
        !asked.has("pregnancy_check") &&
        (symptoms.includes("fever") ||
            symptoms.includes("abdominal_pain") ||
            symptoms.includes("vomiting") ||
            symptoms.includes("burning_urination"))
    ) {
        return {
            key: "pregnancy_check",
            inputType: "choice_or_text",
            question: "Is there any possibility that you are currently pregnant?",
            hint: "Pregnancy changes both medical urgency thresholds and safe medication guidance.",
            quickReplies: [
                { value: "No", label: "No" },
                { value: "Yes", label: "Yes" },
                { value: "Prefer not to say", label: "Prefer not to say" }
            ]
        };
    }

    // 7. Exposure / Travel / Mosquito check
    if (
        (hasFeverCluster || symptoms.includes("cough") || symptoms.includes("diarrhea")) &&
        !state.exposureOrTravel &&
        !asked.has("exposure_travel") &&
        asked.size < 7
    ) {
        return {
            key: "exposure_travel",
            inputType: "choice_or_text",
            question:
                "Have you recently travelled, been exposed to someone who was sick, or had heavy mosquito exposure?",
            hint: "Helps evaluate viral contact vs. regional causes like dengue or foodborne illness.",
            quickReplies: [
                { value: "No recent travel or known sick contact", label: "No" },
                { value: "Exposed to someone with fever or cold", label: "Contact with someone sick" },
                { value: "Recent travel or outdoor/mosquito exposure", label: "Recent travel / mosquito exposure" }
            ]
        };
    }

    return null;
}

function getSymptomLabels(symptomKeys = []) {
    return symptomKeys.map((k) => {
        const found = SYMPTOM_SYNONYMS.find((s) => s.key === k);
        return found ? found.label : k.replace(/_/g, " ");
    });
}

module.exports = {
    initializeStructuredState,
    applyAnswerToState,
    selectNextQuestion,
    getSymptomLabels
};
