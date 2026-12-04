import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Pill,
  Plus,
  ShieldAlert,
  ShoppingBag,
  Stethoscope,
  Trash2
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";

const QUICK_MED_SYMPTOMS = [
  "Fever",
  "Headache",
  "Body Pain",
  "Cough",
  "Sore Throat",
  "Runny Nose",
  "Sneezing",
  "Stomach Pain / Acidity",
  "Nausea / Vomiting",
  "Diarrhea",
  "Allergy / Skin Rash"
];

function SafetyPill({ med }) {
  if (med.safetyStatus === "avoid") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 text-[11px] font-semibold">
        <AlertTriangle className="h-3 w-3" />
        Avoid / Contraindicated
      </span>
    );
  }
  if (med.safetyStatus === "caution") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[11px] font-semibold">
        <AlertTriangle className="h-3 w-3" />
        Caution / Ask Doctor
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-semibold">
      <CheckCircle2 className="h-3 w-3" />
      Screened
    </span>
  );
}

function TrackedMedicationCard({ med, onMove, onDelete, busyId }) {
  const [open, setOpen] = useState(false);
  const isBusy = busyId === med.id;

  return (
    <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs">
      <div className="p-4 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h4 className="text-sm font-bold text-slate-900">{med.name}</h4>
              {med.source === "symptom_check" && (
                <span className="rounded-full bg-teal-50 border border-teal-200 px-2 py-0.5 text-[10px] font-semibold text-teal-800">
                  From Symptom Check
                </span>
              )}
            </div>
            {med.dosageNote && (
              <p className="text-[11px] text-slate-500 mt-0.5">Note: {med.dosageNote}</p>
            )}
          </div>
          <SafetyPill med={med} />
        </div>

        {/* What it is used for & which symptoms */}
        <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 space-y-1.5">
          <p className="text-xs text-slate-800">
            <strong className="text-slate-900">Used for:</strong> {med.usedFor}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-600">Symptoms:</span>
            {(med.symptoms?.length ? med.symptoms : ["General Use"]).map((sym, i) => (
              <span
                key={i}
                className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-medium text-teal-900"
              >
                {sym}
              </span>
            ))}
          </div>
        </div>

        {med.personalizedWarnings?.length > 0 && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-900 font-semibold">
            {med.personalizedWarnings.join(" ")}
          </div>
        )}

        {/* Action buttons per block */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-2">
            {med.status === "need_to_buy" && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onMove(med.id, "using")}
                className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Bought · Using Now
              </button>
            )}
            {med.status === "using" && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onMove(med.id, "previous")}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
              >
                <History className="h-3.5 w-3.5" />
                Finished · Move to Previous
              </button>
            )}
            {med.status === "previous" && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onMove(med.id, "need_to_buy")}
                  className="inline-flex items-center gap-1 rounded-xl border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100 disabled:opacity-50"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  Add to Need to Buy
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onMove(med.id, "using")}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Using Again
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onDelete(med.id)}
            className="inline-flex items-center gap-1 rounded-lg p-1.5 text-xs text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50"
            title="Remove medicine"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full border-t border-slate-100 bg-slate-50 hover:bg-slate-100 px-4 py-2 flex items-center justify-between text-[11px] font-semibold text-teal-800"
      >
        <span>Safety precautions &amp; details</span>
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>

      {open && (
        <div className="border-t border-slate-100 p-4 text-xs text-slate-700 space-y-1.5 bg-slate-50/40">
          <p>
            <strong>Precautions:</strong> {med.precautions}
          </p>
          <p>
            <strong>Common side effects:</strong> {med.sideEffects}
          </p>
          {med.interactions?.length > 0 && (
            <p>
              <strong>Potential interactions:</strong> {med.interactions.join(", ")}
            </p>
          )}
          <p>
            <strong>Age guidance:</strong> {med.ageRestrictions}
          </p>
          <p>
            <strong>Pregnancy guidance:</strong> {med.pregnancyNote}
          </p>
          <p className="text-teal-800 font-medium pt-0.5">{med.professionalAdviceNote}</p>
        </div>
      )}
    </div>
  );
}

