import { useId, useMemo, useState } from "react";
import {
  formatEur,
  formatPct,
  type HistoricalYearPoint,
  type Locale,
} from "@/data";
import { t } from "@/i18n/messages";

interface HistoricalChartProps {
  locale: Locale;
  history: readonly HistoricalYearPoint[];
}

interface SeriesConfig {
  id: string;
  labelKey:
    | "historySeriesGeneralGov"
    | "historySeriesState"
    | "historySeriesSocial"
    | "historySeriesMunicipalities"
    | "historySeriesCounties";
  color: string;
  strokeWidth: number;
  getValue: (p: HistoricalYearPoint) => number;
  /** Counties started on 1 Jan 2023; omit pre-2023 zero line segment. */
  skipZero?: boolean;
  /** Subtle baseline-anchored area wash for the headline consolidated series. */
  areaFill?: boolean;
}

const SERIES: readonly SeriesConfig[] = [
  {
    id: "general-gov",
    labelKey: "historySeriesGeneralGov",
    color: "#0f172a",
    strokeWidth: 2.6,
    getValue: (p) => p.generalGovConsolidatedSpendingEur,
    areaFill: true,
  },
  {
    id: "state",
    labelKey: "historySeriesState",
    color: "#003580",
    strokeWidth: 2.2,
    getValue: (p) => p.stateSpendingEur,
  },
  {
    id: "social",
    labelKey: "historySeriesSocial",
    color: "#0f6a7b",
    strokeWidth: 2,
    getValue: (p) => p.socialSecuritySpendingEur,
  },
  {
    id: "municipalities",
    labelKey: "historySeriesMunicipalities",
    color: "#9a5b13",
    strokeWidth: 2.2,
    getValue: (p) => p.municipalitiesSpendingEur,
  },
  {
    id: "counties",
    labelKey: "historySeriesCounties",
    color: "#b42318",
    strokeWidth: 2.2,
    getValue: (p) => p.countiesSpendingEur,
    skipZero: true,
  },
];

const VIEW_W = 720;
const VIEW_H = 314;
const PAD_LEFT = 70;
const PAD_RIGHT = 28;
const PAD_TOP = 42;
const PAD_BOTTOM = 40;
const PLOT_W = VIEW_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = VIEW_H - PAD_TOP - PAD_BOTTOM;

