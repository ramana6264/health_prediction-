import React from "react";
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert } from "lucide-react";

export function UrgencyBadge({ level, label }) {
  const styles = {
    1: {
      cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
      fallback: "Level 1: General Self-Care",
      Icon: CheckCircle2
    },
    2: {
      cls: "bg-amber-50 text-amber-800 border-amber-200",
      fallback: "Level 2: Medical Consultation Recommended",
      Icon: Clock
    },
    3: {
      cls: "bg-orange-50 text-orange-800 border-orange-300",
      fallback: "Level 3: Urgent Medical Assessment",
      Icon: AlertTriangle
    },
    4: {
      cls: "bg-rose-50 text-rose-800 border-rose-300",
      fallback: "Level 4: Medical Emergency",
      Icon: ShieldAlert
    }
  };

  const cfg = styles[level] || styles[1];
  const Icon = cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${cfg.cls}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {label || cfg.fallback}
    </span>
  );
}
