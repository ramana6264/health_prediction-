/**
 * Medication Information and Safety Guidance Module (Feature 6)
 * Safety Rules:
 * - Never prescribes medicines or antibiotics as if the AI were a doctor.
 * - Never suggests automatically reusing a previous prescription.
 * - Checks allergies, existing conditions, current medications, age, pregnancy, and dengue/bleeding context.
 * - Avoids fixed dosages unless verified context applies; advises pharmacist/doctor review.
 */

const OTC_CATALOG = [
    {
        id: "paracetamol",
        genericName: "Paracetamol (Acetaminophen)",
        commonlyUsedFor: "Fever reduction and relief of mild-to-moderate headache or body aches.",
        relievesSymptoms: ["fever", "headache", "body_pain", "sore_throat"],
        precautions:
            "Check all multi-symptom cold/flu products to avoid accidentally taking double paracetamol. Do not exceed the printed package maximum.",
        sideEffects: "Generally well tolerated at standard label amounts; rare skin rash or stomach upset.",
        interactions: ["alcohol", "warfarin", "isoniazid", "paracetamol", "acetaminophen", "combiflam", "dolo", "crocin"],
        contraindications: ["severe liver disease", "liver failure", "paracetamol allergy"],
        ageRestrictions: "Adult formulations are not suitable for young children; pediatric liquid formulations require weight-based guidance from a doctor or pharmacist.",
        pregnancyNote: "Often considered an option during pregnancy when medically needed, but confirm with your obstetrician or doctor first."
    },
    {
        id: "ibuprofen",
        genericName: "Ibuprofen (NSAID)",
        commonlyUsedFor: "Inflammation, fever, muscle aches, and headache.",
        relievesSymptoms: ["fever", "headache", "body_pain"],
        precautions:
            "Take with food to reduce stomach irritation. Avoid if dengue or another bleeding-risk febrile illness has not been ruled out.",
        sideEffects: "Stomach upset, heartburn, nausea; prolonged use can irritate stomach lining or affect kidneys.",
        interactions: ["aspirin", "naproxen", "warfarin", "blood thinner", "amlodipine", "lisinopril", "prednisone", "steroid"],
        contraindications: [
            "nsaid",
            "ibuprofen",
            "aspirin",
            "gastritis",
            "ulcer",
            "kidney",
            "heart disease",
            "hypertension",
            "asthma",
            "dengue",
            "bleeding"
        ],
        ageRestrictions: "Not recommended for infants under 6 months; pediatric use requires clinician/pharmacist guidance.",
        pregnancyNote: "Generally avoided during pregnancy (especially after 20 weeks) unless specifically directed by a doctor."
    },
    {
        id: "ors",
        genericName: "Oral Rehydration Salts (WHO-formula ORS)",
        commonlyUsedFor: "Preventing and treating dehydration caused by fever, vomiting, sweating, or diarrhea.",
        relievesSymptoms: ["fever", "vomiting", "diarrhea", "fatigue", "dizziness"],
        precautions:
            "Mix strictly with clean drinking water according to packet instructions; sip small amounts frequently if nauseous.",
        sideEffects: "Rare mild bloating if drunk too rapidly.",
        interactions: [],
        contraindications: ["severe kidney failure", "uncontrolled vomiting unable to keep liquids down"],
        ageRestrictions: "Suitable across age groups when prepared accurately; infants should be assessed promptly by a clinician if dehydrated.",
        pregnancyNote: "Generally safe for hydration during pregnancy when prepared with clean water."
    },
    {
        id: "saline_nasal",
        genericName: "Isotonic Saline Nasal Spray / Rinse",
        commonlyUsedFor: "Loosening nasal mucus and soothing nasal irritation in colds or allergies.",
        relievesSymptoms: ["runny_nose", "sneezing", "sore_throat"],
        precautions:
            "Use sterile, distilled, or previously boiled and cooled water if preparing nasal rinses; clean nozzle after each use.",
        sideEffects: "Mild temporary nasal stinging.",
        interactions: [],
        contraindications: [],
        ageRestrictions: "Gentle saline drops/sprays are generally usable across ages; confirm infant use with a pediatrician.",
        pregnancyNote: "Drug-free local option; generally considered safe in pregnancy."
    },
    {
        id: "cetirizine",
        genericName: "Cetirizine (Non-sedating / Low-sedation Antihistamine)",
        commonlyUsedFor: "Sneezing, watery eyes, itching, and runny nose caused by allergies.",
        relievesSymptoms: ["sneezing", "runny_nose", "skin_rash"],
        precautions:
            "May cause mild drowsiness in some people; be cautious before driving. Does not treat bacterial or viral infections.",
        sideEffects: "Mild drowsiness, dry mouth, fatigue.",
        interactions: ["cetirizine", "levocetirizine", "diphenhydramine", "chlorpheniramine", "sedative", "alcohol"],
        contraindications: ["severe kidney disease", "cetirizine allergy"],
        ageRestrictions: "Standard 10 mg tablets are for adults and older children; pediatric dosing requires doctor/pharmacist advice.",
        pregnancyNote: "Consult your obstetrician or pharmacist before starting any antihistamine during pregnancy."
    },
    {
        id: "antacid",
        genericName: "Calcium Carbonate / Antacid Suspension",
        commonlyUsedFor: "Temporary relief of mild heartburn or acid indigestion.",
        relievesSymptoms: ["abdominal_pain"],
        precautions:
            "Space apart by 2 hours from other oral medicines because antacids can reduce absorption of other drugs. Not a substitute for evaluating chest pain or severe abdominal pain.",
        sideEffects: "Mild constipation or chalky taste.",
        interactions: ["levothyroxine", "iron", "tetracycline", "ciprofloxacin"],
        contraindications: ["hypercalcemia", "kidney stones", "severe kidney disease"],
        ageRestrictions: "Intended mainly for adults and adolescents; pediatric stomach pain should be evaluated by a doctor.",
        pregnancyNote: "Often discussed with clinicians for mild heartburn in pregnancy, though calcium/magnesium limits apply — ask your doctor."
    }
];

