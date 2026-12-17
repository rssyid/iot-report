import { sql } from "../db";

let ensured = false;
let ensurePromise: Promise<void> | null = null;

async function checkAllTablesExist(): Promise<boolean> {
  const [row] = await sql`
    SELECT
      to_regclass('public.tmat_accuracy_stations') AS s,
      to_regclass('public.tmat_accuracy_calibrations') AS c,
      to_regclass('public.tmat_accuracy_iot') AS i,
      to_regclass('public.tmat_accuracy_manual') AS m,
      to_regclass('public.tmat_accuracy_rain') AS r,
      to_regclass('public.tmat_accuracy_sync_batches') AS b
  `;
  return Boolean(row?.s && row?.c && row?.i && row?.m && row?.r && row?.b);
}

async function runDdlStatements(): Promise<void> {
  if (await checkAllTablesExist()) {
    ensured = true;
    return;
  }

  try {
    await sql`
      CREATE TABLE IF NOT EXISTS tmat_accuracy_stations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        pie_record_id VARCHAR(80) NOT NULL UNIQUE,
        coverage VARCHAR(80) NOT NULL,
        est_code VARCHAR(40) NOT NULL DEFAULT '',
        est_new_code VARCHAR(40) NOT NULL DEFAULT '',
        est_desc TEXT NOT NULL DEFAULT '',
        block VARCHAR(40) NOT NULL DEFAULT '',
        type_unit VARCHAR(60) NOT NULL DEFAULT '',
        awl_type VARCHAR(60) NOT NULL DEFAULT '',
        device_id VARCHAR(80) NOT NULL DEFAULT '',
        device_name TEXT NOT NULL DEFAULT '',
        active_calibrasi_m NUMERIC(10, 4),
        latest_calib_start_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS tmat_acc_stations_coverage_idx ON tmat_accuracy_stations (coverage)`;
    await sql`CREATE INDEX IF NOT EXISTS tmat_acc_stations_est_code_idx ON tmat_accuracy_stations (est_code)`;

    await sql`
      CREATE TABLE IF NOT EXISTS tmat_accuracy_calibrations (
        id BIGSERIAL PRIMARY KEY,
        pie_record_id VARCHAR(80) NOT NULL,
        pzoiot_station_id VARCHAR(80) NOT NULL DEFAULT '',
        device_id VARCHAR(80) NOT NULL DEFAULT '',
        start_at TIMESTAMPTZ NOT NULL,
        calibrasi_m NUMERIC(10, 4),
        CONSTRAINT tmat_acc_calib_unique UNIQUE (pie_record_id, pzoiot_station_id, start_at, device_id)
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS tmat_acc_calib_pie_idx ON tmat_accuracy_calibrations (pie_record_id)`;

    await sql`
      CREATE TABLE IF NOT EXISTS tmat_accuracy_iot (
        id BIGSERIAL PRIMARY KEY,
        pie_record_id VARCHAR(80) NOT NULL,
        device_id VARCHAR(80) NOT NULL DEFAULT '',
        record_at TIMESTAMPTZ NOT NULL,
        value_final_cm NUMERIC(10, 2),
        calibrasi_final_m NUMERIC(10, 4),
        CONSTRAINT tmat_acc_iot_unique UNIQUE (pie_record_id, device_id, record_at)
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS tmat_acc_iot_pie_time_idx ON tmat_accuracy_iot (pie_record_id, record_at)`;
    await sql`CREATE INDEX IF NOT EXISTS tmat_acc_iot_time_idx ON tmat_accuracy_iot (record_at)`;

    await sql`
      CREATE TABLE IF NOT EXISTS tmat_accuracy_manual (
        id BIGSERIAL PRIMARY KEY,
        source_id VARCHAR(80) NOT NULL DEFAULT '',
        pie_record_id VARCHAR(80) NOT NULL,
        measured_at TIMESTAMPTZ NOT NULL,
        ketinggian_cm NUMERIC(10, 2),
        kondisi VARCHAR(80) NOT NULL DEFAULT '',
        week_num INTEGER,
        month_name VARCHAR(40),
        CONSTRAINT tmat_acc_manual_unique UNIQUE (source_id, pie_record_id, measured_at)
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS tmat_acc_manual_pie_time_idx ON tmat_accuracy_manual (pie_record_id, measured_at)`;
    await sql`CREATE INDEX IF NOT EXISTS tmat_acc_manual_time_idx ON tmat_accuracy_manual (measured_at)`;

    await sql`
      CREATE TABLE IF NOT EXISTS tmat_accuracy_rain (
        id BIGSERIAL PRIMARY KEY,
        coverage VARCHAR(80) NOT NULL DEFAULT '',
        est_code VARCHAR(40) NOT NULL DEFAULT '',
        est_new_code VARCHAR(40) NOT NULL DEFAULT '',
        station_id VARCHAR(80) NOT NULL DEFAULT '',
        recorded_at TIMESTAMPTZ NOT NULL,
        rainfall_mm NUMERIC(10, 2) NOT NULL,
        CONSTRAINT tmat_acc_rain_unique UNIQUE (coverage, est_code, est_new_code, station_id, recorded_at)
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS tmat_acc_rain_cov_time_idx ON tmat_accuracy_rain (coverage, recorded_at)`;
    await sql`CREATE INDEX IF NOT EXISTS tmat_acc_rain_est_time_idx ON tmat_accuracy_rain (est_code, recorded_at)`;
    await sql`CREATE INDEX IF NOT EXISTS tmat_acc_rain_time_idx ON tmat_accuracy_rain (recorded_at)`;

    await sql`
      CREATE TABLE IF NOT EXISTS tmat_accuracy_sync_batches (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        requested_start_date DATE NOT NULL,
        requested_end_date DATE NOT NULL,
        coverage_filter VARCHAR(80) NOT NULL DEFAULT 'Semua Coverage',
        coverage_count INTEGER NOT NULL DEFAULT 0,
        success_count INTEGER NOT NULL DEFAULT 0,
        failed_count INTEGER NOT NULL DEFAULT 0,
        stations_count INTEGER NOT NULL DEFAULT 0,
        iot_rows INTEGER NOT NULL DEFAULT 0,
        manual_rows INTEGER NOT NULL DEFAULT 0,
        rain_rows INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'running',
        error_message TEXT,
        started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        finished_at TIMESTAMPTZ
      )
    `;
    ensured = true;
  } catch (err) {
    // Handle concurrent cold-start CREATE TABLE IF NOT EXISTS race on pg_type
    const code = (err as { code?: string } | null)?.code;
    if (code === "23505" && (await checkAllTablesExist())) {
      ensured = true;
      return;
    }
    throw err;
  }
}

export async function ensureTmatAccuracyTables(): Promise<void> {
  if (ensured) return;
  if (!ensurePromise) {
    ensurePromise = runDdlStatements().catch((err) => {
      ensurePromise = null;
      throw err;
    });
  }
  await ensurePromise;
}
