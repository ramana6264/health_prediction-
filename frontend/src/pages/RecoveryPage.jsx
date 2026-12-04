import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  Thermometer
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";

export function RecoveryPage() {
  const { activeProfile } = useApp();
  const [logs, setLogs] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [temperature, setTemperature] = useState("98.6°F");
  const [severityScore, setSeverityScore] = useState(3);
  const [newSymptomText, setNewSymptomText] = useState("");
  const [notes, setNotes] = useState("");
  const [remTitle, setRemTitle] = useState("");
  const [remDue, setRemDue] = useState("");
  const [remInstructions, setRemInstructions] = useState("");
  const [latestAlert, setLatestAlert] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadData = async () => {
    const [logsRes, remRes] = await Promise.all([
      apiRequest("/api/recovery/logs"),
      apiRequest("/api/recovery/reminders")
    ]);
    setLogs(logsRes.logs || []);
    setReminders(remRes.reminders || []);
  };

  useEffect(() => {
    if (activeProfile) loadData();
  }, [activeProfile?.id]);

  const handleLogSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const newSymptoms = newSymptomText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiRequest("/api/recovery/logs", {
        method: "POST",
        body: JSON.stringify({
          temperature,
          severityScore,
          newSymptoms,
          notes
        })
      });
      setLatestAlert({ level: res.log.alertLevel, message: res.log.alertMessage });
      setNewSymptomText("");
      setNotes("");
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  const handleReminderSubmit = async (e) => {
    e.preventDefault();
    if (!remTitle || !remDue) return;
    await apiRequest("/api/recovery/reminders", {
      method: "POST",
      body: JSON.stringify({
        reminderType: "doctor_appointment",
        title: remTitle,
        dueAt: remDue,
        instructions: remInstructions || "Bring symptom log and uploaded reports."
      })
    });
    setRemTitle("");
    setRemDue("");
    setRemInstructions("");
    loadData();
  };

  const updateReminderStatus = async (id, status) => {
    await apiRequest(`/api/recovery/reminders/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status })
    });
    loadData();
  };

  const chartLogs = [...logs].reverse().slice(-10);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Activity className="h-5 w-5 text-teal-600" />
          Recovery Monitoring &amp; Temperature Tracking
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Log temperature (°C or °F), severity, and any new symptoms. Worsening trends trigger
          automatic alerts.
        </p>
      </div>

      {latestAlert && (
        <div
          className={`rounded-2xl border p-4 text-sm font-medium flex items-start gap-2.5 ${
            latestAlert.level >= 4
              ? "bg-rose-50 border-rose-400 text-rose-900"
              : latestAlert.level === 3
              ? "bg-orange-50 border-orange-300 text-orange-900"
              : latestAlert.level === 2
              ? "bg-amber-50 border-amber-300 text-amber-900"
              : "bg-emerald-50 border-emerald-200 text-emerald-900"
          }`}
        >
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <span>{latestAlert.message}</span>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleLogSubmit}
          className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Thermometer className="h-4 w-4 text-teal-600" />
            Log Temperature &amp; Symptom Check-In
          </h3>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Measured Temperature (°C or °F)
              </label>
              <input
                type="text"
                value={temperature}
                onChange={(e) => setTemperature(e.target.value)}
                placeholder="e.g., 38.2°C or 100.8°F"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Severity: {severityScore}/10
              </label>
              <input
                type="range"
                min={1}
                max={10}
                value={severityScore}
                onChange={(e) => setSeverityScore(Number(e.target.value))}
                className="w-full accent-teal-600 mt-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Any New Symptoms? (comma-separated)
            </label>
            <input
              type="text"
              value={newSymptomText}
              onChange={(e) => setNewSymptomText(e.target.value)}
              placeholder="e.g., skin rash, cough, or leave blank"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Hydration, comfort, or changes"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
          >
            {busy ? "Saving..." : "Save Check-In"}
          </button>
        </form>

        <form
          onSubmit={handleReminderSubmit}
          className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <CalendarPlus className="h-4 w-4 text-teal-600" />
            Schedule Appointment / Follow-Up Reminder
          </h3>
          <input
            type="text"
            required
            value={remTitle}
            onChange={(e) => setRemTitle(e.target.value)}
            placeholder="e.g., Doctor Review & CBC Check"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="datetime-local"
            required
            value={remDue}
            onChange={(e) => setRemDue(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={remInstructions}
            onChange={(e) => setRemInstructions(e.target.value)}
            placeholder="Notes for your appointment"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Add Reminder
          </button>
        </form>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-5">
        <h3 className="text-base font-bold text-slate-900 mb-4">Recovery Log History</h3>
        {chartLogs.length === 0 ? (
          <p className="text-sm text-slate-500">No recovery logs yet.</p>
        ) : (
          <div className="space-y-3">
            {chartLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div>
                  <p className="text-xs text-slate-500">
                    {new Date(log.loggedAt).toLocaleString()}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {log.temperatureC !== null
                      ? `${log.temperatureC}°C (${log.temperatureF}°F)`
                      : "Temp not entered"}{" "}
                    · Severity {log.severityScore}/10
                  </p>
                  {log.notes && <p className="text-xs text-slate-600 mt-0.5">{log.notes}</p>}
                </div>
                <span className="text-xs font-semibold text-slate-700">
                  Alert Level {log.alertLevel}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-5">
        <h3 className="text-base font-bold text-slate-900 mb-3">Reminders</h3>
        <div className="grid md:grid-cols-2 gap-3">
          {reminders.map((r) => (
            <div
              key={r.id}
              className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                r.status === "escalated"
                  ? "bg-rose-50 border-rose-300"
                  : r.status === "completed"
                  ? "bg-slate-50 border-slate-200 opacity-70"
                  : "bg-white border-slate-200"
              }`}
            >
              <div>
                <p className="text-sm font-bold text-slate-900">{r.title}</p>
                <p className="text-xs text-slate-600 mt-0.5">{r.instructions}</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Due: {new Date(r.due_at).toLocaleString()}
                </p>
              </div>
              {r.status !== "completed" && (
                <button
                  onClick={() => updateReminderStatus(r.id, "completed")}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 shrink-0"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Done
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
