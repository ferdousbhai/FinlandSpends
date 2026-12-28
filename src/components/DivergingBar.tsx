import { computeDivergingBar, computePositiveBarPct } from "@/lib/scales";

interface PositiveBarProps {
  value: number;
  maxValue: number;
  /** Optional reference marker (e.g. same-tier peer median) on the same zero-anchored scale. */
  medianValue?: number;
  tone?: "blue" | "slate" | "amber";
  heightClass?: string;
  ariaLabel?: string;
}

const TONE_CLASS: Record<NonNullable<PositiveBarProps["tone"]>, string> = {
  blue: "bg-finnish-blue",
  slate: "bg-finnish-blue-mid",
  amber: "bg-amber-accent",
};

/** Strictly zero-anchored horizontal bar. Never floors scale at an arbitrary constant. */
export function PositiveBar({
  value,
  maxValue,
  medianValue,
  tone = "blue",
  heightClass = "h-2.5",
  ariaLabel,
}: PositiveBarProps) {
  const widthPct = computePositiveBarPct(value, maxValue);
  const medianPct =
    medianValue !== undefined
      ? computePositiveBarPct(medianValue, maxValue)
      : null;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[2px] bg-linen ${heightClass}`}
      aria-label={ariaLabel}
      role={ariaLabel ? "img" : undefined}
    >
      <div
        className={`h-full rounded-[2px] transition-all duration-200 ${TONE_CLASS[tone]}`}
        style={{ width: `${widthPct.toFixed(2)}%` }}
      />
      {medianPct !== null && medianPct > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-[1.5px] bg-ink/70"
          style={{ left: `${medianPct.toFixed(2)}%` }}
        />
      )}
    </div>
  );
}

interface DivergingBarProps {
  value: number;
  maxAbs: number;
  heightClass?: string;
  ariaLabel?: string;
}

/**
 * Strictly center-zero diverging bar for signed (+/-) fiscal balances.
 * Zero is fixed at 50%; crimson extends left for deficits, emerald right for surpluses.
 */
export function DivergingBar({
  value,
  maxAbs,
  heightClass = "h-2.5",
  ariaLabel,
}: DivergingBarProps) {
  const bar = computeDivergingBar(value, maxAbs);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[2px] bg-linen ${heightClass}`}
      aria-label={ariaLabel}
      role={ariaLabel ? "img" : undefined}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border-strong"
      />
      {bar.widthPct > 0 && (
        <div
          className={`absolute inset-y-0 transition-all duration-200 ${
            bar.direction === "positive"
              ? "rounded-r-[2px] bg-surplus"
              : "rounded-l-[2px] bg-deficit"
          }`}
          style={{
            left: `${bar.leftPct.toFixed(2)}%`,
            width: `${Math.max(bar.widthPct, 0.8).toFixed(2)}%`,
          }}
        />
      )}
    </div>
  );
}
