const express = require("express");
const { getDb, safeJsonParse, logAudit } = require("../db/database");
const { generateId } = require("../utils/crypto");
const { requireAuth, resolveActiveProfile, hydrateProfile } = require("../middleware/auth");
const {
    describeMedicineUsage,
    screenSingleMedication
} = require("../clinical/medicationSafety");

const router = express.Router();
router.use(requireAuth, resolveActiveProfile);

const VALID_STATUSES = new Set(["need_to_buy", "using", "previous"]);

function syncUsingMedsToProfile(db, userId, profileId) {
    const usingRows = db
        .prepare(
            "SELECT name FROM profile_medications WHERE user_id = ? AND profile_id = ? AND status = 'using' ORDER BY updated_at DESC"
        )
        .all(userId, profileId);
    const names = usingRows.map((r) => r.name);
    db.prepare(
        "UPDATE patient_profiles SET current_medications_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
    ).run(JSON.stringify(names), new Date().toISOString(), profileId, userId);

    const updatedProfileRow = db
        .prepare("SELECT * FROM patient_profiles WHERE id = ? AND user_id = ?")
        .get(profileId, userId);
    return updatedProfileRow ? hydrateProfile(updatedProfileRow) : null;
}

function backfillProfileCurrentMeds(db, userId, profile) {
    const existingRows = db
        .prepare(
            "SELECT id, name, status FROM profile_medications WHERE user_id = ? AND profile_id = ?"
        )
        .all(userId, profile.id);
    const existingNamesLower = new Set(
        existingRows.filter((r) => r.status === "using").map((r) => r.name.toLowerCase().trim())
    );

    const now = new Date().toISOString();
    for (const rawMed of profile.currentMedications || []) {
        const clean = String(rawMed || "").trim();
        if (!clean || existingNamesLower.has(clean.toLowerCase())) continue;

        const info = describeMedicineUsage({ name: clean });
        db.prepare(
            `INSERT INTO profile_medications (
                id, user_id, profile_id, name, status, used_for, symptoms_json,
                dosage_note, source, assessment_id, catalog_id, started_at, ended_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
            generateId("med"),
            userId,
            profile.id,
            clean,
            "using",
            info.usedFor,
            JSON.stringify(info.symptoms),
            "",
            "profile",
            null,
            info.catalogId || "",
            now,
            null,
            now,
            now
        );
        existingNamesLower.add(clean.toLowerCase());
    }
}

function hydrateMedicationRow(row, profile) {
    const rawSymptoms = safeJsonParse(row.symptoms_json, []);
    const info = describeMedicineUsage({
        name: row.name,
        usedFor: row.used_for,
        symptoms: rawSymptoms,
        catalogId: row.catalog_id
    });
    const screening = screenSingleMedication({
        name: row.name,
        catalogId: info.catalogId,
        profile
    });

    return {
        id: row.id,
        profileId: row.profile_id,
        name: row.name,
        status: row.status,
        usedFor: info.usedFor,
        symptoms: info.symptoms,
        dosageNote: row.dosage_note || "",
        source: row.source,
        assessmentId: row.assessment_id || null,
        catalogId: info.catalogId || "",
        safetyStatus: screening.safetyStatus,
        personalizedWarnings: screening.personalizedWarnings || [],
        precautions: screening.precautions,
        sideEffects: screening.sideEffects,
        interactions: screening.interactions || [],
        contraindications: screening.contraindications || [],
        ageRestrictions: screening.ageRestrictions,
        pregnancyNote: screening.pregnancyNote,
        professionalAdviceNote: screening.professionalAdviceNote,
        startedAt: row.started_at,
        endedAt: row.ended_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

function listGroupedMedications(db, userId, profile) {
    const rows = db
        .prepare(
            "SELECT * FROM profile_medications WHERE user_id = ? AND profile_id = ? ORDER BY updated_at DESC, created_at DESC"
        )
        .all(userId, profile.id);

    const hydrated = rows.map((r) => hydrateMedicationRow(r, profile));
    return {
        needToBuy: hydrated.filter((m) => m.status === "need_to_buy"),
        using: hydrated.filter((m) => m.status === "using"),
        previous: hydrated.filter((m) => m.status === "previous")
    };
}

router.get("/lookup", (req, res) => {
    const q = String(req.query.q || "").trim();
    if (!q) {
        return res.json({ usedFor: "", symptoms: [], catalogId: "" });
    }
    const info = describeMedicineUsage({ name: q });
    const screening = screenSingleMedication({
        name: q,
        catalogId: info.catalogId,
        profile: req.profile
    });
    res.json({
        catalogId: info.catalogId,
        usedFor: info.usedFor,
        symptoms: info.symptoms,
        safetyStatus: screening.safetyStatus,
        personalizedWarnings: screening.personalizedWarnings
    });
});

router.get("/", (req, res) => {
    const db = getDb();
    backfillProfileCurrentMeds(db, req.user.id, req.profile);
    const lists = listGroupedMedications(db, req.user.id, req.profile);
    res.json({
        profileSnapshot: {
            id: req.profile.id,
            profileName: req.profile.profileName,
            age: req.profile.age,
            isPregnant: req.profile.isPregnant,
            allergies: req.profile.allergies,
            chronicConditions: req.profile.chronicConditions,
            currentMedications: req.profile.currentMedications
        },
        safetyBanner:
            "Informational guidance only — not a prescription. Always check active ingredients, allergies, and exact dosage with a licensed doctor or pharmacist.",
        ...lists
    });
});

router.post("/", (req, res) => {
    const {
        name,
        status = "need_to_buy",
        usedFor = "",
        symptoms = [],
        dosageNote = "",
        source = "manual",
        assessmentId = null,
        catalogId = ""
    } = req.body || {};

    const cleanName = String(name || "").trim();
    if (!cleanName) {
        return res.status(400).json({ error: "Medicine name is required." });
    }
    if (!VALID_STATUSES.has(status)) {
        return res.status(400).json({ error: "Invalid medication list status." });
    }

    const db = getDb();
    const parsedSymptoms = Array.isArray(symptoms)
        ? symptoms.map((s) => String(s).trim()).filter(Boolean)
        : String(symptoms || "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean);

    const info = describeMedicineUsage({
        name: cleanName,
        usedFor,
        symptoms: parsedSymptoms,
        catalogId
    });

    // Check duplicate in the same status for this profile
    const existing = db
        .prepare(
            "SELECT * FROM profile_medications WHERE user_id = ? AND profile_id = ? AND status = ? AND LOWER(name) = LOWER(?)"
        )
        .get(req.user.id, req.profile.id, status, cleanName);

    if (existing) {
        const lists = listGroupedMedications(db, req.user.id, req.profile);
        return res.status(200).json({
            alreadyExists: true,
            medication: hydrateMedicationRow(existing, req.profile),
            ...lists
        });
    }

    const now = new Date().toISOString();
    const id = generateId("med");

    db.prepare(
        `INSERT INTO profile_medications (
            id, user_id, profile_id, name, status, used_for, symptoms_json,
            dosage_note, source, assessment_id, catalog_id, started_at, ended_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        id,
        req.user.id,
        req.profile.id,
        cleanName,
        status,
        info.usedFor,
        JSON.stringify(info.symptoms),
        String(dosageNote || "").trim(),
        source,
        assessmentId || null,
        info.catalogId || "",
        status === "using" ? now : null,
        status === "previous" ? now : null,
        now,
        now
    );

    const refreshedProfile =
        status === "using"
            ? syncUsingMedsToProfile(db, req.user.id, req.profile.id) || req.profile
            : req.profile;

    logAudit(db, {
        userId: req.user.id,
        action: "MEDICATION_ADDED",
        resourceType: "profile_medication",
        resourceId: id,
        details: { profileId: req.profile.id, status, source }
    });

    const created = db.prepare("SELECT * FROM profile_medications WHERE id = ?").get(id);
    const lists = listGroupedMedications(db, req.user.id, refreshedProfile);

    res.status(201).json({
        medication: hydrateMedicationRow(created, refreshedProfile),
        ...lists
    });
});

router.patch("/:id", (req, res) => {
    const db = getDb();
    const existing = db
        .prepare(
            "SELECT * FROM profile_medications WHERE id = ? AND user_id = ? AND profile_id = ?"
        )
        .get(req.params.id, req.user.id, req.profile.id);

    if (!existing) {
        return res.status(404).json({ error: "Medication entry not found for this patient profile." });
    }

    const { status, usedFor, symptoms, dosageNote } = req.body || {};
    if (status !== undefined && !VALID_STATUSES.has(status)) {
        return res.status(400).json({ error: "Invalid medication status." });
    }

    const nextStatus = status || existing.status;
    const now = new Date().toISOString();
    const nextStartedAt =
        nextStatus === "using" && existing.status !== "using"
            ? now
            : existing.started_at;
    const nextEndedAt =
        nextStatus === "previous" && existing.status !== "previous"
            ? now
            : nextStatus !== "previous"
            ? null
            : existing.ended_at;

    const nextSymptoms =
        symptoms !== undefined
            ? Array.isArray(symptoms)
                ? symptoms.map((s) => String(s).trim()).filter(Boolean)
                : String(symptoms || "")
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean)
            : safeJsonParse(existing.symptoms_json, []);

    db.prepare(
        `UPDATE profile_medications SET
            status = ?,
            used_for = ?,
            symptoms_json = ?,
            dosage_note = ?,
            started_at = ?,
            ended_at = ?,
            updated_at = ?
         WHERE id = ? AND user_id = ? AND profile_id = ?`
    ).run(
        nextStatus,
        usedFor !== undefined ? String(usedFor).trim() : existing.used_for,
        JSON.stringify(nextSymptoms),
        dosageNote !== undefined ? String(dosageNote).trim() : existing.dosage_note,
        nextStartedAt,
        nextEndedAt,
        now,
        existing.id,
        req.user.id,
        req.profile.id
    );

    const refreshedProfile =
        existing.status === "using" || nextStatus === "using"
            ? syncUsingMedsToProfile(db, req.user.id, req.profile.id) || req.profile
            : req.profile;

    logAudit(db, {
        userId: req.user.id,
        action: "MEDICATION_UPDATED",
        resourceType: "profile_medication",
        resourceId: existing.id,
        details: { fromStatus: existing.status, toStatus: nextStatus }
    });

    const updated = db.prepare("SELECT * FROM profile_medications WHERE id = ?").get(existing.id);
    const lists = listGroupedMedications(db, req.user.id, refreshedProfile);

    res.json({
        medication: hydrateMedicationRow(updated, refreshedProfile),
        ...lists
    });
});

router.delete("/:id", (req, res) => {
    const db = getDb();
    const existing = db
        .prepare(
            "SELECT * FROM profile_medications WHERE id = ? AND user_id = ? AND profile_id = ?"
        )
        .get(req.params.id, req.user.id, req.profile.id);

    if (!existing) {
        return res.status(404).json({ error: "Medication entry not found for this patient profile." });
    }

    db.prepare(
        "DELETE FROM profile_medications WHERE id = ? AND user_id = ? AND profile_id = ?"
    ).run(existing.id, req.user.id, req.profile.id);

    const refreshedProfile =
        existing.status === "using"
            ? syncUsingMedsToProfile(db, req.user.id, req.profile.id) || req.profile
            : req.profile;

    logAudit(db, {
        userId: req.user.id,
        action: "MEDICATION_DELETED",
        resourceType: "profile_medication",
        resourceId: existing.id
    });

    const lists = listGroupedMedications(db, req.user.id, refreshedProfile);
    res.json({ deleted: true, ...lists });
});

module.exports = router;
module.exports.syncUsingMedsToProfile = syncUsingMedsToProfile;
module.exports.backfillProfileCurrentMeds = backfillProfileCurrentMeds;
