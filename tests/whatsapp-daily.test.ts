import { describe, expect, it } from "vitest";
import {
  DEFAULT_WHATSAPP_STATIONS,
  RawHourSlot,
  buildWhatsappCaption,
  formatChartLegendDate,
  formatIndonesianDate,
  formatShortDateHourId,
  getDefaultWhatsappReportDateWib,
  parseDotNetDate,
  resolveEffectiveMaxLine,
  resolveHourlySeries,
  shiftYmdDate,
  splitYmdIntoMonthlyChunks,
} from "../src/lib/whatsapp-daily-engine";
import { buildWhatsappDailyChartSvg } from "../src/lib/whatsapp-daily-chart";

describe("whatsapp-daily-engine", () => {
  it("computes default H-1 report date in WIB across midnight boundaries", () => {
    // 2026-12-17 00:15 WIB -> 2026-12-16 17:15 UTC -> yesterday in WIB is 2026-12-16
    expect(
      getDefaultWhatsappReportDateWib(new Date("2026-12-17T00:15:00+07:00"))
    ).toBe("2026-12-16");

    // 2026-12-16 23:50 WIB -> yesterday in WIB is 2026-12-15
    expect(
      getDefaultWhatsappReportDateWib(new Date("2026-12-16T23:50:00+07:00"))
    ).toBe("2026-12-15");

    // 2026-01-01 08:00 WIB -> crosses year boundary to 2025-12-31
    expect(
      getDefaultWhatsappReportDateWib(new Date("2026-01-01T08:00:00+07:00"))
    ).toBe("2025-12-31");
  });

  it("formats Indonesian date, chart legend date, and WhatsApp caption", () => {
    expect(formatIndonesianDate("2026-12-16")).toBe("16 Desember 2026");
    expect(formatChartLegendDate("2026-12-16")).toBe("16-Dec");
    expect(
      buildWhatsappCaption(
        "Berikut Grafik Pasang Surut {location}, {date}",
        "Simpang Kanan",
        "2026-12-16"
      )
    ).toBe("Berikut Grafik Pasang Surut Simpang Kanan, 16 Desember 2026");
    expect(shiftYmdDate("2026-12-16", -6)).toBe("2026-12-10");
  });

  it("parses .NET /Date(ms)/ timestamps cleanly", () => {
    const dt = parseDotNetDate("/Date(1797485969000)/");
    expect(dt).not.toBeNull();
    expect(dt?.getTime()).toBe(1797485969000);
    expect(parseDotNetDate("")).toBeNull();
    expect(parseDotNetDate(null)).toBeNull();
  });

  it("linearly interpolates single and consecutive middle gaps and preserves manual overrides", () => {
    const slots: RawHourSlot[] = [
      // Hour 00 missing (boundary -> remains missing)
      { hour: 1, rawValueM: 1.2, manualValueM: null, battery: 54, signal: 31, syncedAt: null, updatedAt: null },
      // Hour 2 missing between 1.20 and 1.80 -> 1.50
      { hour: 3, rawValueM: 1.8, manualValueM: null, battery: 54, signal: 31, syncedAt: null, updatedAt: null },
      // Hours 4, 5 missing between 1.80 (h=3) and 1.20 (h=6) -> 1.60 and 1.40
      { hour: 6, rawValueM: 1.2, manualValueM: 1.5, battery: 54, signal: 31, syncedAt: null, updatedAt: null },
      // Manual override at h=6 (1.50 instead of 1.20) anchors interpolation for h=4 & h=5:
      // h=4: 1.8 + (1.5 - 1.8)*(1/3) = 1.70; h=5: 1.60
    ];

    const resolved = resolveHourlySeries(slots, 2.35);

    expect(resolved.points[0].source).toBe("missing");
    expect(resolved.points[0].effectiveValueM).toBeNull();

    expect(resolved.points[1].source).toBe("sensor");
    expect(resolved.points[1].effectiveValueM).toBe(1.2);

    expect(resolved.points[2].source).toBe("interpolated");
    expect(resolved.points[2].effectiveValueM).toBe(1.5);

    expect(resolved.points[4].source).toBe("interpolated");
    expect(resolved.points[4].effectiveValueM).toBe(1.7);

    expect(resolved.points[5].source).toBe("interpolated");
    expect(resolved.points[5].effectiveValueM).toBe(1.6);

    expect(resolved.points[6].source).toBe("manual");
    expect(resolved.points[6].effectiveValueM).toBe(1.5);

    // Hours 7..23 boundary missing
    expect(resolved.points[23].source).toBe("missing");
    expect(resolved.summary.sensorCount).toBe(2);
    expect(resolved.summary.manualCount).toBe(1);
    expect(resolved.summary.interpolatedCount).toBe(3);
    expect(resolved.summary.missingCount).toBe(18);
    expect(resolved.summary.exceedsMaxLine).toBe(false);
  });
});

