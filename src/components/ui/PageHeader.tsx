"use client";

import React from "react";

export interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  iconBg?: string;
  actions?: React.ReactNode;
  maxWidthClass?: string;
}

export function PageHeader({
  title,
  subtitle,
  icon,
  iconBg = "#FFE600",
  actions,
  maxWidthClass = "max-w-7xl",
}: PageHeaderProps) {
  return (
    <header className="sticky top-[63px] lg:top-0 z-30 bg-[#FFFDF5] border-b-[3px] border-black shadow-[0px_4px_0px_0px_#000]">
      <div
        className={`${maxWidthClass} mx-auto px-4 sm:px-6 lg:px-8 py-3 min-h-[72px] flex flex-wrap items-center justify-between gap-3`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {icon ? (
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-black shadow-[2px_2px_0px_0px_#000] text-black"
              style={{ backgroundColor: iconBg }}
              aria-hidden="true"
            >
              {icon}
            </div>
          ) : null}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-black uppercase tracking-tight text-black leading-tight">
              {title}
            </h1>
            {subtitle ? (
              <div className="text-xs font-bold text-slate-700 mt-0.5">
                {subtitle}
              </div>
            ) : null}
          </div>
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}

export default PageHeader;
