/**
 * Clinical Assessment & Urgency Classification Engine (Features 3, 4, 5, 7, 9 + Step 9 Report)
 * Separates validated clinical rules from LLM narrative explanations.
 * - Never claims confirmed diagnosis.
 * - Never presents unvalidated AI percentage probabilities.
 * - Urgency Level 1..4 factors age, pregnancy, comorbidities, duration, temperature, and red flags.
 * - Creates individualized recovery & follow-up plans (not one fixed waiting time).
 */

const { CONDITIONS_KB, SYMPTOM_SYNONYMS } = require("./knowledgeBase");
const { evaluateMedicationSafety } = require("./medicationSafety");
const { compareWithMedicalHistory } = require("./historyMatcher");

function labelForSymptom(key) {
    return SYMPTOM_SYNONYMS.find((s) => s.key === key)?.label || key.replace(/_/g, " ");
}

function classifyUrgency({ state, profile, emergencyCheck }) {
    if (emergencyCheck?.isEmergency) {
        return {
            level: 4,
            label: "Level 4: Medical Emergency",
            color: "red",
            reason:
                emergencyCheck.triggers.map((t) => t.reason).join(" ") ||
                "Emergency warning signs detected.",
            recommendation:
                "Seek emergency medical help immediately (India: 112 / 108 | International: 911 / 999). Do not wait or attempt home care alone."
        };
    }

    const age = profile.age !== null && profile.age !== undefined ? Number(profile.age) : null;
    const isPregnant = Boolean(profile.isPregnant || state.pregnancyConfirmed);
    const chronic = (profile.chronicConditions || []).map((c) => String(c).toLowerCase());
    const hasHighRiskChronic = chronic.some((c) =>
        /diabetes|heart|cardiac|kidney|renal|asthma|copd|cancer|immuno|liver|hypertension/i.test(c)
    );
    const isHighRiskAge = age !== null && (age < 5 || age >= 65);
    const tempC = state.temperatureC;
    const days = state.durationDays || 1;
    const severity = state.severityScore || 4;
    const symptoms = new Set(state.symptoms || []);

    // Level 3: Urgent medical assessment
    if (
        (typeof tempC === "number" && tempC >= 39.4) || // >= 103°F
        severity >= 8 ||
        (isPregnant && (symptoms.has("fever") || symptoms.has("burning_urination"))) ||
        (symptoms.has("fever") && symptoms.has("skin_rash") && symptoms.has("pain_behind_eyes")) ||
        (symptoms.has("fever") && symptoms.has("burning_urination")) ||
        (symptoms.has("vomiting") && symptoms.has("diarrhea") && days >= 2 && severity >= 7) ||
        (isHighRiskAge && typeof tempC === "number" && tempC >= 38.5)
    ) {
        const factors = [];
        if (typeof tempC === "number" && tempC >= 39.4) factors.push("high fever (≥ 39.4°C / 103°F)");
        if (severity >= 8) factors.push("high reported symptom severity");
        if (isPregnant) factors.push("pregnancy status");
        if (isHighRiskAge) factors.push(`patient age (${age})`);
        if (symptoms.has("skin_rash") && symptoms.has("pain_behind_eyes")) {
            factors.push("febrile rash / eye pain pattern needing platelet/clinical check");
        }
        if (symptoms.has("fever") && symptoms.has("burning_urination")) {
            factors.push("fever with urinary symptoms");
        }

        return {
            level: 3,
            label: "Level 3: Urgent Medical Assessment",
            color: "orange",
            reason: `Prompt same-day clinician evaluation is advised due to: ${
                factors.join(", ") || "significant symptom combination"
            }.`,
            recommendation:
                "Arrange a prompt in-person medical visit or urgent clinic assessment today. Seek emergency care immediately if breathing trouble, confusion, or severe pain develops."
        };
    }

    // Level 2: Medical consultation recommended
    if (
        days >= 3 ||
        severity >= 6 ||
        hasHighRiskChronic ||
        isHighRiskAge ||
        isPregnant ||
        symptoms.has("burning_urination") ||
        (symptoms.has("fever") && !symptoms.has("runny_nose") && !symptoms.has("cough") && days >= 2)
    ) {
        const reasons = [];
        if (days >= 3) reasons.push(`symptoms lasting ${state.durationText || `${days} days`}`);
        if (hasHighRiskChronic) reasons.push("existing medical condition(s) in your profile");
        if (isHighRiskAge) reasons.push(`age consideration (${age} years)`);
        if (isPregnant) reasons.push("pregnancy precaution");
        if (symptoms.has("burning_urination")) reasons.push("possible urinary infection needing a urine test");
        if (severity >= 6) reasons.push("moderate symptom severity");

        return {
            level: 2,
            label: "Level 2: Medical Consultation Recommended",
            color: "amber",
            reason: `Contacting a doctor or clinic is recommended because of: ${
                reasons.join(", ") || "persistent or risk-relevant symptoms"
            }.`,
            recommendation:
                "Schedule a consultation with a primary care doctor or clinic within 24–48 hours for physical examination and any needed tests."
        };
    }

    // Level 1: General self-care guidance
    return {
        level: 1,
        label: "Level 1: General Self-Care & Monitoring",
        color: "emerald",
        reason:
            "Mild, short-duration symptoms with no emergency warning signs and no high-risk indicators identified so far.",
        recommendation:
            "Supportive self-care and structured temperature/symptom monitoring are reasonable. Contact a doctor if symptoms worsen, fail to improve, or new warning signs appear."
    };
}

