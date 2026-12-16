"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ChevronDown, ChevronUp, Compass, Layers, MapPin } from "lucide-react";

export type TmatZonasiKey =
  | "Banjir"
  | "Tergenang"
  | "A Tergenang"
  | "Normal"
  | "A Kering"
  | "Kering"
  | "Tanpa Data";

export type TmatDevice = {
  id: string | number;
  companyCode: string;
  deviceId: string;
  deviceName: string;
  estate: string;
  block: string;
  latitude: number | string | null;
  longitude: number | string | null;
  active: boolean;
  firstSeenAt?: string | null;
  lastSeenAt?: string | null;
  latestDate?: string | null;
  latestHour?: number | null;
  latestTmat?: number | string | null;
  latestBattery?: number | string | null;
  latestSignal?: number | string | null;
  latestCh?: number | string | null;
};

export type TmatZoneStyle = {
  key: TmatZonasiKey;
  label: string;
  range: string;
  bg: string;
  text: string;
};

export const TMAT_ZONATION_LEVELS: TmatZoneStyle[] = [
  { key: "Banjir", label: "Banjir", range: "Di bawah 0 cm", bg: "#000000", text: "#FFFFFF" },
  { key: "Tergenang", label: "Tergenang", range: "0 sampai 40 cm", bg: "#2563EB", text: "#FFFFFF" },
  { key: "A Tergenang", label: "A Tergenang", range: "41 sampai 45 cm", bg: "#06B6D4", text: "#000000" },
  { key: "Normal", label: "Normal", range: "46 sampai 60 cm", bg: "#4D7C0F", text: "#FFFFFF" },
  { key: "A Kering", label: "A Kering", range: "61 sampai 65 cm", bg: "#FFE600", text: "#000000" },
  { key: "Kering", label: "Kering", range: "Di atas 65 cm", bg: "#DC2626", text: "#FFFFFF" },
  { key: "Tanpa Data", label: "Belum ada data", range: "Kosong", bg: "#94A3B8", text: "#000000" },
];

function getTmatZoneStyle(val: number | string | null | undefined): TmatZoneStyle {
  if (val === null || val === undefined || String(val).trim() === "") {
    return TMAT_ZONATION_LEVELS[6];
  }
  const num = Number(val);
  if (!Number.isFinite(num)) {
    return TMAT_ZONATION_LEVELS[6];
  }
  if (num < 0) return TMAT_ZONATION_LEVELS[0];
  if (num >= 0 && num <= 40) return TMAT_ZONATION_LEVELS[1];
  if (num > 40 && num <= 45) return TMAT_ZONATION_LEVELS[2];
  if (num > 45 && num <= 60) return TMAT_ZONATION_LEVELS[3];
  if (num > 60 && num <= 65) return TMAT_ZONATION_LEVELS[4];
  return TMAT_ZONATION_LEVELS[5];
}

function isValidCoordinate(lat: unknown, lng: unknown): boolean {
  return (
    lat !== null &&
    lat !== undefined &&
    String(lat).trim() !== "" &&
    lng !== null &&
    lng !== undefined &&
    String(lng).trim() !== "" &&
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lng))
  );
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateTimeLabel(
  latestDate?: string | null,
  latestHour?: number | null
): string {
  if (!latestDate) return "-";
  const datePart = String(latestDate).slice(0, 10);
  if (latestHour === null || latestHour === undefined || !Number.isFinite(Number(latestHour))) {
    return datePart;
  }
  const hourStr = String(Number(latestHour)).padStart(2, "0");
  return `${datePart} ${hourStr}:00`;
}

type TmatMapProps = {
  devices: TmatDevice[];
  boundaryGeojson: any | null;
  selectedCompany: string;
  basemap: "osm" | "satellite" | "positron";
  showBoundary: boolean;
};

