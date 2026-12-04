const express = require("express");
const fs = require("fs");
const path = require("path");
const { getDb, safeJsonParse, logAudit, UPLOADS_DIR } = require("../db/database");
const { generateId, encryptText, decryptText } = require("../utils/crypto");
const { requireAuth, resolveActiveProfile } = require("../middleware/auth");
const {
    extractReadableTextFromPdfBuffer,
    analyzeReportDocument
} = require("../clinical/reportAnalyzer");
const { extractTextWithGeminiVision } = require("../services/hybridAI");

const router = express.Router();
router.use(requireAuth, resolveActiveProfile);

function hydrateRecord(row) {
    return {
        id: row.id,
        profileId: row.profile_id,
        recordType: row.record_type,
        title: row.title,
        episodeDate: row.episode_date,
        clinicianName: row.clinician_name,
        facilityName: row.facility_name,
        confirmedDiagnosis: row.confirmed_diagnosis,
        symptoms: safeJsonParse(row.symptoms_json, []),
        medications: safeJsonParse(row.medications_json, []),
        outcome: row.outcome,
        notes: decryptText(row.notes_encrypted),
        sourceDocumentId: row.source_document_id,
        createdAt: row.created_at
    };
}

function hydrateReport(row) {
    return {
        id: row.id,
        profileId: row.profile_id,
        originalName: row.original_name,
        mimeType: row.mime_type,
        fileSize: row.file_size,
        reportType: row.report_type,
        reportDate: row.report_date,
        extractedText: decryptText(row.extracted_text_encrypted),
        biomarkers: safeJsonParse(row.parsed_biomarkers_json, []),
        abnormalFlags: safeJsonParse(row.abnormal_flags_json, []),
        comparisonSummary: safeJsonParse(row.comparison_summary_json, null),
        plainLanguageSummary: row.plain_language_summary,
        clinicianReviewRequired: Boolean(row.clinician_review_required),
        createdAt: row.created_at
    };
}

router.get("/records", (req, res) => {
    const db = getDb();
    const rows = db
        .prepare(
            "SELECT * FROM medical_records WHERE user_id = ? AND profile_id = ? ORDER BY episode_date DESC, created_at DESC"
        )
        .all(req.user.id, req.profile.id);
    res.json({ records: rows.map(hydrateRecord) });
});