function evaluatePossibleConditions(state) {
    const reported = new Set(state.symptoms || []);
    const region = "India";

    const scored = [];
    for (const cond of CONDITIONS_KB) {
        const matchedCore = cond.coreSymptoms.filter((s) => reported.has(s));
        const matchedSupport = cond.supportingSymptoms.filter((s) => reported.has(s));
        const missingCore = cond.coreSymptoms.filter((s) => !reported.has(s));
        const inconsistent = cond.inconsistentIfPresent.filter((s) => reported.has(s));

        const totalMatches = matchedCore.length * 2 + matchedSupport.length;
        if (totalMatches === 0 && cond.id !== "bacterial_throat_or_infection") continue;

        // Include general differential when fever is present
        if (cond.id === "bacterial_throat_or_infection" && !reported.has("fever")) {
            continue;
        }

        // Vector-borne fever relevance boost if fever + headache/body pain without cold symptoms
        let boost = 0;
        if (
            cond.id === "dengue_like_febrile" &&
            region === "India" &&
            reported.has("fever") &&
            (reported.has("pain_behind_eyes") ||
                reported.has("skin_rash") ||
                (reported.has("body_pain") && !reported.has("runny_nose")))
        ) {
            boost += 2;
        }

        const score = totalMatches + boost - inconsistent.length * 1.5;
        if (score <= 0) continue;

        // Clinically grounded match tier (NOT an unvalidated % probability)
        let clinicalFitCategory = "Additional Differential Consideration";
        if (matchedCore.length >= 2 && inconsistent.length === 0) {
            clinicalFitCategory = "Consistent Symptom Pattern (Not a Confirmed Diagnosis)";
        } else if (matchedCore.length >= 1) {
            clinicalFitCategory = "Possible Overlap — Further Clinical Evaluation Helpful";
        }

        scored.push({
            id: cond.id,
            name: cond.name,
            category: cond.category,
            clinicalFitCategory,
            score,
            whyItMayMatch: cond.matchRationale,
            supportingSymptoms: [...matchedCore, ...matchedSupport].map(labelForSymptom),
            missingOrInconsistent: [
                ...missingCore.map((s) => `Not reported: ${labelForSymptom(s)}`),
                ...inconsistent.map((s) => `Less typical (present): ${labelForSymptom(s)}`)
            ],
            otherPossibleSymptoms: cond.explanation.additionalSymptomsToWatch,
            possibleCausesAndRiskFactors: cond.explanation.commonCauses,
            generalSeverity: cond.generalSeverity,
            recommendedNextSteps: cond.nextStep,
            explanation: cond.explanation
        });
    }

    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, 4).map(({ score, ...rest }) => rest);

    if (top.length === 0) {
        top.push({
            id: "undifferentiated_symptoms",
            name: "Non-Specific / Early-Stage Symptoms",
            category: "General Assessment",
            clinicalFitCategory: "Insufficient Differentiating Features Yet",
            whyItMayMatch:
                "Early symptoms can overlap across mild viral illnesses, fatigue, dehydration, or other non-specific causes.",
            supportingSymptoms: [...reported].map(labelForSymptom),
            missingOrInconsistent: ["Specific localizing signs have not yet emerged."],
            otherPossibleSymptoms: ["Fever changes", "Respiratory or digestive symptoms"],
            possibleCausesAndRiskFactors: "Multiple common causes; monitor how symptoms evolve.",
            generalSeverity: "Currently mild unless warning signs appear.",
            recommendedNextSteps:
                "Monitor symptoms over the next 24 hours and consult a doctor if symptoms persist or intensify.",
            explanation: CONDITIONS_KB[0].explanation
        });
    }

    return top;
}

