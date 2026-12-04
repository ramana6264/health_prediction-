/**
 * Clinically Structured Medical Knowledge Base (Evidence-Aligned Reference Rules)
 * Separates validated medical facts & red-flag guidance from LLM prose.
 * Never claims confirmed diagnoses or unvalidated percentage probabilities.
 */

const SYMPTOM_SYNONYMS = [
    { key: "fever", label: "Fever", patterns: [/\bfever\b/i, /\btemperature\b/i, /\bfebrile\b/i, /\bbukhar\b/i, /\bhot\b/i, /\bchills\b/i] },
    { key: "headache", label: "Headache", patterns: [/\bheadache\b/i, /\bhead ache\b/i, /\bhead pain\b/i, /\bmigraine\b/i, /\bsar dard\b/i] },
    { key: "body_pain", label: "Body pain / Muscle aches", patterns: [/\bbody pain\b/i, /\bbody ache(s)?\b/i, /\bmuscle ache(s)?\b/i, /\bmyalgia\b/i, /\bjoint pain\b/i, /\baches\b/i] },
    { key: "fatigue", label: "Fatigue / Tiredness", patterns: [/\bfatigue\b/i, /\btired\b/i, /\btiredness\b/i, /\bweakness\b/i, /\bexhausted\b/i, /\blethargy\b/i] },
    { key: "cough", label: "Cough", patterns: [/\bcough\b/i, /\bcoughing\b/i, /\bkhansi\b/i] },
    { key: "sore_throat", label: "Sore throat", patterns: [/\bsore throat\b/i, /\bthroat pain\b/i, /\bscratchy throat\b/i, /\bpainful swallowing\b/i] },
    { key: "runny_nose", label: "Runny / Stuffy nose", patterns: [/\brunny nose\b/i, /\bnasal congestion\b/i, /\bstuffy nose\b/i, /\bblocked nose\b/i, /\bcold\b/i] },
    { key: "sneezing", label: "Sneezing", patterns: [/\bsneezing\b/i, /\bsneeze\b/i] },
    { key: "chills", label: "Chills / Shivering", patterns: [/\bchills\b/i, /\bshivering\b/i, /\brigors\b/i] },
    { key: "skin_rash", label: "Skin rash", patterns: [/\brash\b/i, /\bred spots\b/i, /\bhives\b/i, /\bitchy skin\b/i] },
    { key: "vomiting", label: "Nausea / Vomiting", patterns: [/\bvomiting\b/i, /\bvomit\b/i, /\bnausea\b/i, /\bfeeling sick\b/i, /\bthrowing up\b/i] },
    { key: "diarrhea", label: "Diarrhea / Loose stools", patterns: [/\bdiarrhea\b/i, /\bloose motion\b/i, /\bloose stools\b/i, /\bwatery stool\b/i] },
    { key: "abdominal_pain", label: "Abdominal / Stomach pain", patterns: [/\bstomach pain\b/i, /\babdominal pain\b/i, /\bbelly pain\b/i, /\btummy pain\b/i, /\bgastritis\b/i, /\bheartburn\b/i, /\bacidity\b/i] },
    { key: "pain_behind_eyes", label: "Pain behind eyes", patterns: [/\bpain behind (the )?eyes\b/i, /\bretro[- ]?orbital\b/i, /\beye pain\b/i] },
    { key: "burning_urination", label: "Burning urination", patterns: [/\bburning urination\b/i, /\bpainful urination\b/i, /\bdysuria\b/i, /\bfrequent urination\b/i] },
    { key: "dizziness", label: "Dizziness / Lightheadedness", patterns: [/\bdizzy\b/i, /\bdizziness\b/i, /\blightheaded\b/i, /\bvertigo\b/i] },
    { key: "loss_of_smell_taste", label: "Reduced smell or taste", patterns: [/\bloss of smell\b/i, /\bloss of taste\b/i, /\bno taste\b/i, /\bno smell\b/i] },
    { key: "wheezing", label: "Wheezing / Mild chest rattle", patterns: [/\bwheezing\b/i, /\bwheeze\b/i] }
];

