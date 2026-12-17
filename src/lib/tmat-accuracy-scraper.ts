import { sql } from "drizzle-orm";
import { db } from "../db";
import {
  tmatAccuracyCalibrations,
  tmatAccuracyIot,
  tmatAccuracyManual,
  tmatAccuracyRain,
  tmatAccuracyStations,
} from "../db/schema";
import {
  CHUNK_DAYS,
  DEFAULT_COVERAGES,
  parseGisDateToUtc,
  safeFloat,
} from "./tmat-accuracy-engine";

export interface GisIotSession {
  baseUrl: string;
  loginUrl: string;
  serviceUrl: string;
  cookies: Map<string, string>;
}

interface RawChunkTables {
  Table: Record<string, unknown>[];
  Table1: Record<string, unknown>[];
  Table2: Record<string, unknown>[];
  Table3: Record<string, unknown>[];
  Table4: Record<string, unknown>[];
}

export interface CoverageSyncResult {
  coverage: string;
  stationsCount: number;
  calibCount: number;
  iotRows: number;
  manualRows: number;
  rainRows: number;
}

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

function getGisConfig() {
  const rawBase = (
    process.env.GIS_IOT_BASE_URL || "https://app.gis-div.com/iot/"
  ).trim();
  const baseUrl = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
  const username = (process.env.GIS_IOT_USERNAME || "").trim();
  // Preserve exact password including spaces
  const password = process.env.GIS_IOT_PASSWORD ?? "";

  if (!username || !password) {
    throw new Error(
      "Kredensial GIS-IoT (GIS_IOT_USERNAME dan GIS_IOT_PASSWORD) belum diatur di environment variable server."
    );
  }

  return {
    baseUrl,
    loginUrl: `${baseUrl}Default.aspx`,
    serviceUrl: `${baseUrl}Service/webservice.asmx`,
    username,
    password,
  };
}

function unescapeHtml(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function collectCookiesFromResponse(
  headers: Headers,
  jar: Map<string, string>
): void {
  const maybeGetSetCookie = (
    headers as Headers & { getSetCookie?: () => string[] }
  ).getSetCookie;
  const rawCookies =
    typeof maybeGetSetCookie === "function"
      ? maybeGetSetCookie.call(headers)
      : headers.get("set-cookie")
        ? [headers.get("set-cookie") as string]
        : [];

  for (const cookieStr of rawCookies) {
    const firstPart = cookieStr.split(";")[0]?.trim();
    if (!firstPart) continue;
    const eqIdx = firstPart.indexOf("=");
    if (eqIdx <= 0) continue;
    const name = firstPart.slice(0, eqIdx).trim();
    const val = firstPart.slice(eqIdx + 1).trim();
    if (name) jar.set(name, val);
  }
}

function formatCookieHeader(jar: Map<string, string>): string {
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function fetchWithCookies(
  url: string,
  jar: Map<string, string>,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = url;
  let method = (init.method || "GET").toUpperCase();
  let body = init.body;
  const baseHeaders = new Headers(init.headers);
  const timeoutMs = init.timeoutMs ?? 25_000;

  for (let hop = 0; hop < 6; hop++) {
    const reqHeaders = new Headers(baseHeaders);
    reqHeaders.set("User-Agent", USER_AGENT);
    const cookieStr = formatCookieHeader(jar);
    if (cookieStr) {
      reqHeaders.set("Cookie", cookieStr);
    }

    const res = await fetch(currentUrl, {
      ...init,
      method,
      body: method === "GET" || method === "HEAD" ? undefined : body,
      headers: reqHeaders,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });

    collectCookiesFromResponse(res.headers, jar);

    if (
      res.status === 301 ||
      res.status === 302 ||
      res.status === 303 ||
      res.status === 307 ||
      res.status === 308
    ) {
      const location = res.headers.get("location");
      if (!location) {
        return { response: res, finalUrl: currentUrl };
      }
      currentUrl = new URL(location, currentUrl).toString();
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === "POST")) {
        method = "GET";
        body = undefined;
        baseHeaders.delete("Content-Type");
      }
      continue;
    }

    return { response: res, finalUrl: currentUrl };
  }

  throw new Error("Terlalu banyak pengalihan halaman saat terhubung ke GIS-IoT.");
}

function extractInputAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(tag)) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2] ?? m[3] ?? m[4] ?? "";
    attrs[key] = unescapeHtml(val);
  }
  return attrs;
}

