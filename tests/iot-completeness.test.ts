import { describe, expect, it } from "vitest";
import {
  DEFAULT_COMPLETENESS_DAYS,
  HOURS_PER_DAY,
  MAX_COMPLETENESS_DAYS,
  buildCalendarColumns,
  buildCompletenessClipboardData,
  buildCompletenessMatrix,
  buildHourlyDetailSlots,
  classifyDayCompleteness,
  classifyDeviceCompleteness,
  formatAngkaId,
  formatMissingHourRanges,
  formatTanggalIndonesia,
  getDefaultCompletenessRangeWib,
  getWibTodayDateString,
  matchesEmptyDayFilter,
  sortCompletenessDevices,
  type CompletenessDeviceRow,
  type CompletenessWeekRowInput,
} from "../src/lib/iot-completeness";

describe("iot-completeness date, number, and classification helpers", () => {
  it("computes WIB date and inclusive default range accurately", () => {
    // 2026-12-17T18:30:00Z is 2026-12-18 01:30 WIB
    const utcLate = new Date("2026-12-17T18:30:00.000Z");
    expect(getWibTodayDateString(utcLate)).toBe("2026-12-18");

    const range14 = getDefaultCompletenessRangeWib(
      DEFAULT_COMPLETENESS_DAYS,
      utcLate
    );
    expect(range14).toEqual({
      startDate: "2026-12-05",
      endDate: "2026-12-18",
    });

    const range1 = getDefaultCompletenessRangeWib(1, utcLate);
    expect(range1).toEqual({
      startDate: "2026-12-18",
      endDate: "2026-12-18",
    });

    expect(MAX_COMPLETENESS_DAYS).toBe(90);
    expect(HOURS_PER_DAY).toBe(24);
  });

  it("formats Indonesian dates and numbers cleanly without em dashes", () => {
    expect(formatTanggalIndonesia("2026-12-17")).toBe("17 Desember 2026");
    expect(formatTanggalIndonesia("2026-06-04")).toBe("4 Juni 2026");
    expect(formatAngkaId(1234.5, 1)).toBe("1.234,5");
    expect(formatAngkaId(24)).toBe("24");
    expect(formatAngkaId(95.83)).toBe("95,83");
    expect(formatAngkaId(Number.NaN)).toBe("-");
  });

  it("classifies daily completeness thresholds accurately", () => {
    expect(classifyDayCompleteness(24)).toBe("complete");
    expect(classifyDayCompleteness(23)).toBe("high");
    expect(classifyDayCompleteness(18)).toBe("high");
    expect(classifyDayCompleteness(17)).toBe("low");
    expect(classifyDayCompleteness(1)).toBe("low");
    expect(classifyDayCompleteness(0)).toBe("empty");
  });

  it("classifies device completeness thresholds accurately", () => {
    expect(classifyDeviceCompleteness(336, 336)).toBe("complete");
    expect(classifyDeviceCompleteness(0, 336)).toBe("empty");
    expect(classifyDeviceCompleteness(252, 336)).toBe("high"); // exact 75%
    expect(classifyDeviceCompleteness(251, 336)).toBe("low"); // 74.7%
    expect(classifyDeviceCompleteness(1, 336)).toBe("low");
    expect(classifyDeviceCompleteness(0, 0)).toBe("empty");
  });
});

