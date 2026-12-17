import { NextRequest, NextResponse } from "next/server";
import { ZodError, z } from "zod";
import { sql } from "@/db";
import {
  buildHourlyDetailSlots,
  formatTanggalIndonesia,
  getWibTodayDateString,
  isValidYmdDate,
  type CompletenessDetailResponse,
  type RawHourlyRowInput,
} from "@/lib/iot-completeness";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

const detailQuerySchema = z.object({
  deviceId: z.string().trim().uuid("Format deviceId harus UUID yang valid."),
  date: z
    .string()
    .trim()
    .regex(YMD_RE, "Format tanggal harus YYYY-MM-DD.")
    .refine(isValidYmdDate, "Tanggal kalender tidak valid."),
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = detailQuerySchema.parse({
      deviceId: searchParams.get("deviceId") ?? "",
      date: searchParams.get("date") ?? "",
    });

    const deviceRows = await sql`
      SELECT
        id::text AS id,
        company_code AS "companyCode",
        device_id AS "deviceId",
        device_name AS "deviceName",
        estate,
        block,
        active
      FROM tmat_devices
      WHERE id = ${parsed.deviceId}::uuid
      LIMIT 1;
    `;

    const device = deviceRows[0] as
      | CompletenessDetailResponse["device"]
      | undefined;

    if (!device) {
      return NextResponse.json(
        { error: "Perangkat tidak ditemukan." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const rawRows = await sql`
      SELECT
        record_hour AS "recordHour",
        tmat_value::float AS "tmatValue",
        battery::float AS "battery",
        signal::float AS "signal",
        ch_rainfall::float AS "chRainfall"
      FROM tmat_hourly
      WHERE device_id = ${parsed.deviceId}::uuid
        AND record_date = ${parsed.date}::date
      ORDER BY record_hour ASC;
    `;

    const computed = buildHourlyDetailSlots(rawRows as RawHourlyRowInput[]);
    const todayWib = getWibTodayDateString();

    const payload: CompletenessDetailResponse = {
      device,
      date: parsed.date,
      dateLabelId: formatTanggalIndonesia(parsed.date),
      isTodayWib: parsed.date === todayWib,
      filledHours: computed.filledHours,
      nullValueHours: computed.nullValueHours,
      missingHours: computed.missingHours,
      incompleteHours: computed.incompleteHours,
      completenessPct: computed.completenessPct,
      missingHourRanges: computed.missingHourRanges,
      slots: computed.slots,
    };

    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.errors[0]?.message || "Parameter rincian tidak valid." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memuat rincian kelengkapan perangkat.";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
