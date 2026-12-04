const express = require("express");
const { getDb, safeJsonParse, logAudit } = require("../db/database");
const { generateId, decryptText } = require("../utils/crypto");
const { requireAuth, resolveActiveProfile } = require("../middleware/auth");
const { detectEmergency } = require("../clinical/emergencyDetector");
const {
    initializeStructuredState,
    applyAnswerToState,
    selectNextQuestion
} = require("../clinical/questionEngine");
const { generateFullClinicalAssessment } = require("../clinical/assessmentEngine");

const router = express.Router();

function loadProfileRecords(db, profileId, userId) {
    return db
        .prepare(
            "SELECT * FROM medical_records WHERE profile_id = ? AND user_id = ? ORDER BY episode_date DESC, created_at DESC"
        )
        .all(profileId, userId)
        .map((r) => ({
            id: r.id,
            recordType: r.record_type,
            title: r.title,
            episodeDate: r.episode_date,
            clinicianName: r.clinician_name,
            facilityName: r.facility_name,
            confirmedDiagnosis: r.confirmed_diagnosis,
            symptoms: safeJsonParse(r.symptoms_json, []),
            medications: safeJsonParse(r.medications_json, []),
            outcome: r.outcome,
            notes: decryptText(r.notes_encrypted)
        }));
}

