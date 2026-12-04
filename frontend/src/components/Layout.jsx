import React from "react";
import {
  Activity,
  FileSearch,
  FolderHeart,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  MessageSquareHeart,
  PhoneCall,
  Pill,
  Stethoscope,
  UserCog,
  Users
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { LANGUAGE_LABELS, UI_COPY } from "../i18n/translations";

export function Layout({ children }) {
  const {
    user,
    profiles,
    activeProfile,
    currentPath,
    language,
    navigate,
    setLanguage,
    switchProfile,
    logout
  } = useApp();

  const copy = UI_COPY[language] || UI_COPY.en;

  const navItems = [
    { path: "/dashboard", label: copy.navDashboard, Icon: LayoutDashboard },
    { path: "/symptom-check", label: copy.navAssess, Icon: Stethoscope },
    { path: "/recovery", label: copy.navRecovery, Icon: Activity },
    { path: "/records", label: copy.navRecords, Icon: FolderHeart },
    { path: "/reports", label: copy.navReports, Icon: FileSearch },
    { path: "/medications", label: copy.navMeds, Icon: Pill },
    { path: "/assistant", label: copy.navChat, Icon: MessageSquareHeart },
    { path: "/profile", label: copy.navProfile, Icon: UserCog }
  ];

  const handleLinkClick = (e, path) => {
    e.preventDefault();
    navigate(path);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="no-print lg:w-72 lg:shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
        <a
          href="/dashboard"
          onClick={(e) => handleLinkClick(e, "/dashboard")}
          className="p-5 border-b border-slate-100 flex items-center gap-3 hover:bg-slate-50/70 transition"
        >
          <div className="h-10 w-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm">
            <HeartPulse className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">{copy.appTitle}</h1>
            <p className="text-xs text-slate-500">{copy.tagline}</p>
          </div>
        </a>

        {/* Active Patient / Family Profile Switcher */}
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
          <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
            <Users className="h-3.5 w-3.5 text-teal-600" />
            Active Patient Profile
          </label>
          <select
            value={activeProfile?.id || ""}
            onChange={(e) => switchProfile(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.profileName} ({p.relationship}
                {p.age ? `, ${p.age}y` : ""})
              </option>
            ))}
          </select>
        </div>

        {/* Route-based Navigation */}
        <nav className="flex lg:flex-col gap-1 p-3 overflow-x-auto">
          {navItems.map(({ path, label, Icon }) => {
            const active = currentPath === path;
            return (
              <a
                key={path}
                href={path}
                onClick={(e) => handleLinkClick(e, path)}
                className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition ${
                  active
                    ? "bg-teal-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </a>
            );
          })}
        </nav>

        <div className="mt-auto p-4 border-t border-slate-100 space-y-3 hidden lg:block">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
              Language
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              {Object.keys(LANGUAGE_LABELS).map((code) => (
                <option key={code} value={code}>
                  {LANGUAGE_LABELS[code]}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900">
            <div className="flex items-center gap-1.5 font-semibold text-rose-800">
              <PhoneCall className="h-3.5 w-3.5" />
              Emergency Help
            </div>
            <p className="mt-1 leading-relaxed">{copy.emergencyBanner}</p>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-800">{user?.fullName}</p>
              <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
            </div>
            <button
              onClick={logout}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-600">{copy.disclaimerShort}</p>
          <div className="flex items-center gap-2 lg:hidden">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
            >
              {Object.keys(LANGUAGE_LABELS).map((code) => (
                <option key={code} value={code}>
                  {LANGUAGE_LABELS[code]}
                </option>
              ))}
            </select>
            <button
              onClick={logout}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-700"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
