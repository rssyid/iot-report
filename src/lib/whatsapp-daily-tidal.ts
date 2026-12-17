import {
  HourValueSource,
  InterpolationMethod,
  RawHourSlot,
  ResolvedHourPoint,
  ResolvedSeriesSummary,
  TidalNeighborPoint,
} from "./whatsapp-daily-engine";

// Astronomical & shallow-water tidal constituent periods in hours:
// M2 (12.42h), S2 (12.00h), K1 (23.93h), O1 (25.82h), M4 (6.21h), MS4 (6.10h)
const TIDAL_PERIODS_H = [
  12.4206012,
  12.0,
  23.9344696,
  25.8193417,
  6.2103006,
  6.1033393,
];

const TEMPORAL_WEIGHT_SIGMA_H = 96; // 4-day Gaussian window for spring/neap tracking
const RIDGE_LAMBDA = 1e-2;
const RESIDUAL_DECAY_TAU_H = 4.0;
const MAX_TWO_SIDED_ANCHOR_DIST_H = 48;
const MAX_ONE_SIDED_BOUNDARY_GAP_H = 12;
const MIN_HARMONIC_SAMPLES = 24;

function buildHarmonicBasis(t: number): number[] {
  const phi = [1];
  for (let i = 0; i < TIDAL_PERIODS_H.length; i++) {
    const w = (2 * Math.PI * t) / TIDAL_PERIODS_H[i];
    phi.push(Math.cos(w), Math.sin(w));
  }
  return phi;
}

/**
 * Solve square linear system A * x = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, idx) => [...row, b[idx]]);

  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) {
        pivot = r;
      }
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];
    const diag = M[col][col];
    if (!Number.isFinite(diag) || Math.abs(diag) < 1e-12) {
      return null;
    }
    for (let j = col; j <= n; j++) {
      M[col][j] /= diag;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }

  const sol = M.map((row) => row[n]);
  return sol.every((v) => Number.isFinite(v)) ? sol : null;
}

/**
 * Fit Weighted Ridge Least-Squares tidal harmonic model around centerT (default 12:00).
 * Returns null if fewer than 24 valid samples exist or system is ill-conditioned.
 */
export function fitTidalHarmonicModel(
  samples: Array<{ t: number; y: number }>,
  centerT = 12
): ((t: number) => number) | null {
  if (samples.length < MIN_HARMONIC_SAMPLES) {
    return null;
  }

  const p = 1 + TIDAL_PERIODS_H.length * 2;
  const XtX = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const Xty = new Array<number>(p).fill(0);

  for (const pt of samples) {
    if (!Number.isFinite(pt.t) || !Number.isFinite(pt.y)) continue;
    const dt = pt.t - centerT;
    const w = Math.exp(-0.5 * (dt / TEMPORAL_WEIGHT_SIGMA_H) ** 2);
    const phi = buildHarmonicBasis(pt.t);
    for (let i = 0; i < p; i++) {
      Xty[i] += w * phi[i] * pt.y;
      for (let j = 0; j < p; j++) {
        XtX[i][j] += w * phi[i] * phi[j];
      }
    }
  }

  // Regularize harmonic amplitudes only (leave mean water level Z0 unpenalized)
  for (let i = 1; i < p; i++) {
    XtX[i][i] += RIDGE_LAMBDA;
  }

  const beta = solveLinearSystem(XtX, Xty);
  if (!beta) return null;

  return (t: number) => {
    const phi = buildHarmonicBasis(t);
    let sum = 0;
    for (let i = 0; i < p; i++) {
      sum += beta[i] * phi[i];
    }
    return sum;
  };
}

/**
 * Resolve 24-hour TMAS series for reportDate using tidal harmonic regression +
 * cross-day damped residual blending (with automatic fallback to linear interpolation).
 */
