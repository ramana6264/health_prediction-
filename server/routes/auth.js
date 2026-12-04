const express = require("express");
const bcrypt = require("bcryptjs");
const { getDb, logAudit, safeJsonParse } = require("../db/database");
const { generateId, decryptText } = require("../utils/crypto");
const {
    sanitizeUser,
    hydrateProfile,
    requireAuth,
    resolveActiveProfile
} = require("../middleware/auth");
const { describeMedicineUsage } = require("../clinical/medicationSafety");

const router = express.Router();

function listUserProfiles(db, userId) {
    const rows = db
        .prepare(
            "SELECT * FROM patient_profiles WHERE user_id = ? ORDER BY is_primary DESC, profile_name ASC"
        )
        .all(userId);
    return rows.map(hydrateProfile);
}

router.post("/register", (req, res) => {
    const {
        email,
        password,
        fullName,
        age,
        sex = "unspecified",
        preferredLanguage = "en",
        region = "India",
        consentAccepted = true
    } = req.body || {};

    if (!email || !password || !fullName) {
        return res
            .status(400)
            .json({ error: "Full name, email, and password are required." });
    }
    if (String(password).length < 6) {
        return res
            .status(400)
            .json({ error: "Password must be at least 6 characters long." });
    }

    const db = getDb();
    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = db
        .prepare("SELECT id FROM users WHERE email = ?")
        .get(normalizedEmail);
    if (existing) {
        return res
            .status(409)
            .json({ error: "An account with this email already exists." });
    }

    const now = new Date().toISOString();
    const userId = generateId("usr");
    const profileId = generateId("prof");
    const passwordHash = bcrypt.hashSync(String(password), 10);

    db.prepare(
        `INSERT INTO users (id, email, password_hash, full_name, preferred_language, role, consent_accepted, consent_accepted_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        userId,
        normalizedEmail,
        passwordHash,
        String(fullName).trim(),
        preferredLanguage,
        "patient",
        consentAccepted ? 1 : 0,
        consentAccepted ? now : null,
        now
    );

    db.prepare(
        `INSERT INTO patient_profiles (
            id, user_id, profile_name, relationship, is_primary, authorized_for_ai,
            age, sex, region, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        profileId,
        userId,
        String(fullName).trim(),
        "self",
        1,
        1,
        age ? Number(age) : null,
        sex,
        region,
        now
    );

    req.session.userId = userId;
    req.session.activeProfileId = profileId;

    logAudit(db, {
        userId,
        action: "USER_REGISTERED",
        resourceType: "user",
        resourceId: userId,
        details: { region, preferredLanguage }
    });

    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    const profiles = listUserProfiles(db, userId);

    res.status(201).json({
        user: sanitizeUser(user),
        profiles,
        activeProfileId: profileId
    });
});

router.post("/login", (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
        return res.status(400).json({ error: "Email and password are required." });
    }

    const db = getDb();
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = db
        .prepare("SELECT * FROM users WHERE email = ?")
        .get(normalizedEmail);

    if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
        return res.status(401).json({ error: "Invalid email or password." });
    }

    const profiles = listUserProfiles(db, user.id);
    req.session.userId = user.id;
    req.session.activeProfileId = profiles[0]?.id || null;

    logAudit(db, {
        userId: user.id,
        action: "USER_LOGIN",
        resourceType: "session",
        resourceId: user.id
    });

    res.json({
        user: sanitizeUser(user),
        profiles,
        activeProfileId: req.session.activeProfileId
    });
});

router.post("/demo", (req, res) => {
    const db = getDb();
    const user = db
        .prepare("SELECT * FROM users WHERE email = ?")
        .get("demo@arogyasense.health");
    if (!user) {
        return res.status(404).json({ error: "Demo account not available." });
    }
    const profiles = listUserProfiles(db, user.id);
    req.session.userId = user.id;
    req.session.activeProfileId = profiles[0]?.id || null;

    logAudit(db, {
        userId: user.id,
        action: "DEMO_LOGIN",
        resourceType: "session",
        resourceId: user.id
    });

    res.json({
        user: sanitizeUser(user),
        profiles,
        activeProfileId: req.session.activeProfileId
    });
});

router.post("/logout", (req, res) => {
    const userId = req.session?.userId;
    if (userId) {
        logAudit(getDb(), {
            userId,
            action: "USER_LOGOUT",
            resourceType: "session",
            resourceId: userId
        });
    }
    req.session.destroy(() => {
        res.json({ ok: true });
    });
});

