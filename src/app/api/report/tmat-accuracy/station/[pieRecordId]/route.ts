import { NextResponse } from "next/server";
import { ZodError } from "zod";
import {
  isMissingRelationError,
  loadSingleStationAccuracyBundle,
  resolveReportParams,
} from "@/lib/tmat-accuracy-query";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function GET(
  req: Request,
  context: { params: { pieRecordId: string } }
) {
  try {
    const pieRecordId = decodeURIComponent(context.params.pieRecordId || "").trim();
    if (!pieRecordId) {
      return NextResponse.json(
        { error: "Parameter pieRecordId wajib diisi." },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(req.url);
    const { startDate, endDate, rainEstateOnly } = resolveReportParams(searchParams);

    const result = await loadSingleStationAccuracyBundle({
      pieRecordId,
      startDate,
      endDate,
      rainEstateOnly,
    });

    if (!result || !result.bundle) {
      return NextResponse.json(
        { error: `Stasiun ${pieRecordId} tidak ditemukan di database.` },
        { status: 404 }
      );
    }

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: err.errors[0]?.message || "Parameter stasiun tidak valid." },
        { status: 400 }
      );
    }
    if (isMissingRelationError(err)) {
      return NextResponse.json(
        {
          error:
            "Tabel laporan akurasi TMAT belum tersedia di database. Jalankan skrip migrasi tabel terlebih dahulu.",
        },
        { status: 503 }
      );
    }
    const message =
      err instanceof Error ? err.message : "Gagal memuat detail stasiun TMAT.";
    const status = message.includes("Tanggal") || message.includes("Rentang") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
