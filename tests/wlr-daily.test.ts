import { describe, expect, it } from "vitest";
import {
  DEFAULT_WLR_GRAPHS,
  buildDateRange30,
  buildWlrWhatsappText,
  calculateDiffCm,
  computeDailyAvgRainfall,
  deriveWhatsappDailyDates,
  formatMdpl,
  parseDynamicMeasurementLevel,
  parseWlrStationMeasureRow,
  type WlrGroupSummary,
} from "../src/lib/wlr-daily-engine";
import { buildWlrDailyChartSvg } from "../src/lib/wlr-daily-chart";

describe("wlr-daily-engine", () => {
  it("computes Selisih cm accurately for positive, negative, zero, and missing readings", () => {
    expect(calculateDiffCm(5.51, 5.54)).toEqual({ diffCm: 3, formatted: "(+3 cm)" });
    expect(calculateDiffCm(3.1, 3.08)).toEqual({ diffCm: -2, formatted: "(-2 cm)" });
    expect(calculateDiffCm(3.0, 3.0)).toEqual({ diffCm: 0, formatted: "(0 cm)" });
    expect(calculateDiffCm(null, 5.54)).toEqual({ diffCm: null, formatted: "(-)" });
    expect(calculateDiffCm(5.51, null)).toEqual({ diffCm: null, formatted: "(-)" });
  });

  it("formats Mdpl values and missing placeholder cleanly", () => {
    expect(formatMdpl(5.54)).toBe("5.54 Mdpl");
    expect(formatMdpl(3)).toBe("3.00 Mdpl");
    expect(formatMdpl(null)).toBe("-");
  });

  it("builds a 30-day inclusive window ending on reportDate", () => {
    const dates = buildDateRange30("2026-12-17", 30);
    expect(dates).toHaveLength(30);
    expect(dates[0]).toBe("2026-11-18");
    expect(dates[29]).toBe("2026-12-17");
  });

  it("averages daily rainfall across configured estates", () => {
    const map = new Map<string, number>([
      ["MER::2026-12-16", 10],
      ["RAM::2026-12-16", 15],
      ["KEP::2026-12-16", 5],
      ["SUN::2026-12-16", 0],
      ["SEN::2026-12-16", 20],
    ]);
    const { values } = computeDailyAvgRainfall(
      ["MER", "RAM", "KEP", "SUN", "SEN"],
      ["2026-12-15", "2026-12-16"],
      map
    );
    expect(values).toEqual([0, 10]);
  });

  it("derives TMAS (D-1) and WLP (D) from one unified report date across month boundaries", () => {
    expect(deriveWhatsappDailyDates("2026-12-17")).toEqual({
      reportDate: "2026-12-17",
      tmasDate: "2026-12-16",
      wlrDate: "2026-12-17",
    });
    expect(deriveWhatsappDailyDates("2026-12-01")).toEqual({
      reportDate: "2026-12-01",
      tmasDate: "2026-11-30",
      wlrDate: "2026-12-01",
    });
  });

  it("formats KUT2/KUT1 and KUT3/KUT4 WhatsApp reports matching operator format", () => {
    const kut2 = DEFAULT_WLR_GRAPHS.find((g) => g.graphKey === "kut2_kut1")!;
    const summaryKut2: WlrGroupSummary[] = [
      {
        targetLabel: "Target level",
        targetMdpl: 5.55,
        stations: [
          {
            label: "Meranti",
            stationId: "RSMER-1367-207",
            stationName: "RA 01-7203",
            yesterdayMdpl: 5.51,
            todayMdpl: 5.54,
            rawYesterdayMdpl: 5.51,
            rawTodayMdpl: 5.54,
            manualYesterdayMdpl: null,
            manualTodayMdpl: null,
            diffCm: 3,
            diffFormatted: "(+3 cm)",
          },
          {
            label: "Kempas",
            stationId: "RSKEP-1421-277",
            stationName: "RA 03-4303",
            yesterdayMdpl: 5.58,
            todayMdpl: 5.61,
            rawYesterdayMdpl: 5.58,
            rawTodayMdpl: 5.61,
            manualYesterdayMdpl: null,
            manualTodayMdpl: null,
            diffCm: 3,
            diffFormatted: "(+3 cm)",
          },
        ],
      },
    ];

    const textKut2 = buildWlrWhatsappText(kut2, summaryKut2);
    expect(textKut2).toContain("Berikut Laporan WLP KUT2/KUT1");
    expect(textKut2).toContain("Target level : 5.55 Mdpl");
    expect(textKut2).toContain("Kemaren : 5.51 Mdpl\nHari ini : 5.54 Mdpl\nSelisih : (+3 cm)");
    expect(textKut2).toContain("Sentigi : Pintu air KSU terbuka 2 pintu");
    expect(textKut2).toContain("Ramin : Weir Besi terbuka");

    const kut3 = DEFAULT_WLR_GRAPHS.find((g) => g.graphKey === "kut3_kut4")!;
    const summaryKut3: WlrGroupSummary[] = [
      {
        targetLabel: "Target level KUT3",
        targetMdpl: 3.01,
        stations: [
          {
            label: "Tembusu",
            stationId: "RSTEB-1371-143",
            stationName: "RA 05-5808",
            yesterdayMdpl: 3.1,
            todayMdpl: 3.08,
            rawYesterdayMdpl: 3.1,
            rawTodayMdpl: 3.08,
            manualYesterdayMdpl: null,
            manualTodayMdpl: null,
            diffCm: -2,
            diffFormatted: "(-2 cm)",
          },
        ],
      },
      {
        targetLabel: "Target level KUT4",
        targetMdpl: 2.81,
        stations: [
          {
            label: "Pulai",
            stationId: "RSPUL-1377-095",
            stationName: "RA 10-2915",
            yesterdayMdpl: null,
            todayMdpl: 2.74,
            rawYesterdayMdpl: null,
            rawTodayMdpl: 2.74,
            manualYesterdayMdpl: null,
            manualTodayMdpl: null,
            diffCm: null,
            diffFormatted: "(-)",
          },
        ],
      },
    ];

    const textKut3 = buildWlrWhatsappText(kut3, summaryKut3);
    expect(textKut3).toContain("Berikut Laporan WLP KUT3/KUT4");
    expect(textKut3).toContain("Target level KUT3 : 3.01 Mdpl");
    expect(textKut3).toContain("Target level KUT4 : 2.81 Mdpl");
    expect(textKut3).toContain("Kemaren : -\nHari ini : 2.74 Mdpl\nSelisih : (-)");
    expect(textKut3).toContain("Cendana : Overflow terbuka 13 pintu");
  });
});

