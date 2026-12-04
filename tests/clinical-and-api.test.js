const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const os = require("node:os");
const fs = require("node:fs");
const http = require("node:http");

// Use an isolated temporary SQLite DB for tests
const tempDbPath = path.join(os.tmpdir(), `arogyasense-test-${Date.now()}.sqlite`);
process.env.SQLITE_DB_PATH = tempDbPath;

const { detectEmergency } = require("../server/clinical/emergencyDetector");
const { evaluateMedicationSafety } = require("../server/clinical/medicationSafety");
const { compareWithMedicalHistory } = require("../server/clinical/historyMatcher");
const { analyzeReportDocument } = require("../server/clinical/reportAnalyzer");
const { createApp } = require("../server/index");
const { closeDb } = require("../server/db/database");

function requestJson(server, method, urlPath, body = null, cookie = "", extraHeaders = {}) {
    return new Promise((resolve, reject) => {
        const addr = server.address();
        const payload = body ? JSON.stringify(body) : null;
        const req = http.request(
            {
                hostname: "127.0.0.1",
                port: addr.port,
                path: urlPath,
                method,
                headers: {
                    ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
                    ...(cookie ? { Cookie: cookie } : {}),
                    ...extraHeaders
                }
            },
            (res) => {
                let raw = "";
                res.on("data", (c) => (raw += c));
                res.on("end", () => {
                    const setCookie = res.headers["set-cookie"]?.[0]?.split(";")[0] || cookie;
                    resolve({
                        status: res.statusCode,
                        body: raw ? JSON.parse(raw) : {},
                        cookie: setCookie
                    });
                });
            }
        );
        req.on("error", reject);
        if (payload) req.write(payload);
        req.end();
    });
}

test("Emergency detection catches chest pain + breathing difficulty and ignores negated answers", () => {
    const emergency = detectEmergency({
        text: "I have severe chest pain and difficulty breathing"
    });
    assert.equal(emergency.isEmergency, true);
    assert.equal(emergency.urgencyLevel, 4);
    assert.ok(emergency.triggers.length >= 2);

    const negated = detectEmergency({
        text: "No difficulty breathing or chest pain, just mild fever"
    });
    assert.equal(negated.isEmergency, false);
});

test("Medication safety warns against ibuprofen when dengue suspicion or gastritis exists", () => {
    const result = evaluateMedicationSafety({
        symptoms: ["fever", "headache", "body_pain"],
        profile: {
            age: 30,
            allergies: ["Penicillin"],
            chronicConditions: ["Gastritis"],
            currentMedications: [],
            isPregnant: false
        },
        possibleConditions: [{ id: "dengue_like_febrile", name: "Dengue consideration" }]
    });

    const ibuprofen = result.items.find((i) => i.id === "ibuprofen");
    assert.ok(ibuprofen);
    assert.equal(ibuprofen.safetyStatus, "avoid");
    assert.ok(ibuprofen.personalizedWarnings.some((w) => /dengue|gastritis/i.test(w)));
});

test("History matcher compares current cold symptoms with previous record and warns against reusing Rx", () => {
    const comparison = compareWithMedicalHistory({
        currentSymptoms: ["runny_nose", "sneezing", "cough", "fever"],
        profile: { authorizedForAi: true },
        medicalRecords: [
            {
                id: "rec_1",
                title: "Upper Respiratory Infection",
                episodeDate: "2026-10-01",
                confirmedDiagnosis: "Common cold",
                symptoms: ["runny nose", "sneezing", "mild cough"],
                medications: ["Paracetamol 500mg SOS (doctor prescribed)"]
            }
        ]
    });

    assert.equal(comparison.hasMatches, true);
    assert.ok(comparison.matches[0].sharedSymptoms.length >= 2);
    assert.ok(comparison.prescriptionWarning.includes("Do NOT automatically restart"));
});

test("Report analyzer extracts biomarkers, flags abnormalities, and compares with prior report", () => {
    const analysis = analyzeReportDocument({
        extractedText:
            "Hemoglobin: 13.5 g/dL\nWBC Count: 3200 /uL\nPlatelet Count: 110000 /uL\nCRP: 18 mg/L",
        reportType: "blood_test",
        previousReports: [
            {
                id: "rep_prev",
                reportDate: "2026-09-01",
                biomarkers: [
                    { key: "platelets", name: "Platelet Count", value: 245000, unit: "/uL", status: "normal" }
                ]
            }
        ]
    });

    assert.equal(analysis.biomarkers.length, 4);
    assert.equal(analysis.abnormalFlags.length, 3);
    assert.equal(analysis.comparisonSummary.hasPreviousReport, true);
    assert.equal(analysis.comparisonSummary.changes[0].direction, "decreased");
});

