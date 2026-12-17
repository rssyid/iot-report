import { describe, it, expect } from "vitest";
import {
  analyzeDataset,
  buildDiagnosis,
  buildWeeklyTrend,
  evaluateCalibration,
  evaluateRainResponse,
  formatAngkaId,
  formatRentangTanggalId,
  formatWaktuTabelId,
  parseGisDateToUtc,
  selectStationRainRows,
  type TmatAccCalibEvent,
  type TmatAccIotPoint,
  type TmatAccManualPoint,
  type TmatAccRainPoint,
  type TmatAccStation,
} from "../src/lib/tmat-accuracy-engine";
import { buildTmatAccuracyChartSvg } from "../src/lib/tmat-accuracy-chart-svg";

const baseStation: TmatAccStation = {
  pieRecordId: "PIE-001",
  coverage: "Kalbar A",
  estCode: "EST1",
  estNewCode: "EST1-NEW",
  estDesc: "Kebun Satu",
  block: "A01",
  typeUnit: "AWL",
  awlType: "Holykell",
  deviceId: "DEV-001",
  deviceName: "Stasiun A01",
  activeCalibrasiM: 1.5,
  latestCalibStartAt: "2026-11-10T00:00:00.000Z",
};

describe("tmat-accuracy-engine date and number formatting", () => {
  it("parses .NET /Date(ms+offset)/, epoch ms, and WIB naive strings accurately", () => {
    const ms = Date.UTC(2026, 10, 16, 1, 30, 0); // 08:30 WIB
    const fromDotnet = parseGisDateToUtc(`/Date(${ms}+0700)/`);
    expect(fromDotnet?.toISOString()).toBe("2026-11-16T01:30:00.000Z");

    const fromNaive = parseGisDateToUtc("2026-11-16 08:30:00");
    expect(fromNaive?.toISOString()).toBe("2026-11-16T01:30:00.000Z");

    expect(formatWaktuTabelId(fromNaive!.toISOString())).toBe("16 Nov 2026 08.30");
    expect(formatAngkaId(1234.5, 2, true)).toBe("+1.234,50");
    expect(formatRentangTanggalId("2026-11-16", "2026-12-16")).toBe(
      "16 November sampai 16 Desember 2026"
    );
  });
});

describe("evaluateCalibration and post-calibration consistency (Bug Fix #1)", () => {
  it("uses post-calibration MAE and bias in effective metrics, suggestion, and diagnosis", () => {
    const calibs: TmatAccCalibEvent[] = [
      {
        pieRecordId: "PIE-001",
        pzoiotStationId: "PZ1",
        deviceId: "DEV-001",
        startAt: "2026-11-10T00:00:00.000Z",
        calibrasiM: 1.5,
      },
    ];

    // Pre-calibration: IoT is 10 cm shallower than manual (bias = -10)
    // Post-calibration: IoT is 5 cm deeper than manual (bias = +5)
    const iot: TmatAccIotPoint[] = [
      {
        pieRecordId: "PIE-001",
        deviceId: "DEV-001",
        recordAt: "2026-11-05T03:00:00.000Z",
        valueFinalCm: 30,
        calibrasiFinalM: 1.4,
      },
      {
        pieRecordId: "PIE-001",
        deviceId: "DEV-001",
        recordAt: "2026-11-15T03:00:00.000Z",
        valueFinalCm: 55,
        calibrasiFinalM: 1.5,
      },
    ];

    const manual: TmatAccManualPoint[] = [
      {
        sourceId: "M1",
        pieRecordId: "PIE-001",
        measuredAt: "2026-11-05T03:30:00.000Z",
        ketinggianCm: 40,
        kondisi: "Normal",
        weekNum: 1,
        monthName: "Nov",
      },
      {
        sourceId: "M2",
        pieRecordId: "PIE-001",
        measuredAt: "2026-11-15T03:30:00.000Z",
        ketinggianCm: 50,
        kondisi: "Normal",
        weekNum: 2,
        monthName: "Nov",
      },
    ];

    const { summary } = evaluateCalibration(baseStation, iot, manual, calibs);

    expect(summary.statusKalibrasi).toBe("Perlu kalibrasi ulang");
    // Overall MAE = (10 + 5) / 2 = 7.5, overall bias = (-10 + 5) / 2 = -2.5
    expect(summary.maeCm).toBe(7.5);
    expect(summary.rataBiasCm).toBe(-2.5);
    // Effective post-calibration MAE = 5, bias = +5 -> saran = 1.5 - 0.05 = 1.45
    expect(summary.effectiveMaeCm).toBe(5);
    expect(summary.effectiveBiasCm).toBe(5);
    expect(summary.saranKalibrasiM).toBe(1.45);

    const diagnosis = buildDiagnosis(
      { ...summary, statusHujan: "Normal", eventDievaluasi: 0, eventMerespon: 0 },
      []
    );
    expect(diagnosis).toContain("5,00 cm");
    expect(diagnosis).toContain("lebih dalam");
    expect(diagnosis).toContain("1,450 m");
    expect(diagnosis).not.toContain("\u2014");
  });

  it("marks station as Sudah dikalibrasi (lolos) when post-calibration points are within 3 cm", () => {
    const calibs: TmatAccCalibEvent[] = [
      {
        pieRecordId: "PIE-001",
        pzoiotStationId: "PZ1",
        deviceId: "DEV-001",
        startAt: "2026-11-10T00:00:00.000Z",
        calibrasiM: 1.5,
      },
    ];
    const iot: TmatAccIotPoint[] = [
      {
        pieRecordId: "PIE-001",
        deviceId: "DEV-001",
        recordAt: "2026-11-05T03:00:00.000Z",
        valueFinalCm: 48,
        calibrasiFinalM: 1.4,
      },
      {
        pieRecordId: "PIE-001",
        deviceId: "DEV-001",
        recordAt: "2026-11-15T03:00:00.000Z",
        valueFinalCm: 51,
        calibrasiFinalM: 1.5,
      },
    ];
    const manual: TmatAccManualPoint[] = [
      {
        sourceId: "M1",
        pieRecordId: "PIE-001",
        measuredAt: "2026-11-05T03:15:00.000Z",
        ketinggianCm: 40,
        kondisi: "Normal",
        weekNum: 1,
        monthName: "Nov",
      },
      {
        sourceId: "M2",
        pieRecordId: "PIE-001",
        measuredAt: "2026-11-15T03:15:00.000Z",
        ketinggianCm: 50,
        kondisi: "Normal",
        weekNum: 2,
        monthName: "Nov",
      },
    ];

    const { summary } = evaluateCalibration(baseStation, iot, manual, calibs);
    expect(summary.statusKalibrasi).toBe("Sudah dikalibrasi (lolos)");
  });
});

