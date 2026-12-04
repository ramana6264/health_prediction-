const express = require("express");
const { getDb, safeJsonParse, logAudit } = require("../db/database");
const { generateId } = require("../utils/crypto");
const { requireAuth, resolveActiveProfile } = require("../middleware/auth");
const { detectEmergency } = require("../clinical/emergencyDetector");
const { generateGroundedChatReply } = require("../services/hybridAI");
const { getAllCatalogMedications } = require("../clinical/medicationSafety");

const router = express.Router();
router.use(requireAuth, resolveActiveProfile);

router.get("/chat/messages", (req, res) => {
    const db = getDb();
    const rows = db
        .prepare(
            "SELECT * FROM chat_messages WHERE user_id = ? AND profile_id = ? ORDER BY created_at ASC LIMIT 60"
        )
        .all(req.user.id, req.profile.id)
        .map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            structured: safeJsonParse(m.structured_json, null),
            createdAt: m.created_at
        }));
    res.json({ messages: rows });
});

router.post("/chat/ask", async (req, res) => {
    const { question, language = req.user.preferred_language || "en" } = req.body || {};
    if (!question || !String(question).trim()) {
        return res.status(400).json({ error: "Please enter a health question." });
    }

    const db = getDb();
    const cleanQuestion = String(question).trim();

    const emergencyCheck = detectEmergency({
        text: cleanQuestion,
        age: req.profile.age
    });

    const records = req.profile.authorizedForAi
        ? db
              .prepare(
                  "SELECT * FROM medical_records WHERE user_id = ? AND profile_id = ? ORDER BY episode_date DESC LIMIT 8"
              )
              .all(req.user.id, req.profile.id)
              .map((r) => ({
                  id: r.id,
                  title: r.title,
                  episodeDate: r.episode_date,
                  confirmedDiagnosis: r.confirmed_diagnosis,
                  symptoms: safeJsonParse(r.symptoms_json, []),
                  medications: safeJsonParse(r.medications_json, [])
              }))
        : [];

    const reports = req.profile.authorizedForAi
        ? db
              .prepare(
                  "SELECT * FROM uploaded_reports WHERE user_id = ? AND profile_id = ? ORDER BY report_date DESC LIMIT 4"
              )
              .all(req.user.id, req.profile.id)
              .map((rep) => ({
                  id: rep.id,
                  originalName: rep.original_name,
                  reportDate: rep.report_date,
                  plainLanguageSummary: rep.plain_language_summary,
                  abnormalFlags: safeJsonParse(rep.abnormal_flags_json, [])
              }))
        : [];

    const latestAsmRow = db
        .prepare(
            "SELECT final_report_json FROM assessments WHERE user_id = ? AND profile_id = ? AND final_report_json IS NOT NULL ORDER BY created_at DESC LIMIT 1"
        )
        .get(req.user.id, req.profile.id);
    const latestAssessment = latestAsmRow
        ? safeJsonParse(latestAsmRow.final_report_json, null)
        : null;

    const reply = await generateGroundedChatReply({
        question: cleanQuestion,
        language,
        profile: req.profile,
        records,
        reports,
        latestAssessment,
        emergencyCheck
    });

    const now = new Date().toISOString();
    const userMsgId = generateId("msg");
    const aiMsgId = generateId("msg");

    db.prepare(
        `INSERT INTO chat_messages (id, user_id, profile_id, assessment_id, role, content, structured_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        userMsgId,
        req.user.id,
        req.profile.id,
        latestAssessment?.assessmentId || null,
        "user",
        cleanQuestion,
        null,
        now
    );

    db.prepare(
        `INSERT INTO chat_messages (id, user_id, profile_id, assessment_id, role, content, structured_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        aiMsgId,
        req.user.id,
        req.profile.id,
        latestAssessment?.assessmentId || null,
        "assistant",
        reply.formattedText,
        JSON.stringify({
            provider: reply.provider,
            emergency: emergencyCheck.isEmergency,
            ...reply.structured
        }),
        new Date(Date.now() + 10).toISOString()
    );

    logAudit(db, {
        userId: req.user.id,
        action: "HEALTH_CHAT_QUERY",
        resourceType: "chat_message",
        resourceId: aiMsgId,
        details: { emergency: emergencyCheck.isEmergency }
    });

    res.json({
        userMessage: {
            id: userMsgId,
            role: "user",
            content: cleanQuestion,
            createdAt: now
        },
        assistantMessage: {
            id: aiMsgId,
            role: "assistant",
            content: reply.formattedText,
            structured: {
                provider: reply.provider,
                emergency: emergencyCheck.isEmergency,
                ...reply.structured
            },
            createdAt: now
        },
        emergencyCheck
    });
});

router.delete("/chat/messages", (req, res) => {
    const db = getDb();
    db.prepare("DELETE FROM chat_messages WHERE user_id = ? AND profile_id = ?").run(
        req.user.id,
        req.profile.id
    );
    res.json({ cleared: true });
});

router.get("/medications/guide", (req, res) => {
    const db = getDb();
    const latestAsmRow = db
        .prepare(
            "SELECT id, status, initial_input, urgency_level, created_at, final_report_json FROM assessments WHERE user_id = ? AND profile_id = ? AND final_report_json IS NOT NULL ORDER BY created_at DESC LIMIT 1"
        )
        .get(req.user.id, req.profile.id);
    const latestReport = latestAsmRow
        ? safeJsonParse(latestAsmRow.final_report_json, null)
        : null;

    const allCatalogGuide = getAllCatalogMedications(req.profile);
    const recommendedForAssessment = latestReport?.medicationGuidance || null;

    res.json({
        profileSnapshot: {
            profileName: req.profile.profileName,
            age: req.profile.age,
            isPregnant: req.profile.isPregnant,
            allergies: req.profile.allergies,
            chronicConditions: req.profile.chronicConditions,
            currentMedications: req.profile.currentMedications
        },
        hasLatestAssessment: Boolean(latestReport),
        latestAssessmentSummary: latestReport
            ? {
                  id: latestAsmRow.id,
                  status: latestAsmRow.status,
                  initialInput: latestAsmRow.initial_input,
                  reportedSymptoms: latestReport.reportedSymptoms || [],
                  possibleConditions: (latestReport.possibleConditions || []).map((c) => c.name),
                  urgencyLevel: latestAsmRow.urgency_level,
                  urgencyLabel: latestReport.urgency?.label || "",
                  createdAt: latestAsmRow.created_at
              }
            : null,
        latestConditions: (latestReport?.possibleConditions || []).map((c) => c.name),
        recommendedForAssessment,
        guide: allCatalogGuide
    });
});

module.exports = router;