export function resolveTidalHourlySeries(params: {
  todaySlots: RawHourSlot[];
  neighborPoints?: TidalNeighborPoint[];
  method?: InterpolationMethod;
  maxLineValue?: number;
}): { points: ResolvedHourPoint[]; summary: ResolvedSeriesSummary } {
  const requestedMethod: InterpolationMethod = params.method ?? "tidal";
  const byHour = new Map<number, RawHourSlot>();
  for (const slot of params.todaySlots) {
    if (Number.isInteger(slot.hour) && slot.hour >= 0 && slot.hour <= 23) {
      byHour.set(slot.hour, slot);
    }
  }

  const todayAnchors: Array<{ t: number; y: number }> = [];
  const baseSlots = Array.from({ length: 24 }, (_, hour) => {
    const slot = byHour.get(hour);
    const rawValueM =
      slot && slot.rawValueM !== null && Number.isFinite(slot.rawValueM)
        ? Number(slot.rawValueM)
        : null;
    const manualValueM =
      slot && slot.manualValueM !== null && Number.isFinite(slot.manualValueM)
        ? Number(slot.manualValueM)
        : null;

    if (manualValueM !== null) {
      todayAnchors.push({ t: hour, y: manualValueM });
    } else if (rawValueM !== null) {
      todayAnchors.push({ t: hour, y: rawValueM });
    }

    return {
      hour,
      clockLabel: `${String(hour).padStart(2, "0")}:00`,
      rawValueM,
      manualValueM,
      battery: slot?.battery ?? null,
      signal: slot?.signal ?? null,
      syncedAt: slot?.syncedAt ?? null,
      updatedAt: slot?.updatedAt ?? null,
    };
  });

  // Guard: if reportDate itself has zero readings, keep day empty instead of fabricating 24h
  if (todayAnchors.length === 0) {
    return {
      points: baseSlots.map((slot) => ({
        ...slot,
        effectiveValueM: null,
        source: "missing" as HourValueSource,
      })),
      summary: {
        sensorCount: 0,
        interpolatedCount: 0,
        manualCount: 0,
        missingCount: 24,
        hasAnyData: false,
        minValueM: null,
        minHour: null,
        maxValueM: null,
        maxHour: null,
        exceedsMaxLine: false,
        interpolationMethodUsed: requestedMethod,
      },
    };
  }

  // Merge neighbor points (outside 0..23) with today's authoritative anchors
  const timelineMap = new Map<number, number>();
  for (const nb of params.neighborPoints ?? []) {
    if (
      Number.isInteger(nb.offsetHour) &&
      (nb.offsetHour < 0 || nb.offsetHour > 23) &&
      Number.isFinite(nb.valueM)
    ) {
      timelineMap.set(nb.offsetHour, nb.valueM);
    }
  }
  for (const a of todayAnchors) {
    timelineMap.set(a.t, a.y);
  }

  const allAnchors = Array.from(timelineMap.entries())
    .map(([t, y]) => ({ t, y }))
    .sort((a, b) => a.t - b.t);

  let minSample = Infinity;
  let maxSample = -Infinity;
  for (const a of allAnchors) {
    if (a.y < minSample) minSample = a.y;
    if (a.y > maxSample) maxSample = a.y;
  }
  const boundLow = minSample - 1.5;
  const boundHigh = maxSample + 1.5;

  const predH =
    requestedMethod === "tidal" ? fitTidalHarmonicModel(allAnchors, 12) : null;
  const usedMethod: InterpolationMethod = predH ? "tidal" : "linear";

  let sensorCount = 0;
  let interpolatedCount = 0;
  let manualCount = 0;
  let missingCount = 0;
  let minValueM: number | null = null;
  let minHour: number | null = null;
  let maxValueM: number | null = null;
  let maxHour: number | null = null;

  const points: ResolvedHourPoint[] = baseSlots.map((slot) => {
    let effectiveValueM: number | null = null;
    let source: HourValueSource = "missing";

    if (slot.manualValueM !== null) {
      effectiveValueM = Number(slot.manualValueM.toFixed(4));
      source = "manual";
      manualCount += 1;
    } else if (slot.rawValueM !== null) {
      effectiveValueM = Number(slot.rawValueM.toFixed(4));
      source = "sensor";
      sensorCount += 1;
    } else {
      let left: { t: number; y: number } | null = null;
      let right: { t: number; y: number } | null = null;

      for (const a of allAnchors) {
        if (a.t < slot.hour) {
          left = a;
        } else if (a.t > slot.hour) {
          right = a;
          break;
        }
      }

      if (left && slot.hour - left.t > MAX_TWO_SIDED_ANCHOR_DIST_H) {
        left = null;
      }
      if (right && right.t - slot.hour > MAX_TWO_SIDED_ANCHOR_DIST_H) {
        right = null;
      }

      let rawPred: number | null = null;

      if (predH) {
        if (left && right) {
          const u = (slot.hour - left.t) / (right.t - left.t);
          const rL = left.y - predH(left.t);
          const rR = right.y - predH(right.t);
          const dEdge = Math.min(slot.hour - left.t, right.t - slot.hour);
          rawPred =
            predH(slot.hour) +
            ((1 - u) * rL + u * rR) * Math.exp(-dEdge / RESIDUAL_DECAY_TAU_H);
        } else {
          const oneSide =
            left && slot.hour - left.t <= MAX_ONE_SIDED_BOUNDARY_GAP_H
              ? left
              : right && right.t - slot.hour <= MAX_ONE_SIDED_BOUNDARY_GAP_H
                ? right
                : null;
          if (oneSide) {
            const rA = oneSide.y - predH(oneSide.t);
            rawPred =
              predH(slot.hour) +
              rA * Math.exp(-Math.abs(slot.hour - oneSide.t) / RESIDUAL_DECAY_TAU_H);
          }
        }
      } else if (left && right) {
        // Linear interpolation fallback (only when both anchors exist)
        const u = (slot.hour - left.t) / (right.t - left.t);
        rawPred = left.y + (right.y - left.y) * u;
      }

      if (rawPred !== null && Number.isFinite(rawPred)) {
        const clamped = Math.min(Math.max(rawPred, boundLow), boundHigh);
        effectiveValueM = Number(clamped.toFixed(4));
        source = "interpolated";
        interpolatedCount += 1;
      } else {
        missingCount += 1;
      }
    }

    if (effectiveValueM !== null) {
      if (minValueM === null || effectiveValueM < minValueM) {
        minValueM = effectiveValueM;
        minHour = slot.hour;
      }
      if (maxValueM === null || effectiveValueM > maxValueM) {
        maxValueM = effectiveValueM;
        maxHour = slot.hour;
      }
    }

    return {
      ...slot,
      effectiveValueM,
      source,
    };
  });

  const exceedsMaxLine =
    typeof params.maxLineValue === "number" &&
    Number.isFinite(params.maxLineValue) &&
    maxValueM !== null &&
    maxValueM > params.maxLineValue;

  return {
    points,
    summary: {
      sensorCount,
      interpolatedCount,
      manualCount,
      missingCount,
      hasAnyData: sensorCount + interpolatedCount + manualCount > 0,
      minValueM,
      minHour,
      maxValueM,
      maxHour,
      exceedsMaxLine,
      interpolationMethodUsed: usedMethod,
    },
  };
}
