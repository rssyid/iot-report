import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import {
  tmatAccuracyCalibrations,
  tmatAccuracyIot,
  tmatAccuracyManual,
  tmatAccuracyRain,
  tmatAccuracyStations,
  tmatAccuracySyncBatches,
} from "../db/schema";
import {
  DEFAULT_COVERAGES,
  TmatAccCalibEvent,
  TmatAccIotPoint,
  TmatAccManualPoint,
  TmatAccRainPoint,
  TmatAccStation,
  analyzeDataset,
  formatRentangTanggalId,
  formatWaktuId,
  getDefault30DayRangeWib,
  safeFloat,
  wibDayEndUtc,
  wibDayStartUtc,
} from "./tmat-accuracy-engine";
import { ensureTmatAccuracyTables } from "./tmat-accuracy-ddl";

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

export const reportQuerySchema = z.object({
  coverage: z.string().trim().min(1).default("Semua Coverage"),
  startDate: z.string().regex(YMD_RE, "Format tanggal mulai harus YYYY-MM-DD").optional(),
  endDate: z.string().regex(YMD_RE, "Format tanggal selesai harus YYYY-MM-DD").optional(),
  rainEstateOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v !== "false"),
});

export function validateDateWindow(startDate: string, endDate: string): void {
  const startUtc = wibDayStartUtc(startDate);
  const endUtc = wibDayEndUtc(endDate);
  if (Number.isNaN(startUtc.getTime()) || Number.isNaN(endUtc.getTime())) {
    throw new Error("Format tanggal tidak valid. Gunakan pola YYYY-MM-DD.");
  }
  if (startUtc.getTime() > endUtc.getTime()) {
    throw new Error("Tanggal mulai harus sama dengan atau sebelum tanggal selesai.");
  }
  const diffDays = Math.floor((endUtc.getTime() - startUtc.getTime()) / 86_400_000);
  if (diffDays > 366) {
    throw new Error("Rentang tanggal paling lama 366 hari per tampilan.");
  }
}

export function resolveReportParams(searchParams: URLSearchParams) {
  const defaults = getDefault30DayRangeWib();
  const parsed = reportQuerySchema.parse({
    coverage: searchParams.get("coverage") || "Semua Coverage",
    startDate: searchParams.get("startDate") || defaults.startDate,
    endDate: searchParams.get("endDate") || defaults.endDate,
    rainEstateOnly: searchParams.get("rainEstateOnly") || "true",
  });
  const startDate = parsed.startDate ?? defaults.startDate;
  const endDate = parsed.endDate ?? defaults.endDate;
  validateDateWindow(startDate, endDate);
  return {
    coverage: parsed.coverage,
    startDate,
    endDate,
    rainEstateOnly: parsed.rainEstateOnly,
  };
}

export function isMissingRelationError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  return (
    e.code === "42P01" ||
    Boolean(e.message && e.message.toLowerCase().includes("does not exist"))
  );
}

export function hasGisCredentialsConfigured(): boolean {
  return Boolean(
    (process.env.GIS_IOT_USERNAME || "").trim() &&
      (process.env.GIS_IOT_PASSWORD ?? "") !== ""
  );
}

function mapStationRow(
  r: typeof tmatAccuracyStations.$inferSelect
): TmatAccStation {
  return {
    pieRecordId: r.pieRecordId,
    coverage: r.coverage,
    estCode: r.estCode,
    estNewCode: r.estNewCode,
    estDesc: r.estDesc,
    block: r.block,
    typeUnit: r.typeUnit,
    awlType: r.awlType,
    deviceId: r.deviceId,
    deviceName: r.deviceName,
    activeCalibrasiM: safeFloat(r.activeCalibrasiM),
    latestCalibStartAt: r.latestCalibStartAt
      ? r.latestCalibStartAt.toISOString()
      : null,
  };
}