describe("formatMissingHourRanges and buildHourlyDetailSlots", () => {
  it("formats consecutive and single missing hours cleanly", () => {
    expect(formatMissingHourRanges([])).toEqual([]);
    expect(formatMissingHourRanges([5])).toEqual(["05.00"]);
    expect(formatMissingHourRanges([0, 1, 2, 5, 8, 9, 23, 2, -1, 24])).toEqual([
      "00.00 sampai 02.00",
      "05.00",
      "08.00 sampai 09.00",
      "23.00",
    ]);
  });

  it("distinguishes filled, null_value, and missing slots and ignores out-of-range hours", () => {
    const rawRows = [
      {
        recordHour: -1,
        tmatValue: 45,
        battery: 3.9,
        signal: -70,
        chRainfall: 0,
      },
      {
        recordHour: 24,
        tmatValue: 45,
        battery: 3.9,
        signal: -70,
        chRainfall: 0,
      },
      {
        recordHour: 0,
        tmatValue: 42.5,
        battery: 3.85,
        signal: -75,
        chRainfall: 0,
      },
      {
        recordHour: 1,
        tmatValue: null,
        battery: 3.84,
        signal: -76,
        chRainfall: 1.2,
      },
      {
        recordHour: 2,
        tmatValue: Number.NaN,
        battery: 3.83,
        signal: -78,
        chRainfall: null,
      },
      {
        recordHour: 3,
        tmatValue: 0,
        battery: null,
        signal: null,
        chRainfall: null,
      },
    ];

    const detail = buildHourlyDetailSlots(rawRows);

    expect(detail.slots).toHaveLength(24);
    expect(detail.slots[0]).toEqual({
      hour: 0,
      timeLabel: "00.00",
      state: "filled",
      tmatValue: 42.5,
      battery: 3.85,
      signal: -75,
      chRainfall: 0,
    });
    expect(detail.slots[1].state).toBe("null_value");
    expect(detail.slots[1].tmatValue).toBeNull();
    expect(detail.slots[2].state).toBe("null_value");
    expect(detail.slots[3].state).toBe("filled");
    expect(detail.slots[3].tmatValue).toBe(0);
    expect(detail.slots[4].state).toBe("missing");

    expect(detail.filledHours).toBe(2);
    expect(detail.nullValueHours).toBe(2);
    expect(detail.missingHours).toBe(20);
    expect(detail.incompleteHours).toBe(22);
    expect(detail.completenessPct).toBe(8.3);
    expect(detail.missingHourRanges).toEqual([
      "01.00 sampai 02.00",
      "04.00 sampai 23.00",
    ]);
  });
});

