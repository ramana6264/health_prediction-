const { getDb, safeJsonParse } = require("../db/database");

function sanitizeUser(userRow) {
    if (!userRow) return null;
    return {
        id: userRow.id,
        email: userRow.email,
        fullName: userRow.full_name,
        preferredLanguage: userRow.preferred_language,
        role: userRow.role,
        consentAccepted: Boolean(userRow.consent_accepted),
        consentAcceptedAt: userRow.consent_accepted_at,
        createdAt: userRow.created_at
    };
}

function hydrateProfile(row) {
    if (!row) return null;
    return {
        id: row.id,
        userId: row.user_id,
        profileName: row.profile_name,
        relationship: row.relationship,
        isPrimary: Boolean(row.is_primary),
        authorizedForAi: Boolean(row.authorized_for_ai),
        age: row.age,
        sex: row.sex,
        isPregnant: Boolean(row.is_pregnant),
        bloodGroup: row.blood_group,
        heightCm: row.height_cm,
        weightKg: row.weight_kg,
        region: row.region || "India",
        allergies: safeJsonParse(row.allergies_json, []),
        chronicConditions: safeJsonParse(row.chronic_conditions_json, []),
        currentMedications: safeJsonParse(row.current_medications_json, []),
        surgeries: safeJsonParse(row.surgeries_json, []),
        familyHistory: safeJsonParse(row.family_history_json, []),
        vaccinations: safeJsonParse(row.vaccinations_json, []),
        updatedAt: row.updated_at
    };
}

function requireAuth(req, res, next) {
    const userId = req.session?.userId;
    if (!userId) {
        return res.status(401).json({
            error: "Authentication required. Please sign in to access your medical records."
        });
    }
    const db = getDb();
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    if (!user) {
        req.session.destroy(() => {});
        return res.status(401).json({ error: "Session invalid. Please sign in again." });
    }
    req.user = user;
    next();
}

function resolveActiveProfile(req, res, next) {
    const db = getDb();
    const explicitProfileId =
        req.headers["x-profile-id"] ||
        req.query.profileId ||
        req.body?.profileId;
    const requestedProfileId = explicitProfileId || req.session?.activeProfileId;

    let profile = null;
    if (requestedProfileId) {
        profile = db
            .prepare("SELECT * FROM patient_profiles WHERE id = ? AND user_id = ?")
            .get(requestedProfileId, req.user.id);
        if (!profile && explicitProfileId) {
            const foreign = db
                .prepare("SELECT id FROM patient_profiles WHERE id = ?")
                .get(explicitProfileId);
            if (foreign) {
                return res.status(403).json({
                    error: "Access denied. You cannot access another family account's patient profile."
                });
            }
        }
    }
    if (!profile) {
        profile = db
            .prepare(
                "SELECT * FROM patient_profiles WHERE user_id = ? ORDER BY is_primary DESC, updated_at DESC LIMIT 1"
            )
            .get(req.user.id);
    }
    if (!profile) {
        return res.status(404).json({ error: "No patient profile found for this account." });
    }
    req.profileRow = profile;
    req.profile = hydrateProfile(profile);
    if (req.session) {
        req.session.activeProfileId = profile.id;
    }
    next();
}

module.exports = {
    sanitizeUser,
    hydrateProfile,
    requireAuth,
    resolveActiveProfile
};
