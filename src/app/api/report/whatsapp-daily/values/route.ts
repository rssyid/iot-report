import { NextResponse } from "next/server";
import { and, eq, sql as drizzleSql } from "drizzle-orm";
import { z, ZodError } from "zod";
import { db } from "@/db";
import { tmasWaHourly } from "@/db/schema";
import { isValidYmd } from "@/lib/whatsapp-daily-engine";
import {
  findStationByKey,
  loadWhatsappDailyReport,
} from "@/lib/whatsapp-daily-sync";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const patchValuesSchema = z.union([
  z.object({
    stationKey: z.string().trim().min(1),
    date: z
      .string()
      .trim()
      .refine(isValidYmd, "Format tanggal tidak valid. Gunakan pola YYYY-MM-DD."),
    resetAll: z.literal(true),
  }),
  z.object({
    stationKey: z.string().trim().min(1),
    date: z
      .string()
      .trim()
      .refine(isValidYmd, "Format tanggal tidak valid. Gunakan pola YYYY-MM-DD."),
    updates: z
      .array(
        z.object({
          hour: z.number().int().min(0).max(23),
          manualValueM: z.number().min(-20).max(50).nullable(),
        })
      )
      .min(1)
      .max(24),
  }),
]);

export async function PATCH(req: Request) {
  try {
    const rawBody = await req.json().catch(() => ({}));
    const body = patchValuesSchema.parse(rawBody);

    const station = await findStationByKey(body.stationKey);
    if (!station) {
      return NextResponse.json(
        { error: `Stasiun "${body.stationKey}" tidak ditemukan.` },
        { status: 404 }
      );
    }

    if ("resetAll" in body && body.resetAll) {
      await db
        .update(tmasWaHourly)
        .set({
          manualValueM: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tmasWaHourly.stationKey, body.stationKey),
            eq(tmasWaHourly.recordDate, body.date)
          )
        );
    } else if ("updates" in body) {
      const now = new Date();
      const rows = body.updates.map((item) => ({
        stationKey: body.stationKey,
        recordDate: body.date,
        recordHour: item.hour,
        manualValueM:
          item.manualValueM !== null
            ? Number(item.manualValueM.toFixed(4)).toFixed(4)
            : null,
        syncedAt: now,
        updatedAt: now,
      }));
      await db
        .insert(tmasWaHourly)
        .values(rows)
        .onConflictDoUpdate({
          target: [
            tmasWaHourly.stationKey,
            tmasWaHourly.recordDate,
            tmasWaHourly.recordHour,
          ],
          set: {
            manualValueM: drizzleSql`EXCLUDED.manual_value_m`,
            updatedAt: now,
          },
        });
    }

    const report = await loadWhatsappDailyReport(body.date);
    return NextResponse.json(
      {
        message: "Nilai TMAS 24 jam berhasil diperbarui.",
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
        { error: err.errors[0]?.message || "Data pembaruan nilai tidak valid." },
        { status: 400 }
      );
    }
    const message =
      err instanceof Error ? err.message : "Gagal menyimpan editan nilai TMAS.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
