import React, { useEffect, useState } from "react";
import { HeartPulse, Lock, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import { apiRequest, setApiProfileId } from "../api/client";
import { useApp } from "../context/AppContext";

export function AuthPage() {
  const { currentPath, navigate, refreshAuth, loginDemo } = useApp();
  const [mode, setMode] = useState(currentPath === "/register" ? "register" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [sex, setSex] = useState("unspecified");
  const [preferredLanguage, setPreferredLanguage] = useState("en");
  const [consentAccepted, setConsentAccepted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setMode(currentPath === "/register" ? "register" : "login");
  }, [currentPath]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    navigate(nextMode === "register" ? "/register" : "/login");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "register") {
        if (!consentAccepted) {
          throw new Error("Please acknowledge the clinical disclaimer and data consent.");
        }
        const res = await apiRequest("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({
            email,
            password,
            fullName,
            age: age ? Number(age) : null,
            sex,
            preferredLanguage,
            consentAccepted
          })
        });
        setApiProfileId(res.activeProfileId);
      } else {
        const res = await apiRequest("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password })
        });
        setApiProfileId(res.activeProfileId);
      }
      await refreshAuth();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    setError("");
    setSubmitting(true);
    try {
      await loginDemo();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo sign-in failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-slate-50 to-sky-50 flex items-center justify-center p-4">
      <div className="max-w-5xl w-full grid lg:grid-cols-2 gap-6 items-stretch">
        <div className="rounded-3xl bg-teal-900 text-white p-8 flex flex-col justify-between shadow-xl">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-800/80 px-3 py-1 text-xs font-medium text-teal-100 border border-teal-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Hybrid Clinical Decision Support + Emergency Screening
            </div>
            <div className="mt-6 flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center">
                <HeartPulse className="h-7 w-7 text-teal-200" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">ArogyaSense AI</h1>
                <p className="text-sm text-teal-200">
                  Preliminary Medical Consultation &amp; Health Record Companion
                </p>
              </div>
            </div>

            <div className="mt-8 space-y-4 text-sm text-teal-100">
              <div className="rounded-2xl bg-teal-800/50 border border-teal-700/60 p-4">
                <p className="font-semibold text-white">Adaptive Follow-Up Questioning</p>
                <p className="mt-1 text-xs text-teal-200 leading-relaxed">
                  Asks focused follow-up questions one at a time, automatically corrects symptom
                  typos, and checks emergency warning signs on every step.
                </p>
              </div>
              <div className="rounded-2xl bg-teal-800/50 border border-teal-700/60 p-4">
                <p className="font-semibold text-white">Clear, Uncluttered Results</p>
                <p className="mt-1 text-xs text-teal-200 leading-relaxed">
                  Shows possible conditions with related symptoms and safe OTC guidance first, with
                  expandable explanations and previous history matching.
                </p>
              </div>
              <div className="rounded-2xl bg-teal-800/50 border border-teal-700/60 p-4">
                <p className="font-semibold text-white">Personal Records, Reports &amp; Recovery</p>
                <p className="mt-1 text-xs text-teal-200 leading-relaxed">
                  Organizes your timeline chronologically, explains blood reports in plain language,
                  and tracks °C/°F recovery trends.
                </p>
              </div>
            </div>
          </div>

          <p className="mt-8 text-[11px] text-teal-200/90 leading-relaxed border-t border-teal-800 pt-4">
            Medical Safety Notice: Provides preliminary health guidance only — never a confirmed
            diagnosis or replacement for emergency care (India: 112 / 108 · US: 911).
          </p>
        </div>

        <div className="rounded-3xl bg-white p-8 shadow-lg border border-slate-200 flex flex-col justify-center">
          <div className="flex items-center justify-between mb-6">
            <div className="flex gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => switchMode("login")}
                className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
                  mode === "login" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode("register")}
                className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
                  mode === "register" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                Create Account
              </button>
            </div>
            <Lock className="h-4 w-4 text-slate-400" />
          </div>

          <div className="mb-6 rounded-2xl border border-teal-200 bg-teal-50/70 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-teal-900 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                  Quick Demo Patient Account
                </p>
                <p className="mt-1 text-xs text-teal-800">
                  Pre-loaded with past Common Cold history, Penicillin allergy, and baseline CBC
                  report so you can explore every page right away.
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={handleDemo}
                className="shrink-0 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
              >
                Demo Sign In
              </button>
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Priya Nair"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Age</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      placeholder="30"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Sex</label>
                    <select
                      value={sex}
                      onChange={(e) => setSex(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                    >
                      <option value="unspecified">Select</option>
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Language
                    </label>
                    <select
                      value={preferredLanguage}
                      onChange={(e) => setPreferredLanguage(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                    >
                      <option value="en">English</option>
                      <option value="hi">Hindi</option>
                      <option value="te">Telugu</option>
                      <option value="ta">Tamil</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>

            {mode === "register" && (
              <label className="flex items-start gap-2.5 rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-0.5 accent-teal-600"
                />
                <span>
                  I understand this platform provides preliminary health guidance (not a medical
                  diagnosis) and authorize encrypted storage of my health records.
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition"
            >
              <UserCheck className="h-4 w-4" />
              {submitting
                ? "Please wait..."
                : mode === "login"
                ? "Sign In Securely"
                : "Create Patient Account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
