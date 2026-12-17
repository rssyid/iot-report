import {
  formatShortWlrDateLabel,
  type WlrGraphConfig,
} from "./wlr-daily-engine";

function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatLeftTick(value: number): string {
  if (Math.abs(value - Math.round(value)) < 0.001) {
    return String(Math.round(value));
  }
  return value.toFixed(1);
}

/**
 * Render a standalone crisp WLR-style dual-axis chart SVG (viewBox 1280x540, exported as 2560x1080 PNG)
 * showing 30-day Rambu Air lines, green TMAS Target band, and orange Rata Rata Curah Hujan bars.
 */
export function buildWlrDailyChartSvg(params: {
  config: WlrGraphConfig;
  dates: string[];
  seriesByStation: Record<string, (number | null)[]>;
  avgRainfallByDate: (number | null)[];
}): string {
  const { config, dates, seriesByStation, avgRainfallByDate } = params;
  const width = 1280;
  const height = 540;
  const marginLeft = 78;
  const marginRight = 68;
  const marginTop = 48;
  const marginBottom = 128;

  const plotW = width - marginLeft - marginRight;
  const plotH = height - marginTop - marginBottom;
  const plotBottom = marginTop + plotH;
  const plotRight = marginLeft + plotW;

  const yMin = config.yMin;
  const yMax = config.yMax;
  const yStep = config.yStep > 0 ? config.yStep : 0.2;
  const ySpan = Math.max(0.01, yMax - yMin);

  const yToPx = (val: number): number => {
    const ratio = (val - yMin) / ySpan;
    return plotBottom - ratio * plotH;
  };

  // Dynamic right-axis max rain: at least 30mm, stepping up in multiples of 10
  const maxObsRain = avgRainfallByDate.reduce<number>(
    (acc, v) => (v !== null && Number.isFinite(v) && v > acc ? v : acc),
    0
  );
  const rainMax = Math.max(30, Math.ceil(maxObsRain / 10) * 10);
  const rainToPx = (mm: number): number => {
    const clamped = Math.max(0, Math.min(rainMax, mm));
    return plotBottom - (clamped / rainMax) * plotH;
  };

  const dayCount = Math.max(1, dates.length);
  const colWidth = plotW / dayCount;
  const xForIndex = (idx: number): number => marginLeft + colWidth * (idx + 0.5);

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff;font-family:system-ui,-apple-system,'Segoe UI','Helvetica Neue',Arial,sans-serif;">`
  );
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff" />`);

  // Title
  parts.push(
    `<text x="${width / 2}" y="29" text-anchor="middle" font-size="20" font-weight="700" fill="#111827">${escapeXml(config.title)}</text>`
  );

  // Horizontal Y gridlines (even steps from yMin/next clean step up to yMax)
  const yTicks: number[] = [];
  yTicks.push(Number(yMin.toFixed(2)));
  const firstStep = Math.ceil((yMin + 0.001) / yStep) * yStep;
  for (let val = firstStep; val <= yMax + 0.001; val += yStep) {
    const rounded = Number(val.toFixed(2));
    if (rounded > yTicks[yTicks.length - 1] + 0.001) {
      yTicks.push(rounded);
    }
  }

  for (const tick of yTicks) {
    const py = yToPx(tick);
    parts.push(
      `<line x1="${marginLeft}" y1="${py.toFixed(2)}" x2="${plotRight}" y2="${py.toFixed(2)}" stroke="#d1d5db" stroke-width="1" />`
    );
    parts.push(
      `<text x="${marginLeft - 10}" y="${(py + 4).toFixed(2)}" text-anchor="end" font-size="12" fill="#374151">${escapeXml(formatLeftTick(tick))}</text>`
    );
  }

  // Right Y-axis ticks (0, 10, 20, 30...)
  const rainStep = rainMax <= 30 ? 10 : Math.ceil(rainMax / 3 / 5) * 5;
  for (let r = 0; r <= rainMax + 0.001; r += rainStep) {
    const ry = rainToPx(r);
    parts.push(
      `<text x="${plotRight + 10}" y="${(ry + 4).toFixed(2)}" text-anchor="start" font-size="12" fill="#374151">${Math.round(r)}</text>`
    );
  }

  // Left & Right Y-axis titles
  parts.push(
    `<text x="20" y="${marginTop + plotH / 2}" text-anchor="middle" font-size="13" font-weight="600" fill="#1f2937" transform="rotate(-90 20 ${marginTop + plotH / 2})">Tinggi Muka Air Saluran</text>`
  );
  parts.push(
    `<text x="${width - 18}" y="${marginTop + plotH / 2}" text-anchor="middle" font-size="13" font-weight="600" fill="#1f2937" transform="rotate(90 ${width - 18} ${marginTop + plotH / 2})">Curah Hujan</text>`
  );

  // Orange rainfall bars (behind target band & series lines)
  const barW = Math.max(8, Math.min(20, colWidth * 0.56));
  for (let i = 0; i < dates.length; i += 1) {
    const rain = avgRainfallByDate[i];
    if (rain === null || !Number.isFinite(rain) || rain <= 0) continue;
    const cx = xForIndex(i);
    const barTop = rainToPx(rain);
    const barH = Math.max(1.5, plotBottom - barTop);
    parts.push(
      `<rect x="${(cx - barW / 2).toFixed(2)}" y="${barTop.toFixed(2)}" width="${barW.toFixed(2)}" height="${barH.toFixed(2)}" fill="#f59e0b" fill-opacity="0.68" />`
    );
  }

  // Green TMAS Target shaded band and threshold line(s)
  const targetVal = config.tmasTarget;
  const bandHalf = Math.max(0.03, ySpan * 0.022);
  const bandTopY = yToPx(Math.min(yMax, targetVal + bandHalf));
  const bandBotY = yToPx(Math.max(yMin, targetVal - bandHalf));
  const targetY = yToPx(targetVal);

  parts.push(
    `<rect x="${marginLeft}" y="${bandTopY.toFixed(2)}" width="${plotW}" height="${Math.max(8, bandBotY - bandTopY).toFixed(2)}" fill="#4ade80" fill-opacity="0.34" />`
  );
  parts.push(
    `<line x1="${marginLeft}" y1="${targetY.toFixed(2)}" x2="${plotRight}" y2="${targetY.toFixed(2)}" stroke="#16a34a" stroke-width="1.5" />`
  );
  parts.push(
    `<text x="${marginLeft + 6}" y="${(targetY - 5).toFixed(2)}" text-anchor="start" font-size="11" font-weight="700" fill="#15803d">TMAS Target (${targetVal.toFixed(2)})</text>`
  );

  // Additional WA group targets if distinct from primary tmasTarget (e.g. KUT3 3.01)
  const extraTargets = config.waGroups.filter(
    (g) => Math.abs(g.targetMdpl - targetVal) > 0.005 && g.targetMdpl >= yMin && g.targetMdpl <= yMax
  );
  for (const extra of extraTargets) {
    const ey = yToPx(extra.targetMdpl);
    parts.push(
      `<line x1="${marginLeft}" y1="${ey.toFixed(2)}" x2="${plotRight}" y2="${ey.toFixed(2)}" stroke="#15803d" stroke-width="1.25" stroke-dasharray="6,4" />`
    );
    parts.push(
      `<text x="${marginLeft + 6}" y="${(ey - 5).toFixed(2)}" text-anchor="start" font-size="10.5" font-weight="600" fill="#166534">${escapeXml(extra.targetLabel)} (${extra.targetMdpl.toFixed(2)})</text>`
    );
  }

  // Station water level lines and markers
  for (const station of config.chartStations) {
    const values = seriesByStation[station.stationId] ?? [];
    // Split into contiguous segments where readings exist
    const segments: Array<Array<{ x: number; y: number }>> = [];
    let currentSegment: Array<{ x: number; y: number }> = [];

    for (let i = 0; i < dates.length; i += 1) {
      const val = values[i] ?? null;
      if (val === null || !Number.isFinite(val)) {
        if (currentSegment.length > 0) {
          segments.push(currentSegment);
          currentSegment = [];
        }
        continue;
      }
      currentSegment.push({
        x: xForIndex(i),
        y: yToPx(val),
      });
    }
    if (currentSegment.length > 0) {
      segments.push(currentSegment);
    }

    for (const seg of segments) {
      if (seg.length >= 2) {
        const ptsAttr = seg.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
        parts.push(
          `<polyline fill="none" stroke="${escapeXml(station.color)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${ptsAttr}" />`
        );
      }
      for (const pt of seg) {
        if (station.symbol === "triangle") {
          const r = 3.8;
          const triPts = `${pt.x.toFixed(2)},${(pt.y - r).toFixed(2)} ${(pt.x - r).toFixed(2)},${(pt.y + r * 0.85).toFixed(2)} ${(pt.x + r).toFixed(2)},${(pt.y + r * 0.85).toFixed(2)}`;
          parts.push(
            `<polygon points="${triPts}" fill="${escapeXml(station.color)}" stroke="#ffffff" stroke-width="0.7" />`
          );
        } else {
          parts.push(
            `<circle cx="${pt.x.toFixed(2)}" cy="${pt.y.toFixed(2)}" r="3.1" fill="${escapeXml(station.color)}" stroke="#ffffff" stroke-width="0.7" />`
          );
        }
      }
    }
  }

  // Outer frame rectangle drawn cleanly on top of edges
  parts.push(
    `<rect x="${marginLeft}" y="${marginTop}" width="${plotW}" height="${plotH}" fill="none" stroke="#1f2937" stroke-width="1.25" />`
  );

  // X-axis date ticks (every 2 days so 30 days fit cleanly without collision, plus always include last index)
  for (let i = 0; i < dates.length; i += 1) {
    const cx = xForIndex(i);
    const showLabel = i % 2 === 0;
    if (showLabel) {
      parts.push(
        `<line x1="${cx.toFixed(2)}" y1="${plotBottom}" x2="${cx.toFixed(2)}" y2="${plotBottom + 5}" stroke="#374151" stroke-width="1" />`
      );
      const { dayMonth, year } = formatShortWlrDateLabel(dates[i]);
      parts.push(
        `<text x="${cx.toFixed(2)}" y="${plotBottom + 18}" text-anchor="middle" font-size="11" fill="#1f2937">${escapeXml(dayMonth)}</text>`
      );
      parts.push(
        `<text x="${cx.toFixed(2)}" y="${plotBottom + 31}" text-anchor="middle" font-size="10.5" fill="#4b5563">${escapeXml(year)}</text>`
      );
    }
  }

  parts.push(
    `<text x="${marginLeft + plotW / 2}" y="${plotBottom + 49}" text-anchor="middle" font-size="12.5" font-weight="600" fill="#1f2937">Tanggal</text>`
  );

  // Legend row centered below X-axis title
  interface LegendItem {
    kind: "rain" | "circle" | "triangle";
    color: string;
    label: string;
    estWidth: number;
  }

  const legendItems: LegendItem[] = [
    { kind: "rain", color: "#f59e0b", label: "Rata Rata Curah Hujan", estWidth: 165 },
    ...config.chartStations.map((st) => ({
      kind: (st.symbol === "triangle" ? "triangle" : "circle") as "circle" | "triangle",
      color: st.color,
      label: st.stationName,
      estWidth: Math.max(85, st.stationName.length * 7.2 + 24),
    })),
  ];

  const totalLegendWidth = legendItems.reduce((acc, item) => acc + item.estWidth, 0);
  let cursorX = Math.max(marginLeft, (width - totalLegendWidth) / 2);
  const legendY = plotBottom + 76;

  for (const item of legendItems) {
    if (item.kind === "rain") {
      parts.push(
        `<rect x="${cursorX.toFixed(1)}" y="${legendY - 9}" width="11" height="11" fill="${escapeXml(item.color)}" fill-opacity="0.8" />`
      );
    } else if (item.kind === "triangle") {
      const tx = cursorX + 5.5;
      const ty = legendY - 3;
      parts.push(
        `<polygon points="${tx.toFixed(1)},${ty - 5} ${tx - 5},${ty + 4} ${tx + 5},${ty + 4}" fill="${escapeXml(item.color)}" />`
      );
    } else {
      parts.push(
        `<circle cx="${(cursorX + 5.5).toFixed(1)}" cy="${legendY - 3.5}" r="4.5" fill="${escapeXml(item.color)}" />`
      );
    }
    parts.push(
      `<text x="${(cursorX + 16).toFixed(1)}" y="${legendY}" font-size="11.5" font-weight="600" fill="#1f2937">${escapeXml(item.label)}</text>`
    );
    cursorX += item.estWidth;
  }

  // Footer note & ombrometer estates
  const footerMeta: string[] = [];
  if (config.noteText.trim().length > 0) {
    footerMeta.push(`Note: ${config.noteText.trim()}`);
  }
  if (config.rainEstates.length > 0) {
    footerMeta.push(`Curah hujan rata-rata (${config.rainEstates.length} ombrometer): ${config.rainEstates.join(", ")}`);
  }
  if (footerMeta.length > 0) {
    parts.push(
      `<text x="${marginLeft}" y="${height - 16}" text-anchor="start" font-size="10.5" fill="#4b5563">${escapeXml(footerMeta.join("  |  "))}</text>`
    );
  }

  parts.push("</svg>");
  return parts.join("");
}
