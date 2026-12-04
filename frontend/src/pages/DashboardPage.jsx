import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FileSearch,
  Pill,
  ShieldAlert,
  Stethoscope
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";
import { UrgencyBadge } from "../components/UrgencyBadge";

export function DashboardPage() {
  const { activeProfile, navigate } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await apiRequest("/api/recovery/dashboard");
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeProfile) {
      loadDashboard();
    }
  }, [activeProfile?.id]);

  const markReminderDone = async (id) => {
    await apiRequest(`/api/recovery/reminders/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "completed" })
    });
    loadDashboard();
  };

  if (loading) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
        Loading personalized health dashboard...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Primary Action Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-teal-700 to-cyan-700 text-white p-6 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-teal-100 font-semibold">
            Personal Health Dashboard · {activeProfile?.profileName}
          </p>
          <h2 className="mt-1 text-2xl font-bold">How are you feeling today?</h2>
          <p className="mt-1 text-sm text-teal-100 max-w-2xl">
            Start a guided symptom check, analyze your blood or scan reports, or log daily
            recovery temperatures.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => navigate("/symptom-check")}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-teal-900 hover:bg-teal-50 shadow-sm"
          >
            <Stethoscope className="h-4 w-4 text-teal-700" />
            Check Symptoms
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            onClick={() => navigate("/reports")}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-800/70 border border-teal-500/40 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <FileSearch className="h-4 w-4" />
            Analyze Lab Report
          </button>
        </div>
      </div>

      {/* Patient Quick Summary */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Allergies</span>
            <ShieldAlert className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-900">
            {activeProfile?.allergies?.length
              ? activeProfile.allergies.join(", ")
              : "None recorded"}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Current Medications</span>
            <Pill className="h-4 w-4 text-teal-600" />
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-900">
            {activeProfile?.currentMedications?.length
              ? activeProfile.currentMedications.join(", ")
              : "None listed"}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Existing Conditions</span>
            <Activity className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-900">
            {activeProfile?.chronicConditions?.length
              ? activeProfile.chronicConditions.join(", ")
              : "None listed"}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Latest Assessment</span>
            <Stethoscope className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2">
            {data?.latestAssessment ? (
              <UrgencyBadge
                level={data.latestAssessment.urgencyLevel}
                label={data.latestAssessment.finalReport?.urgency?.label}
              />
            ) : (
              <p className="text-sm text-slate-500">No assessments yet</p>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Recent Symptom Assessments</h3>
              <button
                onClick={() => navigate("/symptom-check")}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Start New Check
              </button>
            </div>
            {data?.recentAssessments?.length ? (
              <div className="space-y-3">
                {data.recentAssessments.map((asm) => (
                  <div
                    key={asm.id}
                    className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        &ldquo;{asm.initialInput}&rdquo;
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {new Date(asm.createdAt).toLocaleString()} ·{" "}
                        {asm.possibleConditions.length
                          ? asm.possibleConditions.join(", ")
                          : "Emergency Escalated"}
                      </p>
                    </div>
                    <UrgencyBadge level={asm.urgencyLevel} label={asm.urgencyLabel} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                No assessments recorded yet. Visit Symptom Check to begin.
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Medical History Highlights</h3>
              <button
                onClick={() => navigate("/records")}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                View Full Timeline
              </button>
            </div>
            {data?.recentRecords?.length ? (
              <div className="space-y-3">
                {data.recentRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-start gap-3 border-l-2 border-teal-500 pl-3.5 py-1"
                  >
                    <div className="flex-1">
                      <span className="text-xs font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded">
                        {rec.episode_date}
                      </span>
                      <p className="mt-1 text-sm font-semibold text-slate-900">{rec.title}</p>
                      {rec.confirmed_diagnosis && (
                        <p className="text-xs text-slate-600">
                          Diagnosis: {rec.confirmed_diagnosis}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No medical history records yet.</p>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-teal-600" />
                Follow-Up Reminders
              </h3>
              <button
                onClick={() => navigate("/recovery")}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Open Tracker
              </button>
            </div>
            {data?.reminders?.length ? (
              <div className="space-y-3">
                {data.reminders.map((rem) => (
                  <div
                    key={rem.id}
                    className={`rounded-xl border p-3 ${
                      rem.status === "escalated"
                        ? "border-rose-300 bg-rose-50"
                        : rem.status === "completed"
                        ? "border-slate-200 bg-slate-50 opacity-70"
                        : "border-amber-200 bg-amber-50/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">{rem.title}</p>
                      {rem.status !== "completed" && (
                        <button
                          onClick={() => markReminderDone(rem.id)}
                          className="text-[11px] font-semibold text-teal-700 hover:underline shrink-0"
                        >
                          Done
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{rem.instructions}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No active reminders.</p>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900">Recent Lab Reports</h3>
              <button
                onClick={() => navigate("/reports")}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                View Reports
              </button>
            </div>
            {data?.recentReports?.length ? (
              <div className="space-y-3">
                {data.recentReports.map((rep) => (
                  <div key={rep.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {rep.originalName}
                      </p>
                      <span className="text-[11px] text-slate-500">{rep.reportDate}</span>
                    </div>
                    {rep.abnormalFlags.length > 0 ? (
                      <p className="mt-1 text-[11px] font-semibold text-amber-700 flex items-center gap-1">
                        <AlertCircle className="h-3.5 w-3.5" />
                        {rep.abnormalFlags.length} value(s) outside range
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Parsed values within range
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No reports uploaded yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
