const express = require("express");
const { getDb, safeJsonParse, logAudit } = require("../db/database");
const { generateId } = require("../utils/crypto");
const { requireAuth, resolveActiveProfile } = require("../middleware/auth");
const { detectEmergency } = require("../clinical/emergencyDetector");
const { parseTemperature } = require("../clinical/knowledgeBase");

const router = express.Router();
router.use(requireAuth, resolveActiveProfile);

function hydrateRecoveryLog(row) {
    return {
        id: row.id,
        profileId: row.profile_id,
        assessmentId: row.assessment_id,
        temperatureC: row.temperature_c,
        temperatureF: row.temperature_f,
        severityScore: row.severity_score,
        symptomsPresent: safeJsonParse(row.symptoms_present_json, []),
        newSymptoms: safeJsonParse(row.new_symptoms_json, []),
        notes: row.notes,
        alertLevel: row.alert_level,
        alertMessage: row.alert_message,
        loggedAt: row.logged_at
    };
}

router.get("/dashboard", (req, res) => {
    const db = getDb();
    const profileId = req.profile.id;

    const latestAssessmentRow = db
        .prepare(
            "SELECT * FROM assessments WHERE user_id = ? AND profile_id = ? ORDER BY created_at DESC LIMIT 1"
        )
        .get(req.user.id, profileId);

    const recentAssessments = db
        .prepare(
            "SELECT id, status, initial_input, urgency_level, created_at, updated_at, final_report_json FROM assessments WHERE user_id = ? AND profile_id = ? ORDER BY created_at DESC LIMIT 5"
        )
        .all(req.user.id, profileId)
        .map((a) => {
            const report = safeJsonParse(a.final_report_json, null);
            return {
                id: a.id,
                status: a.status,
                initialInput: a.initial_input,
                urgencyLevel: a.urgency_level,
                urgencyLabel: report?.urgency?.label || `Level ${a.urgency_level}`,
                possibleConditions: (report?.possibleConditions || []).map((c) => c.name),
                createdAt: a.created_at
            };
        });

    const recentRecords = db
        .prepare(
            "SELECT id, record_type, title, episode_date, confirmed_diagnosis, outcome FROM medical_records WHERE user_id = ? AND profile_id = ? ORDER BY episode_date DESC LIMIT 6"
        )
        .all(req.user.id, profileId);

    const recentReports = db
        .prepare(
            "SELECT id, original_name, report_type, report_date, plain_language_summary, abnormal_flags_json, clinician_review_required FROM uploaded_reports WHERE user_id = ? AND profile_id = ? ORDER BY report_date DESC LIMIT 5"
        )
        .all(req.user.id, profileId)
        .map((r) => ({
            id: r.id,
            originalName: r.original_name,
            reportType: r.report_type,
            reportDate: r.report_date,
            plainLanguageSummary: r.plain_language_summary,
            abnormalFlags: safeJsonParse(r.abnormal_flags_json, []),
            clinicianReviewRequired: Boolean(r.clinician_review_required)
        }));

    const recoveryLogs = db
        .prepare(
            "SELECT * FROM recovery_logs WHERE user_id = ? AND profile_id = ? ORDER BY logged_at DESC LIMIT 14"
        )
        .all(req.user.id, profileId)
        .map(hydrateRecoveryLog);

    const reminders = db
        .prepare(
            "SELECT * FROM follow_up_reminders WHERE user_id = ? AND profile_id = ? ORDER BY status ASC, due_at ASC LIMIT 12"
        )
        .all(req.user.id, profileId);

    res.json({
        profile: req.profile,
        latestAssessment: latestAssessmentRow
            ? {
                  id: latestAssessmentRow.id,
                  status: latestAssessmentRow.status,
                  urgencyLevel: latestAssessmentRow.urgency_level,
                  finalReport: safeJsonParse(latestAssessmentRow.final_report_json, null),
                  createdAt: latestAssessmentRow.created_at
              }
            : null,
        recentAssessments,
        recentRecords,
        recentReports,
        recoveryLogs,
        reminders
    });
});

router.get("/logs", (req, res) => {
    const db = getDb();
    const rows = db
        .prepare(
            "SELECT * FROM recovery_logs WHERE user_id = ? AND profile_id = ? ORDER BY logged_at DESC LIMIT 30"
        )
        .all(req.user.id, req.profile.id);
    res.json({ logs: rows.map(hydrateRecoveryLog) });
});