router.get("/me", (req, res) => {
    const userId = req.session?.userId;
    if (!userId) {
        return res.json({ authenticated: false, user: null, profiles: [] });
    }
    const db = getDb();
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    if (!user) {
        return res.json({ authenticated: false, user: null, profiles: [] });
    }
    const profiles = listUserProfiles(db, user.id);
    const activeProfileId =
        profiles.find((p) => p.id === req.session.activeProfileId)?.id ||
        profiles[0]?.id ||
        null;

    res.json({
        authenticated: true,
        user: sanitizeUser(user),
        profiles,
        activeProfileId
    });
});

router.patch("/preferences", requireAuth, (req, res) => {
    const { preferredLanguage, consentAccepted, fullName } = req.body || {};
    const db = getDb();
    const now = new Date().toISOString();

    db.prepare(
        `UPDATE users
         SET preferred_language = COALESCE(?, preferred_language),
             full_name = COALESCE(?, full_name),
             consent_accepted = COALESCE(?, consent_accepted),
             consent_accepted_at = CASE WHEN ? = 1 AND consent_accepted_at IS NULL THEN ? ELSE consent_accepted_at END
         WHERE id = ?`
    ).run(
        preferredLanguage || null,
        fullName ? String(fullName).trim() : null,
        typeof consentAccepted === "boolean" ? (consentAccepted ? 1 : 0) : null,
        typeof consentAccepted === "boolean" ? (consentAccepted ? 1 : 0) : 0,
        now,
        req.user.id
    );

    const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
    res.json({ user: sanitizeUser(updated) });
});

router.get("/profiles", requireAuth, (req, res) => {
    const db = getDb();
    res.json({
        profiles: listUserProfiles(db, req.user.id),
        activeProfileId: req.session?.activeProfileId || null
    });
});

router.post("/profiles/switch", requireAuth, (req, res) => {
    const { profileId } = req.body || {};
    const db = getDb();
    const profile = db
        .prepare("SELECT * FROM patient_profiles WHERE id = ? AND user_id = ?")
        .get(profileId, req.user.id);
    if (!profile) {
        return res.status(404).json({ error: "Profile not found." });
    }
    req.session.activeProfileId = profile.id;
    res.json({ activeProfileId: profile.id, profile: hydrateProfile(profile) });
});

