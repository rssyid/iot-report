---
name: IoT Telemetry Portal
description: Tactile field-survey neobrutalism for high-density plantation rainfall, TMAT, and GIS operational dashboards
colors:
  surveyor-yellow: "#FFE600"
  surveyor-highlight: "#FFF385"
  gis-week-straw: "#FEF08A"
  telemetry-mint: "#00E599"
  alert-vermilion: "#FF4D4D"
  alert-blush: "#FFD1D1"
  close-magenta: "#FF6BB5"
  isohyet-sky: "#93C5FD"
  peatland-sage: "#86EFAC"
  report-rose: "#FBCFE8"
  gauge-apricot: "#FED7AA"
  status-lilac: "#E9D5FF"
  docs-periwinkle: "#C7D2FE"
  swagger-get-surface: "#DBEAFE"
  swagger-get-badge: "#2563EB"
  swagger-post-surface: "#DCFCE7"
  swagger-post-badge: "#15803D"
  swagger-put-surface: "#FEF3C7"
  swagger-put-badge: "#B45309"
  parchment-ground: "#F4F0EA"
  field-cream: "#FFFDF5"
  tray-vellum: "#FBF8F3"
  paper-white: "#FFFFFF"
  drafting-ink: "#000000"
  dot-grid-sand: "#D1CCC0"
  ledger-slate: "#CBD5E1"
  caption-graphite: "#334155"
typography:
  display:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif"
    fontSize: "1.5rem"
    fontWeight: 900
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif"
    fontSize: "1.25rem"
    fontWeight: 900
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  title:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 900
    lineHeight: 1.3
    letterSpacing: "-0.025em"
  body:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "0em"
  label:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 900
    lineHeight: 1.2
    letterSpacing: "0.05em"
  micro:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif"
    fontSize: "0.625rem"
    fontWeight: 900
    lineHeight: 1.2
    letterSpacing: "0.05em"
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 900
    lineHeight: 1.2
    letterSpacing: "0em"
rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "12px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  sidebar: "288px"
components:
  button-primary:
    backgroundColor: "{colors.telemetry-mint}"
    textColor: "{colors.drafting-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "10px 16px"
  button-primary-compact:
    backgroundColor: "{colors.telemetry-mint}"
    textColor: "{colors.drafting-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  button-secondary:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.drafting-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
  button-secondary-hover:
    backgroundColor: "{colors.surveyor-yellow}"
    textColor: "{colors.drafting-ink}"
  input-field:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.drafting-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  input-field-focus:
    backgroundColor: "{colors.surveyor-highlight}"
    textColor: "{colors.drafting-ink}"
  nav-item:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.drafting-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  nav-item-active:
    backgroundColor: "{colors.surveyor-yellow}"
    textColor: "{colors.drafting-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  kpi-card:
    backgroundColor: "{colors.isohyet-sky}"
    textColor: "{colors.drafting-ink}"
    rounded: "{rounded.lg}"
    padding: "16px"
  panel-card:
    backgroundColor: "{colors.field-cream}"
    textColor: "{colors.drafting-ink}"
    rounded: "{rounded.lg}"
    padding: "20px"
  badge-status:
    backgroundColor: "{colors.peatland-sage}"
    textColor: "{colors.drafting-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.xs}"
    padding: "2px 6px"
  modal-header:
    backgroundColor: "{colors.surveyor-yellow}"
    textColor: "{colors.drafting-ink}"
    typography: "{typography.title}"
    padding: "14px 24px"
---

# Design System: IoT Telemetry Portal

## Overview

**Creative North Star: "The Field Survey Ledger"**

IoT Telemetry Portal looks and behaves like a rugged cartographer's ledger brought onto an office monitor: warm drafting-paper surfaces ruled with crisp black ink, color-coded highlighter fills that separate plantation modules at a glance, and mechanical controls that physically depress when clicked. Every visual choice favors unmistakable analytical legibility over ornament, so GIS and Water Management analysts can scan multi-week ombrometer matrices, peatland TMAT readings, and sync diagnostics without squinting through low-contrast chrome.

