/**
 * Medical Report & Lab Document Analyzer (Feature 10)
 * - Extracts text from uploaded text/PDF buffers (with zlib FlateDecode support in pure Node)
 *   and passes images/PDFs through Hybrid AI Vision when configured.
 * - Parses common Blood CBC, Metabolic, Liver, Kidney, Thyroid, Urine biomarkers.
 * - Flags values outside reference ranges and compares with prior reports over time.
 * - Never claims an uploaded report alone confirms a disease.
 */

const zlib = require("zlib");

const BIOMARKER_SPECS = [
    {
        key: "hemoglobin",
        name: "Hemoglobin",
        patterns: [/\b(?:hemoglobin|haemoglobin|hb)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)/i],
        unit: "g/dL",
        min: 12.0,
        max: 17.5,
        refRange: "12.0 - 17.5 g/dL (adult general)",
        lowMeaning: "Low hemoglobin (anemia) can be linked to iron/vitamin deficiency, recent illness, or blood loss.",
        highMeaning: "Elevated hemoglobin can happen with dehydration, smoking, or high-altitude adaptation.",
        simpleTerm: "Oxygen-carrying protein inside red blood cells."
    },
    {
        key: "wbc",
        name: "WBC Count",
        patterns: [/\b(?:wbc(?:\s*count)?|total\s*leukocyte\s*count|tlc)\s*[:\-]?\s*([\d,]{3,7})/i],
        unit: "/uL",
        min: 4000,
        max: 11000,
        refRange: "4,000 - 11,000 /uL",
        lowMeaning: "Lower white blood cell count can occur during some viral infections (including dengue) or medication effects.",
        highMeaning: "Elevated white blood cell count often indicates the body is reacting to infection or inflammation.",
        simpleTerm: "White blood cells that help defend the body against infections."
    },
    {
        key: "platelets",
        name: "Platelet Count",
        patterns: [/\b(?:platelet(?:\s*count)?|plt)\s*[:\-]?\s*([\d,]{4,8})/i],
        unit: "/uL",
        min: 150000,
        max: 450000,
        refRange: "150,000 - 450,000 /uL",
        lowMeaning: "Low platelets (thrombocytopenia) can occur in viral fevers like dengue and require close medical monitoring.",
        highMeaning: "Mildly high platelets can occur as a reactive response to inflammation or iron deficiency.",
        simpleTerm: "Tiny blood cells that help blood clot properly."
    },
    {
        key: "fasting_glucose",
        name: "Fasting Blood Glucose",
        patterns: [/\b(?:fasting\s*(?:blood\s*)?glucose|fbs|fasting\s*sugar)\s*[:\-]?\s*(\d{2,3}(?:\.\d{1,2})?)/i],
        unit: "mg/dL",
        min: 70,
        max: 99,
        refRange: "70 - 99 mg/dL",
        lowMeaning: "Low blood sugar (hypoglycemia) can cause shakiness, sweating, or dizziness.",
        highMeaning: "Elevated fasting glucose (100–125 impaired, ≥126 diabetic range) requires clinician confirmation.",
        simpleTerm: "Blood sugar level measured after at least 8 hours without food."
    },
    {
        key: "hba1c",
        name: "HbA1c",
        patterns: [/\bhba1c\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)/i],
        unit: "%",
        min: 4.0,
        max: 5.6,
        refRange: "< 5.7 %",
        lowMeaning: "Below normal range is uncommon unless rapid red cell turnover exists.",
        highMeaning: "Higher HbA1c reflects higher average blood sugar over the past 2–3 months (5.7–6.4% prediabetes range, ≥6.5% diabetes range).",
        simpleTerm: "3-month average blood sugar indicator."
    },
    {
        key: "creatinine",
        name: "Serum Creatinine",
        patterns: [/\b(?:serum\s*)?creatinine\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)/i],
        unit: "mg/dL",
        min: 0.6,
        max: 1.3,
        refRange: "0.6 - 1.3 mg/dL",
        lowMeaning: "Slightly low creatinine is rarely concerning and can reflect lower muscle mass.",
        highMeaning: "Elevated creatinine can reflect dehydration or reduced kidney filtration — review with a physician.",
        simpleTerm: "Waste marker used to check kidney filtering function."
    },
    {
        key: "alt",
        name: "ALT (SGPT)",
        patterns: [/\b(?:alt|sgpt)(?:\s*\(sgpt\))?\s*[:\-]?\s*(\d{1,4}(?:\.\d{1,2})?)/i],
        unit: "U/L",
        min: 7,
        max: 56,
        refRange: "7 - 56 U/L",
        lowMeaning: "Low ALT is generally not clinically concerning.",
        highMeaning: "Elevated ALT/SGPT indicates liver cell irritation from fatty liver, viral infection, alcohol, or certain medications.",
        simpleTerm: "A liver enzyme released when liver cells are irritated."
    },
    {
        key: "tsh",
        name: "TSH",
        patterns: [/\btsh\s*[:\-]?\s*(\d{1,3}(?:\.\d{1,2})?)/i],
        unit: "mIU/L",
        min: 0.4,
        max: 4.5,
        refRange: "0.4 - 4.5 mIU/L",
        lowMeaning: "Low TSH can indicate an overactive thyroid (hyperthyroidism).",
        highMeaning: "High TSH can indicate an underactive thyroid (hypothyroidism).",
        simpleTerm: "Thyroid-stimulating hormone that regulates metabolism."
    },
    {
        key: "crp",
        name: "CRP (C-Reactive Protein)",
        patterns: [/\b(?:crp|c[- ]reactive\s*protein)\s*[:\-]?\s*(\d{1,3}(?:\.\d{1,2})?)/i],
        unit: "mg/L",
        min: 0,
        max: 5.0,
        refRange: "< 5.0 mg/L",
        lowMeaning: "Normal low inflammation level.",
        highMeaning: "Elevated CRP indicates active inflammation or infection in the body, though it does not identify the exact cause on its own.",
        simpleTerm: "General marker of inflammation in the body."
    }
];

