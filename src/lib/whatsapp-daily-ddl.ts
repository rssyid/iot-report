import { sql } from "../db";

let ensured = false;
let ensurePromise: Promise<void> | null = null;

async function checkAllTablesExist(): Promise<boolean> {
  const [row] = await sql`
    SELECT
      to_regclass('public.tmas_wa_stations') AS s,
      to_regclass('public.tmas_wa_hourly') AS h,
      to_regclass('public.tmas_wa_sync_logs') AS l,
      to_regclass('public.tmas_wa_monthly_overrides') AS o
  `;
  return Boolean(row?.s && row?.h && row?.l && row?.o);
}

async function seedDefaultStations(): Promise<void> {
  await sql`
    INSERT INTO tmas_wa_stations (
      station_key,
      display_order,
      location_label,
      chart_title,
      company_code,
      device_id,
      device_name,
      y_min,
      y_max,
      y_step,
      show_right_axis,
      show_zero_line,
      max_line_value,
      band_min,
      band_max,
      caption_template,
      active
    )
    VALUES
      (
        'simpang_kanan',
        1,
        'Simpang Kanan',
        'Posisi TMAS di POS KPP (Guest House)',
        'PT.THIP',
        '238453',
        'TH-PUL-KPP-S-HK033-AWL',
        0.00,
        3.00,
        0.25,
        false,
        false,
        2.35,
        2.00,
        2.10,
        'Berikut Grafik Pasang Surut {location}, {date}',
        true
      ),
      (
        'sungai_guntung',
        2,
        'Sungai Guntung',
        'Posisi TMAS di OVERFLOW CENDANA',
        'PT.THIP',
        '901238434',
        'TH-CEN-OVERFLOW-S-HK020-AWL',
        -0.70,
        3.80,
        0.50,
        true,
        true,
        2.85,
        2.45,
        2.60,
        'Berikut Grafik Pasang Surut {location}, {date}',
        true
      )
    ON CONFLICT (station_key) DO NOTHING
  `;
}

async function runDdlStatements(): Promise<void> {
  if (await checkAllTablesExist()) {
    await seedDefaultStations();
    ensured = true;
    return;
  }

  try {
    await sql`
      CREATE TABLE IF NOT EXISTS tmas_wa_stations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        station_key VARCHAR(50) NOT NULL UNIQUE,
        display_order INTEGER NOT NULL DEFAULT 0,
        location_label TEXT NOT NULL,
        chart_title TEXT NOT NULL,
        company_code VARCHAR(30) NOT NULL DEFAULT 'PT.THIP',
        device_id VARCHAR(40) NOT NULL,
        device_name TEXT NOT NULL,
        y_min NUMERIC(8, 2) NOT NULL,
        y_max NUMERIC(8, 2) NOT NULL,
        y_step NUMERIC(8, 2) NOT NULL,
        show_right_axis BOOLEAN NOT NULL DEFAULT false,
        show_zero_line BOOLEAN NOT NULL DEFAULT false,
        max_line_value NUMERIC(8, 2) NOT NULL,
        band_min NUMERIC(8, 2) NOT NULL,
        band_max NUMERIC(8, 2) NOT NULL,
        caption_template TEXT NOT NULL DEFAULT 'Berikut Grafik Pasang Surut {location}, {date}',
        active BOOLEAN NOT NULL DEFAULT true,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS tmas_wa_hourly (
        id BIGSERIAL PRIMARY KEY,
        station_key VARCHAR(50) NOT NULL REFERENCES tmas_wa_stations(station_key) ON DELETE CASCADE,
        record_date DATE NOT NULL,
        record_hour INTEGER NOT NULL,
        raw_value_m NUMERIC(8, 4),
        manual_value_m NUMERIC(8, 4),
        battery NUMERIC(8, 2),
        signal NUMERIC(8, 2),
        synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT tmas_wa_hourly_station_date_hour_unique UNIQUE (station_key, record_date, record_hour)
      )
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS tmas_wa_hourly_station_date_idx
      ON tmas_wa_hourly (station_key, record_date)
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS tmas_wa_sync_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        report_date DATE NOT NULL,
        upstream_sync_triggered BOOLEAN NOT NULL DEFAULT false,
        upstream_sync_method VARCHAR(80),
        upstream_last_sync_at TIMESTAMPTZ,
        rows_upserted INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'completed',
        warning_message TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS tmas_wa_monthly_overrides (
        id BIGSERIAL PRIMARY KEY,
        station_key VARCHAR(50) NOT NULL REFERENCES tmas_wa_stations(station_key) ON DELETE CASCADE,
        year_month VARCHAR(7) NOT NULL,
        max_line_value NUMERIC(8, 2) NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT tmas_wa_monthly_overrides_station_ym_unique UNIQUE (station_key, year_month)
      )
    `;

    await seedDefaultStations();
    ensured = true;
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "23505" && (await checkAllTablesExist())) {
      await seedDefaultStations();
      ensured = true;
      return;
    }
    throw err;
  }
}

/**
 * Ensure WhatsApp daily report tables and default station configs exist.
 */
export async function ensureWhatsappDailyTables(): Promise<void> {
  if (ensured) return;
  if (!ensurePromise) {
    ensurePromise = runDdlStatements().catch((err) => {
      ensurePromise = null;
      throw err;
    });
  }
  await ensurePromise;
}