The aesthetic deliberately rejects soft SaaS blur, translucent glassmorphism, faint gray hairline borders, and low-contrast gray-on-white minimalism. Instead of floating cards with ambient halos, panels sit firmly on a warm dot-grid canvas using solid zero-blur ink shadows, while dense data matrices flatten into razor-sharp black-ruled grids so numerical telemetry stays the focus.

**Key Characteristics:**
- Warm parchment dot-grid canvas (`#F4F0EA` with `24px` `#D1CCC0` dots) paired with cream structural panels (`#FFFDF5`) and pure white interactive controls (`#FFFFFF`).
- Universal pure-black structural ink (`#000000`) across all typography, `2px`/`3px` borders, and hard offset shadows.
- Highlighter-bright active states (`#FFE600`) and signal-mint primary actions (`#00E599`) contrasted against five soft pastel swatches for module navigation and KPI categories.
- Mechanical ink-block lift on shells, modals, and buttons paired with strictly flat black-ruled grids inside dense multi-week data matrices.
- Heavy-weight uppercase labels (`font-weight: 900`) and monospace telemetry counters built for desktop analytical scanability.

## Colors

A warm archival-paper neutral foundation anchored by pure black ink, energized by high-contrast surveyor yellow and signal mint, and organized with five categorical pastel tints.

### Primary
- **Surveyor Yellow** (`#FFE600`): Active navigation links, active segmented tabs, brand sidebar banner, modal window title bars, filter section badge, chart tooltips, and text selection highlight.
- **Surveyor Highlight** (`#FFF385`): Input and dropdown focus wash, active sidebar accordion headers, and data-staleness warning banner background.
- **GIS Week Straw** (`#FEF08A`): GIS weekly calendar header band inside multi-tier rainfall matrices.

### Secondary
- **Telemetry Mint** (`#00E599`): Primary constructive action CTAs ("Sinkronkan sekarang", "Unduh Excel"), live chart data badge, and sync settings tab icon swatch.
- **Alert Vermilion** (`#DC2626` with `#FFFFFF` text at 4.83:1 WCAG AA, or `#FF4D4D` with `#000000` ink at 6.42:1 WCAG AA): High-urgency warning badges ("Data belum diperbarui") paired with a `1px` ink border.
- **Alert Blush** (`#FFD1D1`): Inline validation error banners inside modals and hover fill on filter reset controls.
- **Close Magenta** (`#FF6BB5`): Hover fill reserved for modal close (`X`) buttons to signal dismissal distinctly from neutral controls.

### Tertiary
- **Isohyet Sky** (`#93C5FD`): Rainfall module icon well, Total Curah Hujan KPI card, and company/estate code badges inside searchable dropdowns.
- **Peatland Sage** (`#86EFAC`): TMAT module icon well, Rata-Rata Harian KPI card, database "Terhubung" badge, and "Tersalin" copy-confirmation state.
- **Report Rose** (`#FBCFE8`): Report module icon well and Hari Hujan KPI card.
- **Gauge Apricot** (`#FED7AA`): Setting module icon well and Stasiun Terhubung KPI card.
- **Status Lilac** (`#E9D5FF`): Sidebar live System Status container and Data Terakhir KPI card.
- **Docs Periwinkle** (`#C7D2FE`): API Docs standalone navigation icon well.

### API Docs Swagger Method Accents (`/api-docs`, Read-Only Spec)
Route-scoped HTTP verb accents used exclusively inside the read-only Swagger UI reference (`supportedSubmitMethods={[]}`) with `#000000` ink framing and `#FFFFFF` method badge labels:
- **GET** (`#DBEAFE` summary header / `#EFF6FF` block tint / `#2563EB` method badge)
- **POST** (`#DCFCE7` summary header / `#F0FDF4` block tint / `#15803D` method badge)
- **PUT / PATCH** (`#FEF3C7` summary header / `#FFFBEB` block tint / `#B45309` method badge)
- **DELETE** (`#FFE4E6` summary header / `#FFF1F2` block tint / `#DC2626` method badge)