function evaluateMedicationSafety({
    symptoms = [],
    profile = {},
    possibleConditions = []
}) {
    const symptomSet = new Set(symptoms);
    const allergies = (profile.allergies || []).map((a) => String(a).toLowerCase());
    const conditions = (profile.chronicConditions || []).map((c) => String(c).toLowerCase());
    const currentMeds = (profile.currentMedications || []).map((m) => String(m).toLowerCase());
    const age = profile.age !== null && profile.age !== undefined ? Number(profile.age) : null;
    const isPregnant = Boolean(profile.isPregnant);

    const hasDengueSuspicion = possibleConditions.some((c) => c.id === "dengue_like_febrile");
    const hasGastritisRisk =
        symptomSet.has("abdominal_pain") ||
        conditions.some((c) => /gastritis|ulcer|acid|gerd/i.test(c));

    const results = [];

    for (const med of OTC_CATALOG) {
        const matchesSymptom = med.relievesSymptoms.some((s) => symptomSet.has(s));
        if (!matchesSymptom) continue;

        const warnings = [];
        let safetyStatus = "consider_with_pharmacist"; // appropriate_general | caution | avoid

        // 1. Allergy checks
        if (med.id === "paracetamol" && allergies.some((a) => /paracetamol|acetaminophen/i.test(a))) {
            warnings.push("Listed allergy to paracetamol/acetaminophen — DO NOT USE.");
            safetyStatus = "avoid";
        }
        if (med.id === "ibuprofen" && allergies.some((a) => /nsaid|ibuprofen|aspirin/i.test(a))) {
            warnings.push("Listed allergy to NSAIDs/aspirin — DO NOT USE.");
            safetyStatus = "avoid";
        }
        if (med.id === "cetirizine" && allergies.some((a) => /cetirizine|antihistamine/i.test(a))) {
            warnings.push("Listed allergy to antihistamines — DO NOT USE.");
            safetyStatus = "avoid";
        }

        // 2. Condition & Dengue contraindication checks
        if (med.id === "ibuprofen") {
            if (hasDengueSuspicion) {
                warnings.push(
                    "AVOID NSAIDs (like ibuprofen or aspirin) when dengue or vector-borne fever is possible, as they can worsen bleeding risk."
                );
                safetyStatus = "avoid";
            }
            if (hasGastritisRisk) {
                warnings.push("History of gastritis/stomach symptoms — NSAIDs can irritate the stomach lining.");
                safetyStatus = "avoid";
            }
            if (conditions.some((c) => /kidney|renal|ulcer|asthma|hypertension|heart/i.test(c))) {
                warnings.push("Existing chronic condition (kidney, hypertension, asthma, or ulcer) increases NSAID risk.");
                if (safetyStatus !== "avoid") safetyStatus = "caution";
            }
            if (isPregnant) {
                warnings.push("Pregnancy listed — NSAIDs like ibuprofen should generally be avoided unless prescribed.");
                safetyStatus = "avoid";
            }
        }

        if (med.id === "paracetamol" && conditions.some((c) => /liver|hepatic/i.test(c))) {
            warnings.push("Liver condition noted — consult a doctor before taking paracetamol.");
            safetyStatus = "caution";
        }

        // 3. Current medication interaction / duplication check
        const matchedInteractions = [];
        for (const curMed of currentMeds) {
            for (const inter of med.interactions) {
                if (curMed.includes(inter)) {
                    matchedInteractions.push(curMed);
                }
            }
        }
        if (matchedInteractions.length > 0) {
            warnings.push(
                `Potential interaction or duplicate active ingredient with your recorded medicine(s): ${[...new Set(matchedInteractions)].join(", ")}.`
            );
            if (safetyStatus !== "avoid") safetyStatus = "caution";
        }

        // 4. Age check
        let ageGuidance = med.ageRestrictions;
        if (age !== null && age < 18) {
            warnings.push("Under 18 years — verify exact pediatric formulation and weight-appropriate guidance with a doctor or pharmacist.");
            if (safetyStatus === "consider_with_pharmacist") safetyStatus = "caution";
        }
        if (age !== null && age >= 65 && med.id === "ibuprofen") {
            warnings.push("Age 65+ carries higher kidney and stomach bleeding risk with NSAIDs.");
            if (safetyStatus !== "avoid") safetyStatus = "caution";
        }

        if (safetyStatus === "consider_with_pharmacist" && warnings.length === 0) {
            safetyStatus = "appropriate_general";
        }

        results.push({
            id: med.id,
            genericName: med.genericName,
            safetyStatus,
            commonlyUsedFor: med.commonlyUsedFor,
            relievesSymptoms: med.relievesSymptoms,
            precautions: med.precautions,
            sideEffects: med.sideEffects,
            interactions: med.interactions,
            contraindications: med.contraindications,
            ageRestrictions: ageGuidance,
            pregnancyNote: med.pregnancyNote,
            personalizedWarnings: warnings,
            professionalAdviceNote:
                "Confirm suitability and exact label dosage with a licensed pharmacist or doctor before taking any medicine, especially if symptoms persist or you take other medications."
        });
    }

    return {
        safetyBanner:
            "Informational guidance only — not a prescription. Never start antibiotics or prescription medicines without a clinician's evaluation, and never reuse an old prescription automatically.",
        items: results
    };
}