export function MedicationsPage() {
  const { activeProfile, navigate, refreshAuth } = useApp();
  const [data, setData] = useState(null);
  const [search, setSearch] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);

  // Add Medicine Form State
  const [medName, setMedName] = useState("");
  const [medStatus, setMedStatus] = useState("using");
  const [usedFor, setUsedFor] = useState("");
  const [usedForEdited, setUsedForEdited] = useState(false);
  const [symptomsInput, setSymptomsInput] = useState("");
  const [symptomsEdited, setSymptomsEdited] = useState(false);
  const [dosageNote, setDosageNote] = useState("");
  const [lookupPreview, setLookupPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const loadMedications = async () => {
    const res = await apiRequest("/api/medications");
    setData(res);
  };

  useEffect(() => {
    if (activeProfile) {
      loadMedications();
    }
  }, [activeProfile?.id]);

  // Auto-lookup purpose & symptoms as user types a medicine name
  useEffect(() => {
    const trimmed = medName.trim();
    if (!trimmed || trimmed.length < 3) {
      setLookupPreview(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest(`/api/medications/lookup?q=${encodeURIComponent(trimmed)}`);
        setLookupPreview(res);
        if (!usedForEdited && res.usedFor && !res.usedFor.startsWith("User-recorded")) {
          setUsedFor(res.usedFor);
        }
        if (
          !symptomsEdited &&
          res.symptoms?.length > 0 &&
          res.symptoms[0] !== "General / Personal Record"
        ) {
          setSymptomsInput(res.symptoms.join(", "));
        }
      } catch {
        // ignore lookup errors
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [medName]);

  const toggleQuickSymptom = (symLabel) => {
    setSymptomsEdited(true);
    const current = symptomsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = current.some((c) => c.toLowerCase() === symLabel.toLowerCase());
    const next = exists
      ? current.filter((c) => c.toLowerCase() !== symLabel.toLowerCase())
      : [...current, symLabel];
    setSymptomsInput(next.join(", "));
  };

  const handleAddMedicine = async (e) => {
    e.preventDefault();
    setError("");
    setFeedback("");
    setSubmitting(true);
    try {
      const res = await apiRequest("/api/medications", {
        method: "POST",
        body: JSON.stringify({
          name: medName,
          status: medStatus,
          usedFor,
          symptoms: symptomsInput
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          dosageNote,
          source: "manual"
        })
      });
      setData((prev) => ({
        ...prev,
        needToBuy: res.needToBuy,
        using: res.using,
        previous: res.previous
      }));
      if (medStatus === "using") {
        await refreshAuth();
      }
      setFeedback(
        res.alreadyExists
          ? `"${medName}" is already in that list.`
          : `Added "${medName}" to ${
              medStatus === "need_to_buy"
                ? "Need to Buy Medicine"
                : medStatus === "using"
                ? "Using Medicine"
                : "Previous Medicine"
            }.`
      );
      setMedName("");
      setUsedFor("");
      setUsedForEdited(false);
      setSymptomsInput("");
      setSymptomsEdited(false);
      setDosageNote("");
      setLookupPreview(null);
      setShowAddForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add medicine.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMove = async (id, nextStatus) => {
    setBusyId(id);
    setError("");
    try {
      const res = await apiRequest(`/api/medications/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus })
      });
      setData((prev) => ({
        ...prev,
        needToBuy: res.needToBuy,
        using: res.using,
        previous: res.previous
      }));
      await refreshAuth();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update medicine.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id) => {
    setBusyId(id);
    setError("");
    try {
      const res = await apiRequest(`/api/medications/${id}`, {
        method: "DELETE"
      });
      setData((prev) => ({
        ...prev,
        needToBuy: res.needToBuy,
        using: res.using,
        previous: res.previous
      }));
      await refreshAuth();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove medicine.");
    } finally {
      setBusyId(null);
    }
  };

  if (!data) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
        Loading medications...
      </div>
    );
  }

  const filterList = (items = []) => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.usedFor.toLowerCase().includes(q) ||
        (m.symptoms || []).some((s) => s.toLowerCase().includes(q))
    );
  };

  const needToBuyItems = filterList(data.needToBuy);
  const usingItems = filterList(data.using);
  const previousItems = filterList(data.previous);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Pill className="h-5 w-5 text-teal-600" />
              Medications Tracker · {data.profileSnapshot?.profileName}
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Track medicines you need to buy, medicines you are using now, and previous medicines —
              with what each medicine is used for and which symptoms it treats.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search medicine or symptom..."
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm flex-1 sm:w-60"
            />
            <button
              type="button"
              onClick={() => setShowAddForm(!showAddForm)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 shrink-0"
            >
              <Plus className="h-4 w-4" />
              Add Medicine
            </button>
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 font-medium flex items-start gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
          <span>{data.safetyBanner}</span>
        </div>

        {feedback && (
          <div className="mt-3 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900 font-medium">
            {feedback}
          </div>
        )}
        {error && (
          <div className="mt-3 rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-800 font-medium">
            {error}
          </div>
        )}
      </div>

      {/* Add Medicine Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddMedicine}
          className="rounded-2xl bg-white border-2 border-teal-200 p-5 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Plus className="h-4 w-4 text-teal-600" />
              Add Medicine to Your List
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Close
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Medicine Name
              </label>
              <input
                type="text"
                required
                value={medName}
                onChange={(e) => setMedName(e.target.value)}
                placeholder="e.g., Paracetamol 500mg, Cetirizine, ORS"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Which Block?
              </label>
              <select
                value={medStatus}
                onChange={(e) => setMedStatus(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="using">Using Medicine (Using Now)</option>
                <option value="need_to_buy">Need to Buy Medicine</option>
                <option value="previous">Previous Medicine</option>
              </select>
            </div>
          </div>

          {lookupPreview?.personalizedWarnings?.length > 0 && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900 font-semibold">
              Safety Alert for {activeProfile?.profileName}:{" "}
              {lookupPreview.personalizedWarnings.join(" ")}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              What is this medicine used for?
            </label>
            <input
              type="text"
              value={usedFor}
              onChange={(e) => {
                setUsedForEdited(true);
                setUsedFor(e.target.value);
              }}
              placeholder="e.g., Fever reduction and headache relief (auto-filled for common medicines)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              For which symptoms? (type comma-separated or tap below)
            </label>
            <input
              type="text"
              value={symptomsInput}
              onChange={(e) => {
                setSymptomsEdited(true);
                setSymptomsInput(e.target.value);
              }}
              placeholder="e.g., Fever, Headache, Body Pain"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm mb-2"
            />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_MED_SYMPTOMS.map((sym) => {
                const active = symptomsInput
                  .toLowerCase()
                  .split(",")
                  .map((s) => s.trim())
                  .includes(sym.toLowerCase());
                return (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => toggleQuickSymptom(sym)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? "bg-teal-600 border-teal-600 text-white"
                        : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Dosage / Note (optional)
              </label>
              <input
                type="text"
                value={dosageNote}
                onChange={(e) => setDosageNote(e.target.value)}
                placeholder="e.g., After food, as advised by doctor"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {submitting ? "Saving..." : "Save Medicine"}
            </button>
          </div>
        </form>
      )}

      {/* Two Primary Blocks: 1. Need to Buy Medicine  &  2. Using Medicine */}
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {/* Block 1: Need to Buy Medicine */}
        <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-amber-600" />
                Need to Buy Medicine
                <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-xs font-bold">
                  {needToBuyItems.length}
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Medicines added directly from Symptom Check or manually to buy.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMedStatus("need_to_buy");
                setShowAddForm(true);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          {needToBuyItems.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-5 text-center space-y-2.5">
              <p className="text-xs text-slate-600">
                No medicines waiting to be bought. Run a Symptom Check to add recommended options
                directly here, or add one manually.
              </p>
              <button
                type="button"
                onClick={() => navigate("/symptom-check")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                <Stethoscope className="h-3.5 w-3.5" />
                Go to Symptom Check
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {needToBuyItems.map((med) => (
                <TrackedMedicationCard
                  key={med.id}
                  med={med}
                  onMove={handleMove}
                  onDelete={handleDelete}
                  busyId={busyId}
                />
              ))}
            </div>
          )}
        </section>

        {/* Block 2: Using Medicine */}
        <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Using Medicine
                <span className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-xs font-bold">
                  {usingItems.length}
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Medicines {data.profileSnapshot?.profileName} is using right now.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMedStatus("using");
                setShowAddForm(true);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Using Now
            </button>
          </div>

          {usingItems.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-5 text-center space-y-2">
              <p className="text-xs text-slate-600">
                No active medicines listed right now. Add a medicine you are currently using or move
                one from Need to Buy.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {usingItems.map((med) => (
                <TrackedMedicationCard
                  key={med.id}
                  med={med}
                  onMove={handleMove}
                  onDelete={handleDelete}
                  busyId={busyId}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Block 3: Previous Medicine */}
      <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <History className="h-4 w-4 text-slate-600" />
              Previous Medicine
              <span className="rounded-full bg-slate-100 text-slate-800 px-2 py-0.5 text-xs font-bold">
                {previousItems.length}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Completed or previously used medicines (for history reference only — confirm with a
              doctor before restarting old prescriptions).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setMedStatus("previous");
              setShowAddForm(true);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Previous
          </button>
        </div>

        {previousItems.length === 0 ? (
          <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-5 text-center text-xs text-slate-600">
            No previous medicines recorded yet. Finished medicines moved from Using Medicine appear
            here.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {previousItems.map((med) => (
              <TrackedMedicationCard
                key={med.id}
                med={med}
                onMove={handleMove}
                onDelete={handleDelete}
                busyId={busyId}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