*(Domain data scales preserved per `PRODUCT.md`: BMKG rainfall color thresholds, TMAT peatland zonation colors — `#000000` Banjir, `#2563EB` Tergenang, `#06B6D4` A Tergenang, `#4D7C0F` Normal, `#FFE600` A Kering, `#DC2626` Kering, `#94A3B8` no data — and weekly delta statuses — `#DC2626` cepat, `#FFE600` lambat, `#22C55E` normal — are scientific data encodings, never decorative UI chrome.)*

### Neutral
- **Parchment Ground** (`#F4F0EA`): Full-viewport application canvas, custom scrollbar track, and sticky matrix index headers.
- **Dot Grid Sand** (`#D1CCC0`): Subtle `1px` radial dots repeated every `24px` across the parchment canvas.
- **Field Cream** (`#FFFDF5`): Primary structural shells — sidebar rail, sticky page header, filter panel, chart containers, floating dropdown trays, and modal bodies.
- **Tray Vellum** (`#FBF8F3`): Slightly recessed cream surface inside expanded sidebar sub-menu drawers.
- **Paper White** (`#FFFFFF`): Interactive controls (buttons, date inputs, dropdown triggers, inactive tabs, matrix data cells, and nested status cards).
- **Drafting Ink** (`#000000`): All primary text, icons, structural `2px`/`3px` borders, scrollbar thumb, and solid offset shadows.
- **Ledger Slate** (`#CBD5E1`): Top-tier month header cells inside daily and weekly pivot matrices.
- **Caption Graphite** (`#334155`): Secondary subtitles, helper text, and placeholder metadata (`#475569` / `#64748B` for muted captions).

### Named Rules
**The Ink Frame Rule.** Every colored fill (whether Surveyor Yellow, Telemetry Mint, or a pastel KPI swatch) must sit inside a solid `#000000` border (`2px` for controls and badges, `3px` for structural panels) and render black `#000000` text, except white `#FFFFFF` text on dark scientific data cells (`#000000`, `#2563EB`, `#4D7C0F`, `#DC2626`) or Alert Vermilion `#DC2626` (4.83:1 WCAG AA; use `#000000` ink on `#FF4D4D` for 6.42:1 WCAG AA).

**The Categorical Swatch Rule.** Pastel tints (`#93C5FD`, `#86EFAC`, `#FBCFE8`, `#FED7AA`, `#E9D5FF`, `#C7D2FE`) belong strictly to module identification, KPI summary cards, and status containers; never use them as interactive button fills or text colors.

**The Domain Scale Separation Rule.** Never repurpose BMKG rainfall or TMAT peatland zonation colors as general button or chrome accents, so analysts always read red, blue, cyan, and olive cells inside tables and maps unambiguously as hydrological state.

## Typography

**Display / Body / Label-Mono Fonts:** Native system sans-serif stack (`system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, "Open Sans", "Helvetica Neue", sans-serif`) paired with system monospace (`ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`). The native sans stack renders instantaneously with zero font-loading shift and holds crisp geometry at heavy `900` weights for compact uppercase controls, while monospace anchors numeric telemetry counts and sync timestamps cleanly.

