import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z, ZodError } from "zod";
import { db } from "@/db";
import { wlrWaGraphs } from "@/db/schema";
import { isValidYmd } from "@/lib/whatsapp-daily-engine";
import { getDefaultWlrReportDateWib } from "@/lib/wlr-daily-engine";
import { findWlrGraphByKey, loadWlrDailyReport } from "@/lib/wlr-daily-sync";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const putConfigSchema = z.object({
  graphKey: z.string().trim().min(1),
  reportDate: z
    .string()
    .trim()
    .refine(isValidYmd, "Format reportDate tidak valid. Gunakan pola YYYY-MM-DD.")
    .optional(),
  outletNotes: z.array(z.string().trim().max(200)).max(25).optional(),
  tmasTarget: z.number().min(-10).max(50).optional(),
  waGroups: z
    .array(
      z.object({
        targetLabel: z.string().trim().min(1).max(80),
        targetMdpl: z.number().min(-10).max(50),
        stations: z.array(
          z.object({
            label: z.string().trim().min(1).max(80),
            stationId: z.string().trim().min(1).max(40),
            stationName: z.string().trim().min(1).max(80),
          })
        ),
      })
    )
    .optional(),
});

export async function PUT(req: Request) {
  try {
    const rawBody = await req.json().catch(() => ({}));
    const body = putConfigSchema.parse(rawBody);

    const graph = await findWlrGraphByKey(body.graphKey);
    if (!graph) {
      return NextResponse.json(
        { error: `Grafik WLP "${body.graphKey}" tidak ditemukan.` },
        { status: 404 }
      );
    }

    const patch: Partial<typeof wlrWaGraphs.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (body.outletNotes !== undefined) {
      patch.outletNotes = body.outletNotes.filter((line) => line.length > 0);
    }
    if (body.tmasTarget !== undefined) {
      patch.tmasTarget = body.tmasTarget.toFixed(2);
    }
    if (body.waGroups !== undefined) {
      patch.waGroups = body.waGroups;
    }

    await db
      .update(wlrWaGraphs)
      .set(patch)
      .where(eq(wlrWaGraphs.graphKey, body.graphKey));

    const reportDate = body.reportDate ?? getDefaultWlrReportDateWib();
    const report = await loadWlrDailyReport(reportDate, {
      regionCode: graph.regionCode,
    });

    return NextResponse.json({
      message: "Konfigurasi WLP disimpan.",
      report,
    });
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Payload konfigurasi WLP tidak valid." },
        { status: 400 }
      );
    }
    const message =
      err instanceof Error
        ? err.message
        : "Gagal menyimpan konfigurasi WLP.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
