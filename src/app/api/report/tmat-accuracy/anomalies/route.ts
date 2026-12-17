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

    const anomalies = data.anomalousIds
      .map((pid) => data.bundlesById[pid])
      .filter(Boolean);

    return NextResponse.json(
      {
        meta: data.meta,
        coverageRecaps: data.coverageRecaps,
        anomalies,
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
        { error: err.errors[0]?.message || "Parameter laporan anomali tidak valid." },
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
      err instanceof Error ? err.message : "Gagal memuat data stasiun anomali.";
    const status = message.includes("Tanggal") || message.includes("Rentang") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