function hydrateAssessmentRow(row) {
    if (!row) return null;
    return {
        id: row.id,
        profileId: row.profile_id,
        status: row.status,
        language: row.language,
        initialInput: row.initial_input,
        structuredState: safeJsonParse(row.structured_symptoms_json, {}),
        qaHistory: safeJsonParse(row.qa_history_json, []),
        askedKeys: safeJsonParse(row.asked_keys_json, []),
        currentQuestion: safeJsonParse(row.current_question_json, null),
        emergencyAlert: safeJsonParse(row.emergency_alert_json, null),
        urgencyLevel: row.urgency_level,
        possibleConditions: safeJsonParse(row.possible_conditions_json, []),
        medicationGuidance: safeJsonParse(row.medication_guidance_json, null),
        historyComparison: safeJsonParse(row.history_comparison_json, null),
        followUpPlan: safeJsonParse(row.follow_up_plan_json, null),
        finalReport: safeJsonParse(row.final_report_json, null),
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

function finalizeAssessment({ db, assessmentId, userId, profile, initialInput, state, qaHistory, emergencyCheck }) {
    const records = loadProfileRecords(db, profile.id, userId);
    const finalReport = generateFullClinicalAssessment({
        assessmentId,
        initialInput,
        state,
        qaHistory,
        profile,
        medicalRecords: records,
        emergencyCheck
    });

    const status = emergencyCheck?.isEmergency ? "emergency_stopped" : "completed";
    const now = new Date().toISOString();

    db.prepare(
        `UPDATE assessments SET
            status = ?,
            structured_symptoms_json = ?,
            qa_history_json = ?,
            current_question_json = NULL,
            emergency_alert_json = ?,
            urgency_level = ?,
            possible_conditions_json = ?,
            medication_guidance_json = ?,
            history_comparison_json = ?,
            follow_up_plan_json = ?,
            final_report_json = ?,
            updated_at = ?
         WHERE id = ?`
    ).run(
        status,
        JSON.stringify(state),
        JSON.stringify(qaHistory),
        emergencyCheck?.isEmergency ? JSON.stringify(emergencyCheck) : null,
        finalReport.urgency.level,
        JSON.stringify(finalReport.possibleConditions),
        JSON.stringify(finalReport.medicationGuidance),
        JSON.stringify(finalReport.historyComparison),
        JSON.stringify(finalReport.followUpPlan),
        JSON.stringify(finalReport),
        now,
        assessmentId
    );

    // Create individualized follow-up reminder automatically (non-emergency)
    if (!emergencyCheck?.isEmergency && finalReport.followUpPlan?.nextFollowUpAt) {
        db.prepare(
            `INSERT INTO follow_up_reminders (
                id, user_id, profile_id, assessment_id, reminder_type, title, instructions, due_at, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
            generateId("rem"),
            userId,
            profile.id,
            assessmentId,
            state.symptoms?.includes("fever") ? "temperature_check" : "symptom_review",
            `Symptom & Recovery Follow-Up (${finalReport.urgency.label})`,
            finalReport.followUpPlan.instructions,
            finalReport.followUpPlan.nextFollowUpAt,
            "pending",
            now
        );
    }

    logAudit(db, {
        userId,
        action: emergencyCheck?.isEmergency ? "ASSESSMENT_EMERGENCY_STOP" : "ASSESSMENT_COMPLETED",
        resourceType: "assessment",
        resourceId: assessmentId,
        details: { urgencyLevel: finalReport.urgency.level }
    });

    const updated = db.prepare("SELECT * FROM assessments WHERE id = ?").get(assessmentId);
    return hydrateAssessmentRow(updated);
}

router.use(requireAuth, resolveActiveProfile);

router.get("/", (req, res) => {
    const db = getDb();
    const rows = db
        .prepare(
            "SELECT * FROM assessments WHERE user_id = ? AND profile_id = ? ORDER BY created_at DESC LIMIT 30"
        )
        .all(req.user.id, req.profile.id);
    res.json({ assessments: rows.map(hydrateAssessmentRow) });
});

router.get("/:id", (req, res) => {
    const db = getDb();
    const row = db
        .prepare("SELECT * FROM assessments WHERE id = ? AND user_id = ?")
        .get(req.params.id, req.user.id);
    if (!row) {
        return res.status(404).json({ error: "Assessment not found." });
    }
    res.json({ assessment: hydrateAssessmentRow(row) });
});

router.post("/start", (req, res) => {
    const {
        initialInput = "",
        selectedSymptoms = [],
        durationText = "",
        severityScore = null,
        bodyLocation = "",
        temperatureInput = "",
        additionalNotes = "",
        language = req.user.preferred_language || "en"
    } = req.body || {};

    if (!String(initialInput).trim() && (!Array.isArray(selectedSymptoms) || selectedSymptoms.length === 0)) {
        return res.status(400).json({
            error: "Please enter your symptoms or select at least one symptom to start the assessment."
        });
    }

    const db = getDb();
    const assessmentId = generateId("asm");
    const now = new Date().toISOString();

    const state = initializeStructuredState({
        initialInput,
        selectedSymptoms,
        durationText,
        severityScore,
        bodyLocation,
        temperatureInput,
        additionalNotes
    });

    const emergencyCheck = detectEmergency({
        text: state.correctedInitialText || `${initialInput} ${additionalNotes}`,
        selectedSymptoms,
        temperatureC: state.temperatureC,
        age: req.profile.age,
        existingSymptoms: state.symptoms
    });

    const askedKeys = [];
    if (state.durationText) askedKeys.push("duration");
    if (state.temperatureC !== null) askedKeys.push("temperature");
    if (state.severityScore !== null) askedKeys.push("severity_impact");

    const nextQuestion = emergencyCheck.isEmergency
        ? null
        : selectNextQuestion(state, askedKeys, req.profile);

    db.prepare(
        `INSERT INTO assessments (
            id, user_id, profile_id, status, language, initial_input,
            structured_symptoms_json, qa_history_json, asked_keys_json,
            current_question_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        assessmentId,
        req.user.id,
        req.profile.id,
        emergencyCheck.isEmergency ? "emergency_stopped" : "in_progress",
        language,
        String(initialInput).trim() || selectedSymptoms.join(", "),
        JSON.stringify(state),
        JSON.stringify([]),
        JSON.stringify(askedKeys),
        nextQuestion ? JSON.stringify(nextQuestion) : null,
        now,
        now
    );

    if (emergencyCheck.isEmergency || !nextQuestion) {
        const completed = finalizeAssessment({
            db,
            assessmentId,
            userId: req.user.id,
            profile: req.profile,
            initialInput: String(initialInput).trim() || selectedSymptoms.join(", "),
            state,
            qaHistory: [],
            emergencyCheck
        });
        return res.status(201).json({ assessment: completed });
    }

    logAudit(db, {
        userId: req.user.id,
        action: "ASSESSMENT_STARTED",
        resourceType: "assessment",
        resourceId: assessmentId
    });

    const row = db.prepare("SELECT * FROM assessments WHERE id = ?").get(assessmentId);
    res.status(201).json({ assessment: hydrateAssessmentRow(row) });
});

router.post("/:id/answer", (req, res) => {
    const db = getDb();
    const row = db
        .prepare("SELECT * FROM assessments WHERE id = ? AND user_id = ?")
        .get(req.params.id, req.user.id);
    if (!row) {
        return res.status(404).json({ error: "Assessment not found." });
    }
    if (row.status !== "in_progress") {
        return res.json({ assessment: hydrateAssessmentRow(row) });
    }

    const currentQuestion = safeJsonParse(row.current_question_json, null);
    if (!currentQuestion) {
        return res.status(400).json({ error: "No active follow-up question in this assessment." });
    }

    const profileRow = db
        .prepare("SELECT * FROM patient_profiles WHERE id = ?")
        .get(row.profile_id);
    const { hydrateProfile } = require("../middleware/auth");
    const profile = profileRow ? hydrateProfile(profileRow) : req.profile;

    const state = safeJsonParse(row.structured_symptoms_json, {});
    const qaHistory = safeJsonParse(row.qa_history_json, []);
    const askedKeys = safeJsonParse(row.asked_keys_json, []);

    const { updatedState, emergencyCheck, answerDisplayText } = applyAnswerToState(
        state,
        currentQuestion.key,
        req.body,
        profile
    );

    const updatedQa = [
        ...qaHistory,
        {
            questionKey: currentQuestion.key,
            question: currentQuestion.question,
            answer: answerDisplayText,
            answeredAt: new Date().toISOString()
        }
    ];
    const updatedAsked = [...new Set([...askedKeys, currentQuestion.key])];

    if (emergencyCheck.isEmergency) {
        const stopped = finalizeAssessment({
            db,
            assessmentId: row.id,
            userId: req.user.id,
            profile,
            initialInput: row.initial_input,
            state: updatedState,
            qaHistory: updatedQa,
            emergencyCheck
        });
        return res.json({ assessment: stopped });
    }

    const nextQuestion = selectNextQuestion(updatedState, updatedAsked, profile);
    if (!nextQuestion) {
        const completed = finalizeAssessment({
            db,
            assessmentId: row.id,
            userId: req.user.id,
            profile,
            initialInput: row.initial_input,
            state: updatedState,
            qaHistory: updatedQa,
            emergencyCheck: { isEmergency: false }
        });
        return res.json({ assessment: completed });
    }

    const now = new Date().toISOString();
    db.prepare(
        `UPDATE assessments SET
            structured_symptoms_json = ?,
            qa_history_json = ?,
            asked_keys_json = ?,
            current_question_json = ?,
            updated_at = ?
         WHERE id = ?`
    ).run(
        JSON.stringify(updatedState),
        JSON.stringify(updatedQa),
        JSON.stringify(updatedAsked),
        JSON.stringify(nextQuestion),
        now,
        row.id
    );

    const updatedRow = db.prepare("SELECT * FROM assessments WHERE id = ?").get(row.id);
    res.json({ assessment: hydrateAssessmentRow(updatedRow) });
});

module.exports = router;
