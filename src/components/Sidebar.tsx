"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CloudRain,
  Waves,
  FileText,
  Settings,
  Map,
  Database,
  ChevronDown,
  Menu,
  X,
  Radio,
  Sparkles,
  RefreshCw,
  MapPin,
  Layers,
  Sliders,
  Code2,
  Clock,
  Activity,
  ClipboardCheck,
  MessageSquare,
} from "lucide-react";

type SubMenuItem = {
  title: string;
  href: string;
  icon: React.ElementType;
};

type MenuItem = {
  title: string;
  icon: React.ElementType;
  color: string;
  href?: string;
  subMenus?: SubMenuItem[];
};

const navigationConfig: MenuItem[] = [
  {
    title: "Curah hujan",
    icon: CloudRain,
    color: "#93C5FD", // blue
    subMenus: [
      { title: "Data curah hujan", href: "/rainfall/data", icon: Database },
      { title: "Peta curah hujan", href: "/rainfall/map", icon: Map },
    ],
  },
  {
    title: "TMAT",
    icon: Waves,
    color: "#86EFAC", // green
    subMenus: [
      { title: "Data TMAT", href: "/tmat/data", icon: Database },
      { title: "Peta TMAT", href: "/tmat/map", icon: Map },
    ],
  },
  {
    title: "Laporan",
    icon: FileText,
    color: "#FBCFE8", // pink
    subMenus: [
      { title: "Laporan IoT", href: "/report/iot", icon: Database },
      { title: "Akurasi TMAT", href: "/report/tmat-accuracy", icon: Activity },
      { title: "Kelengkapan IoT", href: "/report/iot-completeness", icon: ClipboardCheck },
      { title: "Laporan Harian WA", href: "/report/whatsapp-daily", icon: MessageSquare },
    ],
  },
  {
    title: "Dokumentasi API",
    icon: Code2,
    color: "#C7D2FE", // indigo
    href: "/api-docs",
  },
  {
    title: "Pengaturan",
    icon: Settings,
    color: "#FED7AA", // orange
    subMenus: [
      { title: "Sinkronisasi data", href: "/setting/sync", icon: RefreshCw },
      { title: "Koordinat stasiun", href: "/setting/stations", icon: MapPin },
      { title: "Perangkat TMAT", href: "/setting/tmat-devices", icon: Radio },
      { title: "Batas GeoJSON", href: "/setting/boundaries", icon: Layers },
      { title: "Konfigurasi sistem", href: "/setting/config", icon: Sliders },
    ],
  },
];

interface SystemStatus {
  database: string;
  ombrometer: {
    activeStations: number;
    lastSyncAt: string | null;
    lastSyncStatus: string | null;
    latestDataDate: string | null;
  };
  tmat: {
    activeDevices: number;
    lastSyncAt: string | null;
    lastSyncStatus: string | null;
    latestDataDate: string | null;
    latestDataHour: number | null;
  };
}

function formatSyncTime(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "-";
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  } catch {
    return "-";
  }
}

type StatusState = "loading" | "connected" | "error";

const statusBadgeConfig: Record<
  StatusState,
  { label: string; className: string }
> = {
  loading: {
    label: "Memeriksa...",
    className: "bg-[#FEF08A] text-black",
  },
  connected: {
    label: "Terhubung",
    className: "bg-[#86EFAC] text-black",
  },
  error: {
    label: "Terputus",
    className: "bg-[#FFD1D1] text-black",
  },
};

