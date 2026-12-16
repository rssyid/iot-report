import React from "react";

export interface PanelCardProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  headerBg?: string;
  noPadding?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function PanelCard({
  title,
  subtitle,
  icon,
  actions,
  headerBg = "#FFFDF5",
  noPadding = false,
  className = "",
  children,
}: PanelCardProps) {
  const hasHeader = Boolean(title || actions);

  return (
    <section
      className={`rounded-xl bg-[#FFFDF5] border-[3px] border-black shadow-[6px_6px_0px_0px_#000] overflow-hidden ${className}`.trim()}
    >
      {hasHeader ? (
        <div
          className="border-b-2 border-black px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
          style={{ backgroundColor: headerBg }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {icon ? (
              <div className="shrink-0 text-black" aria-hidden="true">
                {icon}
              </div>
            ) : null}
            <div className="min-w-0">
              {title ? (
                <h2 className="text-sm font-black uppercase tracking-tight text-black leading-tight">
                  {title}
                </h2>
              ) : null}
              {subtitle ? (
                <div className="text-xs font-bold text-slate-700 mt-0.5">
                  {subtitle}
                </div>
              ) : null}
            </div>
          </div>
          {actions ? (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {actions}
            </div>
          ) : null}
        </div>
      ) : null}
      <div className={noPadding ? undefined : "p-5"}>{children}</div>
    </section>
  );
}

export default PanelCard;
