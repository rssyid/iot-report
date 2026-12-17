import { NextResponse } from "next/server";
import { isValidYmd } from "@/lib/whatsapp-daily-engine";
import { getDefaultWlrReportDateWib } from "@/lib/wlr-daily-engine";
import { loadWlrDailyReport } from "@/lib/wlr-daily-sync";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const rawDate = searchParams.get("date");
    const reportDate =
      rawDate && rawDate.trim() !== ""
        ? rawDate.trim()
        : getDefaultWlrReportDateWib();

    if (!isValidYmd(reportDate)) {
      return NextResponse.json(
        { error: "Format tanggal tidak valid. Gunakan pola YYYY-MM-DD." },
        { status: 400 }
      );
    }

    const regionCode = searchParams.get("region")?.trim() || "region_1";
    const report = await loadWlrDailyReport(reportDate, { regionCode });
    return NextResponse.json(report, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal memuat data laporan harian WLP.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