describe("buildCalendarColumns and buildCompletenessMatrix", () => {
  const sampleWeeks: CompletenessWeekRowInput[] = [
    {
      gisWeekId: 202648,
      formattedName: "Nov 2026, W4",
      startDate: "2026-11-28",
      endDate: "2026-12-01",
    },
    {
      gisWeekId: 202649,
      formattedName: "Des 2026, W1",
      startDate: "2026-12-02",
      endDate: "2026-12-08",
    },
  ];

  it("groups months and GIS weeks across month boundaries", () => {
    const { dates, monthGroups, weekGroups } = buildCalendarColumns(
      "2026-11-29",
      "2026-12-03",
      sampleWeeks,
      "2026-12-03"
    );

    expect(dates).toHaveLength(5);
    expect(dates[0]).toMatchObject({
      date: "2026-11-29",
      day: "29",
      monthName: "November",
      year: 2026,
      gisWeekId: 202648,
      weekShortName: "Nov W4",
      isEndOfWeek: false,
      isTodayWib: false,
    });
    expect(dates[2]).toMatchObject({
      date: "2026-12-01",
      day: "01",
      monthName: "Desember",
      isEndOfWeek: true,
    });
    expect(dates[4]).toMatchObject({
      date: "2026-12-03",
      isEndOfWeek: true,
      isTodayWib: true,
    });

    expect(monthGroups).toEqual([
      { monthName: "November", year: 2026, colSpan: 2 },
      { monthName: "Desember", year: 2026, colSpan: 3 },
    ]);
    expect(weekGroups).toEqual([
      {
        gisWeekId: 202648,
        weekShortName: "Nov W4",
        startDate: "2026-11-28",
        endDate: "2026-12-01",
        colSpan: 3,
      },
      {
        gisWeekId: 202649,
        weekShortName: "Des W1",
        startDate: "2026-12-02",
        endDate: "2026-12-08",
        colSpan: 2,
      },
    ]);
  });

  it("builds complete matrix summary, dailyTotals, and device rows", () => {
    const matrix = buildCompletenessMatrix({
      startDate: "2026-12-01",
      endDate: "2026-12-02",
      companyCode: "ALL",
      estate: "ALL",
      includeInactive: false,
      todayWib: "2026-12-02",
      weeksRows: sampleWeeks,
      filterOptions: {
        companies: ["PT.THIP"],
        estatesByCompany: { "PT.THIP": ["TH1", "TH2"] },
        allEstates: ["TH1", "TH2"],
      },
      latestDataDate: "2026-12-02",
      latestDataHour: 18,
      devices: [
        {
          id: "dev-1",
          companyCode: "PT.THIP",
          deviceId: "TMAT-01",
          deviceName: "Sensor Blok A1",
          estate: "TH1",
          block: "A1",
          active: true,
        },
        {
          id: "dev-2",
          companyCode: "PT.THIP",
          deviceId: "TMAT-02",
          deviceName: "Sensor Blok B2",
          estate: "TH1",
          block: "B2",
          active: true,
        },
        {
          id: "dev-3",
          companyCode: "PT.THIP",
          deviceId: "TMAT-03",
          deviceName: "Sensor Blok C3",
          estate: "TH2",
          block: "C3",
          active: true,
        },
      ],
      dailyCounts: [
        { deviceId: "dev-1", recordDate: "2026-12-01", filledHours: 24 },
        { deviceId: "dev-1", recordDate: "2026-12-02", filledHours: 24 },
        { deviceId: "dev-2", recordDate: "2026-12-01", filledHours: 24 },
        { deviceId: "dev-2", recordDate: "2026-12-02", filledHours: 12 },
      ],
    });

    expect(matrix.summary).toEqual({
      totalDevices: 3,
      totalDays: 2,
      totalExpectedHours: 144,
      totalFilledHours: 84,
      overallCompletenessPct: 58.3,
      devicesFullCount: 1,
      devicesIncompleteCount: 1,
      devicesEmptyCount: 1,
      latestDataDate: "2026-12-02",
      latestDataHour: 18,
    });

    expect(matrix.devices[0]).toMatchObject({
      id: "dev-1",
      totalFilledHours: 48,
      expectedHours: 48,
      completenessPct: 100,
      fullDaysCount: 2,
      emptyDaysCount: 0,
      status: "complete",
    });
    expect(matrix.devices[1]).toMatchObject({
      id: "dev-2",
      totalFilledHours: 36,
      expectedHours: 48,
      completenessPct: 75,
      fullDaysCount: 1,
      emptyDaysCount: 0,
      status: "high",
    });
    expect(matrix.devices[2]).toMatchObject({
      id: "dev-3",
      totalFilledHours: 0,
      expectedHours: 48,
      completenessPct: 0,
      fullDaysCount: 0,
      emptyDaysCount: 2,
      status: "empty",
    });

    expect(matrix.dailyTotals["2026-12-01"]).toEqual({
      date: "2026-12-01",
      filledHours: 48,
      expectedHours: 72,
      completenessPct: 66.7,
      fullDevicesCount: 2,
      emptyDevicesCount: 1,
    });
    expect(matrix.dailyTotals["2026-12-02"]).toEqual({
      date: "2026-12-02",
      filledHours: 36,
      expectedHours: 72,
      completenessPct: 50,
      fullDevicesCount: 1,
      emptyDevicesCount: 1,
    });

    // Clipboard output in hours and percent modes without em dashes
    const clipHours = buildCompletenessClipboardData(
      matrix,
      matrix.devices,
      "hours"
    );
    expect(clipHours.tsv).toContain("Perusahaan\tEstate / Blok\tPerangkat");
    expect(clipHours.tsv).toContain("Sensor Blok A1 (TMAT-01)\t24\t24\t48\t100,0%");
    expect(clipHours.tsv).toContain("Rata-rata harian");
    expect(clipHours.html).toContain("#86EFAC");
    expect(clipHours.html).toContain("#FFD1D1");
    expect(clipHours.tsv).not.toContain("\u2014");
    expect(clipHours.html).not.toContain("\u2014");

    const clipPct = buildCompletenessClipboardData(
      matrix,
      matrix.devices.slice(0, 2),
      "percent"
    );
    expect(clipPct.tsv).toContain("Sensor Blok B2 (TMAT-02)\t100%\t50%\t36\t75,0%");
    expect(clipPct.tsv).not.toContain("\u2014");
    expect(clipPct.html).not.toContain("\u2014");
  });
});

