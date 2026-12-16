"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

export type InlineAlertVariant = "error" | "success" | "warning" | "info";

export interface InlineAlertAction {
  label: string;
  onClick: () => void;
}

export interface InlineAlertProps {
  variant?: InlineAlertVariant;
  title?: React.ReactNode;
  message: React.ReactNode;
  action?: InlineAlertAction;
  onDismiss?: () => void;
  className?: string;
}

const VARIANT_BG: Record<InlineAlertVariant, string> = {
  error: "bg-[#FFD1D1]",
  success: "bg-[#86EFAC]",
  warning: "bg-[#FFF385]",
  info: "bg-[#93C5FD]",
};

const VARIANT_ICON: Record<InlineAlertVariant, React.ReactNode> = {
  error: (
    <AlertTriangle
      className="h-4 w-4 shrink-0 text-black stroke-[2.5] mt-0.5"
      aria-hidden="true"
    />
  ),
  success: (
    <CheckCircle2
      className="h-4 w-4 shrink-0 text-black stroke-[2.5] mt-0.5"
      aria-hidden="true"
    />
  ),
  warning: (
    <AlertTriangle
      className="h-4 w-4 shrink-0 text-black stroke-[2.5] mt-0.5"
      aria-hidden="true"
    />
  ),
  info: (
    <Info
      className="h-4 w-4 shrink-0 text-black stroke-[2.5] mt-0.5"
      aria-hidden="true"
    />
  ),
};

export function InlineAlert({
  variant = "error",
  title,
  message,
  action,
  onDismiss,
  className = "",
}: InlineAlertProps) {
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      aria-live={variant === "error" ? "assertive" : "polite"}
      className={`${VARIANT_BG[variant]} text-black rounded-lg border-2 border-black p-3.5 text-xs font-bold shadow-[3px_3px_0px_0px_#000] flex items-start justify-between gap-3 ${className}`.trim()}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        {VARIANT_ICON[variant]}
        <div className="min-w-0 flex-1">
          {title ? (
            <div className="font-black uppercase tracking-tight text-black mb-0.5">
              {title}
            </div>
          ) : null}
          <div className="text-black leading-relaxed">{message}</div>
        </div>
      </div>

      {action || onDismiss ? (
        <div className="flex items-center gap-2 shrink-0">
          {action ? (
            <button
              type="button"
              onClick={action.onClick}
              className="border-2 border-black bg-white hover:bg-[#FFE600] px-2.5 py-1 rounded-md text-xs font-black uppercase text-black transition"
            >
              {action.label}
            </button>
          ) : null}
          {onDismiss ? (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Tutup pemberitahuan"
              className="flex h-6 w-6 items-center justify-center rounded-md border-2 border-black bg-white text-black hover:bg-[#FF6BB5] transition"
            >
              <X className="h-3.5 w-3.5 stroke-[2.5]" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default InlineAlert;
