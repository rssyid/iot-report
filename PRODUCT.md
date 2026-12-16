# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are internal GIS and Water Management analysts who sync external telemetry feeds, inspect spatial rainfall and water-level maps, and prepare weekly GIS-calendar reports across plantation companies and estates.

## Product Purpose

IoT Telemetry Portal replaces manual spreadsheet consolidation from raw external GIS Div webservices (`GetArsStation4Weeks` and `GetMonthlyTMATHolykell`) with one centralized, idempotent source of truth aligned to the internal GIS weekly calendar. It unifies daily and weekly ombrometer rainfall matrices, hourly Holykell TMAT (Tinggi Muka Air Tanah) peatland water-level monitoring, Leaflet spatial maps (IDW isohyet contours and GeoJSON concession boundaries), and block-level IoT operational reports with formatted Excel (`.xlsx`) and clipboard (TSV) exports.

Success means analysts can sync, verify, map, track block-level recommendations, and export weekly plantation telemetry reports from a single portal without manual spreadsheet stitching or duplicate records.

## Positioning

Built specifically around internal plantation GIS weekly calendars (Week 1 to 4/5 per month rather than generic ISO weeks) and direct block-level pairing of rainfall ombrometer stations with Holykell TMAT peatland water-level sensors across 10 companies and 34 estates.

## Operating Context

- Desktop and laptop-first internal office workflow on an internal/trusted network; no public marketing site is needed.
- Analysts trigger manual or historical syncs from ASP.NET GIS Div endpoints into Neon PostgreSQL (timezone `Asia/Jakarta`), review multi-week matrices and Leaflet maps, maintain station coordinates, TMAT device mappings, and GeoJSON boundaries under `/setting/*`, and deliver styled `.xlsx` / TSV operational reports from `/report/iot`.
- Technical teams and integrations can inspect REST endpoints via the built-in OpenAPI / Swagger UI at `/api-docs`.

## Capabilities and Constraints

- **Confirmed capabilities:**
  - Rainfall telemetry & matrices (`/rainfall/data`): daily ombrometer matrix (mm/day), GIS-calendar weekly aggregation, company and station weekly matrices, timeline slider, and trend charts.
  - Spatial GIS & isohyet mapping (`/rainfall/map`, `/tmat/map`): Leaflet maps (OpenStreetMap and ESRI Satellite imagery), IDW isohyet contour interpolation clipped to company GeoJSON boundaries, and TMAT device spatial distribution.
  - TMAT monitoring (`/tmat/data`): hourly Holykell water-level telemetry, battery voltage and GSM/LoRa signal diagnostics, and peatland water-level zonation for water governance and fire prevention (karhutla).
  - IoT Operational Report (`/report/iot`): block-level pairing of rain stations and TMAT devices, planting status (`statusTanam`), IDL, weekly CH/TMAT values and weekly delta classification (`cepat`, `lambat`, `normal`), agronomy/water-management recommendations, target plans, PIC, weekly progress tracking, and `.xlsx`/TSV export.
  - Sync & master-data settings (`/setting/sync`, `/setting/stations`, `/setting/tmat-devices`, `/setting/boundaries`, `/setting/config`): server-side idempotent upsert engine with concurrency control (`p-limit`) and batch audit logs.
- **Technical and domain constraints to preserve:**
  - Write all interface text in plain Indonesian (`lang="id"`, skill `bahasa-indonesia-plain`). Keep field abbreviations (`CH`, `TMAT`, `IDL`, `PIC`, `GIS Week`, `Estate`) and the brand name "IoT Portal". Replace general English labels (`Rainfall Data` becomes `Data curah hujan`, `Last Sync` becomes `Sinkron terakhir`, `Export Excel` becomes `Unduh Excel`). The `/report/iot` table and its Excel file keep their existing wording.
  - Preserve internal GIS Week calendar alignment (`src/data/calendar_weeks.json`), BMKG rainfall classification scale, TMAT peatland water-level zonation thresholds (`Banjir`, `Tergenang`, `A Tergenang`, `Normal`, `A Kering`, `Kering`), weekly delta rules, and the structured Excel export format.
  - Keep all external GIS Div webservice calls strictly server-side (never directly from the browser) and preserve idempotent uniqueness on `(station_id, rain_date)` and `(device_id, record_date, record_hour)`.
- **Explicitly omitted / undecided for now:**
  - Authentication and role-based access control (RBAC) are intentionally omitted for now (trusted internal team/network).
  - Mobile and low-connectivity field workflows are not a primary requirement (desktop/laptop-first).

## Brand Commitments

Uses the existing internal naming ("IoT Telemetry Portal" / "IoT Portal" / "Rainfall IoT Dashboard") and concise, practical Indonesian operational copy with standard plantation and GIS abbreviations (`CH`, `TMAT`, `MTD`, `IDL`, `PIC`, `GIS Week`). No separate external brand guide or corporate visual identity kit is bundled in the repository.

## Evidence on Hand

- Real operational master data and schemas in the repository: `src/data/master_companies.json` (10 companies, 34 estates across THIP Regions 1–2, Region 1 Non-THIP, Kalbar A, and Kalbar B), `src/data/calendar_weeks.json` (2025–2026 GIS weekly calendar), `src/db/schema.ts`, `tests/`, and `Laporan_Akurasi_TMAT_Colab.ipynb`.
- Absent and must not be fabricated: public marketing copy, external customer testimonials, SLA/uptime statistics, or synthetic telemetry numbers presented as live data.

## Product Principles

1. **One Idempotent Source of Truth:** Normalize and deduplicate synced telemetry server-side so analysts never reconcile conflicting manual spreadsheets.
2. **Internal GIS Calendar First:** Align weekly aggregations and operational reports to the internal GIS weekly calendar rather than generic calendar defaults.
3. **Domain Precision Over Generic Labels:** Preserve established BMKG rainfall scales, peatland TMAT zonation thresholds, measurement units (`mm`, `cm`), and structured Excel report formats.
4. **Desktop Analytical Clarity:** Optimize for dense, scanable matrices, spatial overlays, and multi-column operational tables on office desktop and laptop screens.
5. **Traceable Operations:** Surface sync timestamps, sensor health diagnostics, and block-level ownership (`PIC`, target plan, weekly progress) clearly across workflows.