export async function loadTmatAccuracyReport(params: {
  coverage: string;
  startDate: string;
  endDate: string;
  rainEstateOnly: boolean;
}) {
  await ensureTmatAccuracyTables();
  const { coverage, startDate, endDate, rainEstateOnly } = params;
  const startUtc = wibDayStartUtc(startDate);
  const endUtc = wibDayEndUtc(endDate);
  const padStart = new Date(startUtc.getTime() - 6 * 3_600_000);
  const padEnd = new Date(endUtc.getTime() + 6 * 3_600_000);

  const allStationRows = await db.select().from(tmatAccuracyStations);
  const availableCoverages = Array.from(
    new Set([
      ...DEFAULT_COVERAGES,
      ...allStationRows.map((s) => s.coverage).filter(Boolean),
    ])
  ).sort();

  const filteredStationRows =
    coverage === "Semua Coverage"
      ? allStationRows
      : allStationRows.filter(
          (s) => s.coverage.toLowerCase() === coverage.toLowerCase()
        );

  const stations = filteredStationRows.map(mapStationRow);
  const pieIds = stations.map((s) => s.pieRecordId);

  const [calibRows, iotRowsRaw, manualRowsRaw, rainRowsRaw, latestBatches] =
    await Promise.all([
      pieIds.length > 0
        ? db
            .select()
            .from(tmatAccuracyCalibrations)
            .where(inArray(tmatAccuracyCalibrations.pieRecordId, pieIds))
        : Promise.resolve([]),
      pieIds.length > 0
        ? db
            .select()
            .from(tmatAccuracyIot)
            .where(
              and(
                inArray(tmatAccuracyIot.pieRecordId, pieIds),
                gte(tmatAccuracyIot.recordAt, padStart),
                lte(tmatAccuracyIot.recordAt, padEnd)
              )
            )
        : Promise.resolve([]),
      pieIds.length > 0
        ? db
            .select()
            .from(tmatAccuracyManual)
            .where(
              and(
                inArray(tmatAccuracyManual.pieRecordId, pieIds),
                gte(tmatAccuracyManual.measuredAt, startUtc),
                lte(tmatAccuracyManual.measuredAt, endUtc)
              )
            )
        : Promise.resolve([]),
      pieIds.length > 0
        ? db
            .select()
            .from(tmatAccuracyRain)
            .where(
              and(
                gte(tmatAccuracyRain.recordedAt, padStart),
                lte(tmatAccuracyRain.recordedAt, padEnd),
                ...(coverage === "Semua Coverage"
                  ? []
                  : [eq(tmatAccuracyRain.coverage, coverage)])
              )
            )
        : Promise.resolve([]),
      db
        .select()
        .from(tmatAccuracySyncBatches)
        .orderBy(desc(tmatAccuracySyncBatches.startedAt))
        .limit(1),
    ]);

  const calibrations: TmatAccCalibEvent[] = calibRows.map((c) => ({
    pieRecordId: c.pieRecordId,
    pzoiotStationId: c.pzoiotStationId,
    deviceId: c.deviceId,
    startAt: c.startAt.toISOString(),
    calibrasiM: safeFloat(c.calibrasiM),
  }));

  const iotRows: TmatAccIotPoint[] = iotRowsRaw.map((r) => ({
    pieRecordId: r.pieRecordId,
    deviceId: r.deviceId,
    recordAt: r.recordAt.toISOString(),
    valueFinalCm: safeFloat(r.valueFinalCm),
    calibrasiFinalM: safeFloat(r.calibrasiFinalM),
  }));

  const manualRows: TmatAccManualPoint[] = manualRowsRaw.map((r) => ({
    sourceId: r.sourceId,
    pieRecordId: r.pieRecordId,
    measuredAt: r.measuredAt.toISOString(),
    ketinggianCm: safeFloat(r.ketinggianCm),
    kondisi: r.kondisi,
    weekNum: r.weekNum,
    monthName: r.monthName,
  }));

  const rainRows: TmatAccRainPoint[] = rainRowsRaw.map((r) => ({
    coverage: r.coverage,
    estCode: r.estCode,
    estNewCode: r.estNewCode,
    stationId: r.stationId,
    recordedAt: r.recordedAt.toISOString(),
    rainfallMm: safeFloat(r.rainfallMm) ?? 0,
  }));

  const analysis = analyzeDataset({
    stations,
    calibrations,
    iotRows,
    manualRows,
    rainRows,
    perKebunSaja: rainEstateOnly,
  });

  const now = new Date();
  const meta = {
    coverage,
    startDate,
    endDate,
    rainEstateOnly,
    periodeId: formatRentangTanggalId(startDate, endDate),
    generatedAt: formatWaktuId(now, true),
  };

  const lastBatch = latestBatches[0] ?? null;

  return {
    meta,
    ...analysis,
    availableCoverages,
    lastSync: lastBatch
      ? {
          id: lastBatch.id,
          status: lastBatch.status,
          coverageFilter: lastBatch.coverageFilter,
          requestedStartDate: lastBatch.requestedStartDate,
          requestedEndDate: lastBatch.requestedEndDate,
          startedAt: lastBatch.startedAt.toISOString(),
          finishedAt: lastBatch.finishedAt
            ? lastBatch.finishedAt.toISOString()
            : null,
          iotRows: lastBatch.iotRows,
          manualRows: lastBatch.manualRows,
          rainRows: lastBatch.rainRows,
        }
      : null,
    credentialsConfigured: hasGisCredentialsConfigured(),
  };
}

