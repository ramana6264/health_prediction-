import React, { useEffect, useState } from "react";
import { FolderHeart, Plus, Trash2 } from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";

export function RecordsPage() {
  const { activeProfile } = useApp();
  const [records, setRecords] = useState([]);
  const [recType, setRecType] = useState("consultation");
  const [recTitle, setRecTitle] = useState("");
  const [recDate, setRecDate] = useState(new Date().toISOString().slice(0, 10));
  const [recDiag, setRecDiag] = useState("");
  const [recSymptoms, setRecSymptoms] = useState("");
  const [recMeds, setRecMeds] = useState("");
  const [recOutcome, setRecOutcome] = useState("");

  const loadRecords = async () => {
    const res = await apiRequest("/api/records");
    setRecords(res.records || []);
  };

  useEffect(() => {
    if (activeProfile) loadRecords();
  }, [activeProfile?.id]);

  const handleAddRecord = async (e) => {
    e.preventDefault();
    await apiRequest("/api/records", {
      method: "POST",
      body: JSON.stringify({
        recordType: recType,
        title: recTitle,
        episodeDate: recDate,
        confirmedDiagnosis: recDiag,
        symptoms: recSymptoms
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        medications: recMeds
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        outcome: recOutcome
      })
    });
    setRecTitle("");
    setRecDiag("");
    setRecSymptoms("");
    setRecMeds("");
    setRecOutcome("");
    loadRecords();
  };

  const handleDeleteRecord = async (id) => {
    await apiRequest(`/api/records/${id}`, { method: "DELETE" });
    loadRecords();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <FolderHeart className="h-5 w-5 text-teal-600" />
          Personal Medical Records Timeline
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Chronological medical history used for safe comparison during new symptom checks.
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleAddRecord}
          className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 h-fit"
        >
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Plus className="h-4 w-4 text-teal-600" />
            Add Medical Record
          </h3>
          <select
            value={recType}
            onChange={(e) => setRecType(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="consultation">Doctor Consultation</option>
            <option value="diagnosis">Clinician-Confirmed Diagnosis</option>
            <option value="prescription">Prescription Record</option>
            <option value="hospital_visit">Hospital / ER Visit</option>
            <option value="surgery">Surgery</option>
            <option value="vaccination">Vaccination</option>
          </select>
          <input
            type="text"
            required
            value={recTitle}
            onChange={(e) => setRecTitle(e.target.value)}
            placeholder="Title (e.g., Seasonal Viral Consultation)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="date"
            required
            value={recDate}
            onChange={(e) => setRecDate(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={recDiag}
            onChange={(e) => setRecDiag(e.target.value)}
            placeholder="Clinician-confirmed diagnosis"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={recSymptoms}
            onChange={(e) => setRecSymptoms(e.target.value)}
            placeholder="Symptoms (comma-separated)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={recMeds}
            onChange={(e) => setRecMeds(e.target.value)}
            placeholder="Recorded medications (comma-separated)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={recOutcome}
            onChange={(e) => setRecOutcome(e.target.value)}
            placeholder="Outcome"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-teal-600 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
          >
            Save Record
          </button>
        </form>

        <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Chronological History</h3>
          {records.length === 0 ? (
            <p className="text-sm text-slate-500">No medical records saved yet.</p>
          ) : (
            records.map((rec) => (
              <div key={rec.id} className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded">
                      {rec.episodeDate} · {rec.recordType.replace(/_/g, " ")}
                    </span>
                    <h4 className="mt-1 text-sm font-bold text-slate-900">{rec.title}</h4>
                  </div>
                  <button
                    onClick={() => handleDeleteRecord(rec.id)}
                    className="text-slate-400 hover:text-rose-600 p-1"
                    title="Delete record"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {rec.confirmedDiagnosis && (
                  <p className="text-xs text-slate-700">
                    <strong>Diagnosis:</strong> {rec.confirmedDiagnosis}
                  </p>
                )}
                {rec.symptoms?.length > 0 && (
                  <p className="text-xs text-slate-700">
                    <strong>Symptoms:</strong> {rec.symptoms.join(", ")}
                  </p>
                )}
                {rec.medications?.length > 0 && (
                  <p className="text-xs text-slate-700">
                    <strong>Medications:</strong> {rec.medications.join(", ")}
                  </p>
                )}
                {rec.outcome && (
                  <p className="text-xs text-slate-600">
                    <strong>Outcome:</strong> {rec.outcome}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