function getAllCatalogMedications(profile = {}) {
    const allSymptoms = [
        "fever",
        "headache",
        "body_pain",
        "vomiting",
        "diarrhea",
        "runny_nose",
        "sneezing",
        "abdominal_pain"
    ];
    return evaluateMedicationSafety({ symptoms: allSymptoms, profile, possibleConditions: [] });
}

const SYMPTOM_DISPLAY = {
    fever: "Fever",
    headache: "Headache",
    body_pain: "Body Pain",
    sore_throat: "Sore Throat",
    vomiting: "Nausea / Vomiting",
    diarrhea: "Diarrhea",
    fatigue: "Fatigue / Weakness",
    dizziness: "Dizziness",
    runny_nose: "Runny Nose",
    sneezing: "Sneezing",
    skin_rash: "Skin Rash / Itching",
    abdominal_pain: "Stomach Pain / Heartburn"
};

const EXTRA_MEDICINE_GUIDE = [
    {
        pattern: /paracetamol|acetaminophen|dolo|crocin|calpol|tylenol|panadol/i,
        catalogId: "paracetamol",
        usedFor: "Fever reduction and relief of mild-to-moderate headache, sore throat, or body aches.",
        symptoms: ["Fever", "Headache", "Body Pain", "Sore Throat"]
    },
    {
        pattern: /ibuprofen|brufen|advil|motrin|combiflam/i,
        catalogId: "ibuprofen",
        usedFor: "Pain, inflammation, fever, muscle aches, and headache.",
        symptoms: ["Fever", "Headache", "Body Pain"]
    },
    {
        pattern: /\bors\b|oral rehydration|electral|enerzal/i,
        catalogId: "ors",
        usedFor: "Preventing and treating dehydration caused by fever, vomiting, sweating, or diarrhea.",
        symptoms: ["Fever", "Vomiting", "Diarrhea", "Dehydration", "Fatigue"]
    },
    {
        pattern: /saline|nasal spray|nasivion|otrivin/i,
        catalogId: "saline_nasal",
        usedFor: "Clearing nasal congestion, loosening mucus, and soothing cold or allergy irritation.",
        symptoms: ["Runny Nose", "Blocked Nose", "Sneezing", "Sore Throat"]
    },
    {
        pattern: /cetirizine|levocetirizine|okacet|zyrtec|cetzine|allegra|fexofenadine|loratadine|montelukast/i,
        catalogId: "cetirizine",
        usedFor: "Relief from allergy symptoms such as sneezing, runny nose, watery eyes, and skin itching.",
        symptoms: ["Sneezing", "Runny Nose", "Allergy / Skin Rash"]
    },
    {
        pattern: /antacid|gelusil|digene|eno|calcium carbonate|mucaine/i,
        catalogId: "antacid",
        usedFor: "Temporary relief of heartburn, acidity, and mild acid indigestion.",
        symptoms: ["Heartburn", "Acidity", "Stomach Pain"]
    },
    {
        pattern: /pantoprazole|omeprazole|rabeprazole|esomeprazole|pan-d|rantac|famotidine/i,
        catalogId: "",
        usedFor: "Reducing excess stomach acid for gastritis, acid reflux, or ulcer protection.",
        symptoms: ["Heartburn", "Stomach Pain", "Nausea", "Acidity"]
    },
    {
        pattern: /amlodipine|telmisartan|losartan|atenolol|metoprolol|lisinopril|enalapril/i,
        catalogId: "",
        usedFor: "Daily blood pressure management for hypertension and heart protection (clinician prescribed).",
        symptoms: ["High Blood Pressure (Hypertension)"]
    },
    {
        pattern: /metformin|glimepiride|sitagliptin|insulin/i,
        catalogId: "",
        usedFor: "Blood sugar control in diabetes management (clinician prescribed).",
        symptoms: ["Elevated Blood Sugar (Diabetes)"]
    },
    {
        pattern: /vitamin\s*d|cholecalciferol|d3|calcium|multivitamin|b12|iron|folic/i,
        catalogId: "",
        usedFor: "Nutritional supplementation to correct or prevent vitamin/mineral deficiency.",
        symptoms: ["Vitamin / Nutritional Deficiency", "Fatigue", "Bone & Muscle Support"]
    },
    {
        pattern: /azithromycin|amoxicillin|augmentin|cefixime|ciprofloxacin|doxycycline|ofloxacin/i,
        catalogId: "",
        usedFor: "Prescription antibiotic for clinician-confirmed bacterial infections (never self-restart leftover doses).",
        symptoms: ["Clinician-Diagnosed Bacterial Infection"]
    },
    {
        pattern: /ondansetron|domperidone|emetset/i,
        catalogId: "",
        usedFor: "Controlling nausea and vomiting.",
        symptoms: ["Nausea", "Vomiting"]
    },
    {
        pattern: /cough|dextromethorphan|ambroxol|benadryl|grilinctus|ascoril/i,
        catalogId: "",
        usedFor: "Soothing dry cough or loosening chest mucus.",
        symptoms: ["Cough", "Throat Irritation"]
    },
    {
        pattern: /salbutamol|asthalin|budesonide|foracort|inhaler/i,
        catalogId: "",
        usedFor: "Opening airways in asthma or wheezing (use as directed by your doctor).",
        symptoms: ["Wheezing", "Shortness of Breath", "Asthma Tightness"]
    },
    {
        pattern: /atorvastatin|rosuvastatin/i,
        catalogId: "",
        usedFor: "Cholesterol management and cardiovascular risk reduction (clinician prescribed).",
        symptoms: ["High Cholesterol"]
    },
    {
        pattern: /levothyroxine|thyronorm|eltroxin/i,
        catalogId: "",
        usedFor: "Thyroid hormone replacement for hypothyroidism (clinician prescribed).",
        symptoms: ["Hypothyroidism", "Fatigue"]
    }
];