router.post("/profiles", requireAuth, (req, res) => {
    const {
        profileName,
        relationship = "family",
        authorizedForAi = true,
        age = null,
        sex = "unspecified",
        isPregnant = false,
        bloodGroup = "",
        heightCm = null,
        weightKg = null,
        region = "India",
        allergies = [],
        chronicConditions = [],
        currentMedications = [],
        surgeries = [],
        familyHistory = [],
        vaccinations = []
    } = req.body || {};

    if (!profileName) {
        return res.status(400).json({ error: "Profile name is required." });
    }

    const db = getDb();
    const id = generateId("prof");
    const now = new Date().toISOString();

    db.prepare(
        `INSERT INTO patient_profiles (
            id, user_id, profile_name, relationship, is_primary, authorized_for_ai,
            age, sex, is_pregnant, blood_group, height_cm, weight_kg, region,
            allergies_json, chronic_conditions_json, current_medications_json,
            surgeries_json, family_history_json, vaccinations_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        id,
        req.user.id,
        String(profileName).trim(),
        relationship,
        0,
        authorizedForAi ? 1 : 0,
        age !== null && age !== "" ? Number(age) : null,
        sex,
        isPregnant ? 1 : 0,
        bloodGroup,
        heightCm ? Number(heightCm) : null,
        weightKg ? Number(weightKg) : null,
        region,
        JSON.stringify(Array.isArray(allergies) ? allergies : []),
        JSON.stringify(Array.isArray(chronicConditions) ? chronicConditions : []),
        JSON.stringify(Array.isArray(currentMedications) ? currentMedications : []),
        JSON.stringify(Array.isArray(surgeries) ? surgeries : []),
        JSON.stringify(Array.isArray(familyHistory) ? familyHistory : []),
        JSON.stringify(Array.isArray(vaccinations) ? vaccinations : []),
        now
    );

    logAudit(db, {
        userId: req.user.id,
        action: "FAMILY_PROFILE_CREATED",
        resourceType: "patient_profile",
        resourceId: id,
        details: { relationship, authorizedForAi: Boolean(authorizedForAi) }
    });

    const created = db
        .prepare("SELECT * FROM patient_profiles WHERE id = ?")
        .get(id);
    res.status(201).json({
        profile: hydrateProfile(created),
        profiles: listUserProfiles(db, req.user.id)
    });
});

router.put("/profiles/:profileId", requireAuth, (req, res) => {
    const db = getDb();
    const existing = db
        .prepare("SELECT * FROM patient_profiles WHERE id = ? AND user_id = ?")
        .get(req.params.profileId, req.user.id);
    if (!existing) {
        return res.status(404).json({ error: "Profile not found." });
    }

    const body = req.body || {};
    const now = new Date().toISOString();

    db.prepare(
        `UPDATE patient_profiles SET
            profile_name = ?,
            relationship = ?,
            authorized_for_ai = ?,
            age = ?,
            sex = ?,
            is_pregnant = ?,
            blood_group = ?,
            height_cm = ?,
            weight_kg = ?,
            region = ?,
            allergies_json = ?,
            chronic_conditions_json = ?,
            current_medications_json = ?,
            surgeries_json = ?,
            family_history_json = ?,
            vaccinations_json = ?,
            updated_at = ?
         WHERE id = ? AND user_id = ?`
    ).run(
        body.profileName !== undefined ? String(body.profileName).trim() : existing.profile_name,
        body.relationship !== undefined ? body.relationship : existing.relationship,
        body.authorizedForAi !== undefined
            ? body.authorizedForAi
                ? 1
                : 0
            : existing.authorized_for_ai,
        body.age !== undefined
            ? body.age === null || body.age === ""
                ? null
                : Number(body.age)
            : existing.age,
        body.sex !== undefined ? body.sex : existing.sex,
        body.isPregnant !== undefined
            ? body.isPregnant
                ? 1
                : 0
            : existing.is_pregnant,
        body.bloodGroup !== undefined ? body.bloodGroup : existing.blood_group,
        body.heightCm !== undefined
            ? body.heightCm
                ? Number(body.heightCm)
                : null
            : existing.height_cm,
        body.weightKg !== undefined
            ? body.weightKg
                ? Number(body.weightKg)
                : null
            : existing.weight_kg,
        body.region !== undefined ? body.region : existing.region,
        body.allergies !== undefined
            ? JSON.stringify(body.allergies)
            : existing.allergies_json,
        body.chronicConditions !== undefined
            ? JSON.stringify(body.chronicConditions)
            : existing.chronic_conditions_json,
        body.currentMedications !== undefined
            ? JSON.stringify(body.currentMedications)
            : existing.current_medications_json,
        body.surgeries !== undefined
            ? JSON.stringify(body.surgeries)
            : existing.surgeries_json,
        body.familyHistory !== undefined
            ? JSON.stringify(body.familyHistory)
            : existing.family_history_json,
        body.vaccinations !== undefined
            ? JSON.stringify(body.vaccinations)
            : existing.vaccinations_json,
        now,
        existing.id,
        req.user.id
    );

    logAudit(db, {
        userId: req.user.id,
        action: "PROFILE_UPDATED",
        resourceType: "patient_profile",
        resourceId: existing.id
    });

    if (Array.isArray(body.currentMedications)) {
        const cleanNames = body.currentMedications.map((m) => String(m || "").trim()).filter(Boolean);
        const cleanLower = new Set(cleanNames.map((m) => m.toLowerCase()));
        const existingUsing = db
            .prepare(
                "SELECT * FROM profile_medications WHERE user_id = ? AND profile_id = ? AND status = 'using'"
            )
            .all(req.user.id, existing.id);

        for (const row of existingUsing) {
            if (!cleanLower.has(row.name.toLowerCase().trim())) {
                db.prepare(
                    "UPDATE profile_medications SET status = 'previous', ended_at = ?, updated_at = ? WHERE id = ?"
                ).run(now, now, row.id);
            }
        }

        const stillUsingLower = new Set(
            existingUsing
                .filter((r) => cleanLower.has(r.name.toLowerCase().trim()))
                .map((r) => r.name.toLowerCase().trim())
        );

        for (const medName of cleanNames) {
            if (!stillUsingLower.has(medName.toLowerCase())) {
                const info = describeMedicineUsage({ name: medName });
                db.prepare(
                    `INSERT INTO profile_medications (
                        id, user_id, profile_id, name, status, used_for, symptoms_json,
                        dosage_note, source, assessment_id, catalog_id, started_at, ended_at, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, 'using', ?, ?, '', 'profile', NULL, ?, ?, NULL, ?, ?)`
                ).run(
                    generateId("med"),
                    req.user.id,
                    existing.id,
                    medName,
                    info.usedFor,
                    JSON.stringify(info.symptoms),
                    info.catalogId || "",
                    now,
                    now,
                    now
                );
            }
        }
    }

    const updated = db
        .prepare("SELECT * FROM patient_profiles WHERE id = ?")
        .get(existing.id);
    res.json({
        profile: hydrateProfile(updated),
        profiles: listUserProfiles(db, req.user.id)
    });
});

router.delete("/profiles/:profileId", requireAuth, (req, res) => {
    const db = getDb();
    const existing = db
        .prepare("SELECT * FROM patient_profiles WHERE id = ? AND user_id = ?")
        .get(req.params.profileId, req.user.id);
    if (!existing) {
        return res.status(404).json({ error: "Profile not found." });
    }
    if (existing.is_primary) {
        return res
            .status(400)
            .json({ error: "Cannot delete the main account holder profile. Use Delete Account under Privacy instead." });
    }

    db.prepare("DELETE FROM patient_profiles WHERE id = ? AND user_id = ?").run(
        existing.id,
        req.user.id
    );

    const remaining = listUserProfiles(db, req.user.id);
    if (req.session?.activeProfileId === existing.id) {
        req.session.activeProfileId = remaining[0]?.id || null;
    }

    logAudit(db, {
        userId: req.user.id,
        action: "FAMILY_PROFILE_DELETED",
        resourceType: "patient_profile",
        resourceId: existing.id
    });

    res.json({
        deleted: true,
        profiles: remaining,
        activeProfileId: req.session?.activeProfileId || remaining[0]?.id || null
    });
});

router.get("/privacy/export", requireAuth, resolveActiveProfile, (req, res) => {
    const db = getDb();
    const user = sanitizeUser(req.user);
    const profiles = listUserProfiles(db, req.user.id);
    const records = db
        .prepare("SELECT * FROM medical_records WHERE user_id = ? ORDER BY episode_date DESC")
        .all(req.user.id)
        .map((r) => ({
            ...r,
            symptoms: safeJsonParse(r.symptoms_json, []),
            medications: safeJsonParse(r.medications_json, []),
            notes: decryptText(r.notes_encrypted)
        }));
    const reports = db
        .prepare("SELECT * FROM uploaded_reports WHERE user_id = ? ORDER BY report_date DESC")
        .all(req.user.id)
        .map((rep) => ({
            ...rep,
            extractedText: decryptText(rep.extracted_text_encrypted),
            biomarkers: safeJsonParse(rep.parsed_biomarkers_json, []),
            abnormalFlags: safeJsonParse(rep.abnormal_flags_json, [])
        }));
    const assessments = db
        .prepare("SELECT * FROM assessments WHERE user_id = ? ORDER BY created_at DESC")
        .all(req.user.id);
    const recoveryLogs = db
        .prepare("SELECT * FROM recovery_logs WHERE user_id = ? ORDER BY logged_at DESC")
        .all(req.user.id);
    const auditLogs = db
        .prepare("SELECT * FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 100")
        .all(req.user.id);

    logAudit(db, {
        userId: req.user.id,
        action: "MEDICAL_DATA_EXPORTED",
        resourceType: "user",
        resourceId: req.user.id
    });

    res.json({
        exportedAt: new Date().toISOString(),
        user,
        profiles,
        medicalRecords: records,
        uploadedReports: reports,
        assessments,
        recoveryLogs,
        auditLogs
    });
});

router.get("/privacy/audit", requireAuth, (req, res) => {
    const db = getDb();
    const logs = db
        .prepare(
            "SELECT * FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
        )
        .all(req.user.id)
        .map((l) => ({
            ...l,
            details: safeJsonParse(l.details_json, {})
        }));
    res.json({ auditLogs: logs });
});

router.delete("/privacy/account", requireAuth, (req, res) => {
    const db = getDb();
    const userId = req.user.id;
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
    req.session.destroy(() => {
        res.json({ deleted: true });
    });
});

module.exports = router;
