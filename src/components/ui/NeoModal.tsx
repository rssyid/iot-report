"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

export type NeoModalMaxWidth = "sm" | "md" | "lg" | "xl" | "2xl";

export interface NeoModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  icon?: React.ReactNode;
  headerBg?: string;
  maxWidth?: NeoModalMaxWidth;
  disableClose?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const MAX_WIDTH_CLASSES: Record<NeoModalMaxWidth, string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
};

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) =>
      (el.offsetParent !== null || el.getClientRects().length > 0) &&
      window.getComputedStyle(el).visibility !== "hidden" &&
      el.getAttribute("aria-hidden") !== "true"
  );
}

export function NeoModal({
  isOpen,
  onClose,
  title,
  icon,
  headerBg = "#FFE600",
  maxWidth = "xl",
  disableClose = false,
  footer,
  children,
}: NeoModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Capture trigger focus on open and restore it on close
  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const container = dialogRef.current;
    if (container && !container.contains(document.activeElement)) {
      const focusables = getFocusableElements(container);
      (focusables[0] ?? container).focus();
    }

    return () => {
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected && typeof prev.focus === "function") {
        prev.focus();
      }
    };
  }, [isOpen]);

  // Trap Tab navigation and handle Escape while open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!disableClose) {
          e.preventDefault();
          onCloseRef.current();
        }
        return;
      }

      if (e.key !== "Tab") return;

      const container = dialogRef.current;
      if (!container) return;

      const focusables = getFocusableElements(container);
      if (focusables.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (e.shiftKey) {
        if (active === first || !container.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !container.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, disableClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !disableClose) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`w-full ${MAX_WIDTH_CLASSES[maxWidth]} rounded-xl bg-[#FFFDF5] border-[3px] border-black shadow-[10px_10px_0px_0px_#000] overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-black focus-visible:outline-offset-2`}
      >
        <div
          className="border-b-[3px] border-black px-5 py-3.5 flex items-center justify-between gap-3"
          style={{ backgroundColor: headerBg }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {icon ? (
              <div className="shrink-0 text-black" aria-hidden="true">
                {icon}
              </div>
            ) : null}
            <h2
              id={titleId}
              className="text-sm sm:text-base font-black uppercase tracking-tight text-black truncate"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={disableClose}
            aria-label="Tutup dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-white text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#FF6BB5] disabled:opacity-50 disabled:hover:bg-white active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none transition"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>

        <div className="p-5 max-h-[75vh] overflow-y-auto">{children}</div>

        {footer ? (
          <div className="border-t-[3px] border-black px-5 py-3.5 bg-[#F4F0EA]">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default NeoModal;
