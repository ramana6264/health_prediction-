import React from "react";
import { AppProvider, useApp } from "./context/AppContext";
import { Layout } from "./components/Layout";
import { AuthPage } from "./pages/AuthPage";
import { DashboardPage } from "./pages/DashboardPage";
import { SymptomAssessmentPage } from "./pages/SymptomAssessmentPage";
import { RecoveryPage } from "./pages/RecoveryPage";
import { RecordsPage } from "./pages/RecordsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { MedicationsPage } from "./pages/MedicationsPage";
import { ChatbotPage } from "./pages/ChatbotPage";
import { ProfilePage } from "./pages/ProfilePage";

function RouteView() {
  const { user, activeProfile, currentPath, loadingAuth } = useApp();

  if (loadingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        Loading ArogyaSense AI...
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const renderPage = () => {
    switch (currentPath) {
      case "/symptom-check":
        return <SymptomAssessmentPage />;
      case "/recovery":
        return <RecoveryPage />;
      case "/records":
        return <RecordsPage />;
      case "/reports":
        return <ReportsPage />;
      case "/medications":
        return <MedicationsPage />;
      case "/assistant":
        return <ChatbotPage />;
      case "/profile":
        return <ProfilePage />;
      case "/dashboard":
      default:
        return <DashboardPage />;
    }
  };

  return (
    <Layout>
      <React.Fragment key={`${user.id}-${activeProfile?.id || "none"}`}>
        {renderPage()}
      </React.Fragment>
    </Layout>
  );
}

export function App() {
  return (
    <AppProvider>
      <RouteView />
    </AppProvider>
  );
}
