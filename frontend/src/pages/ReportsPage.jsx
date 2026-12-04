import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, FileSearch, FileText, FileUp } from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";

function ReportCard({ rep }) {
  const [showTable, setShowTable] = useState(false);

  return (
    <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
      <div className="p-5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileText className="h-4 w-4 text-teal-600" />
              {rep.originalName}
            </h4>
            <p className="text-xs text-slate-500">
              Date: {rep.reportDate} · {rep.reportType.replace(/_/g, " ")}
            </p>
          </div>
          {rep.clinicianReviewRequired && (
            <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-800">
              Doctor Review Recommended
            </span>
          )}
        </div>

        <p className="text-sm text-slate-800">{rep.plainLanguageSummary}</p>

        {rep.comparisonSummary?.hasPreviousReport && (
          <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-xs text-sky-900">
            <strong>Comparison with previous report:</strong> {rep.comparisonSummary.summary}
          </div>
        )}
      </div>

      {rep.biomarkers?.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowTable(!showTable)}
            className="w-full border-t border-slate-200 bg-slate-50 hover:bg-slate-100 px-5 py-3 flex items-center justify-between text-xs font-semibold text-teal-800"
          >
            <span>View extracted test values &amp; simple explanations ({rep.biomarkers.length})</span>
            {showTable ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showTable && (
            <div className="border-t border-slate-200 p-5 overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Marker</th>
                    <th className="py-2 pr-3">Value</th>
                    <th className="py-2 pr-3">Reference</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Meaning</th>
                  </tr>
                </thead>
                <tbody>
                  {rep.biomarkers.map((b) => (
                    <tr key={b.name} className="border-b border-slate-100">
                      <td className="py-2 pr-3 font-semibold text-slate-900">{b.name}</td>
                      <td className="py-2 pr-3">
                        {b.value} {b.unit}
                      </td>
                      <td className="py-2 pr-3 text-slate-500">{b.refRange}</td>
                      <td className="py-2 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold uppercase text-[10px] ${
                            b.status === "normal"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="py-2 text-slate-600">{b.plainExplanation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function ReportsPage() {
  const { activeProfile } = useApp();
  const [reports, setReports] = useState([]);
  const [reportType, setReportType] = useState("blood_test");
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [pastedText, setPastedText] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  const loadReports = async () => {
    const res = await apiRequest("/api/reports");
    setReports(res.reports || []);
  };

  useEffect(() => {
    if (activeProfile) loadReports();
  }, [activeProfile?.id]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedFile({
        name: file.name,
        mimeType: file.type || "application/pdf",
        base64: String(reader.result || "")
      });
    };
    reader.readAsDataURL(file);
  };

  const handleUploadReport = async (e) => {
    e.preventDefault();
    if (!selectedFile && !pastedText.trim()) return;
    setUploading(true);
    try {
      await apiRequest("/api/reports/upload", {
        method: "POST",
        body: JSON.stringify({
          originalName: selectedFile?.name || `Lab_Report_${reportDate}.txt`,
          mimeType: selectedFile?.mimeType || "text/plain",
          fileBase64: selectedFile?.base64 || "",
          pastedText,
          reportType,
          reportDate
        })
      });
      setSelectedFile(null);
      setPastedText("");
      await loadReports();
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <FileSearch className="h-5 w-5 text-teal-600" />
          Medical Report Analyzer
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Upload blood, urine, X-ray, scan, or prescription reports (PDF, JPG, PNG) to highlight
          out-of-range values and compare with prior reports.
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleUploadReport}
          className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 h-fit"
        >
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FileUp className="h-4 w-4 text-teal-600" />
            Upload New Report
          </h3>

          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="blood_test">Blood Test (CBC / Metabolic)</option>
            <option value="urine_test">Urine Test</option>
            <option value="xray">X-Ray Report</option>
            <option value="scan">CT / MRI / Ultrasound Scan</option>
            <option value="prescription">Prescription Document</option>
          </select>

          <input
            type="date"
            value={reportDate}
            onChange={(e) => setReportDate(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              File (PDF, JPG, PNG)
            </label>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.txt"
              onChange={handleFileChange}
              className="w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-teal-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Or Paste Report Text
            </label>
            <textarea
              rows={4}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste lab test text or values..."
              className="w-full rounded-xl border border-slate-200 p-3 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="w-full rounded-xl bg-teal-600 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
          >
            {uploading ? "Analyzing..." : "Analyze Report"}
          </button>
        </form>

        <div className="lg:col-span-2 space-y-4">
          {reports.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 text-sm text-slate-500">
              No reports uploaded yet.
            </div>
          ) : (
            reports.map((rep) => <ReportCard key={rep.id} rep={rep} />)
          )}
        </div>
      </div>
    </div>
  );
}
