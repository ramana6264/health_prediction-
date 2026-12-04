/**
 * Previous Medical History Matching Engine (Feature 9)
 * Compares new symptoms against chronological medical records.
 * Highlights similarities, differences, new warning signs, and never assumes
 * an old diagnosis or old prescription applies again.
 */

const { SYMPTOM_SYNONYMS } = require("./knowledgeBase");

function normalizeSymptomLabel(s) {
    const raw = String(s || "").toLowerCase().trim();
    for (const sym of SYMPTOM_SYNONYMS) {
        if (sym.key === raw || sym.label.toLowerCase() === raw || sym.patterns.some((p) => p.test(raw))) {
            return sym.key;
        }
    }
    return raw.replace(/\s+/g, "_");
}

function symptomDisplayName(key) {
    const found = SYMPTOM_SYNONYMS.find((s) => s.key === key);
    return found ? found.label : key.replace(/_/g, " ");
}

function compareWithMedicalHistory({
    currentSymptoms = [],
    medicalRecords = [],
    profile = {}
}) {
    if (!profile.authorizedForAi) {
        return {
            authorized: false,
            hasMatches: false,
            matches: [],
            summaryMessage:
                "Medical history matching is disabled for this profile's AI authorization settings."
        };
    }

    const currentSet = new Set(currentSymptoms.map(normalizeSymptomLabel));
    const matches = [];

    for (const record of medicalRecords) {
        const recordSymptomsRaw = Array.isArray(record.symptoms) ? record.symptoms : [];
        const recordSet = new Set(recordSymptomsRaw.map(normalizeSymptomLabel));

        const sharedKeys = [...currentSet].filter((k) => recordSet.has(k));
        if (sharedKeys.length === 0) continue;

        const newInCurrent = [...currentSet].filter((k) => !recordSet.has(k));
        const onlyInPast = [...recordSet].filter((k) => !currentSet.has(k));

        const newWarningDifferences = newInCurrent.filter((k) =>
            ["fever", "pain_behind_eyes", "skin_rash", "burning_urination", "vomiting", "wheezing"].includes(k)
        );

        matches.push({
            recordId: record.id,
            title: record.title,
            recordType: record.record_type || record.recordType,
            episodeDate: record.episode_date || record.episodeDate,
            confirmedDiagnosis: record.confirmed_diagnosis || record.confirmedDiagnosis || "Not specified",
            clinicianName: record.clinician_name || record.clinicianName || "",
            previousMedications: Array.isArray(record.medications) ? record.medications : [],
            previousOutcome: record.outcome || "",
            sharedSymptoms: sharedKeys.map(symptomDisplayName),
            newCurrentSymptoms: newInCurrent.map(symptomDisplayName),
            previousOnlySymptoms: onlyInPast.map(symptomDisplayName),
            newWarningDifferences: newWarningDifferences.map(symptomDisplayName),
            similarityScore: sharedKeys.length
        });
    }

    matches.sort((a, b) => b.similarityScore - a.similarityScore);

    if (matches.length === 0) {
        return {
            authorized: true,
            hasMatches: false,
            matches: [],
            summaryMessage:
                "No closely matching previous symptom episodes were found in your recorded medical history.",
            safetyNotice:
                "Every illness episode should be evaluated on its own current symptoms and warning signs."
        };
    }

    const top = matches[0];
    const hasPreviousMed = top.previousMedications.length > 0;

    let summaryMessage = `Your current symptoms (${top.sharedSymptoms.join(", ")}) share similarities with a previous record from ${top.episodeDate} (${top.confirmedDiagnosis || top.title}).`;
    if (top.newCurrentSymptoms.length > 0) {
        summaryMessage += ` However, you are also reporting new symptoms not listed in that episode (${top.newCurrentSymptoms.join(", ")}).`;
    }
    summaryMessage +=
        " Similar symptoms can have different causes, so a previous diagnosis does not confirm your current condition.";

    const prescriptionWarning = hasPreviousMed
        ? `Previous medication recorded (${top.previousMedications.join(", ")}) is shown strictly for your medical history reference. Do NOT automatically restart an old prescription without checking with a doctor or pharmacist whether it is safe and appropriate today.`
        : "Review any past treatments with a healthcare professional before reusing them.";

    return {
        authorized: true,
        hasMatches: true,
        matches: matches.slice(0, 3),
        summaryMessage,
        prescriptionWarning
    };
}

module.exports = {
    compareWithMedicalHistory
};