router.post("/records", (req, res) => {
    const {
        recordType = "consultation",
        title,
        episodeDate,
        clinicianName = "",
        facilityName = "",
        confirmedDiagnosis = "",
        symptoms = [],
        medications = [],
        outcome = "",
        notes = ""
    } = req.body || {};

    if (!title || !episodeDate) {
        return res
            .status(400)
            .json({ error: "Record title and episode date are required." });
    }

    const db = getDb();
    const id = generateId("rec");
    const now = new Date().toISOString();

    db.prepare(
        `INSERT INTO medical_records (
            id, user_id, profile_id, record_type, title, episode_date,
            clinician_name, facility_name, confirmed_diagnosis,
            symptoms_json, medications_json, outcome, notes_encrypted, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        id,
        req.user.id,
        req.profile.id,
        recordType,
        String(title).trim(),
        String(episodeDate).slice(0, 10),
        String(clinicianName).trim(),
        String(facilityName).trim(),
        String(confirmedDiagnosis).trim(),
        JSON.stringify(Array.isArray(symptoms) ? symptoms : []),
        JSON.stringify(Array.isArray(medications) ? medications : []),
        String(outcome).trim(),
        encryptText(notes),
        now
    );

    logAudit(db, {
        userId: req.user.id,
        action: "MEDICAL_RECORD_CREATED",
        resourceType: "medical_record",
        resourceId: id,
        details: { recordType }
    });

    const created = db.prepare("SELECT * FROM medical_records WHERE id = ?").get(id);
    res.status(201).json({ record: hydrateRecord(created) });
});

router.delete("/records/:id", (req, res) => {
    const db = getDb();
    const existing = db
        .prepare("SELECT id FROM medical_records WHERE id = ? AND user_id = ?")
        .get(req.params.id, req.user.id);
    if (!existing) {
        return res.status(404).json({ error: "Record not found." });
    }
    db.prepare("DELETE FROM medical_records WHERE id = ? AND user_id = ?").run(
        req.params.id,
        req.user.id
    );
    logAudit(db, {
        userId: req.user.id,
        action: "MEDICAL_RECORD_DELETED",
        resourceType: "medical_record",
        resourceId: req.params.id
    });
    res.json({ deleted: true });
});

router.get("/reports", (req, res) => {
    const db = getDb();
    const rows = db
        .prepare(
            "SELECT * FROM uploaded_reports WHERE user_id = ? AND profile_id = ? ORDER BY report_date DESC, created_at DESC"
        )
        .all(req.user.id, req.profile.id);
    res.json({ reports: rows.map(hydrateReport) });
});

router.post("/reports/upload", async (req, res) => {
    const {
        originalName = "Medical_Report.txt",
        mimeType = "text/plain",
        fileBase64 = "",
        pastedText = "",
        reportType = "blood_test",
        reportDate = new Date().toISOString().slice(0, 10)
    } = req.body || {};

    const allowedMime = [
        "application/pdf",
        "image/jpeg",
        "image/jpg",
        "image/png",
        "text/plain"
    ];
    if (!allowedMime.includes(mimeType)) {
        return res.status(400).json({
            error: "Unsupported file format. Please upload PDF, JPG, PNG, or plain text report."
        });
    }

    let extractedText = String(pastedText || "").trim();
    let storagePath = "";
    let fileSize = Buffer.byteLength(extractedText, "utf8");

    if (fileBase64) {
        const cleanB64 = String(fileBase64).replace(/^data:[^;]+;base64,/, "");
        const buffer = Buffer.from(cleanB64, "base64");
        fileSize = buffer.length;
        if (fileSize > 10 * 1024 * 1024) {
            return res.status(400).json({ error: "File size exceeds 10 MB limit." });
        }

        const safeExt =
            mimeType === "application/pdf"
                ? ".pdf"
                : mimeType === "image/png"
                ? ".png"
                : mimeType.startsWith("image/")
                ? ".jpg"
                : ".txt";
        const storedFilename = `${generateId("doc")}${safeExt}`;
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
        storagePath = path.join(UPLOADS_DIR, storedFilename);
        fs.writeFileSync(storagePath, buffer);

        if (!extractedText) {
            if (mimeType === "text/plain") {
                extractedText = buffer.toString("utf8");
            } else if (mimeType === "application/pdf") {
                extractedText = extractReadableTextFromPdfBuffer(buffer);
            }
            if ((!extractedText || extractedText.length < 25) && (mimeType.startsWith("image/") || mimeType === "application/pdf")) {
                const visionText = await extractTextWithGeminiVision({
                    base64Data: cleanB64,
                    mimeType: mimeType === "image/jpg" ? "image/jpeg" : mimeType
                });
                if (visionText) {
                    extractedText = visionText;
                }
            }
        }
    }

    const db = getDb();
    const priorRows = db
        .prepare(
            "SELECT * FROM uploaded_reports WHERE user_id = ? AND profile_id = ? AND report_type = ? ORDER BY report_date DESC, created_at DESC LIMIT 3"
        )
        .all(req.user.id, req.profile.id, reportType);
    const priorReports = priorRows.map(hydrateReport);

    const analysis = analyzeReportDocument({
        extractedText,
        reportType,
        previousReports: priorReports
    });

    const reportId = generateId("rep");
    const now = new Date().toISOString();

    db.prepare(
        `INSERT INTO uploaded_reports (
            id, user_id, profile_id, original_name, mime_type, file_size,
            storage_path, report_type, report_date, extracted_text_encrypted,
            parsed_biomarkers_json, abnormal_flags_json, comparison_summary_json,
            plain_language_summary, clinician_review_required, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        reportId,
        req.user.id,
        req.profile.id,
        String(originalName).slice(0, 140),
        mimeType,
        fileSize,
        storagePath,
        reportType,
        String(reportDate).slice(0, 10),
        encryptText(extractedText),
        JSON.stringify(analysis.biomarkers),
        JSON.stringify(analysis.abnormalFlags),
        JSON.stringify(analysis.comparisonSummary),
        analysis.plainLanguageSummary,
        analysis.clinicianReviewRequired ? 1 : 0,
        now
    );

    // Also log chronologically in personal medical records
    db.prepare(
        `INSERT INTO medical_records (
            id, user_id, profile_id, record_type, title, episode_date,
            clinician_name, facility_name, confirmed_diagnosis,
            symptoms_json, medications_json, outcome, notes_encrypted, source_document_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        generateId("rec"),
        req.user.id,
        req.profile.id,
        "lab_report",
        `Uploaded ${reportType.replace(/_/g, " ")}: ${originalName}`,
        String(reportDate).slice(0, 10),
        "",
        "",
        analysis.abnormalFlags.length > 0 ? "Pending clinician interpretation" : "Within general reference ranges",
        JSON.stringify([]),
        JSON.stringify([]),
        analysis.plainLanguageSummary,
        encryptText(extractedText.slice(0, 1200)),
        reportId,
        now
    );

    logAudit(db, {
        userId: req.user.id,
        action: "MEDICAL_REPORT_UPLOADED",
        resourceType: "uploaded_report",
        resourceId: reportId,
        details: { reportType, biomarkerCount: analysis.biomarkers.length }
    });

    const saved = db.prepare("SELECT * FROM uploaded_reports WHERE id = ?").get(reportId);
    res.status(201).json({
        report: hydrateReport(saved),
        analysis
    });
});

module.exports = router;
