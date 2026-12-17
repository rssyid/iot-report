import {
  StationBundle,
  TMAT_DEPTH_ZONES,
  toWibShiftedDate,
  wibDayEndUtc,
  wibDayStartUtc,
} from "./tmat-accuracy-engine";

export interface ChartPlotGeometry {
  width: number;
  height: number;
  pl: number;
  pr: number;
  pt: number;
  pb: number;
  pw: number;
  ph: number;
  t0Ms: number;
  t1Ms: number;
  yMin: number;
  yMax: number;
  rainMax: number;
}

export interface BuiltTmatSvgChart {
  svg: string;
  geometry: ChartPlotGeometry;
  iotCount: number;
  manualCount: number;
  rainCount: number;
  calibCount: number;
  hasData: boolean;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildTmatAccuracyChartSvg(
  bundle: Pick<
    StationBundle,
    "iotPoints" | "manualPoints" | "calibrationEvents" | "rainHourly"
  >,
  startDateStr: string,
  endDateStr: string,
  options?: { width?: number; height?: number }
): BuiltTmatSvgChart {
  const W = options?.width ?? 1080;
  const H = options?.height ?? 380;
  const PL = 58;
  const PR = 58;
  const PT = 16;
  const PB = 42;
  const PW = W - PL - PR;
  const PH = H - PT - PB;

  const t0Ms = wibDayStartUtc(startDateStr).getTime();
  const rawEndMs = wibDayEndUtc(endDateStr).getTime();
  const t1Ms = Math.max(rawEndMs, t0Ms + 86_400_000);

  const iotPts = bundle.iotPoints
    .map((r) => ({
      ms: new Date(r.recordAt).getTime(),
      val: r.valueFinalCm,
    }))
    .filter(
      (p): p is { ms: number; val: number } =>
        Number.isFinite(p.ms) &&
        p.val !== null &&
        p.ms >= t0Ms &&
        p.ms <= t1Ms
    )
    .sort((a, b) => a.ms - b.ms);

  const manPts = bundle.manualPoints
    .map((r) => ({
      ms: new Date(r.measuredAt).getTime(),
      val: r.ketinggianCm,
    }))
    .filter(
      (p): p is { ms: number; val: number } =>
        Number.isFinite(p.ms) &&
        p.val !== null &&
        p.ms >= t0Ms &&
        p.ms <= t1Ms
    )
    .sort((a, b) => a.ms - b.ms);

  const calPts = bundle.calibrationEvents
    .map((r) => new Date(r.startAt).getTime())
    .filter((ms) => Number.isFinite(ms) && ms >= t0Ms && ms <= t1Ms)
    .sort((a, b) => a - b);

  const rainPts = bundle.rainHourly
    .map((r) => ({
      ms: new Date(r.recordedAt).getTime(),
      mm: r.rainfallMm,
    }))
    .filter(
      (p) =>
        Number.isFinite(p.ms) &&
        Number.isFinite(p.mm) &&
        p.mm > 0 &&
        p.ms >= t0Ms &&
        p.ms <= t1Ms
    )
    .sort((a, b) => a.ms - b.ms);

  const allDepths = [...iotPts.map((p) => p.val), ...manPts.map((p) => p.val)];
  const hasData = allDepths.length > 0;

  let yMin = 0;
  let yMax = 65;
  if (hasData) {
    yMin = Math.min(...allDepths) - 5.0;
    yMax = Math.max(...allDepths) + 5.0;
    if (yMax <= yMin) yMax = yMin + 10.0;
  }

  const rainMax = Math.max(
    30,
    ...rainPts.map((p) => Math.ceil(p.mm / 10) * 10)
  );

  const sx = (ms: number) => PL + ((ms - t0Ms) / (t1Ms - t0Ms)) * PW;
  const sy = (depth: number) => PT + ((depth - yMin) / (yMax - yMin)) * PH;
  const sRainH = (mm: number) => Math.min(PH, Math.max(0, (mm / rainMax) * PH));

  const zoneRects: string[] = [];
  if (!hasData) {
    zoneRects.push(
      `<rect x="${PL}" y="${PT}" width="${PW}" height="${PH}" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>`
    );
    zoneRects.push(
      `<text x="${(PL + PW / 2).toFixed(1)}" y="${(PT + PH / 2).toFixed(1)}" text-anchor="middle" font-size="14" font-weight="700" fill="#475569">${escapeXml("Tidak ada data")}</text>`
    );
  } else {
    for (const z of TMAT_DEPTH_ZONES) {
      const z0 = Math.max(z.min, yMin);
      const z1 = Math.min(z.max, yMax);
      if (z1 > z0) {
        const y0 = sy(z0);
        const y1 = sy(z1);
        zoneRects.push(
          `<rect x="${PL}" y="${y0.toFixed(1)}" width="${PW}" height="${(y1 - y0).toFixed(1)}" fill="${z.color}"/>`
        );
      }
    }
  }

  const gridSvg: string[] = [];
  const spanY = yMax - yMin;
  const stepY = spanY <= 45 ? 5 : spanY <= 110 ? 10 : 20;
  let tick = Math.ceil(yMin / stepY) * stepY;
  while (tick <= yMax + 0.001) {
    const yy = sy(tick);
    let lineCol = "rgba(255,255,255,0.32)";
    if (!hasData) {
      lineCol = "rgba(15,23,42,0.12)";
    } else if (tick >= 60 && tick <= 65) {
      lineCol = "rgba(15,23,42,0.25)";
    }
    gridSvg.push(
      `<line x1="${PL}" y1="${yy.toFixed(1)}" x2="${PL + PW}" y2="${yy.toFixed(1)}" stroke="${lineCol}" stroke-width="1"/>`
    );
    gridSvg.push(
      `<text x="${PL - 8}" y="${(yy + 4).toFixed(1)}" text-anchor="end" font-size="11" font-weight="700" fill="#334155">${Math.round(tick)}</text>`
    );
    tick += stepY;
  }

  const rainTicks = [
    0,
    Math.round(rainMax / 3),
    Math.round((2 * rainMax) / 3),
    Math.round(rainMax),
  ];
  for (const rTick of rainTicks) {
    const yy = PT + PH - sRainH(rTick);
    gridSvg.push(
      `<text x="${PL + PW + 8}" y="${(yy + 4).toFixed(1)}" text-anchor="start" font-size="10" font-weight="700" fill="#475569">${rTick}</text>`
    );
  }

  const totalDays = Math.max(1, Math.round((t1Ms - t0Ms) / 86_400_000));
  const dayStep = totalDays <= 16 ? 1 : totalDays <= 35 ? 2 : 5;
  const vgridCol = hasData ? "rgba(255,255,255,0.22)" : "rgba(15,23,42,0.08)";

  let curDayMs = t0Ms;
  while (curDayMs <= t1Ms) {
    const xx = sx(curDayMs);
    if (xx >= PL && xx <= PL + PW) {
      const w = toWibShiftedDate(new Date(curDayMs));
      const dd = String(w.getUTCDate()).padStart(2, "0");
      const mm = String(w.getUTCMonth() + 1).padStart(2, "0");
      gridSvg.push(
        `<line x1="${xx.toFixed(1)}" y1="${PT}" x2="${xx.toFixed(1)}" y2="${PT + PH}" stroke="${vgridCol}" stroke-width="1"/>`
      );
      gridSvg.push(
        `<text x="${xx.toFixed(1)}" y="${PT + PH + 18}" text-anchor="middle" font-size="10" font-weight="700" fill="#334155">${dd}/${mm}</text>`
      );
    }
    curDayMs += dayStep * 86_400_000;
  }

  const barW = Math.max(2.5, Math.min(8.0, PW / Math.max(totalDays * 6, 30)));
  const rainBars = rainPts.map((p) => {
    const xx = sx(p.ms) - barW / 2;
    const bh = sRainH(p.mm);
    const yy = PT + PH - bh;
    return `<rect x="${xx.toFixed(1)}" y="${yy.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" fill="rgba(248,250,252,0.68)" stroke="#475569" stroke-width="0.7"/>`;
  });

  const iotDots = iotPts.map((p) => {
    const cx = sx(p.ms).toFixed(1);
    const cy = sy(p.val).toFixed(1);
    if (p.val < 0) {
      return `<circle cx="${cx}" cy="${cy}" r="2.4" fill="#93C5FD" stroke="#FFFFFF" stroke-width="0.6"/>`;
    }
    return `<circle cx="${cx}" cy="${cy}" r="2.2" fill="#001F7A" stroke="rgba(255,255,255,0.55)" stroke-width="0.4"/>`;
  });

  const manSvg: string[] = [];
  if (manPts.length > 0) {
    const ptsStr = manPts
      .map((p) => `${sx(p.ms).toFixed(1)},${sy(p.val).toFixed(1)}`)
      .join(" ");
    manSvg.push(
      `<polyline fill="none" stroke="#FFFFFF" stroke-width="3.8" stroke-opacity="0.9" stroke-linejoin="round" stroke-linecap="round" points="${ptsStr}"/>`
    );
    manSvg.push(
      `<polyline fill="none" stroke="#0F172A" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points="${ptsStr}"/>`
    );
    for (const p of manPts) {
      manSvg.push(
        `<circle cx="${sx(p.ms).toFixed(1)}" cy="${sy(p.val).toFixed(1)}" r="4.3" fill="#0F172A" stroke="#FFFFFF" stroke-width="1.4"/>`
      );
    }
  }

  const calSvg = calPts.map((ms) => {
    const cx = sx(ms);
    const cy = PT + PH - 7;
    return `<polygon points="${cx.toFixed(1)},${(cy - 6).toFixed(1)} ${(cx + 6).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + 6).toFixed(1)} ${(cx - 6).toFixed(1)},${cy.toFixed(1)}" fill="#F59E0B" stroke="#FFFFFF" stroke-width="1.2"/>`;
  });

  const svg = [
    `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="font-family:Arial,Helvetica,sans-serif;background:#FFFFFF;">`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#FFFFFF"/>`,
    `<text x="16" y="${(PT + PH / 2).toFixed(1)}" transform="rotate(-90 16 ${(PT + PH / 2).toFixed(1)})" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">TMAT (cm)</text>`,
    `<text x="${W - 14}" y="${(PT + PH / 2).toFixed(1)}" transform="rotate(90 ${W - 14} ${(PT + PH / 2).toFixed(1)})" text-anchor="middle" font-size="11" font-weight="700" fill="#475569">Curah hujan (mm)</text>`,
    ...zoneRects,
    ...gridSvg,
    `<rect x="${PL}" y="${PT}" width="${PW}" height="${PH}" fill="none" stroke="#000000" stroke-width="1.5"/>`,
    ...rainBars,
    ...iotDots,
    ...manSvg,
    ...calSvg,
    `</svg>`,
  ].join("");

  return {
    svg,
    geometry: {
      width: W,
      height: H,
      pl: PL,
      pr: PR,
      pt: PT,
      pb: PB,
      pw: PW,
      ph: PH,
      t0Ms,
      t1Ms,
      yMin,
      yMax,
      rainMax,
    },
    iotCount: iotPts.length,
    manualCount: manPts.length,
    rainCount: rainPts.length,
    calibCount: calPts.length,
    hasData,
  };
}

export async function svgToPngDataUrl(
  svgString: string,
  width: number,
  height: number,
  scale = 2
): Promise<string> {
  const blob = new Blob([svgString], {
    type: "image/svg+xml;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error("Gagal merender grafik SVG menjadi gambar PNG."));
      image.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Konteks kanvas 2D tidak tersedia di browser.");
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
