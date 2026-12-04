import React, { createContext, useContext, useEffect, useState } from "react";
import { apiRequest, setApiProfileId } from "../api/client";

const AppContext = createContext(undefined);

const VALID_PATHS = new Set([
  "/",
  "/login",
  "/register",
  "/dashboard",
  "/symptom-check",
  "/recovery",
  "/records",
  "/reports",
  "/medications",
  "/assistant",
  "/profile"
]);

function normalizePath(pathname) {
  if (!pathname || pathname === "/") return "/";
  const trimmed = pathname.replace(/\/+$/, "");
  return VALID_PATHS.has(trimmed) ? trimmed : "/dashboard";
}

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState(null);
  const [currentPath, setCurrentPath] = useState(() => normalizePath(window.location.pathname));
  const [language, setLanguageState] = useState("en");
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [agentMatchContext, setAgentMatchContext] = useState(null);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(normalizePath(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = (toPath, options = {}) => {
    const clean = normalizePath(toPath);
    if (options.agentMatchContext !== undefined) {
      setAgentMatchContext(options.agentMatchContext);
    }
    if (window.location.pathname !== clean) {
      window.history.pushState({}, "", clean);
    }
    setCurrentPath(clean);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const refreshAuth = async () => {
    try {
      const res = await apiRequest("/api/auth/me");
      if (res.authenticated && res.user) {
        setUser(res.user);
        setProfiles(res.profiles);
        const nextId = res.activeProfileId || res.profiles[0]?.id || null;
        setActiveProfileId(nextId);
        setApiProfileId(nextId);
        setLanguageState(res.user.preferredLanguage || "en");

        const pathNow = normalizePath(window.location.pathname);
        if (pathNow === "/" || pathNow === "/login" || pathNow === "/register") {
          window.history.replaceState({}, "", "/dashboard");
          setCurrentPath("/dashboard");
        }
      } else {
        setUser(null);
        setProfiles([]);
        setActiveProfileId(null);
        setApiProfileId(null);
        const pathNow = normalizePath(window.location.pathname);
        if (pathNow !== "/login" && pathNow !== "/register") {
          window.history.replaceState({}, "", "/login");
          setCurrentPath("/login");
        }
      }
    } catch {
      setUser(null);
    } finally {
      setLoadingAuth(false);
    }
  };

  useEffect(() => {
    refreshAuth();
  }, []);

  const switchProfile = async (profileId) => {
    await apiRequest("/api/auth/profiles/switch", {
      method: "POST",
      body: JSON.stringify({ profileId })
    });
    setActiveProfileId(profileId);
    setApiProfileId(profileId);
    await refreshAuth();
  };

  const setLanguage = async (lang) => {
    setLanguageState(lang);
    if (user) {
      await apiRequest("/api/auth/preferences", {
        method: "PATCH",
        body: JSON.stringify({ preferredLanguage: lang })
      }).catch(() => undefined);
    }
  };

  const loginDemo = async () => {
    const res = await apiRequest("/api/auth/demo", { method: "POST" });
    setUser(res.user);
    setProfiles(res.profiles);
    setActiveProfileId(res.activeProfileId);
    setApiProfileId(res.activeProfileId);
    setLanguageState(res.user.preferredLanguage || "en");
    navigate("/dashboard");
  };

  const logout = async () => {
    await apiRequest("/api/auth/logout", { method: "POST" });
    setUser(null);
    setProfiles([]);
    setActiveProfileId(null);
    setApiProfileId(null);
    navigate("/login");
  };

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) || profiles[0] || null;

  return (
    <AppContext.Provider
      value={{
        user,
        profiles,
        activeProfile,
        currentPath,
        language,
        loadingAuth,
        agentMatchContext,
        setAgentMatchContext,
        navigate,
        setLanguage,
        refreshAuth,
        switchProfile,
        loginDemo,
        logout
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