export default function TmatMap({
  devices,
  boundaryGeojson,
  selectedCompany,
  basemap,
  showBoundary,
}: TmatMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const boundaryLayerRef = useRef<L.GeoJSON | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const devicesRef = useRef<TmatDevice[]>(devices);
  devicesRef.current = devices;
  const fittedContextRef = useRef<string | null>(null);

  const [isLegendOpen, setIsLegendOpen] = useState(true);

  const validDevices = devices.filter((d) =>
    isValidCoordinate(d.latitude, d.longitude)
  );

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [-0.2, 109.7],
        zoom: 10,
        zoomControl: false,
      });

      L.control.zoom({ position: "topright" }).addTo(map);
      map.attributionControl.setPosition("bottomleft");
      mapInstanceRef.current = map;
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Update Basemap Tile Layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    let tileUrl = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
    let attribution =
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

    if (basemap === "satellite") {
      tileUrl =
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
      attribution = "Tiles &copy; Esri - Source: Esri, Maxar, Earthstar Geographics";
    } else if (basemap === "positron") {
      tileUrl = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
      attribution = '&copy; <a href="https://carto.com/">CARTO</a>';
    }

    const tileLayer = L.tileLayer(tileUrl, {
      maxZoom: 19,
      attribution,
    }).addTo(map);

    tileLayerRef.current = tileLayer;
  }, [basemap]);

  // Update Optional Company Boundary Layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (boundaryLayerRef.current) {
      map.removeLayer(boundaryLayerRef.current);
      boundaryLayerRef.current = null;
    }

    if (showBoundary && boundaryGeojson) {
      try {
        const boundaryLayer = L.geoJSON(boundaryGeojson, {
          style: {
            color: "#000000",
            weight: 3.5,
            dashArray: "6, 6",
            fillColor: "transparent",
            fillOpacity: 0,
          },
        }).addTo(map);

        boundaryLayer.bindTooltip(
          `Batas wilayah: ${escapeHtml(selectedCompany)}`,
          {
            sticky: true,
            className: "neobrutalism-tooltip",
          }
        );

        boundaryLayerRef.current = boundaryLayer;
      } catch (err) {
        console.error("Error rendering TMAT boundary geojson:", err);
      }
    }
  }, [boundaryGeojson, showBoundary, selectedCompany]);

  // Fit bounds once per company/boundary context (including async first load, never on zonasi filter or layer toggles)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const contextKey = `${selectedCompany}:${Boolean(boundaryGeojson)}`;
    if (fittedContextRef.current === contextKey) return;

    if (boundaryGeojson) {
      try {
        const bounds = L.geoJSON(boundaryGeojson).getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [35, 35], maxZoom: 14 });
          fittedContextRef.current = contextKey;
          return;
        }
      } catch (err) {
        console.error("Error fitting TMAT boundary bounds:", err);
      }
    }

    const validDevices = devices.filter((d) =>
      isValidCoordinate(d.latitude, d.longitude)
    );
    if (validDevices.length > 0) {
      const bounds = L.latLngBounds(
        validDevices.map((d) => L.latLng(Number(d.latitude), Number(d.longitude)))
      );
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
        fittedContextRef.current = contextKey;
      }
    }
  }, [selectedCompany, boundaryGeojson, devices]);

  // Update TMAT Device Markers Layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (markersLayerRef.current) {
      map.removeLayer(markersLayerRef.current);
      markersLayerRef.current = null;
    }

    const markersGroup = L.layerGroup();
    const validDevices = devices.filter((d) =>
      isValidCoordinate(d.latitude, d.longitude)
    );

    validDevices.forEach((d) => {
      const latNum = Number(d.latitude);
      const lngNum = Number(d.longitude);
      const zone = getTmatZoneStyle(d.latestTmat);

      const hasTmat =
        d.latestTmat !== null &&
        d.latestTmat !== undefined &&
        String(d.latestTmat).trim() !== "" &&
        Number.isFinite(Number(d.latestTmat));

      const tmatText = hasTmat ? `${Number(d.latestTmat).toFixed(1)} cm` : "Belum ada data";
      const batteryText =
        d.latestBattery !== null &&
        d.latestBattery !== undefined &&
        String(d.latestBattery).trim() !== ""
          ? `${escapeHtml(d.latestBattery)}%`
          : "-";
      const signalText =
        d.latestSignal !== null &&
        d.latestSignal !== undefined &&
        String(d.latestSignal).trim() !== ""
          ? escapeHtml(d.latestSignal)
          : "-";
      const timeText = escapeHtml(formatDateTimeLabel(d.latestDate, d.latestHour));

      const markerHtml = `
        <div class="relative flex flex-col items-center group cursor-pointer">
          <div class="flex items-center gap-1 px-2 py-1 rounded border-2 border-black font-black text-[11px] whitespace-nowrap shadow-[3px_3px_0px_0px_#000] hover:scale-110 transition duration-150"
               style="background-color: ${zone.bg}; color: ${zone.text};">
            <span>${escapeHtml(tmatText)}</span>
          </div>
          <div class="w-1.5 h-2 bg-black"></div>
          <div class="w-2.5 h-1 bg-black rounded shadow-[1px_1px_0px_0px_rgba(0,0,0,0.5)]"></div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: "custom-tmat-icon",
        html: markerHtml,
        iconSize: [84, 38],
        iconAnchor: [42, 35],
        popupAnchor: [0, -32],
      });

      const marker = L.marker([latNum, lngNum], { icon: customIcon });

      const popupHtml = `
        <div style="font-family: inherit; font-size: 12px; color: #000; min-width: 225px; padding: 2px;">
          <div style="font-weight: 900; text-transform: uppercase; font-size: 14px; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 6px; display: flex; justify-content: space-between; align-items: center; gap: 8px;">
            <span>${escapeHtml(d.deviceName)} <span style="font-size: 10px; font-weight: 700; color: #334155;">(${escapeHtml(d.deviceId)})</span></span>
            <span style="background: ${zone.bg}; color: ${zone.text}; padding: 2px 6px; border: 1.5px solid #000; border-radius: 4px; font-size: 10px; white-space: nowrap;">${escapeHtml(tmatText)}</span>
          </div>
          <div style="margin-bottom: 3px;"><strong>Perusahaan:</strong> ${escapeHtml(d.companyCode)}</div>
          <div style="margin-bottom: 3px;"><strong>Estate dan blok:</strong> ${escapeHtml(d.estate)} / ${escapeHtml(d.block)}</div>
          <div style="margin-bottom: 3px;"><strong>Zona TMAT:</strong> ${escapeHtml(zone.label)} (${escapeHtml(zone.range)})</div>
          <div style="margin-bottom: 3px;"><strong>Waktu data:</strong> ${timeText}</div>
          <div style="margin-bottom: 3px;"><strong>Baterai dan sinyal:</strong> ${batteryText} / ${signalText}</div>
          <div style="margin-top: 5px; padding-top: 4px; border-top: 1px dashed #cbd5e1; font-size: 11px; color: #334155; font-family: monospace;">
            <strong>Koordinat:</strong> ${latNum.toFixed(6)}, ${lngNum.toFixed(6)}
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml, { className: "neobrutalism-popup" });
      markersGroup.addLayer(marker);
    });

    markersGroup.addTo(map);
    markersLayerRef.current = markersGroup;
  }, [devices]);

  const handleResetZoom = () => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (boundaryLayerRef.current && boundaryLayerRef.current.getBounds().isValid()) {
      map.fitBounds(boundaryLayerRef.current.getBounds(), {
        padding: [35, 35],
        maxZoom: 14,
      });
      return;
    }

    if (boundaryGeojson) {
      try {
        const bounds = L.geoJSON(boundaryGeojson).getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [35, 35], maxZoom: 14 });
          return;
        }
      } catch (err) {
        console.error("Error resetting TMAT boundary zoom:", err);
      }
    }

    const validDevices = devices.filter((d) =>
      isValidCoordinate(d.latitude, d.longitude)
    );
    if (validDevices.length > 0) {
      const bounds = L.latLngBounds(
        validDevices.map((d) => L.latLng(Number(d.latitude), Number(d.longitude)))
      );
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
      }
    }
  };

  return (
    <div className="relative w-full h-[600px] rounded-xl border-[3px] border-black shadow-[6px_6px_0px_0px_#000] overflow-hidden bg-slate-100">
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      {/* Top Left Manual Fokus Wilayah Button */}
      <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
        <button
          type="button"
          onClick={handleResetZoom}
          disabled={validDevices.length === 0}
          title={
            validDevices.length === 0
              ? "Belum ada sensor TMAT berkoordinat untuk difokuskan"
              : "Arahkan peta ke wilayah atau sebaran sensor TMAT"
          }
          className="flex items-center gap-1.5 bg-white border-2 border-black px-3 py-1.5 rounded-lg shadow-[3px_3px_0px_0px_#000] text-xs font-black uppercase text-black hover:bg-[#FFE600] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[1px_1px_0px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:translate-x-0 disabled:hover:translate-y-0 disabled:hover:shadow-[3px_3px_0px_0px_#000]"
        >
          <Compass className="h-3.5 w-3.5 stroke-[2.5]" />
          Fokus wilayah
        </button>
      </div>

      {/* Empty State Overlay when 0 valid device coordinates exist */}
      {validDevices.length === 0 && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4">
          <div className="pointer-events-auto max-w-md w-full rounded-xl bg-[#FFFDF5] border-[3px] border-black shadow-[6px_6px_0px_0px_#000] p-5 text-center space-y-3">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#86EFAC] border-2 border-black shadow-[3px_3px_0px_0px_#000]">
              <MapPin className="h-5 w-5 text-black stroke-[2.5]" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-black uppercase text-black">
                Koordinat sensor TMAT belum ada
              </h3>
              <p className="text-xs font-bold text-slate-700">
                Belum ada perangkat TMAT dengan koordinat lengkap untuk filter ini. Isi koordinat perangkat supaya titik sensor muncul di peta.
              </p>
            </div>
            <div>
              <Link
                href="/setting/tmat-devices"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border-2 border-black bg-[#00E599] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all"
              >
                Atur koordinat TMAT
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Floating TMAT Zonasi Legend (Bottom Right) */}
      <div className="absolute bottom-4 right-4 z-10 w-64 bg-[#FFFDF5] border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_#000] text-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setIsLegendOpen((prev) => !prev)}
          aria-expanded={isLegendOpen}
          className="w-full flex items-center justify-between px-3.5 py-2.5 bg-[#FFFDF5] hover:bg-[#FFF385] transition border-b-2 border-black text-left"
        >
          <span className="font-black uppercase tracking-tight text-black flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 stroke-[2.5]" />
            Legenda zona TMAT
          </span>
          {isLegendOpen ? (
            <ChevronDown className="h-4 w-4 stroke-[2.5] text-black shrink-0" />
          ) : (
            <ChevronUp className="h-4 w-4 stroke-[2.5] text-black shrink-0" />
          )}
        </button>

        {isLegendOpen && (
          <div className="p-3.5 space-y-1.5">
            {TMAT_ZONATION_LEVELS.map((lvl) => (
              <div
                key={lvl.key}
                className="flex items-center justify-between text-[11px] font-bold"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-3.5 w-3.5 rounded border border-black shrink-0 shadow-[1px_1px_0px_0px_#000]"
                    style={{ backgroundColor: lvl.bg }}
                  />
                  <span className="text-black font-black">{lvl.label}</span>
                </div>
                <span className="text-[10px] text-slate-700 font-mono font-bold">
                  {lvl.range}
                </span>
              </div>
            ))}

            {boundaryGeojson && (
              <div className="pt-2 mt-1 border-t border-slate-300 flex items-center gap-2 text-[10px] font-bold text-slate-700">
                <span className="w-5 h-0.5 border-t-2 border-dashed border-black" />
                <span>Batas wilayah perusahaan</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Neobrutalism Leaflet Theme Overrides */}
      <style jsx global>{`
        .leaflet-popup-content-wrapper {
          background: #fffdf5 !important;
          border: 3px solid #000 !important;
          border-radius: 12px !important;
          box-shadow: 4px 4px 0px 0px #000 !important;
          padding: 8px !important;
        }
        .leaflet-popup-tip {
          background: #000 !important;
        }
        .neobrutalism-tooltip {
          background: #fffdf5 !important;
          border: 2px solid #000 !important;
          border-radius: 8px !important;
          box-shadow: 2px 2px 0px 0px #000 !important;
          color: #000 !important;
          font-weight: 800 !important;
          font-size: 11px !important;
          padding: 4px 8px !important;
        }
        .leaflet-control-zoom a {
          background-color: #fffdf5 !important;
          color: #000 !important;
          border: 2px solid #000 !important;
          border-radius: 8px !important;
          box-shadow: 2px 2px 0px 0px #000 !important;
          font-weight: 900 !important;
          margin-bottom: 4px !important;
        }
        .leaflet-control-zoom a:hover {
          background-color: #ffe600 !important;
        }
      `}</style>
    </div>
  );
}
