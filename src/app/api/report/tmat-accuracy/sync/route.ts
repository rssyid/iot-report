import { NextResponse } from "next/server";
import { desc, eq, sql as drizzleSql } from "drizzle-orm";
import { z, ZodError } from "zod";
import { db, sql } from "@/db";
import { tmatAccuracySyncBatches } from "@/db/schema";
import { getDefault30DayRangeWib } from "@/lib/tmat-accuracy-engine";
import {
  hasGisCredentialsConfigured,
  isMissingRelationError,
  validateDateWindow,
} from "@/lib/tmat-accuracy-query";
import {
  fetchCoverages,
  loginGisIot,
  syncCoverageToDatabase,
} from "@/lib/tmat-accuracy-scraper";
import { ensureTmatAccuracyTables } from "@/lib/tmat-accuracy-ddl";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";
export const maxDuration = 60;

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

const syncBodySchema = z.object({
  action: z.enum(["start", "sync-coverage", "finish"]).optional(),
  coverage: z.string().trim().min(1).default("Semua Coverage"),
  startDate: z.string().regex(YMD_RE, "Format tanggal mulai harus YYYY-MM-DD").optional(),
  endDate: z.string().regex(YMD_RE, "Format tanggal selesai harus YYYY-MM-DD").optional(),
  batchId: z.string().uuid().optional(),
  countCoverageSuccess: z.boolean().optional(),
  status: z.enum(["completed", "partial", "failed"]).optional(),
  errorMessage: z.string().max(1000).optional(),
});

