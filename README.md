# ArogyaSense AI — Intelligent Healthcare Assistant

A full-stack preliminary medical assessment, clinical safety, personal medical record, lab report analysis, and recovery monitoring platform built with React, TypeScript, Tailwind CSS, Node.js/Express, and SQLite (`node:sqlite`).

## Key Features Implemented

1. **Intelligent Symptom Input**: Free-text, Web Speech API voice input, multi-select symptom chips, body location, duration, severity (1–10), and temperature (°C / °F).
2. **Adaptive Follow-Up Questioning Engine**: Asks one targeted question at a time based on initial symptoms, prior answers, age, sex/pregnancy relevance, allergies, and chronic conditions without repeating questions.
3. **Dedicated Emergency Detection Layer (Level 4)**: Scans every input, follow-up response, recovery log, and chatbot message for red flags (breathing distress, chest pain, stroke signs, seizures, anaphylaxis, severe bleeding, meningitis signs, extreme fever) and immediately halts routine questioning with India (`112 / 108`) and international (`911 / 999`) emergency guidance.
4. **Possible Condition Identification & Plain-Language Explanations**: Presents symptom-pattern possibilities (never confirmed diagnoses or unvalidated percentage scores) with supporting vs. missing/inconsistent symptoms, causes, contagiousness, duration, complications, and doctor/ER thresholds.
5. **4-Level Medical Urgency Classification**: Factors age, pregnancy, chronic conditions, temperature, duration, and red flags into Levels 1–4.
6. **Medication Safety Module**: Evaluates OTC options against allergies, existing conditions, current medications, age, and pregnancy. Never prescribes antibiotics or prescription medicines and warns against reusing old prescriptions.
7. **Individualized Recovery Monitoring**: Logs °C/°F temperatures, severity, and new symptoms; escalates automatically on worsening trends; manages individualized follow-up reminders.
8. **Personal Medical Records & Previous History Matching**: Chronological timeline with AES-256-GCM encrypted notes, authorized family profiles, data export, and account deletion. Compares new episodes against past records while warning that similar symptoms do not confirm the same illness.
9. **Medical Report Analyzer (PDF, JPG, PNG, Text)**: Extracts biomarkers, flags values outside reference ranges, compares longitudinally with prior reports, and notes when clinician review is required.
10. **Grounded AI Healthcare Chatbot**: Answers questions using authorized patient history and separates **Medical Facts**, **Possible Explanations**, and **Uncertainties & Next Steps**.

## Running Locally

```bash
npm install
npm run build
npm start
```

Open `http://localhost:9110` (or use `npm run dev` + `npm run dev:server` in development).

## Verification Commands

```bash
npm run typecheck
npm run build
npm test
```