### Hierarchy
- **Display** (`900` weight, `24px` / `1.5rem`, `1.2` line-height, `-0.025em` tracking): Primary KPI metric values inside tinted summary cards, paired with inline `12px` uppercase units (`mm`, `Stasiun`).
- **Headline** (`900` weight, `20px` / `1.25rem`, `1.25` line-height, `-0.025em` tracking, uppercase): Sticky page titles (`Data curah hujan`, `Data TMAT`, `Laporan IoT`) and sidebar brand mark (`18px`).
- **Title** (`900` weight, `14px`–`16px` / `0.875rem`–`1rem`, `1.3` line-height, `-0.025em` tracking, uppercase): Card section headers, chart titles, warning headlines, and modal window bars (`16px`).
- **Body** (`700`–`900` weight, `12px` / `0.75rem`, `1.4` line-height): Compact operational copy, button labels (uppercase `900`), input values (`700`), dropdown options, and data matrix cells.
- **Label** (`900` weight, `10px`–`11px` / `0.625rem`–`0.6875rem`, `1.2` line-height, `+0.05em` tracking, uppercase): KPI card headers, status pills, eyebrow tags, GIS week chips, and table column headers.
- **Mono** (`900` or `700` weight, `10px`–`12px`, tabular alignment): Active sensor counts (`34 Aktif`, `94 Aktif`), last-sync timestamps, coordinates, and numeric matrix figures.

## Layout

- **Application Shell:** Fixed `288px` left sidebar rail (`lg` and above, `>=1024px`) offsetting the main column by `288px` left padding. Below `1024px`, the sidebar collapses behind a sticky mobile header (`56px` height) and slides out over a `60%` black backdrop.
- **Page Header:** Sticky full-width top bar (`z-40`, `Field Cream` `#FFFDF5`, `3px` bottom border, `0px 4px 0px 0px #000000` shadow) with an inner `1280px` max-width container and responsive horizontal padding (`16px` mobile, `24px` tablet `>=640px`, `32px` desktop `>=1024px`).
- **Vertical Rhythm:** Main workspace stacks inside `1280px` max-width with `24px` top padding, `64px` bottom breathing room, and consistent `24px` gaps between major bands (warning banner, filter box, KPI strip, segmented tabs, charts, and matrices).
- **Analytical Grids:** Filter bars and KPI summary rows use responsive 5-column grids (`1` column mobile, `2` columns `>=640px`, `5` columns `>=1024px`) with `12px` gaps on compact filter controls and `16px` gaps on KPI cards.
- **High-Density Data Matrices:** Scrollable containers capped at `750px` vertical height with both horizontal and vertical overflow, sticky 3-tier `thead` (`z-30`), and dual sticky left identifier columns (`Company` at `left: 0`, `Estate` at `left: 90px`, `z-40`).

## Elevation & Depth

Depth uses a strict two-mode ledger model: **mechanical ink-block lift** on outer structural shells, floating popovers, and interactive buttons, paired with **flat black-ruled grids** inside dense data matrices and nested status wells. There are zero blurred drop shadows anywhere in the application; elevation is communicated exclusively through solid `#000000` X/Y offset distance and border thickness.

### Shadow Vocabulary
- **Micro Stamp** (`1px 1px 0px 0px #000000`): Inline alert tags and option code badges.
- **Control Low** (`2px 2px 0px 0px #000000`): Compact action buttons (`Salin tabel`, `Unduh Excel`), active sub-menu items, active tab pills, filter badges, nested search inputs, and icon wells.
- **Control Raised** (`3px 3px 0px 0px #000000`): Default header buttons, date inputs, dropdown triggers, primary CTA buttons, sidebar menu groups, and the System Status box.
- **Rail / Bar Edge** (`4px 4px 0px 0px #000000`, `4px 0px 0px 0px #000000`, `0px 4px 0px 0px #000000`): Segmented tab trays (`4px 4px`), fixed desktop sidebar right edge (`4px 0px`), and sticky top header bottom edge (`0px 4px`).
- **KPI Block** (`5px 5px 0px 0px #000000`): Tinted KPI summary cards so key metrics lift slightly above inputs while sitting below primary panels.
- **Panel Shell** (`6px 6px 0px 0px #000000`): Major workspace surfaces — filter box, chart card, warning banner, and floating `SearchableSelect` dropdown menu.
- **Modal Window** (`10px 10px 0px 0px #000000`): Blocking dialogs (`SyncModal`, `TmatSyncModal`, `EditStationModal`, `UploadBoundaryModal`) floating above a dimmed `rgba(0, 0, 0, 0.6)` backdrop.

