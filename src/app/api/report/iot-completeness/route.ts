import { NextRequest, NextResponse } from "next/server";
import { ZodError, z } from "zod";
import { sql } from "@/db";
import {
  MAX_COMPLETENESS_DAYS,
  buildCompletenessMatrix,
  getDefaultCompletenessRangeWib,
  getInclusiveDaysCount,
  getWibTodayDateString,
  isValidYmdDate,
  type CompletenessDailyCountInput,
  type CompletenessDeviceInput,
  type CompletenessFilterOptions,
  type CompletenessWeekRowInput,
} from "@/lib/iot-completeness";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

const querySchema = z.object({
  startDate: z
    .string()
    .regex(YMD_RE, "Format tanggal mulai harus YYYY-MM-DD.")
    .refine(isValidYmdDate, "Tanggal mulai tidak valid."),
  endDate: z
    .string()
    .regex(YMD_RE, "Format tanggal selesai harus YYYY-MM-DD.")
    .refine(isValidYmdDate, "Tanggal selesai tidak valid."),
  companyCode: z.string().trim().min(1).max(60),
  estate: z.string().trim().min(1).max(60),
  includeInactive: z
    .enum(["true", "false"])
    .transform((val) => val === "true"),
});

function buildFilterOptions(
  rows: Array<{ companyCode: string; estate: string }>
): CompletenessFilterOptions {
  const companySet = new Set<string>();
  const estateMap = new Map<string, Set<string>>();
  const allEstateSet = new Set<string>();

  for (const row of rows) {
    const comp = row.companyCode?.trim();
    const est = row.estate?.trim();
    if (!comp) continue;
    companySet.add(comp);
    if (!estateMap.has(comp)) {
      estateMap.set(comp, new Set<string>());
    }
    if (est) {
      estateMap.get(comp)!.add(est);
      allEstateSet.add(est);
    }
  }

  const companies = Array.from(companySet).sort((a, b) => a.localeCompare(b));
  const estatesByCompany: Record<string, string[]> = {};
  for (const comp of companies) {
    estatesByCompany[comp] = Array.from(estateMap.get(comp) ?? []).sort((a, b) =>
      a.localeCompare(b)
    );
  }
  const allEstates = Array.from(allEstateSet).sort((a, b) => a.localeCompare(b));

  return {
    companies,
    estatesByCompany,
    allEstates,
  };
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const defaults = getDefaultCompletenessRangeWib();

    const rawStart = searchParams.get("startDate")?.trim();
    const rawEnd = searchParams.get("endDate")?.trim();
    const rawCompany = searchParams.get("companyCode")?.trim();
    const rawEstate = searchParams.get("estate")?.trim();
    const rawIncludeInactive = searchParams.get("includeInactive")?.trim();

    const parsed = querySchema.parse({
      startDate: rawStart || defaults.startDate,
      endDate: rawEnd || defaults.endDate,
      companyCode: rawCompany || "ALL",
      estate: rawEstate || "ALL",
      includeInactive: rawIncludeInactive || "false",
    });

    if (parsed.startDate > parsed.endDate) {
      return NextResponse.json(
        { error: "Tanggal mulai harus sama dengan atau sebelum tanggal selesai." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const inclusiveDays = getInclusiveDaysCount(parsed.startDate, parsed.endDate);
    if (inclusiveDays > MAX_COMPLETENESS_DAYS) {
      return NextResponse.json(
        {
          error: `Rentang tanggal paling lama ${MAX_COMPLETENESS_DAYS} hari per permintaan.`,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // shortcut: batas 90 hari per query langsung ke tmat_hourly, naikkan dengan tabel rekap harian jika perlu rentang tahunan
    const [filterRows, deviceRows, dailyCountRows, weekRows, latestRows] =
      await Promise.all([
        sql`
          SELECT DISTINCT
            company_code AS "companyCode",
            estate
          FROM tmat_devices
          WHERE active = true OR ${parsed.includeInactive}::boolean = true
          ORDER BY company_code ASC, estate ASC;
        `,
        sql`
          SELECT
            id::text AS id,
            company_code AS "companyCode",
            device_id AS "deviceId",
            device_name AS "deviceName",
            estate,
            block,
            active
          FROM tmat_devices
          WHERE (active = true OR ${parsed.includeInactive}::boolean = true)
            AND (${parsed.companyCode}::text = 'ALL' OR company_code = ${parsed.companyCode}::text)
            AND (${parsed.estate}::text = 'ALL' OR estate = ${parsed.estate}::text)
          ORDER BY company_code ASC, estate ASC, block ASC, device_name ASC;
        `,
        sql`
          SELECT
            h.device_id::text AS "deviceId",
            to_char(h.record_date, 'YYYY-MM-DD') AS "recordDate",
            COUNT(DISTINCT h.record_hour) FILTER (
              WHERE h.tmat_value IS NOT NULL
                AND h.record_hour >= 0
                AND h.record_hour <= 23
            )::int AS "filledHours"
          FROM tmat_hourly h
          JOIN tmat_devices d ON d.id = h.device_id
          WHERE h.record_date >= ${parsed.startDate}::date
            AND h.record_date <= ${parsed.endDate}::date
            AND (d.active = true OR ${parsed.includeInactive}::boolean = true)
            AND (${parsed.companyCode}::text = 'ALL' OR d.company_code = ${parsed.companyCode}::text)
            AND (${parsed.estate}::text = 'ALL' OR d.estate = ${parsed.estate}::text)
          GROUP BY h.device_id, h.record_date;
        `,
        sql`
          SELECT
            cw.gis_week_id AS "gisWeekId",
            cw.week_name AS "weekName",
            cw.formatted_name AS "formattedName",
            to_char(cw.start_date, 'YYYY-MM-DD') AS "startDate",
            to_char(cw.end_date, 'YYYY-MM-DD') AS "endDate"
          FROM calendar_weeks cw
          WHERE cw.start_date <= ${parsed.endDate}::date
            AND cw.end_date >= ${parsed.startDate}::date
          ORDER BY cw.gis_week_id ASC;
        `,
        sql`
          SELECT
            to_char(h.record_date, 'YYYY-MM-DD') AS "latestDataDate",
            h.record_hour AS "latestDataHour"
          FROM tmat_hourly h
          JOIN tmat_devices d ON d.id = h.device_id
          WHERE h.tmat_value IS NOT NULL
            AND (d.active = true OR ${parsed.includeInactive}::boolean = true)
            AND (${parsed.companyCode}::text = 'ALL' OR d.company_code = ${parsed.companyCode}::text)
            AND (${parsed.estate}::text = 'ALL' OR d.estate = ${parsed.estate}::text)
          ORDER BY h.record_date DESC, h.record_hour DESC
          LIMIT 1;
        `,
      ]);

    const todayWib = getWibTodayDateString();
    const latest = latestRows[0] as
      | { latestDataDate?: string | null; latestDataHour?: number | null }
      | undefined;

    const payload = buildCompletenessMatrix({
      startDate: parsed.startDate,
      endDate: parsed.endDate,
      companyCode: parsed.companyCode,
      estate: parsed.estate,
      includeInactive: parsed.includeInactive,
      todayWib,
      devices: deviceRows as CompletenessDeviceInput[],
      dailyCounts: dailyCountRows as CompletenessDailyCountInput[],
      weeksRows: weekRows as CompletenessWeekRowInput[],
      filterOptions: buildFilterOptions(
        filterRows as Array<{ companyCode: string; estate: string }>
      ),
      latestDataDate: latest?.latestDataDate ?? null,
      latestDataHour:
        latest?.latestDataHour !== undefined && latest?.latestDataHour !== null
          ? Number(latest.latestDataHour)
          : null,
    });

    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.errors[0]?.message || "Parameter permintaan tidak valid." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memuat data kelengkapan IoT.";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