describe("evaluateRainResponse and shared rain selector (Bug Fix #2)", () => {
  it("matches EstNewCode and coverage fallback consistently for evaluation and SVG chart", () => {
    const rainRows: TmatAccRainPoint[] = [
      {
        coverage: "Kalbar A",
        estCode: "OTHER",
        estNewCode: "EST1-NEW",
        stationId: "RG-1",
        recordedAt: "2026-11-15T10:00:00.000Z",
        rainfallMm: 5.5,
      },
    ];

    const iot: TmatAccIotPoint[] = [
      {
        pieRecordId: "PIE-001",
        deviceId: "DEV-001",
        recordAt: "2026-11-15T09:00:00.000Z",
        valueFinalCm: 50,
        calibrasiFinalM: 1.5,
      },
      {
        pieRecordId: "PIE-001",
        deviceId: "DEV-001",
        recordAt: "2026-11-15T12:00:00.000Z",
        valueFinalCm: 46, // rose 4 cm (shallower)
        calibrasiFinalM: 1.5,
      },
    ];

    const { selected } = selectStationRainRows(baseStation, rainRows, true);
    expect(selected).toHaveLength(1);

    const { summary, rainDetails } = evaluateRainResponse(
      baseStation,
      iot,
      rainRows,
      true
    );
    expect(summary.statusHujan).toBe("Normal");
    expect(summary.eventMerespon).toBe(1);
    expect(rainDetails[0].kenaikanCm).toBe(4);

    // Coverage fallback when estate has no rain data and perKebunSaja = false
    const covOnlyRain: TmatAccRainPoint[] = [
      {
        coverage: "Kalbar A",
        estCode: "DIFF",
        estNewCode: "DIFF-NEW",
        stationId: "RG-COV",
        recordedAt: "2026-11-16T10:00:00.000Z",
        rainfallMm: 4.0,
      },
    ];
    expect(selectStationRainRows(baseStation, covOnlyRain, true).selected).toHaveLength(0);
    expect(selectStationRainRows(baseStation, covOnlyRain, false).selected).toHaveLength(1);
  });

  it("analyzes dataset, builds weekly trend, and renders valid SVG chart without NaN", () => {
    const analysis = analyzeDataset({
      stations: [baseStation],
      calibrations: [],
      iotRows: [
        {
          pieRecordId: "PIE-001",
          deviceId: "DEV-001",
          recordAt: "2026-11-15T09:00:00.000Z",
          valueFinalCm: 50,
          calibrasiFinalM: 1.5,
        },
        {
          pieRecordId: "PIE-001",
          deviceId: "DEV-001",
          recordAt: "2026-11-15T12:00:00.000Z",
          valueFinalCm: 50,
          calibrasiFinalM: 1.5,
        },
      ],
      manualRows: [
        {
          sourceId: "M1",
          pieRecordId: "PIE-001",
          measuredAt: "2026-11-15T09:30:00.000Z",
          ketinggianCm: 44,
          kondisi: "Normal",
          weekNum: 2,
          monthName: "Nov",
        },
      ],
      rainRows: [
        {
          coverage: "Kalbar A",
          estCode: "EST1",
          estNewCode: "",
          stationId: "RG-1",
          recordedAt: "2026-11-15T10:00:00.000Z",
          rainfallMm: 6.0,
        },
      ],
    });

    expect(analysis.kpi.totalStasiun).toBe(1);
    expect(analysis.kpi.perluKalibrasiUlang).toBe(1);
    expect(analysis.kpi.anomaliResponHujan).toBe(1);
    expect(analysis.kpi.totalAnomaliUnik).toBe(1);

    const trend = buildWeeklyTrend(analysis.manualDetails, analysis.rainDetails);
    expect(trend).toHaveLength(1);
    expect(trend[0].exceedPoints).toBe(1);
    expect(trend[0].rainResponsePct).toBe(0);

    const bundle = analysis.bundlesById["PIE-001"];
    const built = buildTmatAccuracyChartSvg(bundle, "2026-11-10", "2026-11-20");
    expect(built.svg).toContain("<svg");
    expect(built.svg).not.toContain("NaN");
    expect(built.svg).not.toContain("\u2014");
    expect(built.rainCount).toBe(1);
    expect(built.iotCount).toBe(2);
    expect(built.manualCount).toBe(1);
  });
});
