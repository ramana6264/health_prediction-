/**
 * Hybrid AI Service (Gemini / OpenAI + Deterministic Clinical Fallback)
 * - Uses LLM only to enhance natural-language parsing, plain-language explanations,
 *   multimodal report text extraction, and grounded conversational Q&A.
 * - Clinical safety rules, emergency red-flag detection, urgency tiers, and medication
 *   safety checks remain strictly governed by validated local clinical logic.
 */

const axios = require("axios");

function getAiConfig() {
    const geminiKey =
        process.env.GEMINI_API_KEY ||
        process.env.GOOGLE_API_KEY ||
        (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.startsWith("AIza")
            ? process.env.OPENAI_API_KEY
            : "");
    const openAiKey =
        process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.startsWith("AIza")
            ? process.env.OPENAI_API_KEY
            : "";

    return {
        geminiKey,
        geminiModel: process.env.GEMINI_MODEL || "gemini-2.0-flash",
        openAiKey,
        openAiModel: process.env.OPENAI_MODEL || "gpt-4o-mini",
        openAiBaseUrl: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1"
    };
}

async function callLlmText({ systemPrompt, userPrompt, temperature = 0.2, maxTokens = 900 }) {
    const cfg = getAiConfig();

    if (cfg.geminiKey) {
        try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.geminiModel}:generateContent?key=${cfg.geminiKey}`;
            const response = await axios.post(
                url,
                {
                    systemInstruction: {
                        parts: [{ text: systemPrompt }]
                    },
                    contents: [
                        {
                            role: "user",
                            parts: [{ text: userPrompt }]
                        }
                    ],
                    generationConfig: {
                        temperature,
                        maxOutputTokens: maxTokens
                    }
                },
                { timeout: 12000 }
            );
            const text =
                response.data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
            if (text.trim()) {
                return { provider: "gemini", text: text.trim() };
            }
        } catch (err) {
            // Fall through gracefully to OpenAI or deterministic engine
            console.warn("Gemini call unavailable, using clinical fallback:", err.message);
        }
    }

    if (cfg.openAiKey) {
        try {
            const response = await axios.post(
                `${cfg.openAiBaseUrl}/chat/completions`,
                {
                    model: cfg.openAiModel,
                    temperature,
                    max_tokens: maxTokens,
                    messages: [
                        { role: "system", content: systemPrompt },
                        { role: "user", content: userPrompt }
                    ]
                },
                {
                    headers: {
                        Authorization: `Bearer ${cfg.openAiKey}`,
                        "Content-Type": "application/json"
                    },
                    timeout: 12000
                }
            );
            const text = response.data?.choices?.[0]?.message?.content || "";
            if (text.trim()) {
                return { provider: "openai", text: text.trim() };
            }
        } catch (err) {
            console.warn("OpenAI call unavailable, using clinical fallback:", err.message);
        }
    }

    return null;
}

async function extractTextWithGeminiVision({ base64Data, mimeType }) {
    const cfg = getAiConfig();
    if (!cfg.geminiKey || !base64Data) return null;

    try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.geminiModel}:generateContent?key=${cfg.geminiKey}`;
        const response = await axios.post(
            url,
            {
                contents: [
                    {
                        role: "user",
                        parts: [
                            {
                                text: "Extract all text, test names, numeric values, units, reference ranges, and impression notes accurately from this medical document. Return plain text only without fabricating missing values."
                            },
                            {
                                inlineData: {
                                    mimeType,
                                    data: base64Data
                                }
                            }
                        ]
                    }
                ],
                generationConfig: {
                    temperature: 0.1,
                    maxOutputTokens: 1500
                }
            },
            { timeout: 15000 }
        );
        const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        return text.trim() || null;
    } catch (err) {
        console.warn("Gemini vision extraction unavailable:", err.message);
        return null;
    }
}

