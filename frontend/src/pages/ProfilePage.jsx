import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Lock,
  Shield,
  Trash2,
  UserCog,
  UserPlus,
  Users
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";

const RELATIONSHIP_LABELS = {
  self: "Main Account (Self)",
  wife: "Wife",
  husband: "Husband",
  child: "Child",
  father: "Father",
  mother: "Mother",
  parent: "Parent",
  spouse: "Spouse",
  sibling: "Sibling",
  other: "Other",
  family: "Family Member"
};

export function ProfilePage() {
  const { user, profiles, activeProfile, refreshAuth, switchProfile, logout } = useApp();
  const [allergiesText, setAllergiesText] = useState("");
  const [chronicText, setChronicText] = useState("");
  const [medsText, setMedsText] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [familyRel, setFamilyRel] = useState("child");
  const [familyAge, setFamilyAge] = useState("");
  const [familySex, setFamilySex] = useState("female");
  const [switchAfterAdd, setSwitchAfterAdd] = useState(true);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (activeProfile) {
      setAllergiesText((activeProfile.allergies || []).join(", "));
      setChronicText((activeProfile.chronicConditions || []).join(", "));
      setMedsText((activeProfile.currentMedications || []).join(", "));
    }
  }, [activeProfile?.id, (activeProfile?.currentMedications || []).join(",")]);

  const saveProfileClinicalFields = async (e) => {
    e.preventDefault();
    if (!activeProfile) return;
    setErrorMsg("");
    try {
      await apiRequest(`/api/auth/profiles/${activeProfile.id}`, {
        method: "PUT",
        body: JSON.stringify({
          allergies: allergiesText.split(",").map((s) => s.trim()).filter(Boolean),
          chronicConditions: chronicText.split(",").map((s) => s.trim()).filter(Boolean),
          currentMedications: medsText.split(",").map((s) => s.trim()).filter(Boolean)
        })
      });
      await refreshAuth();
      setStatusMsg(`Updated medical details for ${activeProfile.profileName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save profile.");
    }
  };

  const addFamilyMember = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    try {
      const res = await apiRequest("/api/auth/profiles", {
        method: "POST",
        body: JSON.stringify({
          profileName: familyName,
          relationship: familyRel,
          age: familyAge ? Number(familyAge) : null,
          sex: familySex,
          authorizedForAi: true
        })
      });
      setFamilyName("");
      setFamilyAge("");
      if (switchAfterAdd && res.profile?.id) {
        await switchProfile(res.profile.id);
      } else {
        await refreshAuth();
      }
      setStatusMsg(
        `Added ${res.profile?.profileName} (${RELATIONSHIP_LABELS[familyRel] || familyRel}) under your private family account.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not add family member.");
    }
  };

  const removeFamilyMember = async (profile) => {
    if (!window.confirm(`Remove ${profile.profileName} and all of their separate records?`)) {
      return;
    }
    setErrorMsg("");
    try {
      await apiRequest(`/api/auth/profiles/${profile.id}`, { method: "DELETE" });
      await refreshAuth();
      setStatusMsg(`Removed family profile "${profile.profileName}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not remove family member.");
    }
  };

  const handleExportData = async () => {
    const data = await apiRequest("/api/auth/privacy/export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `arogyasense-medical-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm("Permanently delete your account and all medical records?")) return;
    await apiRequest("/api/auth/privacy/account", { method: "DELETE" });
    await logout();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <UserCog className="h-5 w-5 text-teal-600" />
          Patient Profile, Family Access &amp; Privacy
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          One login for your whole family with separate Active Patient Profiles and strict isolation
          from every other account.
        </p>
      </div>

      {/* Private Family Account & Isolation Banner */}
      <div className="rounded-2xl bg-teal-50 border border-teal-200 p-4 flex items-start gap-3">
        <div className="h-9 w-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
          <Lock className="h-4 w-4" />
        </div>
        <div className="text-xs text-teal-950 space-y-1">
          <p className="font-bold text-sm">
            Private Family Account: {user?.fullName} ({user?.email})
          </p>
          <p>
            <strong>One login for your family:</strong> Sign in once to access your own profile and
            add separate profiles for your Child, Wife, Husband, Father, Mother, Parent, or Other
            family members.
          </p>
          <p>
            <strong>Strict account separation:</strong> Separate user accounts have zero access to
            your family&apos;s profiles or health data, and your account cannot view any other
            family account.
          </p>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900 font-medium">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-800 font-medium">
          {errorMsg}
        </div>
      )}

      {/* Family Profiles Directory under this single login */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="h-4 w-4 text-teal-600" />
              Family Profiles in This Account ({profiles.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Each person has their own separate Active Patient Profile, medications, records, lab
              reports, and symptom checks.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {profiles.map((p) => {
            const isActive = p.id === activeProfile?.id;
            const relLabel = RELATIONSHIP_LABELS[p.relationship] || p.relationship;
            return (
              <div
                key={p.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                  isActive ? "border-teal-500 bg-teal-50/40" : "border-slate-200 bg-white"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900">{p.profileName}</p>
                    {p.isPrimary && (
                      <span className="rounded-full bg-slate-900 text-white px-2 py-0.5 text-[10px] font-semibold shrink-0">
                        Main
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {relLabel}
                    {p.age ? ` · ${p.age} yrs` : ""}
                    {p.sex && p.sex !== "unspecified" ? ` · ${p.sex}` : ""}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  {isActive ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Active Patient Profile
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => switchProfile(p.id)}
                      className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      Switch Profile
                    </button>
                  )}

                  {!p.isPrimary && (
                    <button
                      type="button"
                      onClick={() => removeFamilyMember(p)}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="Remove family member profile"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <form
          onSubmit={saveProfileClinicalFields}
          className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900">
            Active Profile ({activeProfile?.profileName})
          </h3>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Allergies (comma-separated)
            </label>
            <input
              type="text"
              value={allergiesText}
              onChange={(e) => setAllergiesText(e.target.value)}
              placeholder="e.g., Penicillin, Sulfa drugs"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Existing Conditions (comma-separated)
            </label>
            <input
              type="text"
              value={chronicText}
              onChange={(e) => setChronicText(e.target.value)}
              placeholder="e.g., Asthma, Diabetes, Hypertension"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Current Medications (comma-separated, synced with Using Medicine)
            </label>
            <input
              type="text"
              value={medsText}
              onChange={(e) => setMedsText(e.target.value)}
              placeholder="e.g., Cetirizine 10mg, Metformin 500mg"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
          >
            Save Profile
          </button>
        </form>

        <form
          onSubmit={addFamilyMember}
          className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-teal-600" />
            Add Family Member Profile
          </h3>
          <p className="text-xs text-slate-500">
            Add a separate profile for your child, wife, husband, father, mother, parent, or other
            family member under this same account.
          </p>
          <input
            type="text"
            required
            value={familyName}
            onChange={(e) => setFamilyName(e.target.value)}
            placeholder="Family Member Full Name"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-3 gap-3">
            <select
              value={familyRel}
              onChange={(e) => setFamilyRel(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="child">Child</option>
              <option value="wife">Wife</option>
              <option value="husband">Husband</option>
              <option value="father">Father</option>
              <option value="mother">Mother</option>
              <option value="parent">Parent</option>
              <option value="spouse">Spouse</option>
              <option value="sibling">Sibling</option>
              <option value="other">Other</option>
            </select>
            <input
              type="number"
              min={0}
              max={120}
              value={familyAge}
              onChange={(e) => setFamilyAge(e.target.value)}
              placeholder="Age"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <select
              value={familySex}
              onChange={(e) => setFamilySex(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={switchAfterAdd}
              onChange={(e) => setSwitchAfterAdd(e.target.checked)}
              className="accent-teal-600"
            />
            <span>Switch to this family member&apos;s Active Patient Profile right away</span>
          </label>
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Add Authorized Family Profile
          </button>
        </form>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Shield className="h-5 w-5 text-teal-600" />
          Medical Data Privacy, Export &amp; Deletion
        </h3>
        <p className="text-sm text-slate-600">
          Sensitive notes and extracted lab text are encrypted with AES-256-GCM. Only your signed-in
          family account can view, export, or delete these records.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleExportData}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
          >
            <Download className="h-4 w-4" />
            Export My Family Data (JSON)
          </button>
          <button
            onClick={handleDeleteAccount}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-800 hover:bg-rose-100"
          >
            <Trash2 className="h-4 w-4" />
            Delete Account &amp; Records
          </button>
        </div>
      </div>
    </div>
  );
}