function buildFollowUpPlan({ state, profile, urgency, possibleConditions }) {
    const age = profile.age !== null && profile.age !== undefined ? Number(profile.age) : null;
    const isPregnant = Boolean(profile.isPregnant || state.pregnancyConfirmed);
    const chronic = profile.chronicConditions || [];
    const hasFever =
        (state.symptoms || []).includes("fever") || typeof state.temperatureC === "number";
    const hasDengueDiff = possibleConditions.some((c) => c.id === "dengue_like_febrile");

    // Individualized observation window (NOT one fixed waiting period for every patient/disease)
    let reviewHours = 48;
    let windowRationale = "Standard 48-hour supportive monitoring for mild adult viral symptoms.";

    if (urgency.level === 4) {
        reviewHours = 0;
        windowRationale = "Immediate emergency care — do not wait for any follow-up timer.";
    } else if (urgency.level === 3 || isPregnant || (age !== null && age < 5)) {
        reviewHours = 12;
        windowRationale =
            "Short 12-hour re-check window because of higher clinical risk (severity, pregnancy, or young age).";
    } else if (hasDengueDiff || chronic.length > 0 || (age !== null && age >= 65)) {
        reviewHours = 24;
        windowRationale =
            "24-hour check-in recommended due to chronic conditions, older age, or febrile pattern requiring early lab review if persistent.";
    } else if (!hasFever && urgency.level === 1) {
        reviewHours = 72;
        windowRationale =
            "72-hour mild self-care observation window while tracking symptom trend.";
    }

    const now = new Date();
    const nextCheckIso = new Date(now.getTime() + reviewHours * 3600000).toISOString();

    const instructions = hasFever
        ? "Please monitor your temperature (°C or °F), hydration, and overall symptoms. If the fever persists beyond your individualized observation window or rises above 39.4°C (103°F), contact a healthcare professional. If you develop breathing difficulty, confusion, severe headache, stiff neck, bleeding spots, or another emergency warning sign, seek emergency care immediately — do not wait for the follow-up reminder."
        : "Track your symptom severity and any new symptoms. Contact a healthcare professional if symptoms worsen or fail to improve within your observation window, and seek immediate emergency care if any red-flag sign appears.";

    return {
        individualizedObservationHours: reviewHours,
        windowRationale,
        nextFollowUpAt: nextCheckIso,
        temperatureCheckIntervalHours: hasFever ? 6 : null,
        warningSignsToWatch: [
            "Difficulty breathing or chest pain",
            "Confusion, extreme drowsiness, or fainting",
            "Temperature ≥ 39.4°C (103°F) or fever lasting > 48–72 hours",
            "Severe headache with stiff neck or light sensitivity",
            "Persistent vomiting or inability to keep fluids down",
            "New skin rash, bleeding gums, or tiny red spots"
        ],
        instructions
    };
}

