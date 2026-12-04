/**
 * Dedicated Medical Emergency Detection Layer (Level 4 Screening)
 * Runs on every symptom input, follow-up answer, recovery log, and chatbot turn.
 * Immediately halts routine questioning when recognized red flags appear.
 */

const NEGATION_PREFIXES = [
    /\bno\b/i,
    /\bnot\b/i,
    /\bnone\b/i,
    /\bneither\b/i,
    /\bwithout\b/i,
    /\bdenied\b/i,
    /\bnegative\b/i,
    /\bnahi\b/i,
    /\bnahin\b/i
];

function isClauseNegated(text, matchIndex) {
    const windowStart = Math.max(0, matchIndex - 38);
    const prefix = text.slice(windowStart, matchIndex);
    // Split at sentence/comma boundaries so prior negated clauses don't mask later positive ones
    const lastClause = prefix.split(/[.,;!?]/).pop() || prefix;
    return NEGATION_PREFIXES.some((rx) => rx.test(lastClause));
}

const EMERGENCY_RULES = [
    {
        id: "severe_breathing",
        category: "Breathing Emergency",
        patterns: [
            /\b(severe|extreme|cant|can't|cannot|unable to|struggling to)\s+(breathe|breathing|catch my breath)\b/i,
            /\bdifficulty breathing\b/i,
            /\bshortness of breath\b/i,
            /\bgasping for air\b/i,
            /\bblue lips\b/i,
            /\bcyanosis\b/i,
            /\bchoking\b/i
        ],
        reason: "Reported breathing difficulty or airway distress."
    },
    {
        id: "chest_pain",
        category: "Cardiac / Chest Emergency",
        patterns: [
            /\bchest pain\b/i,
            /\bchest tightness\b/i,
            /\bchest pressure\b/i,
            /\bcrushing pain in (my )?chest\b/i,
            /\bpain radiating to (left )?(arm|jaw|back)\b/i
        ],
        reason: "Chest pain or pressure requires immediate emergency cardiac/pulmonary evaluation."
    },
    {
        id: "neurological_stroke",
        category: "Stroke / Neurological Emergency",
        patterns: [
            /\bloss of consciousness\b/i,
            /\bunconscious\b/i,
            /\bfainting\b/i,
            /\bfainted\b/i,
            /\bpassed out\b/i,
            /\bunresponsive\b/i,
            /\bseizure(s)?\b/i,
            /\bconvulsion(s)?\b/i,
            /\bfits\b/i,
            /\bface drooping\b/i,
            /\bslurred speech\b/i,
            /\barm weakness\b/i,
            /\bone[- ]sided weakness\b/i,
            /\bparalysis\b/i,
            /\bsudden confusion\b/i,
            /\bdisoriented\b/i,
            /\bthunderclap headache\b/i,
            /\bworst headache of (my )?life\b/i
        ],
        reason: "Possible acute neurological, seizure, or stroke warning sign."
    },
    {
        id: "anaphylaxis",
        category: "Severe Allergic Reaction",
        patterns: [
            /\banaphylaxis\b/i,
            /\bthroat swelling\b/i,
            /\bswollen throat\b/i,
            /\btongue swelling\b/i,
            /\blip(s)? swelling\b/i,
            /\bsevere allergic reaction\b/i
        ],
        reason: "Airway or facial swelling suggests a potentially life-threatening allergic reaction."
    },
    {
        id: "severe_bleeding",
        category: "Severe Bleeding",
        patterns: [
            /\bsevere bleeding\b/i,
            /\buncontrolled bleeding\b/i,
            /\bcoughing up blood\b/i,
            /\bvomiting blood\b/i,
            /\bblood in vomit\b/i,
            /\bheavy bleeding\b/i
        ],
        reason: "Significant bleeding requires urgent emergency stabilization."
    },
    {
        id: "meningitis_red_flag",
        category: "Severe CNS Infection Warning",
        patterns: [
            /\bstiff neck\b/i,
            /\bneck stiffness\b/i,
            /\bnon[- ]blanching rash\b/i
        ],
        requiresCoSymptom: "fever",
        reason: "Fever combined with neck stiffness or non-blanching rash requires immediate emergency assessment."
    },
    {
        id: "crisis_self_harm",
        category: "Mental Health Crisis",
        patterns: [
            /\bsuicidal\b/i,
            /\bkill myself\b/i,
            /\bhurt myself\b/i,
            /\bself[- ]harm\b/i,
            /\bend my life\b/i
        ],
        reason: "Immediate crisis support is available and strongly recommended."
    }
];

function detectEmergency({
    text = "",
    selectedSymptoms = [],
    temperatureC = null,
    age = null,
    existingSymptoms = []
}) {
    const normalizedText = String(text || "").trim();
    const combinedSymptoms = [
        ...(Array.isArray(selectedSymptoms) ? selectedSymptoms : []),
        ...(Array.isArray(existingSymptoms) ? existingSymptoms : [])
    ]
        .map((s) => String(s).toLowerCase())
        .join(" | ");

    const hasFeverContext =
        /fever|high temperature|bukhar/i.test(normalizedText) ||
        /fever/i.test(combinedSymptoms) ||
        (typeof temperatureC === "number" && temperatureC >= 38.0);

    const triggers = [];

    for (const rule of EMERGENCY_RULES) {
        if (rule.requiresCoSymptom === "fever" && !hasFeverContext) {
            continue;
        }
        let matched = false;
        for (const rx of rule.patterns) {
            const match = rx.exec(normalizedText);
            if (match && !isClauseNegated(normalizedText, match.index)) {
                matched = true;
                break;
            }
            if (
                Array.isArray(selectedSymptoms) &&
                selectedSymptoms.some((s) => rx.test(String(s)))
            ) {
                matched = true;
                break;
            }
        }
        if (matched) {
            triggers.push({
                id: rule.id,
                category: rule.category,
                reason: rule.reason
            });
        }
    }

    // Temperature-based critical rules
    if (typeof temperatureC === "number") {
        if (temperatureC >= 40.5) {
            triggers.push({
                id: "extreme_hyperpyrexia",
                category: "Dangerous High Fever",
                reason: `Measured temperature of ${temperatureC.toFixed(1)}°C (${((temperatureC * 9) / 5 + 32).toFixed(1)}°F) is dangerously high and requires urgent medical care.`
            });
        } else if (age !== null && age !== undefined && Number(age) < 1 && temperatureC >= 38.0) {
            triggers.push({
                id: "infant_fever",
                category: "Infant Fever Emergency",
                reason: "Fever in an infant under 1 year requires prompt medical/emergency evaluation."
            });
        }
    }

    const isEmergency = triggers.length > 0;
    const isMentalHealthCrisis = triggers.some((t) => t.id === "crisis_self_harm");

    return {
        isEmergency,
        urgencyLevel: isEmergency ? 4 : null,
        triggers,
        instructions: isEmergency
            ? {
                  headline: isMentalHealthCrisis
                      ? "Immediate Crisis Support Recommended"
                      : "Seek Immediate Emergency Medical Care (Level 4)",
                  summary:
                      "Based on the warning signs reported, routine symptom questioning has been stopped. Please seek emergency medical attention immediately and do not wait to see if symptoms improve.",
                  actions: isMentalHealthCrisis
                      ? [
                            "Contact India Tele-MANAS at 14416 or 1800-891-4416 (24/7 free mental health support).",
                            "In the US/Canada call or text 988; in the UK call 111 or 999.",
                            "Stay with a trusted family member or friend and go to the nearest hospital emergency department."
                        ]
                      : [
                            "Call emergency medical services immediately (India: 112 or 108 | US: 911 | UK: 999 | EU: 112).",
                            "Go to the nearest Emergency Department / Casualty — do not drive yourself if feeling dizzy, weak, or breathless.",
                            "If someone is with you, share your reported symptoms, allergies, and current medications."
                        ],
                  emergencyNumbers: {
                      india: "112 / 108",
                      us: "911",
                      uk: "999",
                      eu: "112"
                  }
              }
            : null
    };
}

module.exports = {
    detectEmergency
};