function buildDeterministicChatAnswer({
    question,
    profile,
    records,
    reports,
    latestAssessment,
    emergencyCheck
}) {
    if (emergencyCheck?.isEmergency) {
        return {
            medicalFacts: emergencyCheck.instructions.summary,
            possibleExplanations: emergencyCheck.triggers.map((t) => `${t.category}: ${t.reason}`).join(" "),
            uncertaintiesAndNextSteps: emergencyCheck.instructions.actions.join(" "),
            usedHistoryItems: []
        };
    }

    const q = String(question || "").toLowerCase();
    const usedHistoryItems = [];
    const latestReport = reports?.[0] || null;
    const latestConds = latestAssessment?.possibleConditions || [];

    // Blood / lab report question
    if (/blood|report|lab|platelet|hemoglobin|wbc|glucose|hba1c|creatinine|alt|crp|tsh/.test(q)) {
        if (latestReport) {
            usedHistoryItems.push(`Report: ${latestReport.originalName} (${latestReport.reportDate})`);
            const abnormals = latestReport.abnormalFlags || [];
            return {
                medicalFacts: `Your most recent uploaded report is "${latestReport.originalName}" dated ${latestReport.reportDate}. ${latestReport.plainLanguageSummary}`,
                possibleExplanations:
                    abnormals.length > 0
                        ? abnormals.map((a) => `${a.marker} (${a.value}): ${a.meaning}`).join(" ")
                        : "No out-of-range biomarkers were flagged among the parsed markers in this report.",
                uncertaintiesAndNextSteps:
                    "Lab reports alone never confirm a diagnosis. Reference ranges can vary slightly between labs, so share the full report with your doctor for personalized interpretation.",
                usedHistoryItems
            };
        }
        return {
            medicalFacts: "You have not uploaded a blood or laboratory report on this profile yet.",
            possibleExplanations: "Once uploaded in the Medical Report Analyzer, I can explain individual markers and compare trends over time.",
            uncertaintiesAndNextSteps: "Upload a PDF, JPG, or PNG report or paste lab values to review them together.",
            usedHistoryItems
        };
    }

    // Previous medical history connection question
    if (/previous|history|before|past|cold|related|earlier|old/.test(q)) {
        if (records && records.length > 0) {
            const recent = records[0];
            usedHistoryItems.push(`Medical Record: ${recent.title} (${recent.episodeDate})`);
            return {
                medicalFacts: `Your medical history records "${recent.title}" on ${recent.episodeDate} (clinician-confirmed diagnosis: ${recent.confirmedDiagnosis || "not recorded"}; symptoms: ${(recent.symptoms || []).join(", ")}).`,
                possibleExplanations:
                    "Similar symptoms such as cough, runny nose, or headache can recur from new viral exposures, allergies, or unrelated infections — having had a condition before does not automatically mean the current episode is identical.",
                uncertaintiesAndNextSteps:
                    "Do not restart old prescription medications automatically. Compare how your current fever, duration, and warning signs differ, and consult a clinician if symptoms worsen.",
                usedHistoryItems
            };
        }
    }

    // Medications / safety question
    if (/medicine|medication|paracetamol|ibuprofen|antibiotic|tablet|pill|drug/.test(q)) {
        const allergies = profile?.allergies || [];
        const meds = profile?.currentMedications || [];
        if (allergies.length > 0) usedHistoryItems.push(`Allergies: ${allergies.join(", ")}`);
        if (meds.length > 0) usedHistoryItems.push(`Current Meds: ${meds.join(", ")}`);
        return {
            medicalFacts: `Recorded profile allergies: ${allergies.length ? allergies.join(", ") : "None listed"}. Current medications: ${meds.length ? meds.join(", ") : "None listed"}.`,
            possibleExplanations:
                "Over-the-counter medicines such as paracetamol or ORS only relieve symptoms or prevent dehydration; antibiotics only treat confirmed bacterial infections and require a doctor's prescription.",
            uncertaintiesAndNextSteps:
                "Never start antibiotics or reuse an old prescription without a clinician or pharmacist verifying safety for your age, allergies, and current symptoms.",
            usedHistoryItems
        };
    }

    // Monitoring / when to visit doctor / current assessment question
    if (latestAssessment) {
        usedHistoryItems.push(`Latest Assessment (${latestAssessment.createdAt?.slice(0, 10)})`);
        return {
            medicalFacts: `In your latest assessment (${latestAssessment.urgency?.label || "Preliminary Assessment"}), reported symptoms include ${(latestAssessment.reportedSymptoms || []).join(", ") || "general symptoms"}.`,
            possibleExplanations:
                latestConds.length > 0
                    ? `Possible considerations discussed include: ${latestConds.map((c) => c.name).join(", ")}. ${latestConds[0].whyItMayMatch}`
                    : "Early symptoms often overlap across mild viral illnesses and other conditions.",
            uncertaintiesAndNextSteps:
                latestAssessment.followUpPlan?.instructions ||
                "Monitor temperature and symptom severity closely. Visit a doctor if symptoms persist or worsen, and seek emergency care immediately for breathing difficulty, chest pain, confusion, or severe weakness.",
            usedHistoryItems
        };
    }

    return {
        medicalFacts:
            "Symptoms such as fever, headache, cough, or fatigue are non-specific signals that your body is responding to an infection, inflammation, dehydration, or stress.",
        possibleExplanations:
            "Because many conditions share similar early symptoms, a structured step-by-step assessment (checking duration, temperature, associated symptoms, and medical history) is much safer than guessing from one symptom.",
        uncertaintiesAndNextSteps:
            "Start an Interactive Symptom Assessment so I can ask targeted follow-up questions and tailor guidance to your medical profile.",
        usedHistoryItems
    };
}

