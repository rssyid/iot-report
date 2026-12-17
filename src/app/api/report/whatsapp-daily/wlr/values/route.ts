import { NextResponse } from "next/server";
import { and, eq, inArray, sql as drizzleSql } from "drizzle-orm";
import { z, ZodError } from "zod";
import { db } from "@/db";
import { wlrWaDaily } from "@/db/schema";
import { isValidYmd } from "@/lib/whatsapp-daily-engine";
import { getDefaultWlrReportDateWib } from "@/lib/wlr-daily-engine";
import { findWlrGraphByKey, loadWlrDailyReport } from "@/lib/wlr-daily-sync";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const putValuesSchema = z.union([
  z.object({
    graphKey: z.string().trim().min(1),
    reportDate: z
      .string()
      .trim()
      .refine(isValidYmd, "Format reportDate tidak valid. Gunakan pola YYYY-MM-DD.")
      .optional(),
    resetDates: z
      .array(z.string().trim().refine(isValidYmd))
      .min(1)
      .max(2),
    resetAll: z.literal(true),
  }),
  z.object({
    graphKey: z.string().trim().min(1),
    reportDate: z
      .string()
      .trim()
      .refine(isValidYmd, "Format reportDate tidak valid. Gunakan pola YYYY-MM-DD.")
      .optional(),
    updates: z
      .array(
        z.object({
          stationId: z.string().trim().min(1).max(40),
          stationName: z.string().trim().max(80).optional(),
          recordDate: z
            .string()
            .trim()
            .refine(isValidYmd, "Format recordDate tidak valid."),
          manualLevelMdpl: z.number().min(-10).max(50).nullable(),
        })
      )
      .min(1)
      .max(20),
  }),
]);

export async function PUT(req: Request) {
  try {
    const rawBody = await req.json().catch(() => ({}));
    const body = putValuesSchema.parse(rawBody);

    const graph = await findWlrGraphByKey(body.graphKey);
    if (!graph) {
      return NextResponse.json(
        { error: `Grafik WLP "${body.graphKey}" tidak ditemukan.` },
        { status: 404 }
      );
    }

    const reportDate = body.reportDate ?? getDefaultWlrReportDateWib();

    if ("resetAll" in body && body.resetAll) {
      const stationIds = graph.waGroups.flatMap((g) =>
        g.stations.map((s) => s.stationId)
      );
      if (stationIds.length > 0) {
        await db
          .update(wlrWaDaily)
          .set({
            manualLevelMdpl: null,
            updatedAt: new Date(),
          })
          .where(
            and(
              inArray(wlrWaDaily.stationId, stationIds),
              inArray(wlrWaDaily.recordDate, body.resetDates)
            )
          );
      }
    } else if ("updates" in body) {
      const now = new Date();
      const rows = body.updates.map((u) => ({
        stationId: u.stationId,
        stationName: u.stationName ?? "",
        recordDate: u.recordDate,
        manualLevelMdpl:
          u.manualLevelMdpl === null ? null : u.manualLevelMdpl.toFixed(4),
        syncedAt: now,
        updatedAt: now,
      }));

      await db
        .insert(wlrWaDaily)
        .values(rows)
        .onConflictDoUpdate({
          target: [wlrWaDaily.stationId, wlrWaDaily.recordDate],
          set: {
            manualLevelMdpl: drizzleSql`excluded.manual_level_mdpl`,
            updatedAt: drizzleSql`excluded.updated_at`,
          },
        });
    }

    const report = await loadWlrDailyReport(reportDate, {
      regionCode: graph.regionCode,
    });
    return NextResponse.json({
      message: "Nilai elevasi WLP diperbarui.",
      report,
    });
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Payload koreksi WLP tidak valid." },
        { status: 400 }
      );
    }
    const message =
      err instanceof Error
        ? err.message
        : "Gagal menyimpan koreksi elevasi WLP.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