function extractReadableTextFromPdfBuffer(buffer) {
    if (!buffer || !Buffer.isBuffer(buffer)) return "";
    const latin = buffer.toString("latin1");
    const chunks = [];

    // 1. Decompress FlateDecode PDF streams where possible
    const streamRegex = /stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g;
    let match;
    while ((match = streamRegex.exec(latin)) !== null) {
        const rawStream = Buffer.from(match[1], "latin1");
        try {
            const inflated = zlib.inflateSync(rawStream).toString("utf8");
            const textMatches = inflated.match(/\(([^()\\]{2,200})\)/g);
            if (textMatches) {
                chunks.push(
                    textMatches.map((m) => m.slice(1, -1)).join(" ")
                );
            }
        } catch {
            // Try direct ASCII text inside uncompressed stream
            const plainMatches = match[1].match(/\(([^()\\]{2,200})\)/g);
            if (plainMatches) {
                chunks.push(plainMatches.map((m) => m.slice(1, -1)).join(" "));
            }
        }
    }

    // 2. Fallback: extract printable ASCII lines if PDF was plain-text wrapped
    if (chunks.join(" ").trim().length < 20) {
        const printable = latin
            .replace(/[^\x20-\x7E\r\n]/g, " ")
            .replace(/\s{2,}/g, " ")
            .trim();
        if (printable.length > 20) {
            chunks.push(printable.slice(0, 8000));
        }
    }

    return chunks.join("\n").trim();
}

function parseBiomarkersFromText(text = "") {
    const cleanText = String(text || "");
    const parsed = [];
    const abnormalFlags = [];

    for (const spec of BIOMARKER_SPECS) {
        for (const rx of spec.patterns) {
            const match = rx.exec(cleanText);
            if (match && match[1]) {
                const numeric = parseFloat(String(match[1]).replace(/,/g, ""));
                if (Number.isNaN(numeric)) continue;

                let status = "normal";
                let plainExplanation = `${spec.name} (${numeric} ${spec.unit}) is within the general reference range (${spec.refRange}). ${spec.simpleTerm}`;

                if (numeric < spec.min) {
                    status = "low";
                    plainExplanation = `${spec.name} is BELOW the reference range (${spec.refRange}). ${spec.simpleTerm} ${spec.lowMeaning}`;
                } else if (numeric > spec.max) {
                    status = "high";
                    plainExplanation = `${spec.name} is ABOVE the reference range (${spec.refRange}). ${spec.simpleTerm} ${spec.highMeaning}`;
                }

                const entry = {
                    key: spec.key,
                    name: spec.name,
                    value: numeric,
                    unit: spec.unit,
                    refRange: spec.refRange,
                    status,
                    simpleTerm: spec.simpleTerm,
                    plainExplanation
                };
                parsed.push(entry);

                if (status !== "normal") {
                    abnormalFlags.push({
                        marker: spec.name,
                        value: `${numeric} ${spec.unit}`,
                        refRange: spec.refRange,
                        status,
                        meaning: status === "low" ? spec.lowMeaning : spec.highMeaning
                    });
                }
                break;
            }
        }
    }

    return { parsed, abnormalFlags };
}