test("End-to-end API flow: demo login, adaptive symptom questioning, emergency stop, report upload, recovery escalation, and chatbot", async () => {
    const app = createApp();
    const server = app.listen(0);

    try {
        // 1. Demo login
        const login = await requestJson(server, "POST", "/api/auth/demo");
        assert.equal(login.status, 200);
        const cookie = login.cookie;
        assert.ok(login.body.user.email === "demo@arogyasense.health");

        // 2. Start prompt example assessment: "I have a fever and headache."
        const start = await requestJson(
            server,
            "POST",
            "/api/assessments/start",
            { initialInput: "I have a fever and headache." },
            cookie
        );
        assert.equal(start.status, 201);
        assert.equal(start.body.assessment.status, "in_progress");
        assert.equal(start.body.assessment.currentQuestion.key, "duration");

        const asmId = start.body.assessment.id;

        // Step-by-step adaptive answers without repeating
        const ans1 = await requestJson(
            server,
            "POST",
            `/api/assessments/${asmId}/answer`,
            { text: "Since yesterday" },
            cookie
        );
        assert.equal(ans1.body.assessment.currentQuestion.key, "temperature");

        const ans2 = await requestJson(
            server,
            "POST",
            `/api/assessments/${asmId}/answer`,
            { text: "101°F" },
            cookie
        );
        assert.equal(ans2.body.assessment.currentQuestion.key, "associated_symptoms");

        const ans3 = await requestJson(
            server,
            "POST",
            `/api/assessments/${asmId}/answer`,
            { selectedOptions: ["cough", "body_pain"] },
            cookie
        );
        assert.equal(ans3.body.assessment.currentQuestion.key, "red_flag_screening");

        const ans4 = await requestJson(
            server,
            "POST",
            `/api/assessments/${asmId}/answer`,
            { text: "No" },
            cookie
        );
        // Should continue through remaining concise questions until completed
        let current = ans4.body.assessment;
        let safetyLoop = 0;
        while (current.status === "in_progress" && safetyLoop < 5) {
            const nextRes = await requestJson(
                server,
                "POST",
                `/api/assessments/${asmId}/answer`,
                { text: "Moderate (5/10), no recent travel" },
                cookie
            );
            current = nextRes.body.assessment;
            safetyLoop++;
        }

        assert.equal(current.status, "completed");
        assert.ok(current.finalReport);
        assert.ok(current.finalReport.possibleConditions.length >= 1);
        assert.ok(current.finalReport.followUpPlan.individualizedObservationHours > 0);

        // 3. Emergency stop test
        const emer = await requestJson(
            server,
            "POST",
            "/api/assessments/start",
            { initialInput: "I have severe chest pain and difficulty breathing" },
            cookie
        );
        assert.equal(emer.body.assessment.status, "emergency_stopped");
        assert.equal(emer.body.assessment.urgencyLevel, 4);

        // 4. Upload lab report & verify longitudinal comparison against seeded baseline
        const rep = await requestJson(
            server,
            "POST",
            "/api/reports/upload",
            {
                originalName: "Followup_CBC.txt",
                mimeType: "text/plain",
                reportType: "blood_test",
                reportDate: "2026-12-04",
                pastedText: "Hemoglobin: 13.9 g/dL\nWBC Count: 3800 /uL\nPlatelet Count: 120000 /uL"
            },
            cookie
        );
        assert.equal(rep.status, 201);
        assert.equal(rep.body.analysis.comparisonSummary.hasPreviousReport, true);
        assert.ok(rep.body.analysis.abnormalFlags.length >= 2);

        // 5. Recovery log high fever escalation
        const recLog = await requestJson(
            server,
            "POST",
            "/api/recovery/logs",
            {
                temperature: "103.5°F",
                severityScore: 8,
                newSymptoms: ["skin_rash"],
                notes: "Fever spiked"
            },
            cookie
        );
        assert.equal(recLog.status, 201);
        assert.equal(recLog.body.log.alertLevel, 3);

        // 6. Grounded chatbot question
        const chat = await requestJson(
            server,
            "POST",
            "/api/chat/ask",
            { question: "What does my blood report mean?" },
            cookie
        );
        assert.equal(chat.status, 200);
        assert.ok(chat.body.assistantMessage.content.includes("Medical Facts"));

        // 7. Automatic spell correction ("fevar" -> "fever", "hedache" -> "headache")
        const typoStart = await requestJson(
            server,
            "POST",
            "/api/assessments/start",
            { initialInput: "I have fevar and hedache" },
            cookie
        );
        assert.equal(typoStart.status, 201);
        assert.deepEqual(typoStart.body.assessment.structuredState.symptoms, ["fever", "headache"]);
        assert.ok(
            typoStart.body.assessment.structuredState.autoCorrections.some(
                (c) => c.from === "fevar" && c.to === "fever"
            )
        );
        assert.equal(typoStart.body.assessment.currentQuestion.key, "duration");

        // 8. Ambiguous real-word clarification ("Never" -> asks "Did you mean fever?" -> user says "Yes")
        const ambigStart = await requestJson(
            server,
            "POST",
            "/api/assessments/start",
            { initialInput: "Never" },
            cookie
        );
        assert.equal(ambigStart.status, 201);
        assert.equal(ambigStart.body.assessment.currentQuestion.key, "spelling_clarification");
        assert.ok(ambigStart.body.assessment.currentQuestion.question.includes("fever"));

        const ambigYes = await requestJson(
            server,
            "POST",
            `/api/assessments/${ambigStart.body.assessment.id}/answer`,
            { text: "Yes" },
            cookie
        );
        assert.equal(ambigYes.status, 200);
        assert.ok(ambigYes.body.assessment.structuredState.symptoms.includes("fever"));
        assert.equal(ambigYes.body.assessment.currentQuestion.key, "duration");

        // 9. Medications guide reflects latest completed Symptom Check
        const medsRes = await requestJson(server, "GET", "/api/medications/guide", null, cookie);
        assert.equal(medsRes.status, 200);
        assert.equal(medsRes.body.hasLatestAssessment, true);
        assert.ok(medsRes.body.latestAssessmentSummary);
        assert.ok(medsRes.body.recommendedForAssessment);

        // 10. Medications 3-block tracker: Need to Buy, Using, Previous + Symptom Check direct add
        const trackedBefore = await requestJson(server, "GET", "/api/medications", null, cookie);
        assert.equal(trackedBefore.status, 200);
        assert.ok(Array.isArray(trackedBefore.body.needToBuy));
        assert.ok(trackedBefore.body.using.length >= 1);
        assert.ok(trackedBefore.body.previous.length >= 1);
        assert.ok(trackedBefore.body.using[0].usedFor);
        assert.ok(trackedBefore.body.using[0].symptoms.length >= 1);

        const addToBuy = await requestJson(
            server,
            "POST",
            "/api/medications",
            {
                name: "Paracetamol (Acetaminophen)",
                status: "need_to_buy",
                source: "symptom_check",
                assessmentId: asmId,
                catalogId: "paracetamol"
            },
            cookie
        );
        assert.equal(addToBuy.status, 201);
        assert.equal(addToBuy.body.medication.status, "need_to_buy");
        assert.ok(addToBuy.body.medication.usedFor.toLowerCase().includes("fever"));
        assert.ok(addToBuy.body.medication.symptoms.includes("Fever"));
        const addedMedId = addToBuy.body.medication.id;

        // Move Need to Buy -> Using -> Previous
        const moveToUsing = await requestJson(
            server,
            "PATCH",
            `/api/medications/${addedMedId}`,
            { status: "using" },
            cookie
        );
        assert.equal(moveToUsing.status, 200);
        assert.equal(moveToUsing.body.medication.status, "using");
        assert.ok(moveToUsing.body.using.some((m) => m.id === addedMedId));

        const moveToPrev = await requestJson(
            server,
            "PATCH",
            `/api/medications/${addedMedId}`,
            { status: "previous" },
            cookie
        );
        assert.equal(moveToPrev.status, 200);
        assert.equal(moveToPrev.body.medication.status, "previous");
        assert.ok(moveToPrev.body.previous.some((m) => m.id === addedMedId));

        // 11. Strict family account isolation: separate accounts have separate family profiles & zero cross-access
        const regA = await requestJson(server, "POST", "/api/auth/register", {
            email: "familya@example.com",
            password: "PasswordA123",
            fullName: "Ravi Kumar",
            age: 36,
            sex: "male"
        });
        assert.equal(regA.status, 201);
        const cookieA = regA.cookie;
        const primaryA = regA.body.activeProfileId;

        const addChildA = await requestJson(
            server,
            "POST",
            "/api/auth/profiles",
            { profileName: "Ananya Kumar", relationship: "child", age: 7, sex: "female" },
            cookieA
        );
        assert.equal(addChildA.status, 201);
        const childAId = addChildA.body.profile.id;

        const medA = await requestJson(
            server,
            "POST",
            "/api/medications",
            { name: "Oral Rehydration Salts (WHO-formula ORS)", status: "using" },
            cookieA,
            { "x-profile-id": childAId }
        );
        assert.equal(medA.status, 201);

        // Register separate User B
        const regB = await requestJson(server, "POST", "/api/auth/register", {
            email: "familyb@example.com",
            password: "PasswordB123",
            fullName: "Sita Verma",
            age: 29,
            sex: "female"
        });
        assert.equal(regB.status, 201);
        const cookieB = regB.cookie;

        // User B only sees User B's profile, never User A or Demo
        assert.equal(regB.body.profiles.length, 1);
        assert.equal(regB.body.profiles[0].profileName, "Sita Verma");

        const medsB = await requestJson(server, "GET", "/api/medications", null, cookieB);
        assert.equal(medsB.status, 200);
        assert.equal(medsB.body.needToBuy.length, 0);
        assert.equal(medsB.body.using.length, 0);
        assert.equal(medsB.body.previous.length, 0);

        // Cross-account header / profile switch / update must be rejected
        const hijackMed = await requestJson(
            server,
            "GET",
            "/api/medications",
            null,
            cookieB,
            { "x-profile-id": primaryA }
        );
        assert.equal(hijackMed.status, 403);

        const hijackSwitch = await requestJson(
            server,
            "POST",
            "/api/auth/profiles/switch",
            { profileId: childAId },
            cookieB
        );
        assert.equal(hijackSwitch.status, 404);
    } finally {
        server.close();
        closeDb();
        if (fs.existsSync(tempDbPath)) {
            fs.unlinkSync(tempDbPath);
        }
    }
});