function isSubPathActive(pathname: string, href: string): boolean {
  if (href === "/rainfall/data") {
    return (
      pathname === "/" ||
      pathname === "/rainfall" ||
      pathname === "/rainfall/data"
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function getActiveSectionsForPath(pathname: string): Record<string, boolean> {
  const sections: Record<string, boolean> = {};
  for (const item of navigationConfig) {
    if (item.subMenus) {
      sections[item.title] = item.subMenus.some((sub) =>
        isSubPathActive(pathname, sub.href)
      );
    }
  }
  return sections;
}

export default function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [statusData, setStatusData] = useState<SystemStatus | null>(null);
  const [statusState, setStatusState] = useState<StatusState>("loading");
  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);

  const fetchStatus = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    try {
      const res = await fetch(`/api/system/status?_t=${Date.now()}`, {
        cache: "no-store",
        headers: {
          "Pragma": "no-cache",
          "Cache-Control": "no-cache",
        },
      });
      if (!res.ok) {
        if (isMountedRef.current && requestId === requestIdRef.current) {
          setStatusState("error");
          setStatusData(null);
        }
        return;
      }

      const json: SystemStatus = await res.json();
      if (!isMountedRef.current || requestId !== requestIdRef.current) return;

      if (json?.database !== "CONNECTED") {
        setStatusState("error");
        setStatusData(null);
        return;
      }

      setStatusData(json);
      setStatusState("connected");
    } catch (err) {
      console.error("Failed to fetch system status:", err);
      if (isMountedRef.current && requestId === requestIdRef.current) {
        setStatusState("error");
        setStatusData(null);
      }
    }
  }, []);

  const handleRetryStatus = useCallback(() => {
    setStatusState("loading");
    void fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    isMountedRef.current = true;
    void fetchStatus();
    const interval = setInterval(() => {
      if (document.visibilityState !== "hidden") {
        void fetchStatus();
      }
    }, 15000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void fetchStatus();
      }
    };

    const handleSyncComplete = () => {
      void fetchStatus();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("iot:sync-complete", handleSyncComplete);

    return () => {
      isMountedRef.current = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("iot:sync-complete", handleSyncComplete);
    };
  }, [fetchStatus]);

  // Auto-expand sections that contain active route
  const isSubActive = (href: string) => isSubPathActive(pathname, href);

  const isMenuSectionActive = (item: MenuItem) => {
    if (item.href) return pathname.startsWith(item.href);
    return item.subMenus?.some((sub) => isSubActive(sub.href)) ?? false;
  };

  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() =>
    getActiveSectionsForPath(pathname)
  );

  useEffect(() => {
    setOpenSections((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const item of navigationConfig) {
        if (
          item.subMenus &&
          item.subMenus.some((sub) => isSubPathActive(pathname, sub.href))
        ) {
          if (!next[item.title]) {
            next[item.title] = true;
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [pathname]);

  const toggleSection = (title: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [title]: !prev[title],
    }));
  };

  return (
    <>
      {/* Mobile Hamburger Toggle Bar */}
      <div className="lg:hidden sticky top-0 z-40 flex items-center justify-between bg-[#FFFDF5] border-b-[3px] border-black px-4 py-3 shadow-[0px_3px_0px_0px_#000]">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FFE600] border-2 border-black font-black text-black shadow-[2px_2px_0px_0px_#000]">
            <Radio className="h-5 w-5" />
          </div>
          <span className="font-black text-base uppercase tracking-tight text-black">
            Telemetri IoT
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label={mobileOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
          aria-expanded={mobileOpen}
          className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-black bg-white text-black font-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-[60] w-72 bg-[#FFFDF5] border-r-[3px] border-black flex flex-col justify-between shadow-[4px_0px_0px_0px_#000] transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex flex-col h-full overflow-y-auto">
          {/* Logo / Brand Header */}
          <div className="p-5 border-b-[3px] border-black bg-[#FFE600]">
            <Link
              href="/rainfall/data"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-3 group"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-black text-[#FFE600] border-2 border-black shadow-[3px_3px_0px_0px_#000] group-hover:translate-x-[1px] group-hover:translate-y-[1px] transition">
                <CloudRain className="h-6 w-6 stroke-[2.5]" />
              </div>
              <div>
                <div className="font-black text-lg tracking-tight text-black uppercase leading-none">
                  IoT PORTAL
                </div>
                <div className="text-[10px] font-black uppercase text-black/70 tracking-widest mt-1">
                  Sistem telemetri GIS
                </div>
              </div>
            </Link>
          </div>

          {/* Navigation Menu */}
          <nav aria-label="Navigasi utama" className="p-4 space-y-3 flex-1">
            {navigationConfig.map((item) => {
              const isSectionActive = isMenuSectionActive(item);
              const isOpen = openSections[item.title] ?? false;

              // Standalone item (e.g. API Docs)
              if (item.href) {
                const active = pathname.startsWith(item.href);
                const IconComponent = item.icon;
                return (
                  <Link
                    key={item.title}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border-2 border-black text-xs font-black uppercase tracking-wider transition ${
                      active
                        ? "bg-[#FFE600] shadow-[3px_3px_0px_0px_#000] translate-x-[-1px] translate-y-[-1px]"
                        : "bg-white hover:bg-slate-100 shadow-[2px_2px_0px_0px_#000]"
                    }`}
                  >
                    <div
                      className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-black"
                      style={{ backgroundColor: item.color }}
                    >
                      <IconComponent className="h-4 w-4 text-black stroke-[2.5]" />
                    </div>
                    <span>{item.title}</span>
                  </Link>
                );
              }

              // Menu with sub-items
              const IconComponent = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border-2 border-black bg-white shadow-[3px_3px_0px_0px_#000] overflow-hidden"
                >
                  {/* Menu Main Button */}
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleSection(item.title)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-black uppercase tracking-wider transition ${
                      isSectionActive ? "bg-[#FFF385]" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-black"
                        style={{ backgroundColor: item.color }}
                      >
                        <IconComponent className="h-4 w-4 text-black stroke-[2.5]" />
                      </div>
                      <span className="text-black font-black">{item.title}</span>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 text-black stroke-[2.5] transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {/* Sub-menu items */}
                  {isOpen && item.subMenus && (
                    <div className="border-t-2 border-black bg-[#FBF8F3] p-1.5 space-y-1">
                      {item.subMenus.map((sub) => {
                        const active = isSubActive(sub.href);
                        const SubIcon = sub.icon;
                        return (
                          <Link
                            key={sub.title}
                            href={sub.href}
                            aria-current={active ? "page" : undefined}
                            onClick={() => setMobileOpen(false)}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-bold transition border-2 ${
                              active
                                ? "bg-[#FFE600] border-black text-black font-black shadow-[2px_2px_0px_0px_#000] translate-x-[-1px] translate-y-[-1px]"
                                : "border-transparent text-slate-800 hover:border-black hover:bg-white"
                            }`}
                          >
                            <SubIcon className="h-3.5 w-3.5 shrink-0 stroke-[2.5]" />
                            <span className="truncate">{sub.title}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Footer Info Box */}
          <div className="p-3.5 border-t-[3px] border-black bg-[#F4F0EA]">
            <div
              aria-live="polite"
              className="rounded-xl border-2 border-black bg-[#E9D5FF] p-2.5 text-xs font-black shadow-[3px_3px_0px_0px_#000] space-y-2"
            >
              <div className="flex items-center justify-between uppercase text-black border-b border-black/15 pb-1">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-black" />
                  Status sistem
                </div>
                <span
                  className={`${statusBadgeConfig[statusState].className} border border-black px-1.5 py-0.5 rounded text-[11px] font-black tracking-wider`}
                >
                  {statusBadgeConfig[statusState].label}
                </span>
              </div>

              {statusState === "error" && (
                <div className="flex items-center justify-between gap-2 bg-[#FFD1D1]/70 rounded-lg px-2 py-1.5 border border-black/40 text-[10px]">
                  <span className="font-bold text-black">
                    Status sistem belum bisa dimuat
                  </span>
                  <button
                    type="button"
                    onClick={handleRetryStatus}
                    className="shrink-0 px-2 py-0.5 rounded border border-black bg-white hover:bg-[#FFE600] text-[10px] font-black text-black uppercase tracking-wide transition cursor-pointer"
                  >
                    Coba lagi
                  </button>
                </div>
              )}

              {/* Ombrometer (CH) Card */}
              <div className="bg-white/80 rounded-lg p-2 border border-black/30 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1 text-slate-800 font-bold">
                    <CloudRain className="h-3 w-3 text-sky-700" />
                    Ombrometer:
                  </span>
                  <span className="font-mono font-black text-black">
                    {statusState === "connected" && statusData
                      ? `${statusData.ombrometer.activeStations} Aktif`
                      : "--"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-700 font-semibold pt-0.5 border-t border-black/10">
                  <span className="flex items-center gap-1 text-slate-700">
                    <Clock className="h-2.5 w-2.5" />
                    Sinkron terakhir:
                  </span>
                  <span
                    className="font-mono text-black font-bold"
                    title={
                      statusState === "connected" && statusData
                        ? `Data terbaru: ${statusData.ombrometer.latestDataDate || "-"}`
                        : undefined
                    }
                  >
                    {statusState === "connected" && statusData
                      ? formatSyncTime(statusData.ombrometer.lastSyncAt)
                      : "--"}
                  </span>
                </div>
              </div>

              {/* TMAT (Sensor) Card */}
              <div className="bg-white/80 rounded-lg p-2 border border-black/30 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1 text-slate-800 font-bold">
                    <Radio className="h-3 w-3 text-emerald-700" />
                    TMAT (sensor):
                  </span>
                  <span className="font-mono font-black text-black">
                    {statusState === "connected" && statusData
                      ? `${statusData.tmat.activeDevices} Aktif`
                      : "--"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-700 font-semibold pt-0.5 border-t border-black/10">
                  <span className="flex items-center gap-1 text-slate-700">
                    <Clock className="h-2.5 w-2.5" />
                    Sinkron terakhir:
                  </span>
                  <span
                    className="font-mono text-black font-bold"
                    title={
                      statusState === "connected" && statusData
                        ? `Data terbaru: ${statusData.tmat.latestDataDate || "-"} Jam ${statusData.tmat.latestDataHour ?? 0}:00`
                        : undefined
                    }
                  >
                    {statusState === "connected" && statusData
                      ? formatSyncTime(statusData.tmat.lastSyncAt)
                      : "--"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