describe("whatsapp-daily-chart", () => {
  it("renders Simpang Kanan SVG with left axis only, Maximal 2.35, and 16-Dec legend", () => {
    const cfg = DEFAULT_WHATSAPP_STATIONS[0];
    const slots: RawHourSlot[] = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      rawValueM: 1.5 + Math.sin(hour / 4) * 0.4,
      manualValueM: null,
      battery: 54,
      signal: 31,
      syncedAt: null,
      updatedAt: null,
    }));
    const { points } = resolveHourlySeries(slots, cfg.maxLineValue);
    const svg = buildWhatsappDailyChartSvg(cfg, points, "2026-12-16");

    expect(svg.startsWith("<svg ")).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg).toContain("Posisi TMAS di POS KPP (Guest House)");
    expect(svg).toContain("2.35");
    expect(svg).toContain('x1="68.00"');
    expect(svg).toContain('x2="998.00"');
    expect(svg).toContain("16-Dec");
    expect(svg).toContain("Maximal");
    expect(svg).toContain("00:00");
    expect(svg).toContain("23:00");
    expect(svg).not.toContain("\u2014");
    expect(svg).not.toContain("-0.70");
  });

  it("renders Sungai Guntung SVG with full-width Maximal 2.85, right axis, and zero line", () => {
    const cfg = DEFAULT_WHATSAPP_STATIONS[1];
    const slots: RawHourSlot[] = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      rawValueM: 1.2 + Math.cos(hour / 4) * 0.8,
      manualValueM: null,
      battery: 88,
      signal: 25,
      syncedAt: null,
      updatedAt: null,
    }));
    const { points } = resolveHourlySeries(slots, cfg.maxLineValue);
    const svg = buildWhatsappDailyChartSvg(cfg, points, "2026-12-16");

    expect(svg).toContain("Posisi TMAS di OVERFLOW CENDANA");
    expect(svg).toContain("2.85");
    expect(svg).toContain('x1="68.00"');
    expect(svg).toContain('x2="956.00"');
    expect(svg).toContain("-0.70");
    expect(svg).toContain("3.80");
    expect(svg).toContain('stroke="#BFBFBF"');
    expect(svg).not.toContain("\u2014");
  });

  it("auto-expands yMax when monthly maxLineValue exceeds configured yMax", () => {
    const cfg = { ...DEFAULT_WHATSAPP_STATIONS[0], maxLineValue: 3.12 };
    const { points } = resolveHourlySeries([], cfg.maxLineValue);
    const svg = buildWhatsappDailyChartSvg(cfg, points, "2026-11-30");
    expect(svg).toContain("3.12");
    expect(svg).toContain("3.25");
  });

  it("renders empty-state message cleanly when no hourly points exist", () => {
    const cfg = DEFAULT_WHATSAPP_STATIONS[0];
    const { points } = resolveHourlySeries([], cfg.maxLineValue);
    const svg = buildWhatsappDailyChartSvg(cfg, points, "2026-12-16");
    expect(svg).toContain("Belum ada data TMAS untuk tanggal ini");
  });
});

describe("monthly maximal & backfill helpers", () => {
  it("splits multi-month backfill ranges into exact calendar-month chunks", () => {
    expect(splitYmdIntoMonthlyChunks("2026-11-01", "2026-12-16")).toEqual([
      { start: "2026-11-01", end: "2026-11-30" },
      { start: "2026-12-01", end: "2026-12-16" },
    ]);
    expect(splitYmdIntoMonthlyChunks("2026-12-01", "2026-12-16")).toEqual([
      { start: "2026-12-01", end: "2026-12-16" },
    ]);
    expect(splitYmdIntoMonthlyChunks("2026-12-17", "2026-12-16")).toEqual([]);
  });

  it("resolves MTD auto max, reacts to today edits, and honors manual override", () => {
    // Auto MTD from earlier in month (2.37) when today max is lower (2.27)
    expect(
      resolveEffectiveMaxLine({
        manualOverrideM: null,
        autoExcludingTodayM: 2.37,
        todayMaxM: 2.27,
        fallbackMaxM: 2.35,
      })
    ).toEqual({ effectiveValueM: 2.37, source: "auto_monthly", autoValueM: 2.37 });

    // Auto MTD increases immediately when today's edit exceeds earlier MTD
    expect(
      resolveEffectiveMaxLine({
        manualOverrideM: null,
        autoExcludingTodayM: 2.37,
        todayMaxM: 2.48,
        fallbackMaxM: 2.35,
      })
    ).toEqual({ effectiveValueM: 2.48, source: "auto_monthly", autoValueM: 2.48 });

    // Manual override takes precedence over Auto MTD
    expect(
      resolveEffectiveMaxLine({
        manualOverrideM: 2.35,
        autoExcludingTodayM: 2.48,
        todayMaxM: 2.27,
        fallbackMaxM: 2.35,
      })
    ).toEqual({ effectiveValueM: 2.35, source: "manual", autoValueM: 2.48 });

    // Fallback when no monthly readings exist
    expect(
      resolveEffectiveMaxLine({
        manualOverrideM: null,
        autoExcludingTodayM: null,
        todayMaxM: null,
        fallbackMaxM: 2.85,
      })
    ).toEqual({ effectiveValueM: 2.85, source: "fallback", autoValueM: null });

    expect(formatShortDateHourId("2026-12-12", 17)).toBe("12 Des 17:00");
  });
});