export async function loadSingleStationAccuracyBundle(params: {
  pieRecordId: string;
  startDate: string;
  endDate: string;
  rainEstateOnly: boolean;
}) {
  await ensureTmatAccuracyTables();
  const { pieRecordId, startDate, endDate, rainEstateOnly } = params;
  const startUtc = wibDayStartUtc(startDate);
  const endUtc = wibDayEndUtc(endDate);
  const padStart = new Date(startUtc.getTime() - 6 * 3_600_000);
  const padEnd = new Date(endUtc.getTime() + 6 * 3_600_000);

  const [stationRow] = await db
    .select()
    .from(tmatAccuracyStations)
    .where(eq(tmatAccuracyStations.pieRecordId, pieRecordId))
    .limit(1);

  if (!stationRow) return null;
  const station = mapStationRow(stationRow);

  const [calibRows, iotRowsRaw, manualRowsRaw, rainRowsRaw] = await Promise.all([
    db
      .select()
      .from(tmatAccuracyCalibrations)
      .where(eq(tmatAccuracyCalibrations.pieRecordId, pieRecordId)),
    db
      .select()
      .from(tmatAccuracyIot)
      .where(
        and(
          eq(tmatAccuracyIot.pieRecordId, pieRecordId),
          gte(tmatAccuracyIot.recordAt, padStart),
          lte(tmatAccuracyIot.recordAt, padEnd)
        )
      ),
    db
      .select()
      .from(tmatAccuracyManual)
      .where(
        and(
          eq(tmatAccuracyManual.pieRecordId, pieRecordId),
          gte(tmatAccuracyManual.measuredAt, startUtc),
          lte(tmatAccuracyManual.measuredAt, endUtc)
        )
      ),
    db
      .select()
      .from(tmatAccuracyRain)
      .where(
        and(
          gte(tmatAccuracyRain.recordedAt, padStart),
          lte(tmatAccuracyRain.recordedAt, padEnd),
          ...(rainEstateOnly && station.estCode
            ? []
            : [eq(tmatAccuracyRain.coverage, station.coverage)])
        )
      ),
  ]);

  const analysis = analyzeDataset({
    stations: [station],
    calibrations: calibRows.map((c) => ({
      pieRecordId: c.pieRecordId,
      pzoiotStationId: c.pzoiotStationId,
      deviceId: c.deviceId,
      startAt: c.startAt.toISOString(),
      calibrasiM: safeFloat(c.calibrasiM),
    })),
    iotRows: iotRowsRaw.map((r) => ({
      pieRecordId: r.pieRecordId,
      deviceId: r.deviceId,
      recordAt: r.recordAt.toISOString(),
      valueFinalCm: safeFloat(r.valueFinalCm),
      calibrasiFinalM: safeFloat(r.calibrasiFinalM),
    })),
    manualRows: manualRowsRaw.map((r) => ({
      sourceId: r.sourceId,
      pieRecordId: r.pieRecordId,
      measuredAt: r.measuredAt.toISOString(),
      ketinggianCm: safeFloat(r.ketinggianCm),
      kondisi: r.kondisi,
      weekNum: r.weekNum,
      monthName: r.monthName,
    })),
    rainRows: rainRowsRaw.map((r) => ({
      coverage: r.coverage,
      estCode: r.estCode,
      estNewCode: r.estNewCode,
      stationId: r.stationId,
      recordedAt: r.recordedAt.toISOString(),
      rainfallMm: safeFloat(r.rainfallMm) ?? 0,
    })),
    perKebunSaja: rainEstateOnly,
  });

  return {
    meta: {
      coverage: station.coverage,
      startDate,
      endDate,
      rainEstateOnly,
      periodeId: formatRentangTanggalId(startDate, endDate),
      generatedAt: formatWaktuId(new Date(), true),
    },
    bundle: analysis.bundlesById[pieRecordId] ?? null,
  };
}
