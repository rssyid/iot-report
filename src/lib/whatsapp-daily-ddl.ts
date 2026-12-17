import { sql } from "../db";

let ensured = false;
let ensurePromise: Promise<void> | null = null;

async function checkAllTablesExist(): Promise<boolean> {
  const [row] = await sql`
    SELECT
      to_regclass('public.tmas_wa_stations') AS s,
      to_regclass('public.tmas_wa_hourly') AS h,
      to_regclass('public.tmas_wa_sync_logs') AS l,
      to_regclass('public.tmas_wa_monthly_overrides') AS o,
      to_regclass('public.wlr_wa_graphs') AS wg,
      to_regclass('public.wlr_wa_daily') AS wd,
      to_regclass('public.wlr_wa_rainfall') AS wr
  `;
  return Boolean(row?.s && row?.h && row?.l && row?.o && row?.wg && row?.wd && row?.wr);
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

async function seedDefaultWlrGraphs(): Promise<void> {
  const kut2ChartStations = JSON.stringify([
    { stationId: "RSRAM-1369-147", stationName: "RA 02-5703A", color: "#0BEAF2", displayOrder: 1, symbol: "circle" },
    { stationId: "RSMER-1367-207", stationName: "RA 01-7203", color: "#008000", displayOrder: 2, symbol: "circle" },
    { stationId: "RSKEP-1421-277", stationName: "RA 03-4303", color: "#000000", displayOrder: 3, symbol: "triangle" },
    { stationId: "RSSEN-1361-419", stationName: "RA 09-18", color: "#FF0000", displayOrder: 4, symbol: "circle" },
    { stationId: "RSSUN-1381-149", stationName: "RA 06-3003", color: "#29DDC2", displayOrder: 5, symbol: "circle" },
    { stationId: "RSKEP-1365-151", stationName: "RA 03-5003", color: "#F59DB9", displayOrder: 6, symbol: "circle" },
  ]);

  const kut2WaGroups = JSON.stringify([
    {
      targetLabel: "Target level",
      targetMdpl: 5.55,
      stations: [
        { label: "Meranti", stationId: "RSMER-1367-207", stationName: "RA 01-7203" },
        { label: "Kempas", stationId: "RSKEP-1421-277", stationName: "RA 03-4303" },
        { label: "Sungkai", stationId: "RSSUN-1381-149", stationName: "RA 06-3003" },
        { label: "Sentigi", stationId: "RSSEN-1361-419", stationName: "RA 09-18" },
      ],
    },
  ]);

  const kut2OutletNotes = JSON.stringify([
    "Sentigi : Pintu air KSU terbuka 2 pintu",
    "Sentigi : Weir beton 1 terbuka",
    "Sentigi : Siphon Gravitasi tidak aktif",
    "Ramin : Weir HDPE 60-02 terbuka",
    "Ramin : Weir Besi terbuka",
  ]);

  const kut2RainEstates = JSON.stringify(["MER", "RAM", "KEP", "SUN", "SEN"]);

  const kut3ChartStations = JSON.stringify([
    { stationId: "RSNAS-1407-323", stationName: "RA 07-5209A", color: "#FF0000", displayOrder: 1, symbol: "circle" },
    { stationId: "RSCEN-1545-342", stationName: "RA 11-OVERFLOW", color: "#5DA667", displayOrder: 2, symbol: "circle" },
    { stationId: "RSCEN-1385-046", stationName: "RA 11-0922", color: "#32E9FE", displayOrder: 3, symbol: "circle" },
    { stationId: "RSMHO-1374-055", stationName: "RA 08-3209", color: "#BF7810", displayOrder: 4, symbol: "circle" },
    { stationId: "RSPUL-1377-095", stationName: "RA 10-2915", color: "#000000", displayOrder: 5, symbol: "triangle" },
    { stationId: "RSTEB-1371-143", stationName: "RA 05-5808", color: "#0000FF", displayOrder: 6, symbol: "circle" },
  ]);

  const kut3WaGroups = JSON.stringify([
    {
      targetLabel: "Target level KUT3",
      targetMdpl: 3.01,
      stations: [
        { label: "Tembusu", stationId: "RSTEB-1371-143", stationName: "RA 05-5808" },
        { label: "Nagasari", stationId: "RSNAS-1407-323", stationName: "RA 07-5209A" },
        { label: "Mahoni", stationId: "RSMHO-1374-055", stationName: "RA 08-3209" },
      ],
    },
    {
      targetLabel: "Target level KUT4",
      targetMdpl: 2.81,
      stations: [
        { label: "Pulai", stationId: "RSPUL-1377-095", stationName: "RA 10-2915" },
      ],
    },
  ]);

  const kut3OutletNotes = JSON.stringify([
    "Pulai : Pintu air KCB 14 tertutup",
    "Pulai : Syphon Grav aktif 9 unit",
    "Pulai : Weir HDPE Seraya tertutup",
    "Nagasari : Gorong2 (45/46-09) terbuka",
    "Cendana : Overflow terbuka 13 pintu",
  ]);

  const kut3RainEstates = JSON.stringify(["PUL", "CEN", "TEB", "NAS", "MHO"]);

  await sql`
    INSERT INTO wlr_wa_graphs (
      graph_key,
      region_code,
      display_order,
      wm_area_id,
      wlr_graph_id,
      title,
      wa_header,
      y_min,
      y_max,
      y_step,
      tmas_target,
      note_text,
      rain_estates,
      chart_stations,
      wa_groups,
      outlet_notes,
      active
    )
    VALUES
      (
        'kut2_kut1',
        'region_1',
        1,
        1,
        6,
        'Flow Utama - KUT2 / KUT1 (12,920 Ha.)',
        'Berikut Laporan WLP KUT2/KUT1',
        4.60,
        6.40,
        0.20,
        5.55,
        'Rambu air sepanjang KUT2 / KUT1',
        ${kut2RainEstates}::jsonb,
        ${kut2ChartStations}::jsonb,
        ${kut2WaGroups}::jsonb,
        ${kut2OutletNotes}::jsonb,
        true
      ),
      (
        'kut3_kut4',
        'region_1',
        2,
        1,
        110,
        'Flow Utama - KUT3 / KUT4 (11,820 Ha.)',
        'Berikut Laporan WLP KUT3/KUT4',
        2.50,
        3.80,
        0.20,
        2.81,
        '',
        ${kut3RainEstates}::jsonb,
        ${kut3ChartStations}::jsonb,
        ${kut3WaGroups}::jsonb,
        ${kut3OutletNotes}::jsonb,
        true
      )
    ON CONFLICT (graph_key) DO NOTHING
  `;
}

async function runDdlStatements(): Promise<void> {
  if (await checkAllTablesExist()) {
    await seedDefaultStations();
    await seedDefaultWlrGraphs();
    ensured = true;
    return;
  }

  try {
    await sql`
      CREATE TABLE IF NOT EXISTS tmas_wa_stations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        station_key VARCHAR(50) NOT NULL UNIQUE,
        region_code VARCHAR(30) NOT NULL DEFAULT 'region_1',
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
      ALTER TABLE tmas_wa_stations
      ADD COLUMN IF NOT EXISTS region_code VARCHAR(30) NOT NULL DEFAULT 'region_1'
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

    await sql`
      CREATE TABLE IF NOT EXISTS wlr_wa_graphs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        graph_key VARCHAR(50) NOT NULL UNIQUE,
        region_code VARCHAR(30) NOT NULL DEFAULT 'region_1',
        display_order INTEGER NOT NULL DEFAULT 0,
        wm_area_id INTEGER NOT NULL DEFAULT 1,
        wlr_graph_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        wa_header TEXT NOT NULL,
        y_min NUMERIC(8, 2) NOT NULL,
        y_max NUMERIC(8, 2) NOT NULL,
        y_step NUMERIC(8, 2) NOT NULL DEFAULT 0.20,
        tmas_target NUMERIC(8, 2) NOT NULL,
        note_text TEXT NOT NULL DEFAULT '',
        rain_estates JSONB NOT NULL,
        chart_stations JSONB NOT NULL,
        wa_groups JSONB NOT NULL,
        outlet_notes JSONB NOT NULL,
        active BOOLEAN NOT NULL DEFAULT true,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS wlr_wa_daily (
        id BIGSERIAL PRIMARY KEY,
        station_id VARCHAR(40) NOT NULL,
        station_name VARCHAR(80) NOT NULL DEFAULT '',
        record_date DATE NOT NULL,
        raw_level_mdpl NUMERIC(8, 4),
        manual_level_mdpl NUMERIC(8, 4),
        synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT wlr_wa_daily_station_date_unique UNIQUE (station_id, record_date)
      )
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS wlr_wa_daily_station_date_idx
      ON wlr_wa_daily (station_id, record_date)
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS wlr_wa_rainfall (
        id BIGSERIAL PRIMARY KEY,
        est_code VARCHAR(20) NOT NULL,
        record_date DATE NOT NULL,
        rain_mm NUMERIC(8, 2) NOT NULL DEFAULT 0,
        synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT wlr_wa_rainfall_est_date_unique UNIQUE (est_code, record_date)
      )
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS wlr_wa_rainfall_est_date_idx
      ON wlr_wa_rainfall (est_code, record_date)
    `;

    await seedDefaultStations();
    await seedDefaultWlrGraphs();
    ensured = true;
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "23505" && (await checkAllTablesExist())) {
      await seedDefaultStations();
      await seedDefaultWlrGraphs();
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
