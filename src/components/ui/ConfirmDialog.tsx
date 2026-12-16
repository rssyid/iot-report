"use client";

import React from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import NeoModal from "./NeoModal";

export type ConfirmVariant = "danger" | "primary";
export type SecondaryActionVariant = "danger" | "primary" | "neutral";

export interface ConfirmSecondaryAction {
  label: string;
  onClick: () => void;
  variant?: SecondaryActionVariant;
  disabled?: boolean;
}

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  message: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  confirmVariant?: ConfirmVariant;
  onConfirm: () => void | Promise<void>;
  isLoading?: boolean;
  secondaryAction?: ConfirmSecondaryAction;
}

const LEDGER_HOVER_LIFT =
  "hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all";

const CONFIRM_VARIANT_CLASSES: Record<ConfirmVariant, string> = {
  danger: `bg-[#FFD1D1] text-black ${LEDGER_HOVER_LIFT}`,
  primary: `bg-[#00E599] text-black ${LEDGER_HOVER_LIFT}`,
};

const SECONDARY_VARIANT_CLASSES: Record<SecondaryActionVariant, string> = {
  danger: `bg-[#FFD1D1] text-black ${LEDGER_HOVER_LIFT}`,
  primary: `bg-[#00E599] text-black ${LEDGER_HOVER_LIFT}`,
  neutral: `bg-white text-black hover:bg-[#FFE600] ${LEDGER_HOVER_LIFT}`,
};

export function ConfirmDialog({
  isOpen,
  onClose,
  title,
  message,
  confirmLabel,
  cancelLabel = "Batal",
  confirmVariant = "danger",
  onConfirm,
  isLoading = false,
  secondaryAction,
}: ConfirmDialogProps) {
  const secondaryVariant = secondaryAction?.variant ?? "neutral";

  return (
    <NeoModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      icon={
        confirmVariant === "danger" ? (
          <AlertTriangle className="h-4 w-4 stroke-[2.5]" />
        ) : undefined
      }
      maxWidth="md"
      disableClose={isLoading}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="rounded-lg border-2 border-black bg-white hover:bg-[#FFE600] px-4 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none disabled:opacity-50 transition"
          >
            {cancelLabel}
          </button>
          {secondaryAction ? (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              disabled={isLoading || secondaryAction.disabled}
              className={`rounded-lg border-2 border-black px-4 py-2 text-xs font-black uppercase shadow-[2px_2px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none disabled:opacity-50 transition ${SECONDARY_VARIANT_CLASSES[secondaryVariant]}`}
            >
              {secondaryAction.label}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border-2 border-black px-4 py-2 text-xs font-black uppercase shadow-[2px_2px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none disabled:opacity-50 transition ${CONFIRM_VARIANT_CLASSES[confirmVariant]}`}
          >
            {isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin stroke-[2.5]" />
            ) : null}
            <span>{confirmLabel}</span>
          </button>
        </div>
      }
    >
      <div className="text-xs sm:text-sm font-bold text-black leading-relaxed">
        {message}
      </div>
    </NeoModal>
  );
}

export default ConfirmDialog;
