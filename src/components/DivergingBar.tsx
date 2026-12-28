import { computeDivergingBar, computePositiveBarPct } from "@/lib/scales";

interface PositiveBarProps {
  value: number;
  maxValue: number;
  /** Reference marker (e.g. same-tier peer median) on the same zero-anchored scale. */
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
      className={`relative w-full ${heightClass}`}
      aria-label={ariaLabel}
      role={ariaLabel ? "img" : undefined}
    >
      <div className="h-full w-full overflow-hidden rounded-[1px] bg-track">
        {widthPct > 0 && (
          <div
            className={`h-full rounded-r-[1px] transition-[width] duration-200 ${TONE_CLASS[tone]}`}
            style={{ width: `${Math.max(widthPct, 0.75).toFixed(2)}%` }}
          />
        )}
      </div>
      {medianPct !== null && medianPct > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-y-[3px] z-10 w-[1.5px] -translate-x-1/2 bg-ink shadow-[0_0_0_1px_#ffffff]"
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
  /** Optional formatted tabular value rendered beside the bar with semantic contrast. */
  valueLabel?: string;
}

/**
 * Strictly center-zero diverging bar for signed (+/-) fiscal balances.
 * Zero is fixed at 50%; crimson extends left for deficits, emerald right for surpluses.
 * Never floors maxAbs at an arbitrary constant.
 */
export function DivergingBar({
  value,
  maxAbs,
  heightClass = "h-2.5",
  ariaLabel,
  valueLabel,
}: DivergingBarProps) {
  const bar = computeDivergingBar(value, maxAbs);

  const labelToneClass =
    bar.direction === "positive"
      ? "fs-balance-pos"
      : bar.direction === "negative"
        ? "fs-balance-neg"
        : "fs-balance-zero";

  const barTrack = (
    <div
      className={`relative w-full ${heightClass}`}
      aria-label={ariaLabel}
      role={ariaLabel ? "img" : undefined}
    >
      <div className="relative h-full w-full overflow-hidden rounded-[1px] bg-track">
        {bar.widthPct > 0 && (
          <div
            className={`absolute inset-y-0 transition-[left,width] duration-200 ${
              bar.direction === "positive"
                ? "rounded-r-[1px] bg-surplus"
                : "rounded-l-[1px] bg-deficit"
            }`}
            style={{
              left: `${bar.leftPct.toFixed(2)}%`,
              width: `${Math.max(bar.widthPct, 0.8).toFixed(2)}%`,
            }}
          />
        )}
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-y-[3px] left-1/2 z-10 w-[1.25px] -translate-x-1/2 bg-ink/55"
      />
    </div>
  );

  if (!valueLabel) {
    return barTrack;
  }

  return (
    <div className="flex items-center gap-2.5">
      <div className="min-w-0 flex-1">{barTrack}</div>
      <div className="w-[5.75rem] shrink-0 text-right">
        <span
          className={`figures text-xs whitespace-nowrap ${labelToneClass}`}
        >
          {valueLabel}
        </span>
      </div>
    </div>
  );
}