function extractSymptomsFromText(text = "") {
    const str = String(text || "");
    const found = [];
    for (const sym of SYMPTOM_SYNONYMS) {
        if (sym.patterns.some((rx) => rx.test(str))) {
            // Skip negated mentions like "no cough"
            const firstMatch = sym.patterns.map((rx) => rx.exec(str)).find(Boolean);
            if (firstMatch) {
                const before = str.slice(Math.max(0, firstMatch.index - 24), firstMatch.index);
                const lastClause = before.split(/[.,;!?]/).pop() || before;
                if (/\b(no|not|without|none|denied)\b/i.test(lastClause)) {
                    continue;
                }
            }
            found.push(sym.key);
        }
    }
    return found;
}

function parseTemperature(input) {
    if (input === null || input === undefined || input === "") return null;
    if (typeof input === "number" && !Number.isNaN(input)) {
        if (input >= 90 && input <= 112) {
            return {
                tempF: Number(input.toFixed(1)),
                tempC: Number((((input - 32) * 5) / 9).toFixed(1))
            };
        }
        if (input >= 34 && input <= 44) {
            return {
                tempC: Number(input.toFixed(1)),
                tempF: Number(((input * 9) / 5 + 32).toFixed(1))
            };
        }
        return null;
    }

    const str = String(input).trim();
    const match = str.match(/(\d{2,3}(?:\.\d{1,2})?)\s*°?\s*([cfCF])?/);
    if (!match) return null;
    const val = parseFloat(match[1]);
    const unit = match[2]?.toLowerCase();

    if (unit === "c" || (!unit && val >= 34 && val <= 44)) {
        return {
            tempC: Number(val.toFixed(1)),
            tempF: Number(((val * 9) / 5 + 32).toFixed(1))
        };
    }
    if (unit === "f" || (!unit && val >= 93 && val <= 112)) {
        return {
            tempF: Number(val.toFixed(1)),
            tempC: Number((((val - 32) * 5) / 9).toFixed(1))
        };
    }
    return null;
}

function parseDurationDays(text = "") {
    const str = String(text).toLowerCase();
    if (/today|few hours|this morning|just started/.test(str)) return 0.5;
    if (/yesterday|since last night|1 day|one day|24 hours/.test(str)) return 1;
    const dayMatch = str.match(/(\d+)\s*(day|days)/);
    if (dayMatch) return Number(dayMatch[1]);
    const weekMatch = str.match(/(\d+)\s*(week|weeks)/);
    if (weekMatch) return Number(weekMatch[1]) * 7;
    if (/several days|few days|3-4 days/.test(str)) return 3.5;
    if (/more than a week|over a week/.test(str)) return 8;
    return null;
}

