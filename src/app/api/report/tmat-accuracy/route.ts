import { NextResponse } from "next/server";
import { ZodError } from "zod";
import {
  isMissingRelationError,
  loadTmatAccuracyReport,
  resolveReportParams,
} from "@/lib/tmat-accuracy-query";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const params = resolveReportParams(searchParams);
    const data = await loadTmatAccuracyReport(params);

    return NextResponse.json(
      {
        meta: data.meta,
        kpi: data.kpi,
        stationSummaries: data.stationSummaries,
        manualDetails: data.manualDetails,
        rainDetails: data.rainDetails,
        coverageRecaps: data.coverageRecaps,
        weeklyTrend: data.weeklyTrend,
        anomalousIds: data.anomalousIds,
        availableCoverages: data.availableCoverages,
        lastSync: data.lastSync,
        credentialsConfigured: data.credentialsConfigured,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: err.errors[0]?.message || "Parameter laporan tidak valid." },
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
      err instanceof Error ? err.message : "Gagal memuat laporan akurasi TMAT.";
    const status = message.includes("Tanggal") || message.includes("Rentang") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
