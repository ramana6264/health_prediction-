import React, { useState } from "react";
import {
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  History,
  PhoneCall,
  Pill,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  ShoppingBag,
  Stethoscope
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";
import { UrgencyBadge } from "../components/UrgencyBadge";
import { VoiceInputButton } from "../components/VoiceInputButton";

const QUICK_SYMPTOMS = [
  { key: "fever", label: "Fever" },
  { key: "headache", label: "Headache" },
  { key: "body_pain", label: "Body Pain" },
  { key: "fatigue", label: "Fatigue / Tiredness" },
  { key: "cough", label: "Cough" },
  { key: "sore_throat", label: "Sore Throat" },
  { key: "runny_nose", label: "Runny Nose" },
  { key: "sneezing", label: "Sneezing" },
  { key: "chills", label: "Chills" },
  { key: "vomiting", label: "Nausea / Vomiting" },
  { key: "diarrhea", label: "Diarrhea" },
  { key: "abdominal_pain", label: "Stomach Pain" },
  { key: "skin_rash", label: "Skin Rash" },
  { key: "burning_urination", label: "Burning Urination" }
];

function DiseaseResultCard({ cond, addedMedIds, addingMedId, onAddNeedToBuy }) {
  const [showHowItHappens, setShowHowItHappens] = useState(false);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
      {/* Visible Core Summary ONLY: Disease Name, Related Symptoms, Medicine */}
      <div className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h4 className="text-lg font-bold text-slate-900">{cond.name}</h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Possible condition (not a confirmed diagnosis) · {cond.category}
            </p>
          </div>
        </div>

        {/* Related Symptoms */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
            Related Symptoms
          </p>
          <div className="flex flex-wrap gap-1.5">
            {cond.supportingSymptoms?.length ? (
              cond.supportingSymptoms.map((sym, i) => (
                <span
                  key={i}
                  className="rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-medium text-teal-900"
                >
                  {sym}
                </span>
              ))
            ) : (
              <span className="text-xs text-slate-500">General symptom overlap</span>
            )}
          </div>
        </div>

        {/* Related Medicine Info */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5 flex items-center gap-1">
            <Pill className="h-3.5 w-3.5 text-teal-600" />
            Medicine Options (OTC Reference Only)
          </p>
          {cond.relatedMedicines?.length ? (
            <div className="space-y-2">
              {cond.relatedMedicines.map((med) => {
                const isAdded = addedMedIds.has(med.id);
                const isAdding = addingMedId === med.id;
                return (
                  <div
                    key={med.id}
                    className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                      med.safetyStatus === "caution"
                        ? "bg-amber-50/70 border-amber-200"
                        : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">
                        {med.genericName}
                        {med.safetyStatus === "caution" ? " (Ask Doctor/Pharmacist)" : ""}
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        <strong>Used for:</strong> {med.commonlyUsedFor}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isAdded || isAdding}
                      onClick={() => onAddNeedToBuy(med)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shrink-0 transition ${
                        isAdded
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                          : "bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Added to Need to Buy
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          {isAdding ? "Adding..." : "Add to Need to Buy"}
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-600">
              Consult a doctor or pharmacist before taking any medicine for this condition.
            </p>
          )}
        </div>
      </div>

      {/* Hidden Details Behind Down Arrow Toggle */}
      <button
        type="button"
        onClick={() => setShowHowItHappens(!showHowItHappens)}
        className="w-full border-t border-slate-200 bg-slate-50 hover:bg-slate-100 px-5 py-3 flex items-center justify-between text-xs font-semibold text-teal-800 transition"
      >
        <span>Know how it happens</span>
        {showHowItHappens ? (
          <ChevronUp className="h-4 w-4 text-teal-700" />
        ) : (
          <ChevronDown className="h-4 w-4 text-teal-700" />
        )}
      </button>

      {showHowItHappens && (
        <div className="border-t border-slate-200 bg-slate-50/60 p-5 text-xs text-slate-700 space-y-2.5">
          <p>
            <strong className="text-slate-900">Why it may match:</strong> {cond.whyItMayMatch}
          </p>
          {cond.explanation && (
            <>
              <p>
                <strong className="text-slate-900">What is it?</strong> {cond.explanation.whatIsIt}
              </p>
              <p>
                <strong className="text-slate-900">How &amp; why it happens:</strong>{" "}
                {cond.explanation.whyItHappens} {cond.explanation.howItAffectsBody}
              </p>
              <p>
                <strong className="text-slate-900">Common causes:</strong>{" "}
                {cond.explanation.commonCauses}
              </p>
              <p>
                <strong className="text-slate-900">Contagious?</strong>{" "}
                {cond.explanation.isContagious}
              </p>
              <p>
                <strong className="text-slate-900">Usual duration:</strong>{" "}
                {cond.explanation.typicalDuration}
              </p>
              <p>
                <strong className="text-slate-900">Possible complications:</strong>{" "}
                {cond.explanation.possibleComplications}
              </p>
              <p>
                <strong className="text-slate-900">Other symptoms to watch:</strong>{" "}
                {cond.otherPossibleSymptoms?.join(", ")}
              </p>
              {cond.missingOrInconsistent?.length > 0 && (
                <p>
                  <strong className="text-slate-900">Missing or less typical:</strong>{" "}
                  {cond.missingOrInconsistent.join(" · ")}
                </p>
              )}
              <p className="text-teal-900 bg-teal-50 border border-teal-200 rounded-lg p-2.5">
                <strong>Recommended next step:</strong> {cond.recommendedNextSteps}
              </p>
              <p className="text-rose-800 font-medium">
                <strong>When emergency care is needed:</strong>{" "}
                {cond.explanation.whenEmergencyCare}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function CollapsibleSection({ title, children }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full px-5 py-4 flex items-center justify-between text-sm font-bold text-slate-900 hover:bg-slate-50 transition"
      >
        <span>{title}</span>
        {open ? (
          <ChevronUp className="h-4 w-4 text-slate-600" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-600" />
        )}
      </button>
      {open && <div className="border-t border-slate-200 p-5">{children}</div>}
    </div>
  );
}

export function SymptomAssessmentPage() {
  const { activeProfile, language, navigate } = useApp();

  const [initialInput, setInitialInput] = useState("");
  const [selectedSymptoms, setSelectedSymptoms] = useState([]);
  const [durationText, setDurationText] = useState("");
  const [temperatureInput, setTemperatureInput] = useState("");
  const [severityScore, setSeverityScore] = useState("");
  const [bodyLocation, setBodyLocation] = useState("");
  const [additionalNotes, setAdditionalNotes] = useState("");
  const [showMoreInputs, setShowMoreInputs] = useState(false);

  const [assessment, setAssessment] = useState(null);
  const [answerText, setAnswerText] = useState("");
  const [multiSelectAnswers, setMultiSelectAnswers] = useState([]);
  const [showHistoryMatchDetail, setShowHistoryMatchDetail] = useState(false);
  const [addedMedIds, setAddedMedIds] = useState(() => new Set());
  const [addingMedId, setAddingMedId] = useState(null);
  const [medActionMsg, setMedActionMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const toggleSymptom = (key) => {
    setSelectedSymptoms((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const resetAll = () => {
    setAssessment(null);
    setInitialInput("");
    setSelectedSymptoms([]);
    setDurationText("");
    setTemperatureInput("");
    setSeverityScore("");
    setBodyLocation("");
    setAdditionalNotes("");
    setAnswerText("");
    setMultiSelectAnswers([]);
    setShowHistoryMatchDetail(false);
    setAddedMedIds(new Set());
    setAddingMedId(null);
    setMedActionMsg("");
    setError("");
  };

  const handleAddNeedToBuy = async (med) => {
    if (!med) return;
    setAddingMedId(med.id);
    setMedActionMsg("");
    try {
      await apiRequest("/api/medications", {
        method: "POST",
        body: JSON.stringify({
          name: med.genericName,
          status: "need_to_buy",
          usedFor: med.commonlyUsedFor || "",
          symptoms: med.relievesSymptoms || assessment?.finalReport?.reportedSymptoms || [],
          source: "symptom_check",
          assessmentId: assessment?.id || null,
          catalogId: med.id || ""
        })
      });
      setAddedMedIds((prev) => new Set([...prev, med.id]));
      setMedActionMsg(`"${med.genericName}" added to Need to Buy Medicine.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add medicine to Need to Buy.");
    } finally {
      setAddingMedId(null);
    }
  };

  const startAssessment = async () => {
    setError("");
    setBusy(true);
    try {
      const res = await apiRequest("/api/assessments/start", {
        method: "POST",
        body: JSON.stringify({
          initialInput,
          selectedSymptoms,
          durationText,
          temperatureInput,
          severityScore: severityScore ? Number(severityScore) : null,
          bodyLocation,
          additionalNotes,
          language
        })
      });
      setAssessment(res.assessment);
      setAnswerText("");
      setMultiSelectAnswers([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start assessment.");
    } finally {
      setBusy(false);
    }
  };

  const submitAnswer = async (payload) => {
    if (!assessment) return;
    setError("");
    setBusy(true);
    try {
      const res = await apiRequest(`/api/assessments/${assessment.id}/answer`, {
        method: "POST",
        body: JSON.stringify(payload)
      });
      setAssessment(res.assessment);
      setAnswerText("");
      setMultiSelectAnswers([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit answer.");
    } finally {
      setBusy(false);
    }
  };

  const toggleMultiAnswer = (val) => {
    if (val === "none") {
      setMultiSelectAnswers(["none"]);
      return;
    }
    setMultiSelectAnswers((prev) => {
      const filtered = prev.filter((p) => p !== "none");
      return filtered.includes(val)
        ? filtered.filter((p) => p !== val)
        : [...filtered, val];
    });
  };

  // 1. SYMPTOM INPUT SCREEN (No Example Scenario Buttons)
  if (!assessment) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <Stethoscope className="h-5 w-5 text-teal-600" />
                Symptom Check
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Tell me what you feel by typing, speaking, or tapping symptoms below. I will ask
                follow-up questions one at a time before sharing results.
              </p>
            </div>
            <VoiceInputButton
              language={language}
              onTranscript={(spoken) =>
                setInitialInput((prev) => (prev ? `${prev} ${spoken}` : spoken))
              }
            />
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Describe your symptoms
              </label>
              <textarea
                rows={3}
                value={initialInput}
                onChange={(e) => setInitialInput(e.target.value)}
                placeholder="Type your symptoms here (typos like 'fevar' are automatically understood)..."
                className="w-full rounded-xl border border-slate-200 p-3.5 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Quick Symptom Selection
              </label>
              <div className="flex flex-wrap gap-2">
                {QUICK_SYMPTOMS.map((sym) => {
                  const active = selectedSymptoms.includes(sym.key);
                  return (
                    <button
                      key={sym.key}
                      type="button"
                      onClick={() => toggleSymptom(sym.key)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                        active
                          ? "bg-teal-600 border-teal-600 text-white"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {sym.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowMoreInputs(!showMoreInputs)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-900"
              >
                {showMoreInputs ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
                Add duration, temperature (°C / °F), severity, or location (optional)
              </button>

              {showMoreInputs && (
                <div className="mt-3 space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Duration
                      </label>
                      <input
                        type="text"
                        value={durationText}
                        onChange={(e) => setDurationText(e.target.value)}
                        placeholder="e.g., Since yesterday"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Temperature (°C or °F)
                      </label>
                      <input
                        type="text"
                        value={temperatureInput}
                        onChange={(e) => setTemperatureInput(e.target.value)}
                        placeholder="e.g., 101°F or 38.3°C"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Severity (1-10)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={severityScore}
                        onChange={(e) => setSeverityScore(e.target.value)}
                        placeholder="1 to 10"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Body Location
                      </label>
                      <input
                        type="text"
                        value={bodyLocation}
                        onChange={(e) => setBodyLocation(e.target.value)}
                        placeholder="e.g., Forehead, throat"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={additionalNotes}
                    onChange={(e) => setAdditionalNotes(e.target.value)}
                    placeholder="Additional observations (optional)"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-slate-500">
                Patient: <strong>{activeProfile?.profileName}</strong>
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={startAssessment}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-6 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60 shadow-sm"
              >
                {busy ? "Starting..." : "Start Check"}
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. EMERGENCY STOPPED SCREEN
  if (assessment.status === "emergency_stopped" && assessment.emergencyAlert?.instructions) {
    const instr = assessment.emergencyAlert.instructions;
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="rounded-2xl border-2 border-rose-500 bg-rose-50 p-6 shadow-md">
          <div className="flex items-start gap-3">
            <div className="h-12 w-12 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <div className="flex-1">
              <UrgencyBadge level={4} label="Level 4: Medical Emergency" />
              <h2 className="mt-2 text-2xl font-bold text-rose-950">{instr.headline}</h2>
              <p className="mt-2 text-sm text-rose-900">{instr.summary}</p>
              <ul className="mt-4 list-disc pl-5 space-y-1 text-sm text-rose-950 font-medium">
                {instr.actions.map((act, idx) => (
                  <li key={idx}>{act}</li>
                ))}
              </ul>
              <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-rose-900 text-white px-4 py-2 text-xs font-semibold">
                <PhoneCall className="h-4 w-4" />
                India: 112 / 108 · US: 911 · UK: 999
              </div>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={resetAll}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="h-4 w-4" />
          Start New Check
        </button>
      </div>
    );
  }

  // 3. FOLLOW-UP QUESTIONING SCREEN (INCLUDING SPELLING CLARIFICATION)
  if (assessment.status === "in_progress" && assessment.currentQuestion) {
    const q = assessment.currentQuestion;
    const corrections = assessment.structuredState?.autoCorrections || [];

    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Guided Health Questions</h2>
            <p className="text-xs text-slate-500">
              Answering step by step so results are tailored to you
            </p>
          </div>
          <button
            type="button"
            onClick={resetAll}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            Start Over
          </button>
        </div>

        {corrections.length > 0 && (
          <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-2.5 text-xs text-sky-900">
            Auto-corrected spelling:{" "}
            {corrections.map((c, i) => (
              <span key={i} className="font-semibold mr-2">
                &ldquo;{c.from}&rdquo; → &ldquo;{c.to}&rdquo;
              </span>
            ))}
          </div>
        )}

        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="flex justify-end">
            <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-teal-600 text-white px-4 py-3 text-sm">
              {assessment.initialInput}
            </div>
          </div>

          {assessment.qaHistory.map((item, idx) => (
            <React.Fragment key={idx}>
              <div className="flex justify-start">
                <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-slate-100 text-slate-900 px-4 py-3 text-sm">
                  {item.question}
                </div>
              </div>
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-teal-600 text-white px-4 py-2.5 text-sm">
                  {item.answer}
                </div>
              </div>
            </React.Fragment>
          ))}

          <div className="rounded-2xl border-2 border-teal-200 bg-teal-50/60 p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-teal-800 mb-1">
              Question {assessment.qaHistory.length + 1}
            </p>
            <p className="text-base font-semibold text-slate-900">{q.question}</p>
            {q.hint && <p className="mt-1 text-xs text-slate-600">{q.hint}</p>}

            {error && (
              <div className="mt-3 rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800">
                {error}
              </div>
            )}

            {q.inputType === "multi_select" && q.options ? (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap gap-2">
                  {q.options.map((opt) => {
                    const active = multiSelectAnswers.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => toggleMultiAnswer(opt.value)}
                        className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                          active
                            ? "bg-teal-600 border-teal-600 text-white"
                            : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={busy || multiSelectAnswers.length === 0}
                  onClick={() => submitAnswer({ selectedOptions: multiSelectAnswers })}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {busy ? "Checking..." : "Continue"}
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {q.quickReplies?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {q.quickReplies.map((qr) => (
                      <button
                        key={qr.value}
                        type="button"
                        disabled={busy}
                        onClick={() => submitAnswer({ text: qr.value })}
                        className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:border-teal-500 hover:bg-teal-50 transition"
                      >
                        {qr.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex gap-2 items-center pt-1">
                  <input
                    type="text"
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && answerText.trim()) {
                        submitAnswer({ text: answerText });
                      }
                    }}
                    placeholder="Type or speak your answer..."
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
                  />
                  <VoiceInputButton language={language} onTranscript={(t) => setAnswerText(t)} />
                  <button
                    type="button"
                    disabled={busy || !answerText.trim()}
                    onClick={() => submitAnswer({ text: answerText })}
                    className="rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    Send
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4. CONCISE RESULTS VIEW (Disease Name + Related Symptoms + Medicine, Hidden Details via Down Arrow, History Match at End)
  const report = assessment.finalReport;
  if (!report) return null;

  const openMatchInAiAgent = () => {
    const topMatch = report.historyComparison?.matches?.[0];
    const promptQuestion = topMatch
      ? `My current symptoms (${report.reportedSymptoms.join(", ")}) matched my previous medical record "${topMatch.title}" from ${topMatch.episodeDate} (${topMatch.confirmedDiagnosis}). Please explain in detail how they match, what is different today, and whether I should avoid reusing the previous medicines (${topMatch.previousMedications.join(", ") || "none"}).`
      : `Please explain my latest assessment for symptoms: ${report.reportedSymptoms.join(", ")}.`;

    navigate("/assistant", {
      agentMatchContext: {
        question: promptQuestion,
        comparison: report.historyComparison
      }
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Minimal Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Assessment Results</h2>
          <p className="text-xs text-slate-500">
            Symptoms: {report.reportedSymptoms.join(", ")} · Temp: {report.temperature}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <UrgencyBadge level={report.urgency.level} label={report.urgency.label} />
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New Check
          </button>
        </div>
      </div>

      {report.spellingCorrections?.length > 0 && (
        <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-2 text-xs text-sky-900">
          Spelling understood as:{" "}
          {report.spellingCorrections.map((c, i) => (
            <span key={i} className="font-semibold mr-2">
              &ldquo;{c.from}&rdquo; → &ldquo;{c.to}&rdquo;
            </span>
          ))}
        </div>
      )}

      {medActionMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium">{medActionMsg}</span>
          <button
            type="button"
            onClick={() => navigate("/medications")}
            className="inline-flex items-center gap-1 font-bold text-teal-800 hover:underline"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Open Medications List
          </button>
        </div>
      )}

      {/* Possible Conditions: ONLY Name, Related Symptoms, Medicine + "Know how it happens ▼" */}
      <div className="space-y-4">
        {report.possibleConditions.map((cond) => (
          <DiseaseResultCard
            key={cond.id}
            cond={cond}
            addedMedIds={addedMedIds}
            addingMedId={addingMedId}
            onAddNeedToBuy={handleAddNeedToBuy}
          />
        ))}
      </div>

      {/* Extra Details Hidden Behind Clickable Down Arrows */}
      <CollapsibleSection title="View full medication safety precautions & warnings">
        <p className="text-xs text-slate-600 mb-3">{report.medicationGuidance.safetyBanner}</p>
        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          {report.medicationGuidance.items.map((med) => {
            const isAdded = addedMedIds.has(med.id);
            const isAdding = addingMedId === med.id;
            const isAvoid = med.safetyStatus === "avoid";
            return (
              <div key={med.id} className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-slate-900">{med.genericName}</p>
                  {!isAvoid && (
                    <button
                      type="button"
                      disabled={isAdded || isAdding}
                      onClick={() => handleAddNeedToBuy(med)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold shrink-0 ${
                        isAdded
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
                      }`}
                    >
                      {isAdded ? "✓ Added" : isAdding ? "Adding..." : "+ Need to Buy"}
                    </button>
                  )}
                </div>
                <p className="text-slate-700">
                  <strong>Used for:</strong> {med.commonlyUsedFor}
                </p>
                {med.personalizedWarnings.length > 0 && (
                  <p className="text-rose-700 font-semibold">{med.personalizedWarnings.join(" ")}</p>
                )}
                <p className="text-slate-600">
                  <strong>Precautions:</strong> {med.precautions}
                </p>
                <p className="text-slate-600">
                  <strong>Age / Pregnancy:</strong> {med.ageRestrictions}
                </p>
              </div>
            );
          })}
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="View self-care & individualized follow-up plan">
        <div className="space-y-3 text-xs text-slate-700">
          <p className="font-semibold text-teal-800">
            Observation Window: {report.followUpPlan.individualizedObservationHours} hours —{" "}
            {report.followUpPlan.windowRationale}
          </p>
          <ul className="list-disc pl-5 space-y-1">
            {report.selfCareGuidance.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
          <p>{report.followUpPlan.instructions}</p>
        </div>
      </CollapsibleSection>

      {/* LAST SECTION AFTER ALL POSSIBLE DISEASES: Previous Medical History Match Check */}
      <div className="rounded-2xl border-2 border-teal-200 bg-white overflow-hidden">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <History className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Previous Disease History Check:{" "}
                {report.historyComparison.hasMatches ? (
                  <span className="text-teal-700">Match Found</span>
                ) : (
                  <span className="text-slate-600">No Previous Match</span>
                )}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {report.historyComparison.hasMatches
                  ? `Matched with: ${report.historyComparison.matches[0].title} (${report.historyComparison.matches[0].episodeDate})`
                  : report.historyComparison.summaryMessage}
              </p>
            </div>
          </div>

          {report.historyComparison.hasMatches && (
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowHistoryMatchDetail(!showHistoryMatchDetail)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-900 hover:bg-teal-100"
              >
                <span>{showHistoryMatchDetail ? "Hide Match Details" : "See Match Details"}</span>
                {showHistoryMatchDetail ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={openMatchInAiAgent}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                <Bot className="h-4 w-4" />
                View How It Matched in AI Agent
              </button>
            </div>
          )}
        </div>

        {showHistoryMatchDetail && report.historyComparison.hasMatches && (
          <div className="border-t border-teal-100 bg-teal-50/40 p-5 text-xs text-slate-700 space-y-2.5">
            <p>{report.historyComparison.summaryMessage}</p>
            {report.historyComparison.prescriptionWarning && (
              <p className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-amber-900 font-medium">
                {report.historyComparison.prescriptionWarning}
              </p>
            )}
            {report.historyComparison.matches.map((m) => (
              <div key={m.recordId} className="rounded-xl bg-white border border-slate-200 p-3 space-y-1">
                <p className="font-bold text-slate-900">
                  {m.title} ({m.episodeDate}) — Diagnosis: {m.confirmedDiagnosis}
                </p>
                <p>
                  <strong>Similar symptoms:</strong> {m.sharedSymptoms.join(", ")}
                </p>
                {m.newCurrentSymptoms.length > 0 && (
                  <p className="text-amber-800">
                    <strong>New symptoms today:</strong> {m.newCurrentSymptoms.join(", ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
