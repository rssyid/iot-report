import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  integer,
  date,
  numeric,
  bigserial,
  bigint,
  jsonb,
  unique,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const companies = pgTable("companies", {
  id: uuid("id").defaultRandom().primaryKey(),
  companyCode: varchar("company_code", { length: 30 }).notNull().unique(),
  companyName: text("company_name").notNull(),
  region: text("region"),
  boundaryGeojson: jsonb("boundary_geojson"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const estates = pgTable(
  "estates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id),
    estCode: varchar("est_code", { length: 30 }).notNull(),
    estAlias: varchar("est_alias", { length: 30 }),
    estComplete: text("est_complete").notNull(),
    wilayah: varchar("wilayah", { length: 30 }),
    displayOrder: integer("display_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("estates_company_est_code_unique").on(table.companyId, table.estCode),
  ]
);

export const rainStations = pgTable("rain_stations", {
  id: uuid("id").defaultRandom().primaryKey(),
  stationId: varchar("station_id", { length: 80 }).notNull().unique(),
  companyId: uuid("company_id").references(() => companies.id),
  estateId: uuid("estate_id").references(() => estates.id),
  sourceEstCode: varchar("source_est_code", { length: 30 }),
  location: text("location"),
  latitude: numeric("latitude", { precision: 10, scale: 7 }),
  longitude: numeric("longitude", { precision: 10, scale: 7 }),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true }),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const calendarWeeks = pgTable(
  "calendar_weeks",
  {
    id: integer("id").primaryKey(),
    month: integer("month").notNull(),
    year: integer("year").notNull(),
    week: integer("week").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    weekName: varchar("week_name", { length: 30 }).notNull(),
    formattedName: varchar("formatted_name", { length: 80 }).notNull(),
    gisWeekId: integer("gis_week_id").notNull().unique(),
  },
  (table) => [
    unique("calendar_weeks_year_month_week_unique").on(
      table.year,
      table.month,
      table.week
    ),
  ]
);

export const rainfallDaily = pgTable(
  "rainfall_daily",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    companyId: uuid("company_id").references(() => companies.id),
    estateId: uuid("estate_id").references(() => estates.id),
    stationId: uuid("station_id")
      .notNull()
      .references(() => rainStations.id),
    rainDate: date("rain_date").notNull(),
    rainfallMm: numeric("rainfall_mm", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    sourceMtd: numeric("source_mtd", { precision: 12, scale: 2 }),
    sourceArsiran: integer("source_arsiran").notNull().default(7),
    sourceEndingDate: date("source_ending_date"),
    rawDateKey: varchar("raw_date_key", { length: 20 }),
    importBatchId: uuid("import_batch_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("rainfall_daily_station_date_unique").on(
      table.stationId,
      table.rainDate
    ),
    index("rainfall_daily_date_idx").on(table.rainDate),
    index("rainfall_daily_company_date_idx").on(
      table.companyId,
      table.rainDate
    ),
    index("rainfall_daily_estate_date_idx").on(
      table.estateId,
      table.rainDate
    ),
  ]
);

export const syncBatches = pgTable("sync_batches", {
  id: uuid("id").defaultRandom().primaryKey(),
  requestedStartDate: date("requested_start_date").notNull(),
  requestedEndDate: date("requested_end_date").notNull(),
  companyCount: integer("company_count").notNull().default(0),
  successCount: integer("success_count").notNull().default(0),
  failedCount: integer("failed_count").notNull().default(0),
  status: varchar("status", { length: 20 }).notNull().default("running"),
  errorMessage: text("error_message"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export const syncRequests = pgTable("sync_requests", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  batchId: uuid("batch_id")
    .notNull()
    .references(() => syncBatches.id, { onDelete: "cascade" }),
  companyCode: varchar("company_code", { length: 30 }).notNull(),
  endingDate: date("ending_date").notNull(),
  arsiran: integer("arsiran").notNull().default(7),
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  httpStatus: integer("http_status"),
  rowsReceived: integer("rows_received").notNull().default(0),
  errorMessage: text("error_message"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export const apiRawResponses = pgTable("api_raw_responses", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  syncRequestId: bigint("sync_request_id", { mode: "number" })
    .notNull()
    .references(() => syncRequests.id, { onDelete: "cascade" }),
  responseJson: jsonb("response_json").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tmatDevices = pgTable(
  "tmat_devices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyCode: varchar("company_code", { length: 30 }).notNull(),
    deviceId: varchar("device_id", { length: 80 }).notNull(),
    deviceName: text("device_name").notNull(),
    estate: varchar("estate", { length: 30 }).notNull(),
    block: varchar("block", { length: 30 }).notNull(),
    latitude: numeric("latitude", { precision: 10, scale: 7 }),
    longitude: numeric("longitude", { precision: 10, scale: 7 }),
    active: boolean("active").notNull().default(true),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("tmat_devices_company_device_unique").on(
      table.companyCode,
      table.deviceId
    ),
    index("tmat_devices_company_idx").on(table.companyCode),
    index("tmat_devices_estate_idx").on(table.estate),
  ]
);

export const tmatHourly = pgTable(
  "tmat_hourly",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => tmatDevices.id, { onDelete: "cascade" }),
    recordDate: date("record_date").notNull(),
    recordHour: integer("record_hour").notNull(),
    tmatValue: numeric("tmat_value", { precision: 12, scale: 4 }),
    battery: numeric("battery", { precision: 8, scale: 2 }),
    signal: numeric("signal", { precision: 8, scale: 2 }),
    chRainfall: numeric("ch_rainfall", { precision: 8, scale: 2 }),
    rawDateKey: varchar("raw_date_key", { length: 30 }),
    importBatchId: uuid("import_batch_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("tmat_hourly_device_date_hour_unique").on(
      table.deviceId,
      table.recordDate,
      table.recordHour
    ),
    index("tmat_hourly_device_date_idx").on(
      table.deviceId,
      table.recordDate
    ),
    index("tmat_hourly_date_idx").on(table.recordDate),
  ]
);

export const tmatSyncBatches = pgTable("tmat_sync_batches", {
  id: uuid("id").defaultRandom().primaryKey(),
  requestedStartDate: date("requested_start_date").notNull(),
  requestedEndDate: date("requested_end_date").notNull(),
  deviceCount: integer("device_count").notNull().default(0),
  successCount: integer("success_count").notNull().default(0),
  failedCount: integer("failed_count").notNull().default(0),
  totalRows: integer("total_rows").notNull().default(0),
  status: varchar("status", { length: 20 }).notNull().default("running"),
  errorMessage: text("error_message"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export const iotReportBlocks = pgTable(
  "iot_report_blocks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyCode: varchar("company_code", { length: 30 }).notNull(),
    displayOrder: integer("display_order").notNull().default(0),
    wilayah: integer("wilayah").notNull().default(1),
    estate: varchar("estate", { length: 30 }).notNull(),
    block: varchar("block", { length: 30 }).notNull(),
    statusTanam: varchar("status_tanam", { length: 30 }).default("Muda"),
    idl: varchar("idl", { length: 30 }).default("Sudah"),
    tglSurvey: date("tgl_survey"),
    rainStationId: uuid("rain_station_id").references(() => rainStations.id, {
      onDelete: "set null",
    }),
    tmatDeviceId: uuid("tmat_device_id").references(() => tmatDevices.id, {
      onDelete: "set null",
    }),
    pic: varchar("pic", { length: 100 }).default("Joni Pambudi"),
    rekomendasi: text("rekomendasi"),
    targetPlan: text("target_plan"),
    progressLastWeek: varchar("progress_last_week", { length: 30 }).default("0"),
    progressThisWeek: varchar("progress_this_week", { length: 30 }).default("0"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("iot_report_blocks_company_idx").on(table.companyCode),
    index("iot_report_blocks_estate_idx").on(table.estate),
  ]
);

export const tmatAccuracyStations = pgTable(
  "tmat_accuracy_stations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pieRecordId: varchar("pie_record_id", { length: 80 }).notNull().unique(),
    coverage: varchar("coverage", { length: 80 }).notNull(),
    estCode: varchar("est_code", { length: 40 }).notNull().default(""),
    estNewCode: varchar("est_new_code", { length: 40 }).notNull().default(""),
    estDesc: text("est_desc").notNull().default(""),
    block: varchar("block", { length: 40 }).notNull().default(""),
    typeUnit: varchar("type_unit", { length: 60 }).notNull().default(""),
    awlType: varchar("awl_type", { length: 60 }).notNull().default(""),
    deviceId: varchar("device_id", { length: 80 }).notNull().default(""),
    deviceName: text("device_name").notNull().default(""),
    activeCalibrasiM: numeric("active_calibrasi_m", { precision: 10, scale: 4 }),
    latestCalibStartAt: timestamp("latest_calib_start_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("tmat_acc_stations_coverage_idx").on(table.coverage),
    index("tmat_acc_stations_est_code_idx").on(table.estCode),
  ]
);

export const tmatAccuracyCalibrations = pgTable(
  "tmat_accuracy_calibrations",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    pieRecordId: varchar("pie_record_id", { length: 80 }).notNull(),
    pzoiotStationId: varchar("pzoiot_station_id", { length: 80 }).notNull().default(""),
    deviceId: varchar("device_id", { length: 80 }).notNull().default(""),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    calibrasiM: numeric("calibrasi_m", { precision: 10, scale: 4 }),
  },
  (table) => [
    unique("tmat_acc_calib_unique").on(
      table.pieRecordId,
      table.pzoiotStationId,
      table.startAt,
      table.deviceId
    ),
    index("tmat_acc_calib_pie_idx").on(table.pieRecordId),
  ]
);

export const tmatAccuracyIot = pgTable(
  "tmat_accuracy_iot",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    pieRecordId: varchar("pie_record_id", { length: 80 }).notNull(),
    deviceId: varchar("device_id", { length: 80 }).notNull().default(""),
    recordAt: timestamp("record_at", { withTimezone: true }).notNull(),
    valueFinalCm: numeric("value_final_cm", { precision: 10, scale: 2 }),
    calibrasiFinalM: numeric("calibrasi_final_m", { precision: 10, scale: 4 }),
  },
  (table) => [
    unique("tmat_acc_iot_unique").on(
      table.pieRecordId,
      table.deviceId,
      table.recordAt
    ),
    index("tmat_acc_iot_pie_time_idx").on(table.pieRecordId, table.recordAt),
    index("tmat_acc_iot_time_idx").on(table.recordAt),
  ]
);

export const tmatAccuracyManual = pgTable(
  "tmat_accuracy_manual",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    sourceId: varchar("source_id", { length: 80 }).notNull().default(""),
    pieRecordId: varchar("pie_record_id", { length: 80 }).notNull(),
    measuredAt: timestamp("measured_at", { withTimezone: true }).notNull(),
    ketinggianCm: numeric("ketinggian_cm", { precision: 10, scale: 2 }),
    kondisi: varchar("kondisi", { length: 80 }).notNull().default(""),
    weekNum: integer("week_num"),
    monthName: varchar("month_name", { length: 40 }),
  },
  (table) => [
    unique("tmat_acc_manual_unique").on(
      table.sourceId,
      table.pieRecordId,
      table.measuredAt
    ),
    index("tmat_acc_manual_pie_time_idx").on(table.pieRecordId, table.measuredAt),
    index("tmat_acc_manual_time_idx").on(table.measuredAt),
  ]
);

export const tmatAccuracyRain = pgTable(
  "tmat_accuracy_rain",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    coverage: varchar("coverage", { length: 80 }).notNull().default(""),
    estCode: varchar("est_code", { length: 40 }).notNull().default(""),
    estNewCode: varchar("est_new_code", { length: 40 }).notNull().default(""),
    stationId: varchar("station_id", { length: 80 }).notNull().default(""),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull(),
    rainfallMm: numeric("rainfall_mm", { precision: 10, scale: 2 }).notNull(),
  },
  (table) => [
    unique("tmat_acc_rain_unique").on(
      table.coverage,
      table.estCode,
      table.estNewCode,
      table.stationId,
      table.recordedAt
    ),
    index("tmat_acc_rain_cov_time_idx").on(table.coverage, table.recordedAt),
    index("tmat_acc_rain_est_time_idx").on(table.estCode, table.recordedAt),
    index("tmat_acc_rain_time_idx").on(table.recordedAt),
  ]
);

export const tmatAccuracySyncBatches = pgTable("tmat_accuracy_sync_batches", {
  id: uuid("id").defaultRandom().primaryKey(),
  requestedStartDate: date("requested_start_date").notNull(),
  requestedEndDate: date("requested_end_date").notNull(),
  coverageFilter: varchar("coverage_filter", { length: 80 })
    .notNull()
    .default("Semua Coverage"),
  coverageCount: integer("coverage_count").notNull().default(0),
  successCount: integer("success_count").notNull().default(0),
  failedCount: integer("failed_count").notNull().default(0),
  stationsCount: integer("stations_count").notNull().default(0),
  iotRows: integer("iot_rows").notNull().default(0),
  manualRows: integer("manual_rows").notNull().default(0),
  rainRows: integer("rain_rows").notNull().default(0),
  status: varchar("status", { length: 20 }).notNull().default("running"),
  errorMessage: text("error_message"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export const tmasWaStations = pgTable("tmas_wa_stations", {
  id: uuid("id").defaultRandom().primaryKey(),
  stationKey: varchar("station_key", { length: 50 }).notNull().unique(),
  regionCode: varchar("region_code", { length: 30 }).notNull().default("region_1"),
  displayOrder: integer("display_order").notNull().default(0),
  locationLabel: text("location_label").notNull(),
  chartTitle: text("chart_title").notNull(),
  companyCode: varchar("company_code", { length: 30 }).notNull().default("PT.THIP"),
  deviceId: varchar("device_id", { length: 40 }).notNull(),
  deviceName: text("device_name").notNull(),
  yMin: numeric("y_min", { precision: 8, scale: 2 }).notNull(),
  yMax: numeric("y_max", { precision: 8, scale: 2 }).notNull(),
  yStep: numeric("y_step", { precision: 8, scale: 2 }).notNull(),
  showRightAxis: boolean("show_right_axis").notNull().default(false),
  showZeroLine: boolean("show_zero_line").notNull().default(false),
  maxLineValue: numeric("max_line_value", { precision: 8, scale: 2 }).notNull(),
  bandMin: numeric("band_min", { precision: 8, scale: 2 }).notNull(),
  bandMax: numeric("band_max", { precision: 8, scale: 2 }).notNull(),
  captionTemplate: text("caption_template")
    .notNull()
    .default("Berikut Grafik Pasang Surut {location}, {date}"),
  active: boolean("active").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tmasWaHourly = pgTable(
  "tmas_wa_hourly",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    stationKey: varchar("station_key", { length: 50 })
      .notNull()
      .references(() => tmasWaStations.stationKey, { onDelete: "cascade" }),
    recordDate: date("record_date").notNull(),
    recordHour: integer("record_hour").notNull(),
    rawValueM: numeric("raw_value_m", { precision: 8, scale: 4 }),
    manualValueM: numeric("manual_value_m", { precision: 8, scale: 4 }),
    battery: numeric("battery", { precision: 8, scale: 2 }),
    signal: numeric("signal", { precision: 8, scale: 2 }),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("tmas_wa_hourly_station_date_hour_unique").on(
      table.stationKey,
      table.recordDate,
      table.recordHour
    ),
    index("tmas_wa_hourly_station_date_idx").on(table.stationKey, table.recordDate),
  ]
);

export const tmasWaSyncLogs = pgTable("tmas_wa_sync_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  reportDate: date("report_date").notNull(),
  upstreamSyncTriggered: boolean("upstream_sync_triggered").notNull().default(false),
  upstreamSyncMethod: varchar("upstream_sync_method", { length: 80 }),
  upstreamLastSyncAt: timestamp("upstream_last_sync_at", { withTimezone: true }),
  rowsUpserted: integer("rows_upserted").notNull().default(0),
  status: varchar("status", { length: 20 }).notNull().default("completed"),
  warningMessage: text("warning_message"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tmasWaMonthlyOverrides = pgTable(
  "tmas_wa_monthly_overrides",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    stationKey: varchar("station_key", { length: 50 })
      .notNull()
      .references(() => tmasWaStations.stationKey, { onDelete: "cascade" }),
    yearMonth: varchar("year_month", { length: 7 }).notNull(),
    maxLineValue: numeric("max_line_value", { precision: 8, scale: 2 }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("tmas_wa_monthly_overrides_station_ym_unique").on(
      table.stationKey,
      table.yearMonth
    ),
  ]
);

export const wlrWaGraphs = pgTable("wlr_wa_graphs", {
  id: uuid("id").defaultRandom().primaryKey(),
  graphKey: varchar("graph_key", { length: 50 }).notNull().unique(),
  regionCode: varchar("region_code", { length: 30 }).notNull().default("region_1"),
  displayOrder: integer("display_order").notNull().default(0),
  wmAreaId: integer("wm_area_id").notNull().default(1),
  wlrGraphId: integer("wlr_graph_id").notNull(),
  title: text("title").notNull(),
  waHeader: text("wa_header").notNull(),
  yMin: numeric("y_min", { precision: 8, scale: 2 }).notNull(),
  yMax: numeric("y_max", { precision: 8, scale: 2 }).notNull(),
  yStep: numeric("y_step", { precision: 8, scale: 2 }).notNull().default("0.20"),
  tmasTarget: numeric("tmas_target", { precision: 8, scale: 2 }).notNull(),
  noteText: text("note_text").notNull().default(""),
  rainEstates: jsonb("rain_estates").$type<string[]>().notNull(),
  chartStations: jsonb("chart_stations")
    .$type<Array<{ stationId: string; stationName: string; color: string; displayOrder: number; symbol?: string }>>()
    .notNull(),
  waGroups: jsonb("wa_groups")
    .$type<Array<{ targetLabel: string; targetMdpl: number; stations: Array<{ label: string; stationId: string; stationName: string }> }>>()
    .notNull(),
  outletNotes: jsonb("outlet_notes").$type<string[]>().notNull(),
  active: boolean("active").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const wlrWaDaily = pgTable(
  "wlr_wa_daily",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    stationId: varchar("station_id", { length: 40 }).notNull(),
    stationName: varchar("station_name", { length: 80 }).notNull().default(""),
    recordDate: date("record_date").notNull(),
    rawLevelMdpl: numeric("raw_level_mdpl", { precision: 8, scale: 4 }),
    manualLevelMdpl: numeric("manual_level_mdpl", { precision: 8, scale: 4 }),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("wlr_wa_daily_station_date_unique").on(table.stationId, table.recordDate),
    index("wlr_wa_daily_station_date_idx").on(table.stationId, table.recordDate),
  ]
);

export const wlrWaRainfall = pgTable(
  "wlr_wa_rainfall",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    estCode: varchar("est_code", { length: 20 }).notNull(),
    recordDate: date("record_date").notNull(),
    rainMm: numeric("rain_mm", { precision: 8, scale: 2 }).notNull().default("0"),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("wlr_wa_rainfall_est_date_unique").on(table.estCode, table.recordDate),
    index("wlr_wa_rainfall_est_date_idx").on(table.estCode, table.recordDate),
  ]
);