function generateFullClinicalAssessment({
    assessmentId,
    initialInput,
    state,
    qaHistory,
    profile,
    medicalRecords,
    emergencyCheck
}) {
    const urgency = classifyUrgency({ state, profile, emergencyCheck });
    const possibleConditions =
        urgency.level === 4 ? [] : evaluatePossibleConditions(state);
    const medicationGuidance =
        urgency.level === 4
            ? {
                  safetyBanner:
                      "Emergency detected — do not delay emergency care to take over-the-counter medicines.",
                  items: []
              }
            : evaluateMedicationSafety({
                  symptoms: state.symptoms || [],
                  profile,
                  possibleConditions
              });

    // Attach concise, safe medicine references directly to each condition card
    for (const cond of possibleConditions) {
        const related = medicationGuidance.items.filter((med) => {
            if (cond.id === "dengue_like_febrile" && med.id === "ibuprofen") return false;
            return med.safetyStatus !== "avoid";
        });
        cond.relatedMedicines = related.slice(0, 3).map((m) => ({
            id: m.id,
            genericName: m.genericName,
            safetyStatus: m.safetyStatus,
            commonlyUsedFor: m.commonlyUsedFor,
            relievesSymptoms: m.relievesSymptoms,
            personalizedWarnings: m.personalizedWarnings
        }));
    }
    const historyComparison = compareWithMedicalHistory({
        currentSymptoms: state.symptoms || [],
        medicalRecords,
        profile
    });
    const followUpPlan = buildFollowUpPlan({
        state,
        profile,
        urgency,
        possibleConditions
    });

    const selfCareGuidance =
        urgency.level === 4
            ? emergencyCheck.instructions.actions
            : [
                  "Rest adequately and avoid strenuous physical exertion while symptomatic.",
                  "Maintain steady hydration with clean water, oral rehydration salts (ORS), clear broths, or warm fluids.",
                  state.symptoms?.includes("fever")
                      ? "Dress lightly, keep the room comfortable, and record your temperature (°C or °F) regularly."
                      : "Avoid known irritants such as smoke, dust, or heavy spicy meals if stomach-related.",
                  "Wash hands frequently and wear a mask around vulnerable household members if respiratory symptoms are present."
              ];

    const finalReport = {
        assessmentId,
        generatedAt: new Date().toISOString(),
        disclaimer:
            "This assessment is an AI-assisted preliminary clinical decision-support summary and NOT a confirmed medical diagnosis. It does not replace a qualified physician or emergency medical services.",
        patientSnapshot: {
            profileName: profile.profileName,
            age: profile.age,
            sex: profile.sex,
            isPregnant: Boolean(profile.isPregnant || state.pregnancyConfirmed),
            allergies: profile.allergies || [],
            chronicConditions: profile.chronicConditions || [],
            currentMedications: profile.currentMedications || []
        },
        reportedSymptoms: (state.symptoms || []).map(labelForSymptom),
        initialInput,
        spellingCorrections: state.autoCorrections || [],
        duration: state.durationText || "Not specified",
        temperature:
            state.temperatureC !== null
                ? `${state.temperatureC}°C (${state.temperatureF}°F)`
                : "Not measured",
        severityScore: state.severityScore || null,
        followUpAnswers: qaHistory,
        urgency,
        possibleConditions,
        importantSymptomsToMonitor: followUpPlan.warningSignsToWatch,
        selfCareGuidance,
        medicationGuidance,
        historyComparison,
        followUpPlan
    };

    return finalReport;
}

module.exports = {
    classifyUrgency,
    evaluatePossibleConditions,
    buildFollowUpPlan,
    generateFullClinicalAssessment
};
