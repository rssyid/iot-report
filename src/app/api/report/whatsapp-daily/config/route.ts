import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z, ZodError } from "zod";
import { db } from "@/db";
import { tmasWaStations } from "@/db/schema";
import { ensureWhatsappDailyTables } from "@/lib/whatsapp-daily-ddl";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const configUpdateSchema = z
  .object({
    stationKey: z.string().trim().min(1),
    locationLabel: z.string().trim().min(1, "Nama lokasi wajib diisi.").max(80),
    chartTitle: z.string().trim().min(1, "Judul grafik wajib diisi.").max(140),
    yMin: z.number().min(-20).max(50),
    yMax: z.number().min(-20).max(50),
    yStep: z.number().positive("Step sumbu Y harus lebih besar dari 0.").max(20),
    showRightAxis: z.boolean(),
    showZeroLine: z.boolean(),
    maxLineValue: z.number().min(-20).max(50),
    bandMin: z.number().min(-20).max(50),
    bandMax: z.number().min(-20).max(50),
    captionTemplate: z
      .string()
      .trim()
      .min(1, "Template caption wajib diisi.")
      .max(240),
  })
  .refine((d) => d.yMax > d.yMin, {
    message: "Batas atas sumbu Y harus lebih besar dari batas bawah sumbu Y.",
    path: ["yMax"],
  })
  .refine((d) => d.bandMax >= d.bandMin, {
    message: "Batas atas pita biru harus lebih besar atau sama dengan batas bawah.",
    path: ["bandMax"],
  });

export async function PATCH(req: Request) {
  try {
    await ensureWhatsappDailyTables();
    const rawBody = await req.json().catch(() => ({}));
    const body = configUpdateSchema.parse(rawBody);

    const [updated] = await db
      .update(tmasWaStations)
      .set({
        locationLabel: body.locationLabel,
        chartTitle: body.chartTitle,
        yMin: body.yMin.toFixed(2),
        yMax: body.yMax.toFixed(2),
        yStep: body.yStep.toFixed(2),
        showRightAxis: body.showRightAxis,
        showZeroLine: body.showZeroLine,
        maxLineValue: body.maxLineValue.toFixed(2),
        bandMin: body.bandMin.toFixed(2),
        bandMax: body.bandMax.toFixed(2),
        captionTemplate: body.captionTemplate,
        updatedAt: new Date(),
      })
      .where(eq(tmasWaStations.stationKey, body.stationKey))
      .returning();

    if (!updated) {
      return NextResponse.json(
        { error: `Stasiun "${body.stationKey}" tidak ditemukan.` },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        message: "Pengaturan grafik berhasil disimpan.",
        station: {
          stationKey: updated.stationKey,
          displayOrder: updated.displayOrder,
          locationLabel: updated.locationLabel,
          chartTitle: updated.chartTitle,
          companyCode: updated.companyCode,
          deviceId: updated.deviceId,
          deviceName: updated.deviceName,
          yMin: Number(updated.yMin),
          yMax: Number(updated.yMax),
          yStep: Number(updated.yStep),
          showRightAxis: updated.showRightAxis,
          showZeroLine: updated.showZeroLine,
          maxLineValue: Number(updated.maxLineValue),
          bandMin: Number(updated.bandMin),
          bandMax: Number(updated.bandMax),
          captionTemplate: updated.captionTemplate,
          active: updated.active,
        },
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
        { error: err.errors[0]?.message || "Konfigurasi grafik tidak valid." },
        { status: 400 }
      );
    }
    const message =
      err instanceof Error ? err.message : "Gagal menyimpan pengaturan grafik.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