### Named Rules
**The Zero-Blur Rule.** Never apply CSS blur radius (`>0px`) or translucent alpha shadows to any card, button, dropdown, or modal; every shadow must be crisp `#000000` with `0px` blur and `0px` spread.

**The Press-Collapse Rule.** Tactile buttons physically travel toward their shadow when pressed (`translate(1px, 1px)` to `translate(3px, 3px)` with `box-shadow: none` on `:active`), while high-emphasis CTAs lift up-left (`translate(-1px, -1px)`) and deepen their offset by `+1px` on `:hover`.

## Shapes

Every shell and control uses sturdy, gently rounded rectangles — never razor-sharp `0px` brutalist boxes on chrome and never pill-shaped (`9999px`) buttons or cards.

- **Corner Radius Scale:**
  - `4px` (`xs`): Micro status tags (`Terhubung`, `Data belum diperbarui`, GIS week chips, inline code badges).
  - `6px` (`sm`): Compact filter badges, reset buttons, and nested dropdown search inputs.
  - `8px` (`md`): Standard interactive controls — date inputs, dropdown triggers, compact buttons, tab buttons, sidebar sub-links, and square icon wells (`28px`–`32px`).
  - `12px` (`lg`): Major structural containers — filter panels, KPI cards, chart boxes, warning banners, modals, sidebar accordion cards, header icon marks (`44px`), and large primary CTAs.
- **Border Hierarchy:** `2px solid #000000` frames interactive controls, nested cards, badges, and section dividers; `3px solid #000000` frames outer workspace panels, KPI cards, sticky headers, sidebar rail, modals, and major matrix month/week boundaries.
- **Custom Scrollbar:** `10px` track in `Parchment Ground` (`#F4F0EA`) with a `2px solid #000000` inner edge and a solid `#000000` rectangular thumb (`#222222` on hover) framed by a `2px` parchment inset border.

## Components

### Primary CTA Button
*High-signal mint stamp for sync and export actions that physically lifts on hover and slams flat on press.*
- **Shape & Padding:** `12px` radius (`10px 16px` padding) for banner/modal CTAs; `8px` radius (`6px 12px` padding) for compact toolbar actions (`Unduh Excel`).
- **Color Roles:** `Telemetry Mint` (`#00E599`) fill, `Drafting Ink` (`#000000`) uppercase `900`-weight `12px` text and `2.5px`-stroke icon, `2px solid #000000` border, `3px 3px 0px 0px #000000` shadow (`2px 2px` when compact).
- **States:** `:hover` lifts `translate(-1px, -1px)` with `+1px` shadow (`4px 4px` / `3px 3px`); `:active` presses `translate(1px, 1px)` with `box-shadow: none`; `:focus-visible` shows a crisp `2px` black outer outline; `:disabled` drops to `50%` opacity with `cursor: not-allowed` and no press shift.

### Secondary & Utility Button
*Clean paper-white control for refresh, copy, and reset actions without competing with primary CTAs.*
- **Shape & Padding:** `8px` or `12px` radius, `6px 12px` to `8px 14px` padding, `2px solid #000000` border, `2px 2px` or `3px 3px` solid black shadow.
- **Color Roles:** `Paper White` (`#FFFFFF`) fill, `Drafting Ink` (`#000000`) `12px` uppercase `900`-weight label.
- **States:** `:hover` shifts background to `#F1F5F9` (utility), `Surveyor Yellow` (`#FFE600`, refresh), or `Alert Blush` (`#FFD1D1`, reset); confirmation state (e.g., `Tersalin`) turns `Peatland Sage` (`#86EFAC`); `:active` collapses shadow to `none` with `translate(1px, 1px)`–`translate(3px, 3px)`; `:disabled` renders at `50%` opacity.

