const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const bcrypt = require("bcryptjs");
const { generateId, encryptText } = require("../utils/crypto");

const DATA_DIR = path.join(__dirname, "..", "data");
const UPLOADS_DIR =
    process.env.UPLOADS_DIR || path.join(__dirname, "..", "uploads");
const SCHEMA_PATH = path.join(__dirname, "schema.sql");

let dbInstance = null;

function ensureDirectories() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getDb() {
    if (dbInstance) return dbInstance;
    ensureDirectories();
    const dbPath =
        process.env.SQLITE_DB_PATH || path.join(DATA_DIR, "arogyasense.sqlite");
    dbInstance = new DatabaseSync(dbPath);
    dbInstance.exec("PRAGMA journal_mode = WAL;");
    dbInstance.exec("PRAGMA foreign_keys = ON;");
    const schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8");
    dbInstance.exec(schemaSql);
    seedDemoAccount(dbInstance);
    return dbInstance;
}

function closeDb() {
    if (dbInstance) {
        dbInstance.close();
        dbInstance = null;
    }
}

function safeJsonParse(str, fallback) {
    if (str === null || str === undefined || str === "") return fallback;
    try {
        return JSON.parse(str);
    } catch {
        return fallback;
    }
}

function logAudit(db, { userId = null, action, resourceType, resourceId = null, details = {} }) {
    try {
        db.prepare(
            `INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, details_json, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(
            generateId("aud"),
            userId,
            action,
            resourceType,
            resourceId,
            JSON.stringify(details),
            new Date().toISOString()
        );
    } catch (err) {
        console.error("Audit log failed:", err.message);
    }
}

function seedDemoAccount(db) {
    const existing = db
        .prepare("SELECT id FROM users WHERE email = ?")
        .get("demo@arogyasense.health");
    if (existing) return;

    const now = new Date();
    const daysAgo = (d) => new Date(now.getTime() - d * 86400000).toISOString();
    const hoursFromNow = (h) => new Date(now.getTime() + h * 3600000).toISOString();

    const userId = "usr_demo_aarav";
    const profileSelfId = "prof_demo_aarav";
    const profileParentId = "prof_demo_meera";
    const hash = bcrypt.hashSync("DemoHealth@2026", 10);

    db.prepare(
        `INSERT INTO users (id, email, password_hash, full_name, preferred_language, role, consent_accepted, consent_accepted_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        userId,
        "demo@arogyasense.health",
        hash,
        "Aarav Sharma",
        "en",
        "patient",
        1,
        daysAgo(120),
        daysAgo(120)
    );

    db.prepare(
        `INSERT INTO patient_profiles (
            id, user_id, profile_name, relationship, is_primary, authorized_for_ai,
            age, sex, is_pregnant, blood_group, height_cm, weight_kg, region,
            allergies_json, chronic_conditions_json, current_medications_json,
            surgeries_json, family_history_json, vaccinations_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        profileSelfId,
        userId,
        "Aarav Sharma",
        "self",
        1,
        1,
        31,
        "male",
        0,
        "B+",
        174,
        72,
        "India",
        JSON.stringify(["Penicillin (mild rash in 2019)"]),
        JSON.stringify(["Mild Seasonal Allergic Rhinitis"]),
        JSON.stringify(["Cetirizine 10mg PRN"]),
        JSON.stringify(["Appendectomy (2018, uncomplicated)"]),
        JSON.stringify(["Type 2 Diabetes (Father)", "Hypertension (Mother)"]),
        JSON.stringify([
            { name: "Tetanus Toxoid (TT)", date: "2023-08-12" },
            { name: "Influenza (Annual)", date: "2025-10-15" },
            { name: "Hepatitis B (3 doses)", date: "2016-04-20" }
        ]),
        daysAgo(5)
    );

    db.prepare(
        `INSERT INTO patient_profiles (
            id, user_id, profile_name, relationship, is_primary, authorized_for_ai,
            age, sex, is_pregnant, blood_group, height_cm, weight_kg, region,
            allergies_json, chronic_conditions_json, current_medications_json,
            surgeries_json, family_history_json, vaccinations_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        profileParentId,
        userId,
        "Meera Sharma (Mother)",
        "parent",
        0,
        1,
        59,
        "female",
        0,
        "O+",
        158,
        64,
        "India",
        JSON.stringify(["Sulfa drugs"]),
        JSON.stringify(["Hypertension", "Osteoarthritis (Knee)"]),
        JSON.stringify(["Amlodipine 5mg daily", "Vitamin D3 weekly"]),
        JSON.stringify([]),
        JSON.stringify(["Hypertension"]),
        JSON.stringify([{ name: "Pneumococcal (PCV13)", date: "2024-11-01" }]),
        daysAgo(10)
    );

    // Seed chronological medical records including the Common Cold history matching prompt Feature 9!
    db.prepare(
        `INSERT INTO medical_records (
            id, user_id, profile_id, record_type, title, episode_date,
            clinician_name, facility_name, confirmed_diagnosis,
            symptoms_json, medications_json, outcome, notes_encrypted, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        "rec_demo_cold",
        userId,
        profileSelfId,
        "diagnosis",
        "Upper Respiratory Infection (Clinician Confirmed)",
        daysAgo(45).slice(0, 10),
        "Dr. Kavita Rao (General Physician)",
        "Apollo Clinic, Bengaluru",
        "Common cold (Acute viral nasopharyngitis)",
        JSON.stringify(["runny nose", "sneezing", "mild cough", "sore throat"]),
        JSON.stringify(["Saline nasal spray", "Paracetamol 500mg SOS (doctor prescribed)", "Steam inhalation"]),
        "Symptoms resolved in 5 days without complications.",
        encryptText("No lower respiratory involvement. Lungs clear on auscultation. Advised hydration and rest."),
        daysAgo(45)
    );

    db.prepare(
        `INSERT INTO medical_records (
            id, user_id, profile_id, record_type, title, episode_date,
            clinician_name, facility_name, confirmed_diagnosis,
            symptoms_json, medications_json, outcome, notes_encrypted, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        "rec_demo_gastritis",
        userId,
        profileSelfId,
        "consultation",
        "Acute Gastritis Consultation",
        daysAgo(110).slice(0, 10),
        "Dr. Rajesh Menon",
        "Manipal Outpatient Care",
        "Mild NSAID-associated gastritis",
        JSON.stringify(["upper abdominal discomfort", "nausea", "heartburn"]),
        JSON.stringify(["Pantoprazole 40mg (7-day course completed)"]),
        "Resolved completely after stopping ibuprofen and completing course.",
        encryptText("Clinician advised avoiding unnecessary NSAIDs such as ibuprofen on an empty stomach."),
        daysAgo(110)
    );

    // Seed previous baseline blood test report for longitudinal comparison
    const baselineText = `COMPLETE BLOOD COUNT (CBC) & METABOLIC PANEL
Patient: Aarav Sharma | Age: 31 | Date: ${daysAgo(60).slice(0, 10)}
Hemoglobin: 14.2 g/dL (Ref: 13.0 - 17.0)
WBC Count: 6,800 /uL (Ref: 4,000 - 11,000)
Platelet Count: 245,000 /uL (Ref: 150,000 - 450,000)
Fasting Blood Glucose: 96 mg/dL (Ref: 70 - 99)
HbA1c: 5.5 % (Ref: < 5.7)
Serum Creatinine: 0.9 mg/dL (Ref: 0.7 - 1.3)
ALT (SGPT): 28 U/L (Ref: 7 - 56)
CRP: 2.1 mg/L (Ref: < 5.0)`;

    const baselineBiomarkers = [
        { name: "Hemoglobin", value: 14.2, unit: "g/dL", refRange: "13.0 - 17.0", status: "normal" },
        { name: "WBC Count", value: 6800, unit: "/uL", refRange: "4,000 - 11,000", status: "normal" },
        { name: "Platelet Count", value: 245000, unit: "/uL", refRange: "150,000 - 450,000", status: "normal" },
        { name: "Fasting Blood Glucose", value: 96, unit: "mg/dL", refRange: "70 - 99", status: "normal" },
        { name: "HbA1c", value: 5.5, unit: "%", refRange: "< 5.7", status: "normal" },
        { name: "Serum Creatinine", value: 0.9, unit: "mg/dL", refRange: "0.7 - 1.3", status: "normal" },
        { name: "ALT (SGPT)", value: 28, unit: "U/L", refRange: "7 - 56", status: "normal" },
        { name: "CRP", value: 2.1, unit: "mg/L", refRange: "< 5.0", status: "normal" }
    ];

    db.prepare(
        `INSERT INTO uploaded_reports (
            id, user_id, profile_id, original_name, mime_type, file_size,
            storage_path, report_type, report_date, extracted_text_encrypted,
            parsed_biomarkers_json, abnormal_flags_json, comparison_summary_json,
            plain_language_summary, clinician_review_required, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        "rep_demo_baseline_cbc",
        userId,
        profileSelfId,
        "Baseline_CBC_Metabolic_Report.pdf",
        "application/pdf",
        18432,
        "",
        "blood_test",
        daysAgo(60).slice(0, 10),
        encryptText(baselineText),
        JSON.stringify(baselineBiomarkers),
        JSON.stringify([]),
        JSON.stringify({ hasPreviousReport: false, changes: [] }),
        "All 8 measured blood count, blood sugar, kidney, liver, and inflammation markers in this baseline report are within standard adult male reference ranges.",
        0,
        daysAgo(60)
    );

    // Seed sample recovery log & follow-up reminder
    db.prepare(
        `INSERT INTO follow_up_reminders (
            id, user_id, profile_id, assessment_id, reminder_type, title, instructions, due_at, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        "rem_demo_checkup",
        userId,
        profileSelfId,
        null,
        "doctor_appointment",
        "Annual Preventive Health & Fasting Glucose Check",
        "Routine annual check recommended due to family history of Type 2 Diabetes.",
        hoursFromNow(72),
        "pending",
        daysAgo(2)
    );

    // Seed structured medications (Using Now + Previous) for demo profiles
    const insertMed = db.prepare(
        `INSERT INTO profile_medications (
            id, user_id, profile_id, name, status, used_for, symptoms_json,
            dosage_note, source, assessment_id, catalog_id, started_at, ended_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertMed.run(
        "med_demo_aarav_cetirizine",
        userId,
        profileSelfId,
        "Cetirizine 10mg PRN",
        "using",
        "Relief from seasonal allergy symptoms such as sneezing, runny nose, and itching.",
        JSON.stringify(["Sneezing", "Runny Nose", "Allergy"]),
        "10mg as needed",
        "profile",
        null,
        "cetirizine",
        daysAgo(30),
        null,
        daysAgo(30),
        daysAgo(5)
    );
    insertMed.run(
        "med_demo_aarav_pantoprazole",
        userId,
        profileSelfId,
        "Pantoprazole 40mg (7-day course)",
        "previous",
        "Reducing excess stomach acid during prior gastritis episode.",
        JSON.stringify(["Heartburn", "Upper Abdominal Discomfort", "Nausea"]),
        "40mg once daily (completed)",
        "medical_record",
        null,
        "",
        daysAgo(110),
        daysAgo(103),
        daysAgo(110),
        daysAgo(103)
    );
    insertMed.run(
        "med_demo_meera_amlodipine",
        userId,
        profileParentId,
        "Amlodipine 5mg daily",
        "using",
        "Daily blood pressure management for hypertension (clinician prescribed).",
        JSON.stringify(["High Blood Pressure (Hypertension)"]),
        "5mg daily",
        "profile",
        null,
        "",
        daysAgo(90),
        null,
        daysAgo(90),
        daysAgo(10)
    );
    insertMed.run(
        "med_demo_meera_vitd",
        userId,
        profileParentId,
        "Vitamin D3 weekly",
        "using",
        "Nutritional supplementation to support bone and muscle health.",
        JSON.stringify(["Vitamin D Support", "Bone & Muscle Health"]),
        "Once weekly",
        "profile",
        null,
        "",
        daysAgo(60),
        null,
        daysAgo(60),
        daysAgo(10)
    );
}

module.exports = {
    getDb,
    closeDb,
    safeJsonParse,
    logAudit,
    UPLOADS_DIR
};