describe("matchesEmptyDayFilter and sortCompletenessDevices", () => {
  const sampleDevices: CompletenessDeviceRow[] = [
    {
      id: "d1",
      companyCode: "PT.THIP",
      deviceId: "TMAT-10",
      deviceName: "Sensor 10",
      estate: "TH2",
      block: "B10",
      active: true,
      dailyCounts: { "2026-12-01": 24, "2026-12-02": 12 },
      totalFilledHours: 36,
      expectedHours: 48,
      completenessPct: 75,
      fullDaysCount: 1,
      emptyDaysCount: 0,
      status: "high",
    },
    {
      id: "d2",
      companyCode: "PT.BUM",
      deviceId: "TMAT-02",
      deviceName: "Sensor 2",
      estate: "TH2",
      block: "B2",
      active: true,
      dailyCounts: { "2026-12-01": 24, "2026-12-02": 24 },
      totalFilledHours: 48,
      expectedHours: 48,
      completenessPct: 100,
      fullDaysCount: 2,
      emptyDaysCount: 0,
      status: "complete",
    },
    {
      id: "d3",
      companyCode: "PT.THIP",
      deviceId: "TMAT-01",
      deviceName: "Sensor 1",
      estate: "TH1",
      block: "A1",
      active: true,
      dailyCounts: { "2026-12-01": 0, "2026-12-02": 6 },
      totalFilledHours: 6,
      expectedHours: 48,
      completenessPct: 12.5,
      fullDaysCount: 0,
      emptyDaysCount: 1,
      status: "low",
    },
    {
      id: "d4",
      companyCode: "PT.BUM",
      deviceId: "TMAT-05",
      deviceName: "Sensor 5",
      estate: "TH1",
      block: "A5",
      active: true,
      dailyCounts: { "2026-12-01": 0, "2026-12-02": 0 },
      totalFilledHours: 0,
      expectedHours: 48,
      completenessPct: 0,
      fullDaysCount: 0,
      emptyDaysCount: 2,
      status: "empty",
    },
  ];

  it("filters devices by empty/full day condition", () => {
    expect(
      sampleDevices.filter((d) => matchesEmptyDayFilter(d, "")).map((d) => d.id)
    ).toEqual(["d1", "d2", "d3", "d4"]);
    expect(
      sampleDevices
        .filter((d) => matchesEmptyDayFilter(d, "has_empty"))
        .map((d) => d.id)
    ).toEqual(["d3", "d4"]);
    expect(
      sampleDevices
        .filter((d) => matchesEmptyDayFilter(d, "no_empty"))
        .map((d) => d.id)
    ).toEqual(["d1", "d2"]);
    expect(
      sampleDevices
        .filter((d) => matchesEmptyDayFilter(d, "has_full"))
        .map((d) => d.id)
    ).toEqual(["d1", "d2"]);
  });

  it("sorts devices with null, standard numeric/text keys, estate+block, and date columns", () => {
    // null returns shallow copy in original order
    const unsorted = sortCompletenessDevices(sampleDevices, null);
    expect(unsorted.map((d) => d.id)).toEqual(["d1", "d2", "d3", "d4"]);
    expect(unsorted).not.toBe(sampleDevices);

    // completenessPct asc / desc
    expect(
      sortCompletenessDevices(sampleDevices, {
        key: "completenessPct",
        dir: "asc",
      }).map((d) => d.id)
    ).toEqual(["d4", "d3", "d1", "d2"]);
    expect(
      sortCompletenessDevices(sampleDevices, {
        key: "completenessPct",
        dir: "desc",
      }).map((d) => d.id)
    ).toEqual(["d2", "d1", "d3", "d4"]);

    // totalFilledHours asc / desc
    expect(
      sortCompletenessDevices(sampleDevices, {
        key: "totalFilledHours",
        dir: "asc",
      }).map((d) => d.id)
    ).toEqual(["d4", "d3", "d1", "d2"]);
    expect(
      sortCompletenessDevices(sampleDevices, {
        key: "totalFilledHours",
        dir: "desc",
      }).map((d) => d.id)
    ).toEqual(["d2", "d1", "d3", "d4"]);

    // deviceName natural numeric asc / desc
    expect(
      sortCompletenessDevices(sampleDevices, {
        key: "deviceName",
        dir: "asc",
      }).map((d) => d.id)
    ).toEqual(["d3", "d2", "d4", "d1"]);
    expect(
      sortCompletenessDevices(sampleDevices, {
        key: "deviceName",
        dir: "desc",
      }).map((d) => d.id)
    ).toEqual(["d1", "d4", "d2", "d3"]);

    // estate with block tie-break asc / desc (natural numeric: B2 < B10, A1 < A5)
    expect(
      sortCompletenessDevices(sampleDevices, {
        key: "estate",
        dir: "asc",
      }).map((d) => d.id)
    ).toEqual(["d3", "d4", "d2", "d1"]);
    expect(
      sortCompletenessDevices(sampleDevices, {
        key: "estate",
        dir: "desc",
      }).map((d) => d.id)
    ).toEqual(["d1", "d2", "d4", "d3"]);

    // date:YYYY-MM-DD asc / desc with natural companyCode -> estate -> deviceName tie-break
    expect(
      sortCompletenessDevices(sampleDevices, {
        key: "date:2026-12-01",
        dir: "asc",
      }).map((d) => d.id)
    ).toEqual(["d4", "d3", "d2", "d1"]);
    expect(
      sortCompletenessDevices(sampleDevices, {
        key: "date:2026-12-01",
        dir: "desc",
      }).map((d) => d.id)
    ).toEqual(["d2", "d1", "d4", "d3"]);
  });
});