function formatSymptomList(list = []) {
    return list
        .map((s) => SYMPTOM_DISPLAY[s] || String(s).replace(/_/g, " "))
        .filter(Boolean);
}

function describeMedicineUsage({ name = "", usedFor = "", symptoms = [], catalogId = "" }) {
    const cleanName = String(name || "").trim();
    const cleanUsedFor = String(usedFor || "").trim();
    const cleanSymptoms = Array.isArray(symptoms)
        ? symptoms.map((s) => String(s).trim()).filter(Boolean)
        : [];

    let matchedCatalog = catalogId
        ? OTC_CATALOG.find((m) => m.id === catalogId) || null
        : null;

    let inferredUsedFor = "";
    let inferredSymptoms = [];
    let inferredCatalogId = matchedCatalog?.id || "";

    if (!matchedCatalog && cleanName) {
        const extra = EXTRA_MEDICINE_GUIDE.find((e) => e.pattern.test(cleanName));
        if (extra) {
            inferredCatalogId = extra.catalogId || "";
            if (inferredCatalogId) {
                matchedCatalog = OTC_CATALOG.find((m) => m.id === inferredCatalogId) || null;
            }
            inferredUsedFor = extra.usedFor;
            inferredSymptoms = extra.symptoms;
        }
    }

    if (matchedCatalog && !inferredUsedFor) {
        inferredUsedFor = matchedCatalog.commonlyUsedFor;
        inferredSymptoms = formatSymptomList(matchedCatalog.relievesSymptoms);
    }

    return {
        catalogId: inferredCatalogId,
        usedFor:
            cleanUsedFor ||
            inferredUsedFor ||
            "User-recorded medicine (add symptoms or purpose to document why it is used).",
        symptoms:
            cleanSymptoms.length > 0
                ? cleanSymptoms
                : inferredSymptoms.length > 0
                ? inferredSymptoms
                : ["General / Personal Record"]
    };
}