function extractHiddenFields(htmlText: string): Record<string, string> {
  const hidden: Record<string, string> = {};
  const inputTags = htmlText.match(/<input\b[^>]*>/gi) || [];
  for (const tag of inputTags) {
    const attrs = extractInputAttributes(tag);
    if ((attrs.type || "").toLowerCase() === "hidden" && attrs.name) {
      hidden[attrs.name] = attrs.value ?? "";
    }
  }
  return hidden;
}

function extractSubmitValue(
  htmlText: string,
  fieldName = "btnLogin",
  fallback = "Login"
): string {
  const inputTags = htmlText.match(/<input\b[^>]*>/gi) || [];
  for (const tag of inputTags) {
    const attrs = extractInputAttributes(tag);
    if (attrs.name === fieldName) {
      return (attrs.value || "").trim() || fallback;
    }
  }
  return fallback;
}

export async function loginGisIot(): Promise<GisIotSession> {
  const cfg = getGisConfig();
  const cookies = new Map<string, string>();

  const { response: getRes } = await fetchWithCookies(cfg.loginUrl, cookies, {
    method: "GET",
    timeoutMs: 25_000,
  });

  if (getRes.status !== 200) {
    throw new Error(
      `Halaman masuk situs GIS-IoT merespon dengan kode HTTP ${getRes.status}.`
    );
  }

  const loginHtml = await getRes.text();
  const hidden = extractHiddenFields(loginHtml);
  const params = new URLSearchParams();

  for (const [k, v] of Object.entries(hidden)) {
    params.set(k, v);
  }
  params.set("username", cfg.username);
  params.set("password", cfg.password);
  params.set("btnLogin", extractSubmitValue(loginHtml, "btnLogin", "Login"));

  const { response: postRes, finalUrl } = await fetchWithCookies(
    cfg.loginUrl,
    cookies,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Referer: cfg.loginUrl,
        Origin: new URL(cfg.baseUrl).origin,
      },
      body: params.toString(),
      timeoutMs: 25_000,
    }
  );

  const body = await postRes.text();
  const bodyLow = body.toLowerCase();
  const finalUrlLow = finalUrl.toLowerCase();

  const stillOnLogin =
    finalUrlLow.includes("default.aspx") ||
    bodyLow.includes('id="formlogin"') ||
    (bodyLow.includes('name="username"') && bodyLow.includes('name="password"'));

  const authenticatedSignal =
    finalUrlLow.includes("mainmenu") ||
    bodyLow.includes("btnsignout") ||
    bodyLow.includes("logout");

  if (
    postRes.status === 200 &&
    !stillOnLogin &&
    (authenticatedSignal || !bodyLow.includes("server error"))
  ) {
    return {
      baseUrl: cfg.baseUrl,
      loginUrl: cfg.loginUrl,
      serviceUrl: cfg.serviceUrl,
      cookies,
    };
  }

  throw new Error(
    "Username atau kata sandi akun GIS-IoT belum cocok atau sesi ditolak oleh server."
  );
}

async function fetchServiceData<T = unknown>(
  session: GisIotSession,
  endpoint: string,
  payload: Record<string, unknown> = {},
  retries = 3,
  timeoutMs = 60_000
): Promise<T> {
  const url = `${session.serviceUrl.replace(/\/+$/, "")}/${endpoint.replace(/^\/+/, "")}`;
  let backoff = 1500;
  let lastErr: Error | null = null;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const { response: res } = await fetchWithCookies(url, session.cookies, {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          Accept: "application/json, text/javascript, */*; q=0.01",
          "X-Requested-With": "XMLHttpRequest",
          Referer: session.baseUrl,
        },
        body: JSON.stringify(payload),
        timeoutMs,
      });

      if (res.status === 200) {
        const ctype = (res.headers.get("content-type") || "").toLowerCase();
        const text = await res.text();
        const headLow = text.slice(0, 400).toLowerCase();
        if (
          !ctype.includes("json") &&
          (headLow.includes("<html") || headLow.includes("<!doctype"))
        ) {
          throw new Error(
            "Server mengirim halaman HTML, bukan JSON (kemungkinan sesi login berakhir)."
          );
        }

        const raw = JSON.parse(text) as unknown;
        const d =
          raw && typeof raw === "object" && "d" in raw
            ? (raw as { d: unknown }).d
            : raw;

        if (Array.isArray(d) && d.length === 1 && typeof d[0] === "string") {
          try {
            return JSON.parse(d[0]) as T;
          } catch {
            return d as T;
          }
        }
        if (typeof d === "string") {
          const trimmed = d.trim();
          if (!trimmed) return [] as unknown as T;
          try {
            return JSON.parse(trimmed) as T;
          } catch {
            return d as unknown as T;
          }
        }
        return d as T;
      }

      if (
        (res.status === 429 ||
          res.status === 500 ||
          res.status === 502 ||
          res.status === 503 ||
          res.status === 504) &&
        attempt < retries
      ) {
        await new Promise((r) => setTimeout(r, backoff));
        backoff *= 2;
        continue;
      }

      throw new Error(
        `Layanan ${endpoint} mengembalikan kode HTTP ${res.status}.`
      );
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, backoff));
        backoff *= 2;
        continue;
      }
    }
  }

  throw (
    lastErr ??
    new Error(`Pengambilan data ${endpoint} gagal setelah ${retries} percobaan.`)
  );
}

