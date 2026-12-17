import { NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { isValidYmd } from "@/lib/whatsapp-daily-engine";
import { getDefaultWlrReportDateWib } from "@/lib/wlr-daily-engine";
import { loadWlrDailyReport, syncWlrDailyData } from "@/lib/wlr-daily-sync";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";
export const maxDuration = 60;

const syncSchema = z.object({
  date: z
    .string()
    .trim()
    .refine(isValidYmd, "Format tanggal tidak valid. Gunakan pola YYYY-MM-DD.")
    .optional(),
  regionCode: z.string().trim().min(1).max(30).optional(),
});

export async function POST(req: Request) {
  try {
    const rawBody = await req.json().catch(() => ({}));
    const body = syncSchema.parse(rawBody);
    const reportDate = body.date ?? getDefaultWlrReportDateWib();
    const regionCode = body.regionCode ?? "region_1";

    const sync = await syncWlrDailyData(reportDate, { regionCode });
    const report = await loadWlrDailyReport(reportDate, { regionCode });

    return NextResponse.json(
      {
        message: "Sinkronisasi data WLP selesai.",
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
        { error: err.issues[0]?.message ?? "Payload sinkronisasi WLP tidak valid." },
        { status: 400 }
      );
    }
    const message =
      err instanceof Error
        ? err.message
        : "Gagal menyinkronkan data WLP dari GIS.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
