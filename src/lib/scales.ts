/**
 * Pure scale, diverging bar, Sankey ribbon, and historical chart math.
 * Rules:
 * - Positive scales always anchor strictly at 0.
 * - Signed diverging scales always center 0 at 50% and scale by maxAbs without
 *   any arbitrary floor constant.
 */

export interface PositiveBarMetrics {
  /** Percentage of track width [0..100], anchored at 0. */
  widthPct: number;
}

export function computePositiveBarPct(value: number, maxValue: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(maxValue) || maxValue <= 0 || value <= 0) {
    return 0;
  }
  return Math.min(100, (value / maxValue) * 100);
}

export interface DivergingBarMetrics {
  direction: "positive" | "negative" | "zero";
  /** Left offset percentage [0..50]. */
  leftPct: number;
  /** Bar width percentage [0..50]. */
  widthPct: number;
}

/**
 * Compute max absolute value for a signed series with zero arbitrary floor.
 * Returns 0 only when all values are 0 (or empty).
 */
export function computeMaxAbs(values: readonly number[]): number {
  let maxAbs = 0;
  for (const v of values) {
    if (Number.isFinite(v)) {
      const a = Math.abs(v);
      if (a > maxAbs) maxAbs = a;
    }
  }
  return maxAbs;
}

/**
 * Compute center-zero diverging bar geometry.
 * Zero is strictly at 50%. Positive grows right [50 -> 100], negative grows left [50 -> 0].
 * Never floors maxAbs at an arbitrary constant.
 */
export function computeDivergingBar(
  value: number,
  maxAbs: number,
): DivergingBarMetrics {
  if (!Number.isFinite(value) || !Number.isFinite(maxAbs) || maxAbs <= 0 || value === 0) {
    return { direction: "zero", leftPct: 50, widthPct: 0 };
  }
  const widthPct = Math.min(50, (Math.abs(value) / maxAbs) * 50);
  if (value > 0) {
    return { direction: "positive", leftPct: 50, widthPct };
  }
  return {
    direction: "negative",
    leftPct: 50 - widthPct,
    widthPct,
  };
}

/** Sankey bank geometry for responsive pure-SVG rendering. */
export const SANKEY_BANK_WIDTH = 220;

export interface SankeyBand {
  /** True euro-proportional thickness at the center spine. */
  thickness: number;
  /** Y center at the spine (inner edge). */
  innerY: number;
  /** Y center at the label edge (outer edge). */
  outerY: number;
  /** Top of the label slot. */
  slotTop: number;
  /** Height of the label slot. */
  slotHeight: number;
}

export interface SankeyBankLayout {
  bands: SankeyBand[];
  height: number;
  stackTop: number;
}

export function layoutSankeyBank(
  amounts: readonly number[],
  options: {
    total: number;
    stackHeight: number;
    minSlot: number;
    minHeight: number;
    minGap?: number;
  },
): SankeyBankLayout {
  const { total, stackHeight, minSlot, minHeight, minGap = 4 } = options;
  const thicknesses = amounts.map((a) =>
    total > 0 && a > 0 ? (a / total) * stackHeight : 0,
  );
  const slots = thicknesses.map((th) => Math.max(th, minSlot));
  const slotSum = slots.reduce((sum, s) => sum + s, 0);
  const gapCount = Math.max(amounts.length - 1, 1);
  const gap = Math.max(minGap, (minHeight - slotSum) / gapCount);
  const used = slotSum + gap * Math.max(amounts.length - 1, 0);
  const height = Math.max(minHeight, used);

  const stackTop = (height - stackHeight) / 2;
  let innerCursor = stackTop;
  let outerCursor = (height - used) / 2;

  const bands: SankeyBand[] = thicknesses.map((thickness, i) => {
    const slotHeight = slots[i];
    const band: SankeyBand = {
      thickness,
      innerY: innerCursor + thickness / 2,
      outerY: outerCursor + slotHeight / 2,
      slotTop: outerCursor,
      slotHeight,
    };
    innerCursor += thickness;
    outerCursor += slotHeight + gap;
    return band;
  });

  return { bands, height, stackTop };
}

const r2 = (v: number) => Number(v.toFixed(2));

/** Cubic Bezier ribbon from spine (x=0) to outer bank (x=SANKEY_BANK_WIDTH). */
export function sankeyRibbonPath(band: SankeyBand): string {
  const w = SANKEY_BANK_WIDTH;
  const half = Math.max(band.thickness, 1.4) / 2;
  const y0Top = r2(band.innerY - half);
  const y0Bot = r2(band.innerY + half);
  const y1Top = r2(band.outerY - half);
  const y1Bot = r2(band.outerY + half);
  const c1 = r2(w * 0.5);
  const c2 = r2(w * 0.45);
  return [
    `M0 ${y0Top}`,
    `C${c1} ${y0Top} ${c2} ${y1Top} ${w} ${y1Top}`,
    `V${y1Bot}`,
    `C${c2} ${y1Bot} ${c1} ${y0Bot} 0 ${y0Bot}Z`,
  ].join("");
}

/** Center guide line along the ribbon for crisp visual readability on thin bands. */
export function sankeyCenterLinePath(band: SankeyBand): string {
  const w = SANKEY_BANK_WIDTH;
  const y0 = r2(band.innerY);
  const y1 = r2(band.outerY);
  const c1 = r2(w * 0.5);
  const c2 = r2(w * 0.45);
  return `M0 ${y0}C${c1} ${y0} ${c2} ${y1} ${w} ${y1}`;
}