export async function fetchCoverages(session: GisIotSession): Promise<string[]> {
  try {
    const res = await fetchServiceData<unknown>(
      session,
      "GetListAWLKLHK",
      {},
      2,
      25_000
    );
    if (Array.isArray(res)) {
      const covs = res
        .map((item) =>
          item && typeof item === "object" && "Grouping" in item
            ? String((item as { Grouping?: unknown }).Grouping ?? "").trim()
            : ""
        )
        .filter(Boolean);
      if (covs.length > 0) return Array.from(new Set(covs));
    }
  } catch (err) {
    console.warn("Fallback to DEFAULT_COVERAGES:", err);
  }
  return [...DEFAULT_COVERAGES];
}

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const a = new Date(`${fromYmd}T00:00:00Z`).getTime();
  const b = new Date(`${toYmd}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

async function fetchRegionChunk(
  session: GisIotSession,
  region: string,
  dFrom: string,
  dTo: string
): Promise<RawChunkTables> {
  try {
    const data = await fetchServiceData<unknown>(
      session,
      "getAllIotTMATByRegionAllData",
      { region, dateFrom: dFrom, dateTo: dTo },
      2,
      55_000
    );

    if (data && typeof data === "object" && !Array.isArray(data)) {
      const obj = data as Record<string, unknown>;
      return {
        Table: Array.isArray(obj.Table) ? obj.Table : [],
        Table1: Array.isArray(obj.Table1) ? obj.Table1 : [],
        Table2: Array.isArray(obj.Table2) ? obj.Table2 : [],
        Table3: Array.isArray(obj.Table3) ? obj.Table3 : [],
        Table4: Array.isArray(obj.Table4) ? obj.Table4 : [],
      };
    }
  } catch (err) {
    const spanDays = diffDaysYmd(dFrom, dTo);
    if (spanDays < 1) {
      throw err;
    }
  }

  const spanDays = diffDaysYmd(dFrom, dTo);
  if (spanDays >= 1) {
    const mid = addDaysYmd(dFrom, Math.floor(spanDays / 2));
    const left = await fetchRegionChunk(session, region, dFrom, mid);
    const right = await fetchRegionChunk(
      session,
      region,
      addDaysYmd(mid, 1),
      dTo
    );
    return {
      Table: [...left.Table, ...right.Table],
      Table1: [...left.Table1, ...right.Table1],
      Table2: [...left.Table2, ...right.Table2],
      Table3: [...left.Table3, ...right.Table3],
      Table4: [...left.Table4, ...right.Table4],
    };
  }

  throw new Error(
    `Data ${region} untuk rentang ${dFrom} sampai ${dTo} belum berhasil diambil.`
  );
}

function buildDateWindows(startDateStr: string, endDateStr: string) {
  const windows: Array<{ start: string; end: string }> = [];
  let cur = startDateStr;
  while (cur <= endDateStr) {
    const cand = addDaysYmd(cur, CHUNK_DAYS - 1);
    const nxt = cand <= endDateStr ? cand : endDateStr;
    windows.push({ start: cur, end: nxt });
    cur = addDaysYmd(nxt, 1);
  }
  return windows;
}

async function upsertInChunks<T>(
  rows: T[],
  chunkSize: number,
  fn: (slice: T[]) => Promise<void>
): Promise<void> {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const slice = rows.slice(i, i + chunkSize);
    await fn(slice);
  }
}

export async function syncCoverageToDatabase(
  session: GisIotSession,
  region: string,
  startDateStr: string,
  endDateStr: string
): Promise<CoverageSyncResult> {
  const windows = buildDateWindows(startDateStr, endDateStr);

  const stationsMap = new Map<
    string,
    typeof tmatAccuracyStations.$inferInsert
  >();
  const calibMap = new Map<
    string,
    typeof tmatAccuracyCalibrations.$inferInsert
  >();
  const iotMap = new Map<string, typeof tmatAccuracyIot.$inferInsert>();
  const manualMap = new Map<string, typeof tmatAccuracyManual.$inferInsert>();
  const rainMap = new Map<string, typeof tmatAccuracyRain.$inferInsert>();

  for (const w of windows) {
    const chunk = await fetchRegionChunk(session, region, w.start, w.end);

    for (const row of chunk.Table) {
      const pid = String(row.PieRecordID ?? "").trim();
      if (!pid) continue;
      const activeCal = safeFloat(row.calibrasi);
      const latestStart = parseGisDateToUtc(row.startDate);
      stationsMap.set(pid, {
        pieRecordId: pid,
        coverage: String(row.Grouping ?? region).trim() || region,
        estCode: String(row.estCode ?? "").trim(),
        estNewCode: String(row.EstNewCode ?? "").trim(),
        estDesc: String(
          row.estCodeDesc ?? row.EstNewCode ?? row.estCode ?? ""
        ).trim(),
        block: String(row.Block ?? "").trim(),
        typeUnit: String(row.Typeunit ?? row.type ?? "").trim(),
        awlType: String(row.type ?? "").trim(),
        deviceId: String(row.deviceId ?? "").trim(),
        deviceName: String(row.deviceName ?? "").trim(),
        activeCalibrasiM: activeCal !== null ? activeCal.toFixed(4) : null,
        latestCalibStartAt: latestStart,
        updatedAt: new Date(),
      });
    }

    for (const row of chunk.Table1) {
      const pid = String(row.PieRecordID ?? "").trim();
      const startAt = parseGisDateToUtc(row.startDate);
      if (!pid || !startAt) continue;
      const pzId = String(row.pzoiotStationId ?? "").trim();
      const devId = String(row.deviceId ?? "").trim();
      const cal = safeFloat(row.calibrasi);
      const key = `${pid}|${pzId}|${startAt.toISOString()}|${devId}`;
      calibMap.set(key, {
        pieRecordId: pid,
        pzoiotStationId: pzId,
        deviceId: devId,
        startAt,
        calibrasiM: cal !== null ? cal.toFixed(4) : null,
      });
    }

    for (const row of chunk.Table2) {
      const pid = String(row.PieRecordID ?? "").trim();
      const recordAt = parseGisDateToUtc(row.recordDate ?? row.addTime);
      if (!pid || !recordAt) continue;
      const devId = String(row.deviceId ?? "").trim();
      const valCm = safeFloat(row.valueFinal);
      const calM = safeFloat(row.calibrasiFinal);
      const key = `${pid}|${devId}|${recordAt.toISOString()}`;
      iotMap.set(key, {
        pieRecordId: pid,
        deviceId: devId,
        recordAt,
        valueFinalCm: valCm !== null ? valCm.toFixed(2) : null,
        calibrasiFinalM: calM !== null ? calM.toFixed(4) : null,
      });
    }

    for (const row of chunk.Table3) {
      const recordedAt = parseGisDateToUtc(
        row.Date ?? row.Tanggal ?? row.tglInput
      );
      const mm = safeFloat(row.value !== undefined && row.value !== null ? row.value : row.ketinggian);
      if (!recordedAt || mm === null || mm < 0) continue;
      const cov = String(row.Grouping ?? region).trim() || region;
      const estCode = String(row.EstCode ?? "").trim();
      const estNewCode = String(row.EstNewCode ?? row.estateBaru ?? "").trim();
      const stationId = String(row.Station_ID ?? "").trim();
      const key = `${cov}|${estCode}|${estNewCode}|${stationId}|${recordedAt.toISOString()}`;
      rainMap.set(key, {
        coverage: cov,
        estCode,
        estNewCode,
        stationId,
        recordedAt,
        rainfallMm: mm.toFixed(2),
      });
    }

    for (const row of chunk.Table4) {
      const pid = String(row.PieRecordID ?? "").trim();
      const measuredAt = parseGisDateToUtc(row.tglInput ?? row.Date);
      if (!pid || !measuredAt) continue;
      const sourceId = String(row.ID ?? "").trim();
      const ketinggian = safeFloat(row.Ketinggian);
      const weekNum = safeFloat(row.Week);
      const monthRaw = row.monthName ?? row.Month;
      const key = `${sourceId}|${pid}|${measuredAt.toISOString()}`;
      manualMap.set(key, {
        sourceId,
        pieRecordId: pid,
        measuredAt,
        ketinggianCm: ketinggian !== null ? ketinggian.toFixed(2) : null,
        kondisi: String(row.Kondisi ?? "").trim(),
        weekNum: weekNum !== null ? Math.round(weekNum) : null,
        monthName: monthRaw !== undefined && monthRaw !== null ? String(monthRaw).trim() : null,
      });
    }
  }

  const stations = Array.from(stationsMap.values());
  const calibs = Array.from(calibMap.values());
  const iots = Array.from(iotMap.values());
  const manuals = Array.from(manualMap.values());
  const rains = Array.from(rainMap.values());

  await Promise.all([
    upsertInChunks(stations, 500, async (slice) => {
      await db
        .insert(tmatAccuracyStations)
        .values(slice)
        .onConflictDoUpdate({
          target: tmatAccuracyStations.pieRecordId,
          set: {
            coverage: sql`EXCLUDED.coverage`,
            estCode: sql`EXCLUDED.est_code`,
            estNewCode: sql`EXCLUDED.est_new_code`,
            estDesc: sql`EXCLUDED.est_desc`,
            block: sql`EXCLUDED.block`,
            typeUnit: sql`EXCLUDED.type_unit`,
            awlType: sql`EXCLUDED.awl_type`,
            deviceId: sql`EXCLUDED.device_id`,
            deviceName: sql`EXCLUDED.device_name`,
            activeCalibrasiM: sql`EXCLUDED.active_calibrasi_m`,
            latestCalibStartAt: sql`EXCLUDED.latest_calib_start_at`,
            updatedAt: sql`EXCLUDED.updated_at`,
          },
        });
    }),
    upsertInChunks(calibs, 500, async (slice) => {
      await db
        .insert(tmatAccuracyCalibrations)
        .values(slice)
        .onConflictDoUpdate({
          target: [
            tmatAccuracyCalibrations.pieRecordId,
            tmatAccuracyCalibrations.pzoiotStationId,
            tmatAccuracyCalibrations.startAt,
            tmatAccuracyCalibrations.deviceId,
          ],
          set: {
            calibrasiM: sql`EXCLUDED.calibrasi_m`,
          },
        });
    }),
    upsertInChunks(iots, 500, async (slice) => {
      await db
        .insert(tmatAccuracyIot)
        .values(slice)
        .onConflictDoUpdate({
          target: [
            tmatAccuracyIot.pieRecordId,
            tmatAccuracyIot.deviceId,
            tmatAccuracyIot.recordAt,
          ],
          set: {
            valueFinalCm: sql`EXCLUDED.value_final_cm`,
            calibrasiFinalM: sql`EXCLUDED.calibrasi_final_m`,
          },
        });
    }),
    upsertInChunks(manuals, 500, async (slice) => {
      await db
        .insert(tmatAccuracyManual)
        .values(slice)
        .onConflictDoUpdate({
          target: [
            tmatAccuracyManual.sourceId,
            tmatAccuracyManual.pieRecordId,
            tmatAccuracyManual.measuredAt,
          ],
          set: {
            ketinggianCm: sql`EXCLUDED.ketinggian_cm`,
            kondisi: sql`EXCLUDED.kondisi`,
            weekNum: sql`EXCLUDED.week_num`,
            monthName: sql`EXCLUDED.month_name`,
          },
        });
    }),
    upsertInChunks(rains, 500, async (slice) => {
      await db
        .insert(tmatAccuracyRain)
        .values(slice)
        .onConflictDoUpdate({
          target: [
            tmatAccuracyRain.coverage,
            tmatAccuracyRain.estCode,
            tmatAccuracyRain.estNewCode,
            tmatAccuracyRain.stationId,
            tmatAccuracyRain.recordedAt,
          ],
          set: {
            rainfallMm: sql`EXCLUDED.rainfall_mm`,
          },
        });
    }),
  ]);

  return {
    coverage: region,
    stationsCount: stations.length,
    calibCount: calibs.length,
    iotRows: iots.length,
    manualRows: manuals.length,
    rainRows: rains.length,
  };
}