function screenSingleMedication({ name = "", catalogId = "", profile = {} }) {
    const info = describeMedicineUsage({ name, catalogId });
    if (info.catalogId) {
        const catalogItem = OTC_CATALOG.find((m) => m.id === info.catalogId);
        if (catalogItem) {
            const evalRes = evaluateMedicationSafety({
                symptoms: catalogItem.relievesSymptoms,
                profile,
                possibleConditions: []
            });
            const found = evalRes.items.find((i) => i.id === info.catalogId);
            if (found) {
                return found;
            }
        }
    }

    const allergies = (profile.allergies || []).map((a) => String(a).toLowerCase());
    const lowerName = String(name || "").toLowerCase();
    const warnings = [];
    let safetyStatus = "consider_with_pharmacist";

    for (const allergy of allergies) {
        const token = allergy.split("(")[0].trim();
        if (token && token.length >= 3 && lowerName.includes(token)) {
            warnings.push(`Matches listed allergy (${allergy}) — DO NOT USE without doctor review.`);
            safetyStatus = "avoid";
        }
    }

    return {
        id: info.catalogId || null,
        genericName: name,
        safetyStatus,
        commonlyUsedFor: info.usedFor,
        relievesSymptoms: info.symptoms,
        precautions:
            "Follow your doctor or pharmacist's instructions and verify active ingredients before combining with other medicines.",
        sideEffects: "Check package insert or ask your pharmacist for possible side effects.",
        interactions: [],
        contraindications: [],
        ageRestrictions: "Verify age-appropriate dosing with a doctor or pharmacist.",
        pregnancyNote: "Confirm safety with your doctor if pregnant or breastfeeding.",
        personalizedWarnings: warnings,
        professionalAdviceNote:
            "Confirm suitability and exact dosage with a licensed doctor or pharmacist."
    };
}

module.exports = {
    OTC_CATALOG,
    evaluateMedicationSafety,
    getAllCatalogMedications,
    describeMedicineUsage,
    screenSingleMedication
};