### Inputs & Searchable Select
*Tactile form controls that light up like a highlighter pen the moment an analyst focuses or opens them.*
- **Shape & Padding:** `8px` radius, `8px 12px` padding, `2px solid #000000` border, `3px 3px 0px 0px #000000` shadow, paired with a `12px` uppercase `900`-weight label and optional inline `Reset` link.
- **Color Roles:** `Paper White` (`#FFFFFF`) resting background, `Drafting Ink` (`#000000`) `700`-weight text, `Isohyet Sky` (`#93C5FD`) `4px` code badges for entity prefixes.
- **States:** `:focus` / open state washes the field in `Surveyor Highlight` (`#FFF385`) plus a `2px` black ring when open; floating dropdown menu opens in `Field Cream` (`#FFFDF5`) with `3px` black border, `6px 6px 0px 0px #000000` shadow, a `Parchment Ground` (`#F4F0EA`) search header, and `Surveyor Yellow` (`#FFE600`) selected rows with a bold checkmark.

### Segmented Tab Bar & Setting Nav Tabs
*Heavy-bordered view switchers that snap active views into Surveyor Yellow.*
- **Shape & Padding:** Outer tray uses `12px` radius, `6px` padding, `3px solid #000000` border, and `4px 4px 0px 0px #000000` shadow (`Paper White`); individual tab buttons use `8px` radius and `8px 16px` padding (`SettingNavTabs` uses standalone `12px` pills with `14px` horizontal / `8px` vertical padding and a `20px` tinted icon badge).
- **Color Roles:** Inactive tabs are transparent or `Paper White` with black text; active tab snaps to `Surveyor Yellow` (`#FFE600`) with `2px solid #000000` border and `2px 2px`–`3px 3px` shadow.
- **States:** Inactive `:hover` shifts to `#F1F5F9`; active tab sits slightly raised (`translate(-1px, -1px)` on nav tabs).

### Sidebar Navigation & System Status Box
*Fixed left ledger rail combining module-colored accordion groups with live telemetry heartbeat readouts.*
- **Shape & Padding:** `288px` fixed width, `Field Cream` (`#FFFDF5`) body, `3px` right border, `4px 0px 0px 0px #000000` shadow. Brand header fills `Surveyor Yellow` (`#FFE600`) with `20px` padding and an inverted black `44px` icon mark. Each accordion group is a `12px` white card (`2px` border, `3px 3px` shadow) with a `28px` categorical pastel icon square and a `Tray Vellum` (`#FBF8F3`) sub-menu drawer.
- **System Status Box:** Footer container on `Parchment Ground` (`#F4F0EA`) housing a `Status Lilac` (`#E9D5FF`) `12px` card (`2px` border, `3px 3px` shadow), a `Peatland Sage` (`#86EFAC`) `Terhubung` pill, and two nested translucent-white (`rgba(255,255,255,0.8)`) `8px` cards showing monospace Ombrometer & TMAT active counts and last-sync timestamps.

### Tinted KPI Stat Cards
*Color-coded metric blocks engineered for five-across instant visual scanning.*
- **Shape & Padding:** `12px` radius, `16px` padding, `3px solid #000000` border, `5px 5px 0px 0px #000000` shadow, `flex-col justify-between` layout.
- **Color Roles:** Each card takes one categorical pastel (`Isohyet Sky`, `Peatland Sage`, `Report Rose`, `Gauge Apricot`, or `Status Lilac`) with an inverted `32px` `#000000` icon square whose icon stroke inherits the card's pastel tint.
- **Content Anatomy:** `11px` uppercase `900`-weight label top-left, `24px` `900`-weight display figure with `12px` unit below, and `10px` bold descriptor (or `white/70` bordered badge for latest GIS week).

