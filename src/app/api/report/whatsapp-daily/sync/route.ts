import { NextResponse } from "next/server";
import { z, ZodError } from "zod";
import {
  getDefaultWhatsappReportDateWib,
  isValidYmd,
} from "@/lib/whatsapp-daily-engine";
import {
  loadWhatsappDailyReport,
  syncWhatsappDailyData,
} from "@/lib/whatsapp-daily-sync";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";
export const maxDuration = 60;

const syncRequestSchema = z.object({
  date: z
    .string()
    .trim()
    .refine(isValidYmd, "Format tanggal tidak valid. Gunakan pola YYYY-MM-DD.")
    .optional(),
  mode: z.enum(["month", "backfill"]).optional(),
  startDate: z
    .string()
    .trim()
    .refine(isValidYmd, "Format startDate tidak valid. Gunakan pola YYYY-MM-DD.")
    .optional(),
});

export async function POST(req: Request) {
  try {
    const rawBody = await req.json().catch(() => ({}));
    const body = syncRequestSchema.parse(rawBody);
    const reportDate = body.date ?? getDefaultWhatsappReportDateWib();

    const sync = await syncWhatsappDailyData(reportDate, {
      mode: body.mode,
      startDate: body.startDate,
    });
    const report = await loadWhatsappDailyReport(reportDate, {
      skipLiveLastSync: true,
      preloadedLastSync: sync.upstreamLastSyncAt
        ? new Date(sync.upstreamLastSyncAt)
        : null,
    });

    return NextResponse.json(
      {
        message: "Sinkronisasi data TMAS selesai.",
        sync,
        report,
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
        { error: err.errors[0]?.message || "Parameter sinkronisasi tidak valid." },
        { status: 400 }
      );
    }
    const message =
      err instanceof Error
        ? err.message
        : "Sinkronisasi laporan harian WhatsApp gagal.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