export function HistoricalChart({ locale, history }: HistoricalChartProps) {
  const areaGradId = useId().replace(/:/g, "");
  const defaultYear = history[history.length - 1]?.year ?? 2025;
  const [selectedYear, setSelectedYear] = useState<number>(defaultYear);
  const [hoveredSeriesId, setHoveredSeriesId] = useState<string | null>(null);

  const maxY = useMemo(() => {
    const rawMax = Math.max(
      ...history.map((h) => h.generalGovConsolidatedSpendingEur),
      0,
    );
    const billions = Math.ceil(rawMax / 1e9 / 20) * 20;
    return Math.max(billions * 1e9, 1e9);
  }, [history]);

  const xForIndex = (index: number) => {
    if (history.length <= 1) return PAD_LEFT;
    return PAD_LEFT + (index / (history.length - 1)) * PLOT_W;
  };

  const yForEur = (eur: number) => {
    const ratio = Math.max(0, Math.min(1, eur / maxY));
    return PAD_TOP + PLOT_H - ratio * PLOT_H;
  };

  const soteIndex = history.findIndex((h) => h.year === 2023);
  const soteX = soteIndex >= 0 ? xForIndex(soteIndex) : null;
  const sotePillWidth = locale === "fi" ? 164 : 154;
  const sotePillX =
    soteX !== null
      ? Math.max(
          PAD_LEFT,
          Math.min(VIEW_W - PAD_RIGHT - sotePillWidth, soteX - sotePillWidth / 2),
        )
      : 0;

  const yTicks = useMemo(() => {
    const maxB = Math.round(maxY / 1e9);
    const step = maxB >= 160 ? 40 : 25;
    const ticks: number[] = [];
    for (let b = 0; b <= maxB; b += step) {
      ticks.push(b * 1e9);
    }
    return ticks;
  }, [maxY]);

  const activePoint =
    history.find((h) => h.year === selectedYear) ?? history[history.length - 1];

  const baseY = PAD_TOP + PLOT_H;

  return (
    <section
      aria-labelledby="history-heading"
      className="fs-card p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="history-heading" className="fs-display text-xl sm:text-2xl">
          {t(locale, "historyHeading")}
        </h2>
        <span className="fs-pill figures text-muted">
          {t(locale, "historyZeroAnchoredNote")}
        </span>
      </div>

      <p className="mt-2 max-w-3xl text-xs leading-5 text-muted sm:text-sm sm:leading-6">
        {t(locale, "historySoteExplanation")}
      </p>

      {/* Interactive series legend */}
      <div
        className="mt-4 flex flex-wrap gap-2 text-xs"
        onMouseLeave={() => setHoveredSeriesId(null)}
      >
        {SERIES.map((series) => {
          const isFocused = hoveredSeriesId === series.id;
          const isDimmed = hoveredSeriesId !== null && !isFocused;
          return (
            <button
              key={series.id}
              type="button"
              onMouseEnter={() => setHoveredSeriesId(series.id)}
              onFocus={() => setHoveredSeriesId(series.id)}
              onBlur={() => setHoveredSeriesId(null)}
              onClick={() =>
                setHoveredSeriesId((prev) =>
                  prev === series.id ? null : series.id,
                )
              }
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] border px-2 py-1 transition-all duration-150 ${
                isFocused
                  ? "border-border-strong bg-paper-subtle font-medium text-ink"
                  : "border-transparent bg-transparent text-ink hover:border-border hover:bg-paper-subtle/60"
              } ${isDimmed ? "opacity-45" : "opacity-100"}`}
            >
              <span
                aria-hidden="true"
                className="inline-block h-[3px] w-3.5 rounded-full"
                style={{ backgroundColor: series.color }}
              />
              <span>{t(locale, series.labelKey)}</span>
            </button>
          );
        })}
      </div>

      {/* Pure responsive SVG editorial line/area chart */}
      <div className="mt-3 w-full">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="block h-auto w-full"
          role="img"
          aria-label={t(locale, "historyHeading")}
        >
          <defs>
            <linearGradient
              id={`${areaGradId}-s13`}
              x1="0"
              x2="0"
              y1={PAD_TOP}
              y2={baseY}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0" stopColor="#0f172a" stopOpacity="0.065" />
              <stop offset="1" stopColor="#0f172a" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Post-2023 sote regime subtle wash */}
          {soteX !== null && (
            <rect
              x={soteX}
              y={PAD_TOP}
              width={VIEW_W - PAD_RIGHT - soteX}
              height={PLOT_H}
              fill="#003580"
              fillOpacity={0.035}
            />
          )}

          {/* Crisp horizontal grid hairlines */}
          {yTicks.map((val) => {
            const y = yForEur(val);
            const label =
              val === 0
                ? locale === "fi"
                  ? "0 €"
                  : "€0"
                : locale === "fi"
                  ? `${Math.round(val / 1e9)} mrd.`
                  : `€${Math.round(val / 1e9)}B`;
            return (
              <g key={val}>
                <line
                  x1={PAD_LEFT}
                  x2={VIEW_W - PAD_RIGHT}
                  y1={y}
                  y2={y}
                  stroke={val === 0 ? "#94a3b8" : "#e2e6ed"}
                  strokeWidth={val === 0 ? 1.25 : 1}
                />
                <text
                  x={PAD_LEFT - 10}
                  y={y + 4}
                  textAnchor="end"
                  fill="#475569"
                  fontSize="12.5"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* 2023 Sote reform vertical discontinuity line & callout pill */}
          {soteX !== null && (
            <g>
              <line
                x1={soteX}
                x2={soteX}
                y1={28}
                y2={baseY}
                stroke="#b42318"
                strokeOpacity={0.78}
                strokeWidth={1.35}
                strokeDasharray="3.5 3.5"
              />
              <rect
                x={sotePillX}
                y={5}
                width={sotePillWidth}
                height={24}
                rx={2}
                fill="#fef2f2"
                stroke="#fecaca"
                strokeWidth={1}
              />
              <circle
                cx={sotePillX + 13}
                cy={17}
                r={3.2}
                fill="#b42318"
              />
              <text
                x={sotePillX + 22}
                y={21.2}
                textAnchor="start"
                fill="#b42318"
                fontSize="12"
                fontWeight="600"
              >
                {t(locale, "historySoteMarker")}
              </text>
            </g>
          )}

          {/* Hover / selected year vertical crosshair */}
          {history.map((h, idx) =>
            h.year === selectedYear ? (
              <line
                key={`sel-${h.year}`}
                x1={xForIndex(idx)}
                x2={xForIndex(idx)}
                y1={PAD_TOP}
                y2={baseY}
                stroke="#003580"
                strokeOpacity={0.32}
                strokeWidth={1.25}
              />
            ) : null,
          )}

          {/* Data series area wash, lines & markers */}
          {SERIES.map((series) => {
            const pts = history
              .map((h, idx) => ({
                year: h.year,
                x: xForIndex(idx),
                y: yForEur(series.getValue(h)),
                val: series.getValue(h),
              }))
              .filter((p) => !(series.skipZero && p.val <= 0));

            if (pts.length === 0) return null;

            const linePath = pts
              .map(
                (p, i) =>
                  `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
              )
              .join(" ");

            const areaPath =
              series.areaFill && pts.length > 1
                ? `${linePath} L${pts[pts.length - 1].x.toFixed(1)} ${baseY.toFixed(1)} L${pts[0].x.toFixed(1)} ${baseY.toFixed(1)} Z`
                : null;

            const isFocused = hoveredSeriesId === series.id;
            const isDimmed = hoveredSeriesId !== null && !isFocused;

            return (
              <g
                key={series.id}
                opacity={isDimmed ? 0.16 : 1}
                style={{ transition: "opacity 150ms ease" }}
              >
                {areaPath && (
                  <path
                    d={areaPath}
                    fill={`url(#${areaGradId}-s13)`}
                    pointerEvents="none"
                  />
                )}
                <path
                  d={linePath}
                  fill="none"
                  stroke={series.color}
                  strokeWidth={isFocused ? series.strokeWidth + 0.8 : series.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {pts.map((p) => {
                  const isSel = p.year === selectedYear;
                  return isSel ? (
                    <g key={`${series.id}-${p.year}`}>
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={6}
                        fill="#ffffff"
                        fillOpacity={0.95}
                      />
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={4.2}
                        fill={series.color}
                      />
                    </g>
                  ) : (
                    <circle
                      key={`${series.id}-${p.year}`}
                      cx={p.x}
                      cy={p.y}
                      r={2.5}
                      fill="#ffffff"
                      stroke={series.color}
                      strokeWidth={1.75}
                    />
                  );
                })}
              </g>
            );
          })}

          {/* X-axis years + full-column hover/click targets */}
          {history.map((h, idx) => {
            const x = xForIndex(idx);
            const isSel = h.year === selectedYear;
            const colW = PLOT_W / Math.max(history.length - 1, 1);
            return (
              <g
                key={h.year}
                className="cursor-pointer"
                onMouseEnter={() => setSelectedYear(h.year)}
                onClick={() => setSelectedYear(h.year)}
              >
                <rect
                  x={x - colW / 2}
                  y={PAD_TOP}
                  width={colW}
                  height={PLOT_H + PAD_BOTTOM}
                  fill="transparent"
                />
                {isSel && (
                  <rect
                    x={x - 24}
                    y={VIEW_H - 28}
                    width={48}
                    height={21}
                    rx={2}
                    fill="#eef4fc"
                    stroke="#c7ddf6"
                    strokeWidth={0.9}
                  />
                )}
                <text
                  x={x}
                  y={VIEW_H - 13}
                  textAnchor="middle"
                  fill={isSel ? "#003580" : "#475569"}
                  fontSize="13"
                  fontWeight={isSel ? "600" : "500"}
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {h.year}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected year interactive readout panel */}
      {activePoint && (
        <div className="mt-3 rounded-[2px] border border-border bg-paper-subtle p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <span className="text-xs font-medium text-muted">
              {t(locale, "historyYearReadout")}:{" "}
              <strong className="figures font-semibold text-ink">
                {activePoint.year}
              </strong>
            </span>
            <div className="fs-segmented bg-surface">
              {history.map((h) => {
                const isSelected = h.year === activePoint.year;
                const isReformYear = h.year === 2023;
                return (
                  <button
                    key={h.year}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedYear(h.year)}
                    className="fs-segmented-btn figures inline-flex items-center gap-1 px-2 py-0.5 text-xs"
                  >
                    <span>{h.year}</span>
                    {isReformYear && (
                      <span
                        aria-hidden="true"
                        className={`inline-block size-1.5 rounded-full ${
                          isSelected ? "bg-white" : "bg-deficit"
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs sm:grid-cols-4 lg:grid-cols-7">
            <div>
              <dt className="flex items-start gap-1.5 leading-snug text-muted">
                <span
                  aria-hidden="true"
                  className="mt-1 inline-block size-1.5 shrink-0 rounded-full bg-ink"
                />
                <span>{t(locale, "historySeriesGeneralGov")}</span>
              </dt>
              <dd className="figures mt-1 font-semibold text-ink">
                {formatEur(activePoint.generalGovConsolidatedSpendingEur, locale)}
              </dd>
            </div>
            <div>
              <dt className="flex items-start gap-1.5 leading-snug text-muted">
                <span
                  aria-hidden="true"
                  className="mt-1 inline-block size-1.5 shrink-0 rounded-full bg-finnish-blue"
                />
                <span>{t(locale, "historySeriesState")}</span>
              </dt>
              <dd className="figures mt-1 font-semibold text-finnish-blue">
                {formatEur(activePoint.stateSpendingEur, locale)}
              </dd>
            </div>
            <div>
              <dt className="flex items-start gap-1.5 leading-snug text-muted">
                <span
                  aria-hidden="true"
                  className="mt-1 inline-block size-1.5 shrink-0 rounded-full bg-deficit"
                />
                <span>{t(locale, "historySeriesCounties")}</span>
              </dt>
              <dd className="figures mt-1 font-semibold text-deficit">
                {activePoint.countiesSpendingEur > 0
                  ? formatEur(activePoint.countiesSpendingEur, locale)
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="flex items-start gap-1.5 leading-snug text-muted">
                <span
                  aria-hidden="true"
                  className="mt-1 inline-block size-1.5 shrink-0 rounded-full bg-amber-accent"
                />
                <span>{t(locale, "historySeriesMunicipalities")}</span>
              </dt>
              <dd className="figures mt-1 font-semibold text-amber-accent">
                {formatEur(activePoint.municipalitiesSpendingEur, locale)}
              </dd>
            </div>
            <div>
              <dt className="flex items-start gap-1.5 leading-snug text-muted">
                <span
                  aria-hidden="true"
                  className="mt-1 inline-block size-1.5 shrink-0 rounded-full bg-fjord"
                />
                <span>{t(locale, "historySeriesSocial")}</span>
              </dt>
              <dd className="figures mt-1 font-semibold text-fjord">
                {formatEur(activePoint.socialSecuritySpendingEur, locale)}
              </dd>
            </div>
            <div>
              <dt className="leading-snug text-muted">
                {t(locale, "historyDebtPctGdp")}
              </dt>
              <dd className="figures mt-1 font-semibold text-ink">
                {formatPct(activePoint.generalGovEdpDebtPctGdp, locale)}
              </dd>
            </div>
            <div>
              <dt className="leading-snug text-muted">
                {t(locale, "historyBalancePctGdp")}
              </dt>
              <dd className="mt-1">
                <span
                  className={
                    activePoint.generalGovBalancePctGdp >= 0
                      ? "fs-balance-pos text-xs"
                      : "fs-balance-neg text-xs"
                  }
                >
                  {formatPct(activePoint.generalGovBalancePctGdp, locale, {
                    signed: true,
                  })}
                </span>
              </dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  );
}