### Structural Panels & Modal Windows
*Cream drafting trays for workspace modules and high-elevation window frames for sync/edit workflows.*
- **Panels:** `12px` radius, `Field Cream` (`#FFFDF5`) fill, `20px` padding, `3px solid #000000` border, `6px 6px 0px 0px #000000` shadow, with a `2px solid #000000` header divider rule.
- **Modals:** Centered over `rgba(0, 0, 0, 0.6)` backdrop with subtle backdrop blur, `576px` (`max-w-xl`) `Field Cream` shell, `12px` radius, `3px solid #000000` border, `10px 10px 0px 0px #000000` shadow, `Surveyor Yellow` (`#FFE600`) top window bar (`14px 24px` padding) with `3px` bottom rule and a `32px` white close button (`Close Magenta` `#FF6BB5` hover). Validation errors appear in an `Alert Blush` (`#FFD1D1`) `8px` box (`2px` border, `3px 3px` shadow).

### Signature Component: 3-Tier GIS Calendar Data Matrix
*A flat, black-ruled analytical pivot grid nested inside a shadowed panel shell so dense daily and weekly telemetry stays razor-sharp.*
- **Anatomy:** Three sticky header tiers — Tier 1 Month (`Ledger Slate` `#CBD5E1`, uppercase `12px`), Tier 2 GIS Week (`GIS Week Straw` `#FEF08A` with bordered white week chips), and Tier 3 Day numbers (`Paper White`, `32px`–`38px` compact columns) — anchored by two sticky `Parchment Ground` (`#F4F0EA`) identifier columns (`Company`, `Estate`) with `3px` right borders.
- **Ruling & Hierarchy:** Inner cells stay strictly flat (`box-shadow: none`, `1px` black gridlines) while `3px solid #000000` vertical dividers mark the end of every GIS week and month boundary.

## Do's and Don'ts

### Do:
- **Do** anchor every interactive control and structural panel with solid `#000000` borders (`2px` on controls, `3px` on panels/headers/modals) and zero-blur `#000000` offset shadows matching the established `1px`–`10px` scale.
- **Do** wash focused inputs and active dropdown triggers in `Surveyor Highlight` (`#FFF385`) and active navigation or tab selections in `Surveyor Yellow` (`#FFE600`) so active state is unmistakable without glowing rings.
- **Do** pair `Telemetry Mint` (`#00E599`) exclusively with high-value constructive actions (syncing telemetry, exporting Excel reports) and mechanical press-collapse (`translate` + `box-shadow: none` on `:active`).
- **Do** keep interior cells of dense rainfall, TMAT, and IoT report matrices strictly flat with crisp `#000000` ruling (`1px` cell borders, `3px` GIS week/month boundaries) inside a shadowed outer shell.
- **Do** format numeric telemetry counts, sync timestamps, and sensor diagnostics in monospace (`font-mono`) with `id-ID` locale formatting and explicit units (`mm`, `cm`, `Stasiun`, `Aktif`).
- **Do** preserve BMKG rainfall color scales and TMAT peatland zonation thresholds strictly for scientific data visualization and table cells, never as general UI decoration.

### Don't:
- **Don't** introduce blurred drop shadows (`box-shadow` blur `> 0px`), translucent glassmorphic cards, or faint low-contrast gray borders (`border-gray-200`) on any surface.
- **Don't** apply pill corners (`border-radius: 9999px`) to buttons, cards, badges, or inputs; stay within the `4px` / `6px` / `8px` / `12px` rounded-rectangle scale.
- **Don't** use white text on `Surveyor Yellow` (`#FFE600`), `Telemetry Mint` (`#00E599`), or any categorical pastel swatch (`#93C5FD`, `#86EFAC`, `#FBCFE8`, `#FED7AA`, `#E9D5FF`); always use `#000000` ink for maximum contrast.
- **Don't** place shadows or thick `3px` borders on individual data matrix cells; reserve elevation for outer containers, toolbars, modals, and floating dropdowns.
- **Don't** invent custom web fonts or decorative icon illustrations; stay on the native system sans + monospace stack and bold `2.5px`-stroke functional icons.