describe("wlr-daily-chart", () => {
  it("renders dual-axis SVG with station colors, target label, rainfall bars, and zero em-dash", () => {
    const config = DEFAULT_WLR_GRAPHS[0];
    const dates = buildDateRange30("2026-12-17", 30);
    const seriesByStation: Record<string, (number | null)[]> = {};
    for (const st of config.chartStations) {
      seriesByStation[st.stationId] = dates.map((_, idx) => 5.45 + idx * 0.005);
    }
    const avgRainfallByDate = dates.map((_, idx) => (idx % 5 === 0 ? 14.5 : 0));

    const svg = buildWlrDailyChartSvg({
      config,
      dates,
      seriesByStation,
      avgRainfallByDate,
    });

    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg).toContain("Flow Utama - KUT2 / KUT1 (12,920 Ha.)");
    expect(svg).toContain("TMAS Target (5.55)");
    expect(svg).toContain("Rata Rata Curah Hujan");
    expect(svg).toContain("RA 01-7203");
    expect(svg).not.toContain("\u2014");
  });
});

describe("wlr-daily-sync row parsers", () => {
  it("parses dynamicMeasurement questionId=1 elevation and DMY measurementDateFormat", () => {
    expect(
      parseDynamicMeasurementLevel(
        '[{"questionId":1,"answer":"5.54"},{"questionId":5,"answer":""}]'
      )
    ).toBe(5.54);

    const parsed = parseWlrStationMeasureRow({
      stationId: "RSMER-1367-207",
      measurementDateFormat: "17/12/2026",
      measurementDate: "/Date(1797490800000)/",
      dynamicMeasurement: '[{"questionId":1,"answer":"5.54"}]',
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.stationId).toBe("RSMER-1367-207");
    expect(parsed?.recordDate).toBe("2026-12-17");
    expect(parsed?.rawLevelMdpl).toBe(5.54);
  });
});