export async function GET() {
  try {
    await ensureTmatAccuracyTables();
    await sql`
      UPDATE tmat_accuracy_sync_batches
      SET status = 'failed',
          error_message = 'Timeout atau proses terputus sebelum selesai',
          finished_at = started_at + interval '1 minute'
      WHERE status = 'running'
        AND started_at < NOW() - interval '15 minutes'
    `.catch(() => {});

    const batches = await db
      .select()
      .from(tmatAccuracySyncBatches)
      .orderBy(desc(tmatAccuracySyncBatches.startedAt))
      .limit(10);

    const [stationsRes] =
      await sql`SELECT count(*)::int AS count FROM tmat_accuracy_stations`;
    const [iotRes] =
      await sql`SELECT count(*)::int AS count FROM tmat_accuracy_iot`;
    const [manualRes] =
      await sql`SELECT count(*)::int AS count FROM tmat_accuracy_manual`;
    const [rainRes] =
      await sql`SELECT count(*)::int AS count FROM tmat_accuracy_rain`;
    const [latestIot] = await sql`
      SELECT MAX(record_at) AS latest_at FROM tmat_accuracy_iot
    `;

    return NextResponse.json(
      {
        data: batches,
        summary: {
          stationsCount: stationsRes?.count ?? 0,
          iotRows: iotRes?.count ?? 0,
          manualRows: manualRes?.count ?? 0,
          rainRows: rainRes?.count ?? 0,
          latestRecordAt: latestIot?.latest_at ?? null,
          credentialsConfigured: hasGisCredentialsConfigured(),
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (err) {
    if (isMissingRelationError(err)) {
      return NextResponse.json(
        {
          error:
            "Tabel sinkronisasi akurasi TMAT belum tersedia di database. Jalankan migrasi terlebih dahulu.",
        },
        { status: 503 }
      );
    }
    const message =
      err instanceof Error ? err.message : "Gagal memuat riwayat sinkronisasi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await ensureTmatAccuracyTables();
    const rawBody = await req.json().catch(() => ({}));
    const body = syncBodySchema.parse(rawBody);
    const defaults = getDefault30DayRangeWib();
    const startDate = body.startDate ?? defaults.startDate;
    const endDate = body.endDate ?? defaults.endDate;

    if (body.action !== "finish") {
      validateDateWindow(startDate, endDate);
    }

    if (body.action === "start") {
      const session = await loginGisIot();
      const available = await fetchCoverages(session);
      let targetCoverages: string[];
      if (body.coverage === "Semua Coverage") {
        targetCoverages = available;
      } else {
        const matched = available.filter(
          (c) => c.toLowerCase() === body.coverage.toLowerCase()
        );
        targetCoverages = matched.length > 0 ? matched : [body.coverage];
      }

      const [batch] = await db
        .insert(tmatAccuracySyncBatches)
        .values({
          requestedStartDate: startDate,
          requestedEndDate: endDate,
          coverageFilter: body.coverage,
          coverageCount: targetCoverages.length,
          status: "running",
        })
        .returning();

      return NextResponse.json({
        batchId: batch.id,
        coverages: targetCoverages,
        startDate,
        endDate,
      });
    }

    if (body.action === "sync-coverage") {
      if (!body.batchId) {
        return NextResponse.json(
          { error: "Parameter batchId wajib disertakan." },
          { status: 400 }
        );
      }

      try {
        const session = await loginGisIot();
        const result = await syncCoverageToDatabase(
          session,
          body.coverage,
          startDate,
          endDate
        );

        const countCoverage = body.countCoverageSuccess !== false;
        await db
          .update(tmatAccuracySyncBatches)
          .set({
            successCount: countCoverage
              ? drizzleSql`${tmatAccuracySyncBatches.successCount} + 1`
              : tmatAccuracySyncBatches.successCount,
            stationsCount: countCoverage
              ? drizzleSql`${tmatAccuracySyncBatches.stationsCount} + ${result.stationsCount}`
              : tmatAccuracySyncBatches.stationsCount,
            iotRows: drizzleSql`${tmatAccuracySyncBatches.iotRows} + ${result.iotRows}`,
            manualRows: drizzleSql`${tmatAccuracySyncBatches.manualRows} + ${result.manualRows}`,
            rainRows: drizzleSql`${tmatAccuracySyncBatches.rainRows} + ${result.rainRows}`,
          })
          .where(eq(tmatAccuracySyncBatches.id, body.batchId));

        return NextResponse.json({
          status: "ok",
          batchId: body.batchId,
          result,
        });
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : "Sinkronisasi coverage gagal.";
        await db
          .update(tmatAccuracySyncBatches)
          .set({
            failedCount: drizzleSql`${tmatAccuracySyncBatches.failedCount} + 1`,
            errorMessage: `${body.coverage}: ${errMsg}`.slice(0, 1000),
          })
          .where(eq(tmatAccuracySyncBatches.id, body.batchId))
          .catch(() => {});

        return NextResponse.json({ error: errMsg }, { status: 500 });
      }
    }

    if (body.action === "finish") {
      if (!body.batchId) {
        return NextResponse.json(
          { error: "Parameter batchId wajib disertakan." },
          { status: 400 }
        );
      }

      const [updated] = await db
        .update(tmatAccuracySyncBatches)
        .set({
          status: body.status ?? "completed",
          errorMessage: body.errorMessage ?? null,
          finishedAt: new Date(),
        })
        .where(eq(tmatAccuracySyncBatches.id, body.batchId))
        .returning();

      return NextResponse.json({
        status: "ok",
        batch: updated ?? null,
      });
    }

    // Default single-call orchestration for direct API consumers
    const session = await loginGisIot();
    const available = await fetchCoverages(session);
    const targetCoverages =
      body.coverage === "Semua Coverage"
        ? available
        : available.filter((c) => c.toLowerCase() === body.coverage.toLowerCase())
            .length > 0
          ? available.filter((c) => c.toLowerCase() === body.coverage.toLowerCase())
          : [body.coverage];

    const [batch] = await db
      .insert(tmatAccuracySyncBatches)
      .values({
        requestedStartDate: startDate,
        requestedEndDate: endDate,
        coverageFilter: body.coverage,
        coverageCount: targetCoverages.length,
        status: "running",
      })
      .returning();

    let successCount = 0;
    let failedCount = 0;
    let stationsCount = 0;
    let iotRows = 0;
    let manualRows = 0;
    let rainRows = 0;
    const errors: string[] = [];

    for (const cov of targetCoverages) {
      try {
        const res = await syncCoverageToDatabase(session, cov, startDate, endDate);
        successCount += 1;
        stationsCount += res.stationsCount;
        iotRows += res.iotRows;
        manualRows += res.manualRows;
        rainRows += res.rainRows;
      } catch (err) {
        failedCount += 1;
        errors.push(`${cov}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    const finalStatus =
      failedCount === 0
        ? "completed"
        : successCount > 0
          ? "partial"
          : "failed";

    await db
      .update(tmatAccuracySyncBatches)
      .set({
        successCount,
        failedCount,
        stationsCount,
        iotRows,
        manualRows,
        rainRows,
        status: finalStatus,
        errorMessage: errors.length > 0 ? errors.join(" | ").slice(0, 1000) : null,
        finishedAt: new Date(),
      })
      .where(eq(tmatAccuracySyncBatches.id, batch.id));

    return NextResponse.json({
      message: "Sinkronisasi akurasi TMAT selesai",
      batchId: batch.id,
      status: finalStatus,
      successCount,
      failedCount,
      stationsCount,
      iotRows,
      manualRows,
      rainRows,
    });
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: err.errors[0]?.message || "Parameter sinkronisasi tidak valid." },
        { status: 400 }
      );
    }
    if (isMissingRelationError(err)) {
      return NextResponse.json(
        {
          error:
            "Tabel sinkronisasi akurasi TMAT belum tersedia di database. Jalankan migrasi terlebih dahulu.",
        },
        { status: 503 }
      );
    }
    const message =
      err instanceof Error ? err.message : "Sinkronisasi akurasi TMAT gagal.";
    const status = message.includes("Tanggal") || message.includes("Rentang") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
