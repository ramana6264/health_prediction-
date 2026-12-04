-- ArogyaSense AI Healthcare Assistant - Relational Schema (SQLite & PostgreSQL compatible concepts)

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    preferred_language TEXT NOT NULL DEFAULT 'en',
    role TEXT NOT NULL DEFAULT 'patient',
    consent_accepted INTEGER NOT NULL DEFAULT 0,
    consent_accepted_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS patient_profiles (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    profile_name TEXT NOT NULL,
    relationship TEXT NOT NULL DEFAULT 'self',
    is_primary INTEGER NOT NULL DEFAULT 0,
    authorized_for_ai INTEGER NOT NULL DEFAULT 1,
    age INTEGER,
    sex TEXT DEFAULT 'unspecified',
    is_pregnant INTEGER NOT NULL DEFAULT 0,
    blood_group TEXT DEFAULT '',
    height_cm REAL,
    weight_kg REAL,
    region TEXT DEFAULT 'India',
    allergies_json TEXT NOT NULL DEFAULT '[]',
    chronic_conditions_json TEXT NOT NULL DEFAULT '[]',
    current_medications_json TEXT NOT NULL DEFAULT '[]',
    surgeries_json TEXT NOT NULL DEFAULT '[]',
    family_history_json TEXT NOT NULL DEFAULT '[]',
    vaccinations_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assessments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'in_progress', -- in_progress | emergency_stopped | completed
    language TEXT NOT NULL DEFAULT 'en',
    initial_input TEXT NOT NULL,
    structured_symptoms_json TEXT NOT NULL DEFAULT '{}',
    qa_history_json TEXT NOT NULL DEFAULT '[]',
    asked_keys_json TEXT NOT NULL DEFAULT '[]',
    current_question_json TEXT,
    emergency_alert_json TEXT,
    urgency_level INTEGER DEFAULT 1, -- 1..4
    possible_conditions_json TEXT NOT NULL DEFAULT '[]',
    medication_guidance_json TEXT NOT NULL DEFAULT '[]',
    history_comparison_json TEXT,
    follow_up_plan_json TEXT,
    final_report_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS medical_records (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
    record_type TEXT NOT NULL, -- consultation | diagnosis | lab_report | prescription | hospital_visit | vaccination | surgery
    title TEXT NOT NULL,
    episode_date TEXT NOT NULL,
    clinician_name TEXT DEFAULT '',
    facility_name TEXT DEFAULT '',
    confirmed_diagnosis TEXT DEFAULT '',
    symptoms_json TEXT NOT NULL DEFAULT '[]',
    medications_json TEXT NOT NULL DEFAULT '[]',
    outcome TEXT DEFAULT '',
    notes_encrypted TEXT DEFAULT '',
    source_document_id TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS uploaded_reports (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    storage_path TEXT DEFAULT '',
    report_type TEXT NOT NULL DEFAULT 'blood_test',
    report_date TEXT NOT NULL,
    extracted_text_encrypted TEXT DEFAULT '',
    parsed_biomarkers_json TEXT NOT NULL DEFAULT '[]',
    abnormal_flags_json TEXT NOT NULL DEFAULT '[]',
    comparison_summary_json TEXT,
    plain_language_summary TEXT DEFAULT '',
    clinician_review_required INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recovery_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
    assessment_id TEXT REFERENCES assessments(id) ON DELETE SET NULL,
    temperature_c REAL,
    temperature_f REAL,
    severity_score INTEGER NOT NULL DEFAULT 3, -- 1..10
    symptoms_present_json TEXT NOT NULL DEFAULT '[]',
    new_symptoms_json TEXT NOT NULL DEFAULT '[]',
    notes TEXT DEFAULT '',
    alert_level INTEGER NOT NULL DEFAULT 1,
    alert_message TEXT DEFAULT '',
    logged_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS follow_up_reminders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
    assessment_id TEXT REFERENCES assessments(id) ON DELETE SET NULL,
    reminder_type TEXT NOT NULL, -- temperature_check | symptom_review | doctor_appointment | follow_up
    title TEXT NOT NULL,
    instructions TEXT NOT NULL,
    due_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending', -- pending | completed | escalated
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
    assessment_id TEXT,
    role TEXT NOT NULL, -- user | assistant
    content TEXT NOT NULL,
    structured_json TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS profile_medications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES patient_profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'need_to_buy', -- need_to_buy | using | previous
    used_for TEXT NOT NULL DEFAULT '',
    symptoms_json TEXT NOT NULL DEFAULT '[]',
    dosage_note TEXT DEFAULT '',
    source TEXT NOT NULL DEFAULT 'manual', -- manual | symptom_check | profile | medical_record
    assessment_id TEXT REFERENCES assessments(id) ON DELETE SET NULL,
    catalog_id TEXT DEFAULT '',
    started_at TEXT,
    ended_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_profiles_user ON patient_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_assessments_profile ON assessments(profile_id, created_at);
CREATE INDEX IF NOT EXISTS idx_records_profile ON medical_records(profile_id, episode_date);
CREATE INDEX IF NOT EXISTS idx_reports_profile ON uploaded_reports(profile_id, report_date);
CREATE INDEX IF NOT EXISTS idx_recovery_profile ON recovery_logs(profile_id, logged_at);
CREATE INDEX IF NOT EXISTS idx_reminders_profile ON follow_up_reminders(profile_id, due_at);
CREATE INDEX IF NOT EXISTS idx_medications_profile ON profile_medications(profile_id, status);
