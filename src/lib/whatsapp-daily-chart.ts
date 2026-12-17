import {
  ResolvedHourPoint,
  WhatsappStationConfig,
  formatChartLegendDate,
} from "./whatsapp-daily-engine";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(Math.max(val, min), max);
}

/**
 * Build a deterministic, Excel-matched TMAS tidal chart SVG for WhatsApp reporting.
 */
export function buildWhatsappDailyChartSvg(
  config: WhatsappStationConfig,
  points: ResolvedHourPoint[],
  reportDate: string
): string {
  const W = 1024;
  const H = 680;
  const PL = 68;
  const PR = config.showRightAxis ? 68 : 26;
  const PT = 72;
  const PB = 112;
  const PW = W - PL - PR;
  const PH = H - PT - PB;

  const yMin = Number.isFinite(config.yMin) ? config.yMin : 0;
  const baseYMax =
    Number.isFinite(config.yMax) && config.yMax > yMin ? config.yMax : yMin + 3;
  const rawStep =
    Number.isFinite(config.yStep) && config.yStep > 0 ? config.yStep : 0.5;
  const yMax =
    Number.isFinite(config.maxLineValue) && config.maxLineValue > baseYMax
      ? Number(
          (
            yMin +
            Math.ceil((config.maxLineValue - yMin) / rawStep) * rawStep
          ).toFixed(2)
        )
      : baseYMax;
  const ySpan = yMax - yMin;
  const yStep = ySpan / rawStep > 40 ? Number((ySpan / 10).toFixed(2)) : rawStep;

  const yToPx = (val: number): number => {
    const ratio = (val - yMin) / (yMax - yMin);
    return PT + PH - ratio * PH;
  };

  const padX = 24;
  const xToPx = (hourIdx: number): number => {
    return PL + padX + (hourIdx / 23) * (PW - padX * 2);
  };

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escapeXml(
      config.chartTitle
    )}">`
  );

  // Outer white card with black border matching Excel chart export
  parts.push(
    `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" fill="#FFFFFF" stroke="#000000" stroke-width="1.5" />`
  );

  // Chart Title
  parts.push(
    `<text x="${W / 2}" y="42" text-anchor="middle" font-family="Calibri, 'Segoe UI', Arial, sans-serif" font-size="22" font-weight="700" fill="#000000">${escapeXml(
      config.chartTitle
    )}</text>`
  );

  // Shaded blue zone band (drawn behind lines & plot frame)
  const bandLo = clamp(Math.min(config.bandMin, config.bandMax), yMin, yMax);
  const bandHi = clamp(Math.max(config.bandMin, config.bandMax), yMin, yMax);
  if (bandHi > bandLo) {
    const yBandTop = yToPx(bandHi);
    const yBandBot = yToPx(bandLo);
    const bandH = Math.max(0, yBandBot - yBandTop);
    parts.push(
      `<rect x="${PL}" y="${yBandTop.toFixed(2)}" width="${PW}" height="${bandH.toFixed(
        2
      )}" fill="#BDD7EE" fill-opacity="0.72" />`
    );
    parts.push(
      `<line x1="${PL}" y1="${yBandTop.toFixed(2)}" x2="${
        PL + PW
      }" y2="${yBandTop.toFixed(2)}" stroke="#4472C4" stroke-width="1.2" />`
    );
    parts.push(
      `<line x1="${PL}" y1="${yBandBot.toFixed(2)}" x2="${
        PL + PW
      }" y2="${yBandBot.toFixed(2)}" stroke="#4472C4" stroke-width="1.2" />`
    );
  }

  // Zero reference line (e.g. Sungai Guntung)
  if (config.showZeroLine && yMin <= 0 && yMax >= 0) {
    const yZero = yToPx(0);
    parts.push(
      `<line x1="${PL}" y1="${yZero.toFixed(2)}" x2="${
        PL + PW
      }" y2="${yZero.toFixed(2)}" stroke="#BFBFBF" stroke-width="1.2" />`
    );
  }

  // Y-axis ticks & labels
  const tickCount = Math.floor((yMax - yMin) / yStep + 1e-6) + 1;
  for (let idx = 0; idx < tickCount && idx < 50; idx++) {
    const val = Number((yMin + idx * yStep).toFixed(4));
    if (val > yMax + 1e-4) break;
    const py = yToPx(val);
    const labelText = val.toFixed(2);

    // Left tick & label
    parts.push(
      `<line x1="${PL - 4}" y1="${py.toFixed(2)}" x2="${PL}" y2="${py.toFixed(
        2
      )}" stroke="#000000" stroke-width="1" />`
    );
    parts.push(
      `<text x="${PL - 9}" y="${(py + 4).toFixed(
        2
      )}" text-anchor="end" font-family="Calibri, 'Segoe UI', Arial, sans-serif" font-size="13" font-weight="700" fill="#000000">${labelText}</text>`
    );

    // Optional right tick & label
    if (config.showRightAxis) {
      parts.push(
        `<line x1="${PL + PW}" y1="${py.toFixed(2)}" x2="${
          PL + PW + 4
        }" y2="${py.toFixed(2)}" stroke="#000000" stroke-width="1" />`
      );
      parts.push(
        `<text x="${PL + PW + 9}" y="${(py + 4).toFixed(
          2
        )}" text-anchor="start" font-family="Calibri, 'Segoe UI', Arial, sans-serif" font-size="13" font-weight="700" fill="#000000">${labelText}</text>`
      );
    }
  }

  // Plot frame rectangle
  parts.push(
    `<rect x="${PL}" y="${PT}" width="${PW}" height="${PH}" fill="none" stroke="#000000" stroke-width="1.3" />`
  );

  // Maximal horizontal reference line spanning full 1-day plot width + centered label breaking the line
  if (
    Number.isFinite(config.maxLineValue) &&
    config.maxLineValue >= yMin &&
    config.maxLineValue <= yMax
  ) {
    const yMaxLine = yToPx(config.maxLineValue);
    const xStart = PL;
    const xEnd = PL + PW;
    const midX = (xStart + xEnd) / 2;
    const maxText = config.maxLineValue.toFixed(2);
    const boxW = maxText.length * 9.5 + 12;

    parts.push(
      `<line x1="${xStart.toFixed(2)}" y1="${yMaxLine.toFixed(
        2
      )}" x2="${xEnd.toFixed(2)}" y2="${yMaxLine.toFixed(
        2
      )}" stroke="#000000" stroke-width="2.6" />`
    );
    parts.push(
      `<rect x="${(midX - boxW / 2).toFixed(2)}" y="${(yMaxLine - 10).toFixed(
        2
      )}" width="${boxW.toFixed(2)}" height="20" fill="#FFFFFF" />`
    );
    parts.push(
      `<text x="${midX.toFixed(2)}" y="${(yMaxLine + 5).toFixed(
        2
      )}" text-anchor="middle" font-family="Calibri, 'Segoe UI', Arial, sans-serif" font-size="15" font-weight="700" fill="#000000">${maxText}</text>`
    );
  }

  // Sort & normalize 24-hour slots
  const pointByHour = new Map<number, ResolvedHourPoint>();
  for (const pt of points) {
    if (pt.hour >= 0 && pt.hour <= 23) {
      pointByHour.set(pt.hour, pt);
    }
  }

  const baselineVal =
    config.showZeroLine && yMin <= 0 && yMax >= 0 ? 0 : yMin;
  const baselineY = yToPx(baselineVal);

  const validCoords: Array<{ hour: number; val: number; x: number; y: number }> =
    [];
  const segments: Array<Array<{ x: number; y: number }>> = [];
  let currentSegment: Array<{ x: number; y: number }> = [];

  for (let h = 0; h < 24; h++) {
    const pt = pointByHour.get(h);
    const val = pt?.effectiveValueM ?? null;
    if (val !== null && Number.isFinite(val)) {
      const clampedVal = clamp(val, yMin, yMax);
      const x = xToPx(h);
      const y = yToPx(clampedVal);
      validCoords.push({ hour: h, val, x, y });
      currentSegment.push({ x, y });
    } else if (currentSegment.length > 0) {
      segments.push(currentSegment);
      currentSegment = [];
    }
  }
  if (currentSegment.length > 0) {
    segments.push(currentSegment);
  }

  // Vertical drop lines from each point to baseline
  for (const coord of validCoords) {
    parts.push(
      `<line x1="${coord.x.toFixed(2)}" y1="${coord.y.toFixed(
        2
      )}" x2="${coord.x.toFixed(2)}" y2="${baselineY.toFixed(
        2
      )}" stroke="#D9E2F3" stroke-width="1" />`
    );
  }

  // Red series line segments
  for (const seg of segments) {
    if (seg.length === 1) continue;
    const ptsAttr = seg
      .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
      .join(" ");
    parts.push(
      `<polyline points="${ptsAttr}" fill="none" stroke="#C00000" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round" />`
    );
  }

  // Point markers & value labels
  const plotBottom = PT + PH;
  for (const coord of validCoords) {
    parts.push(
      `<circle cx="${coord.x.toFixed(2)}" cy="${coord.y.toFixed(
        2
      )}" r="3.2" fill="#ED7D31" stroke="#C00000" stroke-width="1" />`
    );

    const placeAbove = coord.y + 20 > plotBottom - 4;
    const labelY = placeAbove
      ? Math.max(PT + 14, coord.y - 9)
      : coord.y + 18;
    parts.push(
      `<text x="${coord.x.toFixed(2)}" y="${labelY.toFixed(
        2
      )}" text-anchor="middle" font-family="Calibri, 'Segoe UI', Arial, sans-serif" font-size="12" font-weight="600" fill="#000000">${coord.val.toFixed(
        2
      )}</text>`
    );
  }

  if (validCoords.length === 0) {
    parts.push(
      `<text x="${PL + PW / 2}" y="${PT + PH / 2}" text-anchor="middle" font-family="Calibri, 'Segoe UI', Arial, sans-serif" font-size="16" font-weight="700" fill="#475569">Belum ada data TMAS untuk tanggal ini</text>`
    );
  }

  // X-axis rotated hour labels 00:00 .. 23:00
  const xLabelY = PT + PH + 14;
  for (let h = 0; h < 24; h++) {
    const x = xToPx(h);
    const clock = `${String(h).padStart(2, "0")}:00`;
    parts.push(
      `<text x="${x.toFixed(2)}" y="${xLabelY}" text-anchor="end" transform="rotate(-45 ${x.toFixed(
        2
      )} ${xLabelY})" font-family="Calibri, 'Segoe UI', Arial, sans-serif" font-size="12.5" font-weight="700" fill="#000000">${clock}</text>`
    );
  }

  // Bottom Legend
  const legendY = H - 24;
  const legendLabel = formatChartLegendDate(reportDate);
  const centerX = W / 2;
  const s1Start = centerX - 96;

  parts.push(
    `<line x1="${s1Start}" y1="${legendY - 4}" x2="${
      s1Start + 24
    }" y2="${legendY - 4}" stroke="#C00000" stroke-width="3" />`
  );
  parts.push(
    `<circle cx="${s1Start + 12}" cy="${
      legendY - 4
    }" r="3" fill="#ED7D31" stroke="#C00000" stroke-width="1" />`
  );
  parts.push(
    `<text x="${s1Start + 29}" y="${legendY}" font-family="Calibri, 'Segoe UI', Arial, sans-serif" font-size="14" font-weight="700" fill="#000000">${escapeXml(
      legendLabel
    )}</text>`
  );

  const s2Start = centerX + 8;
  parts.push(
    `<line x1="${s2Start}" y1="${legendY - 4}" x2="${
      s2Start + 24
    }" y2="${legendY - 4}" stroke="#000000" stroke-width="2.6" />`
  );
  parts.push(
    `<text x="${
      s2Start + 29
    }" y="${legendY}" font-family="Calibri, 'Segoe UI', Arial, sans-serif" font-size="14" font-weight="700" fill="#000000">Maximal</text>`
  );

  parts.push(`</svg>`);
  return parts.join("");
}