const CONDITIONS_KB = [
    {
        id: "viral_respiratory",
        name: "Common Viral Respiratory Infection",
        category: "Infectious / Respiratory",
        coreSymptoms: ["fever", "cough", "sore_throat", "runny_nose", "headache"],
        supportingSymptoms: ["body_pain", "fatigue", "chills", "sneezing"],
        inconsistentIfPresent: ["burning_urination"],
        generalSeverity: "Usually mild to moderate (often self-limiting, though complications are possible in higher-risk groups).",
        matchRationale:
            "Fever combined with upper respiratory or systemic symptoms such as headache, cough, and body aches frequently occurs with common respiratory viruses.",
        nextStep:
            "Rest, stay well hydrated, monitor your temperature and breathing, and contact a doctor if fever persists beyond 48–72 hours or symptoms worsen.",
        explanation: {
            whatIsIt: "A short-term infection of the nose, throat, and upper airways caused by respiratory viruses.",
            whyItHappens: "Viruses enter through respiratory droplets or contaminated hands and trigger your immune system to fight them, which causes fever and body aches.",
            commonCauses: "Rhinoviruses, seasonal coronaviruses, adenoviruses, and parainfluenza viruses.",
            howItAffectsBody: "Causes inflammation in the nasal passages and throat while the body raises its temperature to slow viral replication.",
            commonSymptoms: ["Mild to moderate fever", "Headache", "Cough or sore throat", "Runny or blocked nose", "Body aches and tiredness"],
            additionalSymptomsToWatch: ["Worsening cough", "Sinus pressure", "Ear discomfort", "Shortness of breath (warning sign)"],
            isContagious: "Yes, spreads easily via coughing, sneezing, close contact, and shared surfaces.",
            typicalDuration: "Usually improves in 5 to 7 days; mild cough can linger up to 2 weeks.",
            possibleComplications: "Secondary sinus infection, ear infection, bronchitis, or worsening asthma/COPD.",
            whenToVisitDoctor: "If fever lasts over 3 days, symptoms worsen after initial improvement, or you have chronic medical conditions.",
            whenEmergencyCare: "Difficulty breathing, chest pain, confusion, bluish lips, or inability to keep fluids down."
        }
    },
    {
        id: "influenza",
        name: "Influenza (Seasonal Flu)",
        category: "Infectious / Respiratory",
        coreSymptoms: ["fever", "headache", "body_pain", "fatigue"],
        supportingSymptoms: ["chills", "cough", "sore_throat", "runny_nose"],
        inconsistentIfPresent: [],
        generalSeverity: "Moderate (can cause significant fatigue and higher fever; potentially serious in elderly, pregnant, or chronically ill patients).",
        matchRationale:
            "Sudden onset of fever, pronounced body aches, headache, and fatigue are classic features of influenza.",
        nextStep:
            "Prioritize rest and fluids. Consider clinical evaluation within 48 hours of onset if you are in a higher-risk group (older age, asthma, heart/lung disease, diabetes, pregnancy) or have high fever.",
        explanation: {
            whatIsIt: "A contagious respiratory illness caused by influenza A or B viruses that typically feels more intense than a common cold.",
            whyItHappens: "The flu virus infects the lining of the respiratory tract and triggers a strong systemic immune response.",
            commonCauses: "Influenza A and B viruses transmitted by respiratory droplets.",
            howItAffectsBody: "Produces rapid fever, widespread muscle inflammation (body aches), headache, and airway irritation.",
            commonSymptoms: ["Fever (often 38°C–40°C / 100.4°F–104°F)", "Body and muscle aches", "Headache", "Fatigue", "Dry cough", "Chills"],
            additionalSymptomsToWatch: ["Sore throat", "Nasal congestion", "Nausea or decreased appetite"],
            isContagious: "Yes, highly contagious from 1 day before symptoms start up to 5–7 days after becoming sick.",
            typicalDuration: "Acute fever usually lasts 3–4 days; fatigue and cough may take 1–2 weeks to resolve.",
            possibleComplications: "Viral or secondary bacterial pneumonia, dehydration, or worsening of asthma, diabetes, or heart disease.",
            whenToVisitDoctor: "High persistent fever, symptoms not improving after 3–5 days, or if you belong to a high-risk group.",
            whenEmergencyCare: "Shortness of breath, persistent chest pain, dizziness, confusion, or severe weakness."
        }
    },
    {
        id: "common_cold",
        name: "Common Cold (Acute Viral Nasopharyngitis)",
        category: "Upper Respiratory",
        coreSymptoms: ["runny_nose", "sneezing", "sore_throat", "cough"],
        supportingSymptoms: ["fatigue", "headache"],
        inconsistentIfPresent: ["skin_rash", "burning_urination"],
        generalSeverity: "Mild and self-limiting.",
        matchRationale:
            "Predominantly nasal and throat symptoms (runny nose, sneezing, mild cough) without high fever fit a typical common cold pattern.",
        nextStep:
            "Supportive self-care with warm fluids, steam inhalation, saline nasal drops, and rest; monitor for fever spikes or shortness of breath.",
        explanation: {
            whatIsIt: "A mild viral infection of the nose and throat.",
            whyItHappens: "Over 200 different cold viruses can irritate the nasal lining, increasing mucus production.",
            commonCauses: "Most commonly rhinoviruses.",
            howItAffectsBody: "Causes nasal swelling, watery mucus, sneezing, and mild throat scratchiness without usually causing high fever.",
            commonSymptoms: ["Runny or stuffy nose", "Sneezing", "Mild sore throat", "Mild cough"],
            additionalSymptomsToWatch: ["Low-grade fever", "Mild headache", "Facial/sinus fullness"],
            isContagious: "Yes, especially during the first 2–3 days of symptoms.",
            typicalDuration: "Typically resolves within 7 to 10 days.",
            possibleComplications: "Occasional sinusitis or ear infection if congestion persists.",
            whenToVisitDoctor: "If symptoms last more than 10 days without improvement, or high fever/ear pain develops.",
            whenEmergencyCare: "Trouble breathing, wheezing that won't settle, or severe chest discomfort."
        }
    },
    {
        id: "covid_like_illness",
        name: "COVID-19 or Other Viral Syndrome",
        category: "Infectious / Respiratory",
        coreSymptoms: ["fever", "cough", "fatigue", "loss_of_smell_taste"],
        supportingSymptoms: ["headache", "body_pain", "sore_throat", "runny_nose", "diarrhea"],
        inconsistentIfPresent: [],
        generalSeverity: "Mild to potentially serious depending on age, vaccination, and underlying conditions.",
        matchRationale:
            "Fever with respiratory symptoms, fatigue, or altered taste/smell overlaps with SARS-CoV-2 and similar viral illnesses.",
        nextStep:
            "Consider a rapid antigen or RT-PCR test, isolate from vulnerable family members until evaluated, and monitor oxygen/breathing.",
        explanation: {
            whatIsIt: "A viral respiratory illness caused by the SARS-CoV-2 virus that ranges from mild cold-like symptoms to deeper lung involvement.",
            whyItHappens: "The virus attaches to receptors in the airways and triggers local and systemic inflammation.",
            commonCauses: "SARS-CoV-2 variants spread through airborne aerosols and droplets.",
            howItAffectsBody: "Can affect the upper airways, taste/smell nerves, lungs, and sometimes the digestive tract.",
            commonSymptoms: ["Fever or chills", "Cough", "Fatigue", "Sore throat", "Headache", "Loss of taste or smell"],
            additionalSymptomsToWatch: ["Body aches", "Diarrhea", "Shortness of breath"],
            isContagious: "Yes, contagious through airborne particles and droplets.",
            typicalDuration: "Mild cases typically recover in 7–14 days.",
            possibleComplications: "Pneumonia, low blood oxygen, prolonged fatigue.",
            whenToVisitDoctor: "If fever persists, you have risk factors (age >60, diabetes, heart/lung disease), or to confirm testing.",
            whenEmergencyCare: "Difficulty breathing, persistent chest pain, confusion, or oxygen saturation below 94% if using a pulse oximeter."
        }
    },
    {
        id: "dengue_like_febrile",
        name: "Acute Vector-Borne Febrile Illness (e.g., Dengue / Chikungunya consideration)",
        category: "Regional Febrile Illness (India & Tropical Regions)",
        coreSymptoms: ["fever", "headache", "body_pain", "pain_behind_eyes", "skin_rash"],
        supportingSymptoms: ["fatigue", "vomiting", "chills"],
        inconsistentIfPresent: ["runny_nose", "sneezing"],
        generalSeverity: "Potentially serious — requires medical evaluation and monitoring for warning signs.",
        matchRationale:
            "Fever accompanied by prominent headache, severe body/joint pain, eye pain, or rash — especially without cold-like runny nose — warrants checking for mosquito-borne viral fevers common in India.",
        nextStep:
            "Consult a doctor promptly for clinical examination and blood tests (CBC with platelet count / NS1 antigen if advised). Avoid ibuprofen or aspirin until dengue is ruled out; prefer paracetamol only if safe for you.",
        explanation: {
            whatIsIt: "Mosquito-transmitted viral infections (such as dengue or chikungunya) that cause acute fever and intense body or joint aches.",
            whyItHappens: "Spread by daytime-biting Aedes mosquitoes; the virus triggers high fever, body pain, and can affect blood platelet counts.",
            commonCauses: "Dengue virus or Chikungunya virus transmitted by mosquitoes.",
            howItAffectsBody: "Causes high fever, headache behind the eyes, severe muscle/joint pain, and sometimes temporary drops in platelets or fluid shifts.",
            commonSymptoms: ["High fever", "Headache or pain behind the eyes", "Severe muscle/joint aches", "Fatigue", "Skin rash"],
            additionalSymptomsToWatch: ["Nausea or vomiting", "Abdominal pain", "Bleeding gums or tiny red skin spots (warning signs)"],
            isContagious: "Not directly spread person-to-person; spread via mosquito bites.",
            typicalDuration: "Fever phase lasts 3–7 days; critical monitoring period occurs right as fever begins to drop.",
            possibleComplications: "Low platelet count, plasma leakage, dehydration, or severe dengue if warning signs are missed.",
            whenToVisitDoctor: "Promptly — ideally within 24–48 hours of high fever without respiratory cold symptoms so blood counts can be checked.",
            whenEmergencyCare: "Severe abdominal pain, persistent vomiting, bleeding from gums/nose, extreme drowsiness, or cold clammy skin."
        }
    },
    {
        id: "bacterial_throat_or_infection",
        name: "Other Bacterial or Systemic Infections (Evaluation Needed)",
        category: "General Differential",
        coreSymptoms: ["fever", "sore_throat", "chills"],
        supportingSymptoms: ["headache", "body_pain", "fatigue", "vomiting"],
        inconsistentIfPresent: [],
        generalSeverity: "Moderate — clinical examination or lab testing may be required.",
        matchRationale:
            "Fever and systemic symptoms can arise from multiple bacterial or non-viral infections (such as strep throat, typhoid, or urinary infection) that cannot be distinguished by symptoms alone.",
        nextStep:
            "Seek medical consultation if fever persists beyond 48–72 hours, localized pain develops, or testing (throat swab, blood/urine test) is needed. Never start antibiotics without a doctor's prescription.",
        explanation: {
            whatIsIt: "Infections caused by bacteria or other pathogens that require clinical examination and sometimes targeted lab testing.",
            whyItHappens: "Bacterial infections trigger a sustained inflammatory response and sometimes localized symptoms like severe throat pain or urinary burning.",
            commonCauses: "Group A Streptococcus (strep throat), Salmonella Typhi, E. coli (UTI), and others.",
            howItAffectsBody: "Depends on the site of infection; untreated bacterial infections can persist or spread.",
            commonSymptoms: ["Persistent fever", "Chills", "Localized pain (throat, abdomen, or urination)", "Fatigue"],
            additionalSymptomsToWatch: ["White spots on tonsils", "Painful urination", "Prolonged fever rising each day"],
            isContagious: "Varies by specific infection.",
            typicalDuration: "Depends on the cause and appropriate medical treatment.",
            possibleComplications: "Dehydration, localized abscess, or systemic spread if delayed.",
            whenToVisitDoctor: "If fever persists over 2–3 days, throat pain is severe without cough, or you have chills/urinary symptoms.",
            whenEmergencyCare: "Confusion, fainting, rapid breathing, severe pain, or high fever that won't settle."
        }
    },
    {
        id: "gastroenteritis",
        name: "Acute Gastroenteritis (Stomach Infection)",
        category: "Gastrointestinal",
        coreSymptoms: ["vomiting", "diarrhea", "abdominal_pain"],
        supportingSymptoms: ["fever", "fatigue", "headache"],
        inconsistentIfPresent: ["cough", "runny_nose"],
        generalSeverity: "Mild to moderate (main risk is dehydration).",
        matchRationale:
            "Nausea, vomiting, diarrhea, and abdominal discomfort point toward acute gastrointestinal irritation or infection.",
        nextStep:
            "Focus on Oral Rehydration Salts (ORS) in small frequent sips, bland foods when tolerated, and monitor urine output.",
        explanation: {
            whatIsIt: "Inflammation of the stomach and intestines, commonly called stomach flu or food poisoning.",
            whyItHappens: "Usually caused by viruses, bacteria, or contaminated food/water irritating the gut lining.",
            commonCauses: "Norovirus, rotavirus, or foodborne bacteria.",
            howItAffectsBody: "Speeds up gut movement and fluid loss, which can cause cramping and dehydration.",
            commonSymptoms: ["Watery diarrhea", "Nausea or vomiting", "Abdominal cramps", "Low-grade fever"],
            additionalSymptomsToWatch: ["Dizziness when standing", "Dry mouth", "Dark or infrequent urine"],
            isContagious: "Viral gastroenteritis spreads easily; foodborne cases spread through shared contaminated food/water.",
            typicalDuration: "Usually resolves in 1 to 3 days.",
            possibleComplications: "Dehydration and electrolyte imbalance.",
            whenToVisitDoctor: "Blood in stool, high fever, diarrhea lasting over 2–3 days, or inability to keep ORS down for 24 hours.",
            whenEmergencyCare: "Signs of severe dehydration (fainting, no urine for 8+ hours, confusion) or vomiting blood."
        }
    },
    {
        id: "gastritis_reflux",
        name: "Gastritis or Acid Reflux (Dyspepsia)",
        category: "Gastrointestinal",
        coreSymptoms: ["abdominal_pain", "vomiting"],
        supportingSymptoms: [],
        inconsistentIfPresent: ["fever", "cough"],
        generalSeverity: "Mild to moderate.",
        matchRationale:
            "Upper abdominal discomfort or heartburn without fever or diarrhea often points to stomach acid irritation.",
        nextStep:
            "Avoid spicy/oily meals, caffeine, and NSAID painkillers (like ibuprofen) on an empty stomach; seek medical review if persistent.",
        explanation: {
            whatIsIt: "Irritation of the stomach lining (gastritis) or stomach acid flowing back into the food pipe (reflux).",
            whyItHappens: "Triggered by excess acid, spicy food, stress, H. pylori bacteria, or painkillers like NSAIDs.",
            commonCauses: "Dietary triggers, NSAID use, irregular meals, H. pylori infection.",
            howItAffectsBody: "Causes burning upper stomach pain, bloating, or nausea.",
            commonSymptoms: ["Upper stomach burning or ache", "Heartburn", "Nausea", "Bloating"],
            additionalSymptomsToWatch: ["Sour taste in mouth", "Early fullness after eating"],
            isContagious: "No.",
            typicalDuration: "Mild episodes settle in hours to days with lifestyle care.",
            possibleComplications: "Stomach ulcers or anemia if chronic and untreated.",
            whenToVisitDoctor: "Symptoms lasting more than 2 weeks, weight loss, or pain linked to medications.",
            whenEmergencyCare: "Chest-like squeezing pain, vomiting blood, or black tarry stools."
        }
    },
    {
        id: "migraine_tension_headache",
        name: "Tension Headache or Migraine",
        category: "Neurological (Non-Emergency)",
        coreSymptoms: ["headache"],
        supportingSymptoms: ["fatigue", "vomiting", "dizziness"],
        inconsistentIfPresent: ["cough", "diarrhea"],
        generalSeverity: "Mild to moderate (seek urgent care if sudden/severe or accompanied by fever/neck stiffness).",
        matchRationale:
            "Isolated headache with fatigue or nausea, without respiratory symptoms or fever, frequently reflects tension headache or migraine.",
        nextStep:
            "Rest in a quiet dark room, hydrate, avoid screen strain, and track triggers.",
        explanation: {
            whatIsIt: "Primary headache disorders caused by muscle tension, nerve sensitivity, or blood-vessel signaling changes in the head.",
            whyItHappens: "Triggered by dehydration, lack of sleep, stress, skipped meals, or bright screens.",
            commonCauses: "Stress, eye strain, hormonal shifts, dehydration.",
            howItAffectsBody: "Creates dull pressure around the forehead/temples (tension) or throbbing one-sided pain with light sensitivity/nausea (migraine).",
            commonSymptoms: ["Headache", "Fatigue", "Sensitivity to light or sound", "Mild nausea (migraine)"],
            additionalSymptomsToWatch: ["Visual aura/zigzags before headache"],
            isContagious: "No.",
            typicalDuration: "A few hours to 48 hours.",
            possibleComplications: "Chronic frequent headaches or medication-overuse headaches if painkillers are taken too often.",
            whenToVisitDoctor: "Headaches occurring frequently, worsening over weeks, or new onset after age 50.",
            whenEmergencyCare: "Sudden 'thunderclap' worst headache, fever + stiff neck, weakness/numbness, or slurred speech."
        }
    },
    {
        id: "allergic_rhinitis",
        name: "Allergic Rhinitis (Environmental / Seasonal Allergy)",
        category: "Allergy / Respiratory",
        coreSymptoms: ["sneezing", "runny_nose"],
        supportingSymptoms: ["sore_throat", "cough", "headache"],
        inconsistentIfPresent: ["fever", "body_pain", "chills"],
        generalSeverity: "Mild.",
        matchRationale:
            "Repeated sneezing and clear runny nose without fever or body aches commonly point to allergies rather than infection.",
        nextStep:
            "Reduce dust/pollen exposure, use saline nasal rinses, and check antihistamine safety before taking medication.",
        explanation: {
            whatIsIt: "An allergic reaction in the nose triggered by dust mites, pollen, pet dander, or air pollution.",
            whyItHappens: "The immune system releases histamine when exposed to harmless airborne particles.",
            commonCauses: "Dust, pollen, mold, pet dander, smoke/AQI spikes.",
            howItAffectsBody: "Causes nasal itching, clear watery discharge, sneezing, and watery eyes.",
            commonSymptoms: ["Frequent sneezing", "Clear runny or itchy nose", "Post-nasal drip cough"],
            additionalSymptomsToWatch: ["Itchy or watery eyes", "Mild sinus pressure"],
            isContagious: "No.",
            typicalDuration: "Persists as long as allergen exposure continues.",
            possibleComplications: "Worsening asthma symptoms or sinus congestion.",
            whenToVisitDoctor: "If allergies disturb sleep, cause wheezing, or don't improve with basic avoidance.",
            whenEmergencyCare: "Throat swelling, hives with breathing difficulty, or severe wheezing."
        }
    },
    {
        id: "urinary_tract_infection",
        name: "Possible Urinary Tract Infection (UTI)",
        category: "Urinary",
        coreSymptoms: ["burning_urination"],
        supportingSymptoms: ["fever", "abdominal_pain", "chills"],
        inconsistentIfPresent: ["runny_nose", "sneezing"],
        generalSeverity: "Moderate — requires clinician evaluation and urine testing.",
        matchRationale:
            "Burning or frequent urination, especially with lower abdominal discomfort or fever, suggests urinary tract irritation or infection.",
        nextStep:
            "Drink plenty of water and visit a healthcare provider for a urine test (urinalysis/culture). Do not self-start leftover antibiotics.",
        explanation: {
            whatIsIt: "An infection of the bladder or urinary tract, usually caused by bacteria.",
            whyItHappens: "Bacteria enter the urinary tract and cause inflammation of the bladder lining.",
            commonCauses: "Most commonly E. coli bacteria.",
            howItAffectsBody: "Causes stinging during urination, frequent urge to urinate, and sometimes fever if kidneys are involved.",
            commonSymptoms: ["Burning sensation while urinating", "Frequent urge to urinate", "Lower belly pressure"],
            additionalSymptomsToWatch: ["Cloudy/strong-smelling urine", "Back/flank pain or fever (requires prompt care)"],
            isContagious: "No.",
            typicalDuration: "Requires clinician evaluation; symptoms improve quickly once appropriately treated.",
            possibleComplications: "Kidney infection (pyelonephritis) if untreated, especially if fever or back pain appears.",
            whenToVisitDoctor: "Promptly within 24–48 hours for urine testing, especially in pregnancy, diabetes, or men.",
            whenEmergencyCare: "High fever with chills, severe lower back/flank pain, persistent vomiting, or inability to pass urine."
        }
    }
];

module.exports = {
    SYMPTOM_SYNONYMS,
    CONDITIONS_KB,
    extractSymptomsFromText,
    parseTemperature,
    parseDurationDays
};