router.post("/logs", (req, res) => {
    const {
        assessmentId = null,
        temperature = "",
        severityScore = 3,
        symptomsPresent = [],
        newSymptoms = [],
        notes = ""
    } = req.body || {};

    const parsedTemp = parseTemperature(temperature);
    const sev = Math.min(10, Math.max(1, Number(severityScore) || 3));
    const combinedText = `${(newSymptoms || []).join(" ")} ${notes}`;

    const emergencyCheck = detectEmergency({
        text: combinedText,
        selectedSymptoms: newSymptoms,
        temperatureC: parsedTemp?.tempC ?? null,
        age: req.profile.age,
        existingSymptoms: symptomsPresent
    });

    const db = getDb();
    const prevLog = db
        .prepare(
            "SELECT * FROM recovery_logs WHERE user_id = ? AND profile_id = ? ORDER BY logged_at DESC LIMIT 1"
        )
        .get(req.user.id, req.profile.id);

    let alertLevel = 1;
    let alertMessage = "Recovery metrics logged. Continue monitoring as advised.";

    if (emergencyCheck.isEmergency) {
        alertLevel = 4;
        alertMessage =
            "EMERGENCY WARNING DETECTED in your recovery log! Seek immediate medical emergency care (India: 112/108 | International: 911/999).";
    } else if (
        (parsedTemp && parsedTemp.tempC >= 39.4) ||
        sev >= 8 ||
        (prevLog && sev - prevLog.severity_score >= 3) ||
        (Array.isArray(newSymptoms) && newSymptoms.length > 0 && sev >= 6)
    ) {
        alertLevel = 3;
        alertMessage =
            "Worsening trend or high fever detected. Prompt medical evaluation is recommended — do not wait for your scheduled follow-up reminder.";
    } else if (
        (parsedTemp && parsedTemp.tempC >= 38.0 && prevLog && prevLog.temperature_c >= 38.0) ||
        (Array.isArray(newSymptoms) && newSymptoms.length > 0)
    ) {
        alertLevel = 2;
        alertMessage =
            "Persistent fever or new symptom reported. Contact a healthcare professional for clinical review.";
    }

    const id = generateId("log");
    const now = new Date().toISOString();

    db.prepare(
        `INSERT INTO recovery_logs (
            id, user_id, profile_id, assessment_id, temperature_c, temperature_f,
            severity_score, symptoms_present_json, new_symptoms_json, notes,
            alert_level, alert_message, logged_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        id,
        req.user.id,
        req.profile.id,
        assessmentId,
        parsedTemp?.tempC ?? null,
        parsedTemp?.tempF ?? null,
        sev,
        JSON.stringify(Array.isArray(symptomsPresent) ? symptomsPresent : []),
        JSON.stringify(Array.isArray(newSymptoms) ? newSymptoms : []),
        String(notes).trim(),
        alertLevel,
        alertMessage,
        now
    );

    if (alertLevel >= 3) {
        db.prepare(
            `INSERT INTO follow_up_reminders (
                id, user_id, profile_id, assessment_id, reminder_type, title, instructions, due_at, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
            generateId("rem"),
            req.user.id,
            req.profile.id,
            assessmentId,
            "doctor_appointment",
            alertLevel === 4 ? "URGENT: Seek Emergency Care Now" : "Escalated Medical Review Recommended",
            alertMessage,
            now,
            "escalated",
            now
        );
    }

    logAudit(db, {
        userId: req.user.id,
        action: "RECOVERY_LOG_CREATED",
        resourceType: "recovery_log",
        resourceId: id,
        details: { alertLevel, temperatureC: parsedTemp?.tempC ?? null }
    });

    const created = db.prepare("SELECT * FROM recovery_logs WHERE id = ?").get(id);
    res.status(201).json({
        log: hydrateRecoveryLog(created),
        emergencyCheck
    });
});

router.get("/reminders", (req, res) => {
    const db = getDb();
    const rows = db
        .prepare(
            "SELECT * FROM follow_up_reminders WHERE user_id = ? AND profile_id = ? ORDER BY due_at ASC"
        )
        .all(req.user.id, req.profile.id);
    res.json({ reminders: rows });
});

router.post("/reminders", (req, res) => {
    const {
        reminderType = "doctor_appointment",
        title,
        instructions = "",
        dueAt
    } = req.body || {};

    if (!title || !dueAt) {
        return res
            .status(400)
            .json({ error: "Reminder title and due date/time are required." });
    }

    const db = getDb();
    const id = generateId("rem");
    const now = new Date().toISOString();
    db.prepare(
        `INSERT INTO follow_up_reminders (
            id, user_id, profile_id, assessment_id, reminder_type, title, instructions, due_at, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        id,
        req.user.id,
        req.profile.id,
        null,
        reminderType,
        String(title).trim(),
        String(instructions).trim(),
        new Date(dueAt).toISOString(),
        "pending",
        now
    );

    const created = db.prepare("SELECT * FROM follow_up_reminders WHERE id = ?").get(id);
    res.status(201).json({ reminder: created });
});

router.patch("/reminders/:id", (req, res) => {
    const { status } = req.body || {};
    if (!["pending", "completed", "escalated"].includes(status)) {
        return res.status(400).json({ error: "Invalid reminder status." });
    }
    const db = getDb();
    const existing = db
        .prepare("SELECT * FROM follow_up_reminders WHERE id = ? AND user_id = ?")
        .get(req.params.id, req.user.id);
    if (!existing) {
        return res.status(404).json({ error: "Reminder not found." });
    }
    db.prepare("UPDATE follow_up_reminders SET status = ? WHERE id = ?").run(
        status,
        existing.id
    );
    const updated = db
        .prepare("SELECT * FROM follow_up_reminders WHERE id = ?")
        .get(existing.id);
    res.json({ reminder: updated });
});

module.exports = router;