function compareWithPreviousReport(currentBiomarkers = [], previousReports = []) {
    if (!previousReports || previousReports.length === 0 || currentBiomarkers.length === 0) {
        return {
            hasPreviousReport: false,
            previousReportDate: null,
            changes: [],
            summary: "No prior comparable report found in this profile for longitudinal trend comparison."
        };
    }

    const prev = previousReports[0];
    const prevMarkers = Array.isArray(prev.biomarkers) ? prev.biomarkers : [];
    const changes = [];

    for (const curr of currentBiomarkers) {
        const match = prevMarkers.find(
            (p) =>
                (p.key && curr.key && p.key === curr.key) ||
                p.name.toLowerCase() === curr.name.toLowerCase()
        );
        if (!match) continue;

        const diff = Number((curr.value - match.value).toFixed(2));
        const pct = match.value !== 0 ? Number(((diff / match.value) * 100).toFixed(1)) : 0;
        let direction = "unchanged";
        if (Math.abs(pct) >= 3) {
            direction = diff > 0 ? "increased" : "decreased";
        }

        changes.push({
            marker: curr.name,
            previousValue: `${match.value} ${match.unit || curr.unit}`,
            currentValue: `${curr.value} ${curr.unit}`,
            direction,
            percentChange: pct,
            statusTransition: `${match.status} -> ${curr.status}`
        });
    }

    const significant = changes.filter((c) => c.direction !== "unchanged");
    const summary =
        significant.length > 0
            ? `Compared with your report from ${prev.reportDate}, ${significant.length} marker(s) changed noticeably (${significant
                  .map((s) => `${s.marker}: ${s.previousValue} → ${s.currentValue}`)
                  .join("; ")}).`
            : `Measured values are broadly stable compared with your report from ${prev.reportDate}.`;

    return {
        hasPreviousReport: true,
        previousReportId: prev.id,
        previousReportDate: prev.reportDate,
        changes,
        summary
    };
}

function analyzeReportDocument({
    extractedText = "",
    reportType = "blood_test",
    previousReports = []
}) {
    const { parsed, abnormalFlags } = parseBiomarkersFromText(extractedText);
    const comparison = compareWithPreviousReport(parsed, previousReports);

    const isImagingOrRx = ["xray", "scan", "prescription"].includes(reportType);
    const clinicianReviewRequired =
        abnormalFlags.length > 0 || parsed.length === 0 || isImagingOrRx;

    let plainLanguageSummary = "";
    if (parsed.length > 0 && abnormalFlags.length === 0) {
        plainLanguageSummary = `Extracted ${parsed.length} laboratory marker(s). All parsed values appear within standard general reference ranges. Always confirm ranges printed on your specific laboratory sheet with your doctor.`;
    } else if (parsed.length > 0 && abnormalFlags.length > 0) {
        plainLanguageSummary = `Extracted ${parsed.length} marker(s) and found ${abnormalFlags.length} value(s) outside typical reference ranges (${abnormalFlags
            .map((a) => `${a.marker}: ${a.value} [${a.status.toUpperCase()}]`)
            .join(", ")}). A lab value outside range does NOT confirm a diagnosis on its own — clinician interpretation alongside your symptoms is required.`;
    } else {
        plainLanguageSummary =
            "Document saved and text extracted. Automatic numeric lab parsing did not detect standard blood-panel numbers (common for imaging notes, prescriptions, or scanned images without embedded text). Please review with your clinician.";
    }

    return {
        biomarkers: parsed,
        abnormalFlags,
        comparisonSummary: comparison,
        plainLanguageSummary,
        clinicianReviewRequired,
        disclaimer:
            "Important: An uploaded laboratory or imaging report never confirms a disease by itself. Always review results with a qualified doctor who knows your full clinical picture."
    };
}

module.exports = {
    extractReadableTextFromPdfBuffer,
    parseBiomarkersFromText,
    compareWithPreviousReport,
    analyzeReportDocument
};