async function generateGroundedChatReply({
    question,
    language = "en",
    profile,
    records,
    reports,
    latestAssessment,
    emergencyCheck
}) {
    const fallback = buildDeterministicChatAnswer({
        question,
        profile,
        records,
        reports,
        latestAssessment,
        emergencyCheck
    });

    if (emergencyCheck?.isEmergency) {
        return {
            provider: "clinical_safety_layer",
            structured: fallback,
            formattedText: `**EMERGENCY GUIDANCE (LEVEL 4)**\n\n${fallback.medicalFacts}\n\n${fallback.uncertaintiesAndNextSteps}`
        };
    }

    const langNames = { en: "English", hi: "Hindi", te: "Telugu", ta: "Tamil" };
    const targetLang = langNames[language] || "English";

    const historyContext = {
        age: profile?.age,
        sex: profile?.sex,
        allergies: profile?.allergies,
        chronicConditions: profile?.chronicConditions,
        currentMedications: profile?.currentMedications,
        recentRecords: (records || []).slice(0, 3).map((r) => ({
            date: r.episodeDate,
            title: r.title,
            diagnosis: r.confirmedDiagnosis,
            symptoms: r.symptoms
        })),
        recentReport: reports?.[0]
            ? {
                  date: reports[0].reportDate,
                  name: reports[0].originalName,
                  summary: reports[0].plainLanguageSummary,
                  abnormalFlags: reports[0].abnormalFlags
              }
            : null,
        latestAssessmentSummary: latestAssessment
            ? {
                  urgency: latestAssessment.urgency?.label,
                  symptoms: latestAssessment.reportedSymptoms,
                  conditions: (latestAssessment.possibleConditions || []).map((c) => c.name)
              }
            : null
    };

    const llmResult = await callLlmText({
        systemPrompt: `You are ArogyaSense AI, a medically responsible preliminary healthcare assistant.
Respond in ${targetLang}.
STRICT SAFETY RULES:
1. Never claim a confirmed diagnosis or prescribe prescription drugs/antibiotics.
2. Never fabricate medical references or probabilities.
3. Explicitly structure your response into three short clear sections:
   - **Medical Facts** (established clinical facts & user's authorized history)
   - **Possible Explanations** (what could explain the user's question)
   - **Uncertainties & Next Steps** (what remains uncertain and when to see a doctor/ER)
4. Base personal context ONLY on the JSON patient context provided.`,
        userPrompt: `Patient Context: ${JSON.stringify(historyContext)}\n\nUser Question: ${question}`
    });

    if (llmResult) {
        return {
            provider: llmResult.provider,
            structured: fallback,
            formattedText: llmResult.text
        };
    }

    return {
        provider: "hybrid_clinical_rules",
        structured: fallback,
        formattedText: `**Medical Facts**\n${fallback.medicalFacts}\n\n**Possible Explanations**\n${fallback.possibleExplanations}\n\n**Uncertainties & Next Steps**\n${fallback.uncertaintiesAndNextSteps}`
    };
}

module.exports = {
    getAiConfig,
    callLlmText,
    extractTextWithGeminiVision,
    generateGroundedChatReply
};
