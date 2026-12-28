import { useMemo, useState } from "react";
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
}

const SERIES: readonly SeriesConfig[] = [
  {
    id: "general-gov",
    labelKey: "historySeriesGeneralGov",
    color: "#1a1a18",
    strokeWidth: 2.8,
    getValue: (p) => p.generalGovConsolidatedSpendingEur,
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
    color: "#2b6e78",
    strokeWidth: 2,
    getValue: (p) => p.socialSecuritySpendingEur,
  },
  {
    id: "municipalities",
    labelKey: "historySeriesMunicipalities",
    color: "#9a6523",
    strokeWidth: 2.2,
    getValue: (p) => p.municipalitiesSpendingEur,
  },
  {
    id: "counties",
    labelKey: "historySeriesCounties",
    color: "#9b2c2c",
    strokeWidth: 2.2,
    getValue: (p) => p.countiesSpendingEur,
    skipZero: true,
  },
];

const VIEW_W = 760;
const VIEW_H = 310;
const PAD_LEFT = 74;
const PAD_RIGHT = 24;
const PAD_TOP = 34;
const PAD_BOTTOM = 38;
const PLOT_W = VIEW_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = VIEW_H - PAD_TOP - PAD_BOTTOM;

export function HistoricalChart({ locale, history }: HistoricalChartProps) {
  const defaultYear = history[history.length - 1]?.year ?? 2025;
  const [selectedYear, setSelectedYear] = useState<number>(defaultYear);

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

  return (
    <section
      aria-labelledby="history-heading"
      className="border border-border bg-surface p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="history-heading"
          className="editorial-heading text-xl font-semibold text-ink sm:text-2xl"
        >
          {t(locale, "historyHeading")}
        </h2>
        <span className="text-xs text-muted">
          {t(locale, "historyZeroAnchoredNote")}
        </span>
      </div>

      <p className="mt-2 max-w-3xl text-xs leading-5 text-muted sm:text-sm">
        {t(locale, "historySoteExplanation")}
      </p>

      {/* Series legend */}
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {SERIES.map((series) => (
          <span key={series.id} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-[3px] w-4 rounded-full"
              style={{ backgroundColor: series.color }}
            />
            <span className="text-ink">{t(locale, series.labelKey)}</span>
          </span>
        ))}
      </div>

      {/* Pure responsive SVG chart */}
      <div className="mt-3 w-full">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="block h-auto w-full"
          role="img"
          aria-label={t(locale, "historyHeading")}
        >
          {/* Horizontal gridlines */}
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
                  stroke={val === 0 ? "#bdb5a5" : "#ebe6dc"}
                  strokeWidth={1}
                />
                <text
                  x={PAD_LEFT - 10}
                  y={y + 4}
                  textAnchor="end"
                  fill="#5a574f"
                  fontSize="11.5"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* 2023 Sote reform vertical discontinuity annotation */}
          {soteX !== null && (
            <g>
              <rect
                x={soteX}
                y={PAD_TOP}
                width={VIEW_W - PAD_RIGHT - soteX}
                height={PLOT_H}
                fill="#003580"
                fillOpacity={0.035}
              />
              <line
                x1={soteX}
                x2={soteX}
                y1={PAD_TOP - 8}
                y2={PAD_TOP + PLOT_H}
                stroke="#9b2c2c"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
              <rect
                x={soteX - 72}
                y={6}
                width={144}
                height={20}
                rx={2}
                fill="#fae8e8"
                stroke="#9b2c2c"
                strokeWidth={0.8}
              />
              <text
                x={soteX}
                y={20}
                textAnchor="middle"
                fill="#9b2c2c"
                fontSize="11"
                fontWeight="600"
              >
                {t(locale, "historySoteMarker")}
              </text>
            </g>
          )}

          {/* Selected year vertical guide */}
          {history.map((h, idx) =>
            h.year === selectedYear ? (
              <line
                key={`sel-${h.year}`}
                x1={xForIndex(idx)}
                x2={xForIndex(idx)}
                y1={PAD_TOP}
                y2={PAD_TOP + PLOT_H}
                stroke="#1a1a18"
                strokeOpacity={0.18}
                strokeWidth={1}
              />
            ) : null,
          )}

          {/* Data series lines & markers */}
          {SERIES.map((series) => {
            const pts = history
              .map((h, idx) => ({
                year: h.year,
                x: xForIndex(idx),
                y: yForEur(series.getValue(h)),
                val: series.getValue(h),
              }))
              .filter((p) => !(series.skipZero && p.val <= 0));

            const d = pts
              .map(
                (p, i) =>
                  `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
              )
              .join(" ");

            return (
              <g key={series.id}>
                <path
                  d={d}
                  fill="none"
                  stroke={series.color}
                  strokeWidth={series.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {pts.map((p) => {
                  const isSel = p.year === selectedYear;
                  return (
                    <circle
                      key={`${series.id}-${p.year}`}
                      cx={p.x}
                      cy={p.y}
                      r={isSel ? 4.5 : 3}
                      fill={isSel ? series.color : "#ffffff"}
                      stroke={series.color}
                      strokeWidth={2}
                    />
                  );
                })}
              </g>
            );
          })}

          {/* X-axis years + hit targets */}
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
                <text
                  x={x}
                  y={VIEW_H - 12}
                  textAnchor="middle"
                  fill={isSel ? "#003580" : "#5a574f"}
                  fontSize="12"
                  fontWeight={isSel ? "700" : "500"}
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {h.year}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive year selector buttons + exact values for selected year */}
      {activePoint && (
        <div className="mt-3 border border-border bg-paper p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
            <span className="text-xs font-medium text-muted">
              {t(locale, "historyYearReadout")}:{" "}
              <strong className="figures text-ink">{activePoint.year}</strong>
            </span>
            <div className="flex flex-wrap gap-1">
              {history.map((h) => (
                <button
                  key={h.year}
                  type="button"
                  onClick={() => setSelectedYear(h.year)}
                  className={`figures cursor-pointer px-2 py-0.5 text-xs font-medium transition-colors ${
                    h.year === activePoint.year
                      ? "bg-finnish-blue text-white"
                      : "bg-surface text-muted hover:text-ink border border-border"
                  }`}
                >
                  {h.year}
                </button>
              ))}
            </div>
          </div>

          <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4 lg:grid-cols-7">
            <div>
              <dt className="text-muted">{t(locale, "historySeriesGeneralGov")}</dt>
              <dd className="figures mt-0.5 font-semibold text-ink">
                {formatEur(activePoint.generalGovConsolidatedSpendingEur, locale)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t(locale, "historySeriesState")}</dt>
              <dd className="figures mt-0.5 font-semibold text-finnish-blue">
                {formatEur(activePoint.stateSpendingEur, locale)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t(locale, "historySeriesCounties")}</dt>
              <dd className="figures mt-0.5 font-semibold text-deficit">
                {activePoint.countiesSpendingEur > 0
                  ? formatEur(activePoint.countiesSpendingEur, locale)
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">
                {t(locale, "historySeriesMunicipalities")}
              </dt>
              <dd className="figures mt-0.5 font-semibold text-amber-accent">
                {formatEur(activePoint.municipalitiesSpendingEur, locale)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t(locale, "historySeriesSocial")}</dt>
              <dd className="figures mt-0.5 font-semibold text-ink">
                {formatEur(activePoint.socialSecuritySpendingEur, locale)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t(locale, "historyDebtPctGdp")}</dt>
              <dd className="figures mt-0.5 font-semibold text-ink">
                {formatPct(activePoint.generalGovEdpDebtPctGdp, locale)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t(locale, "historyBalancePctGdp")}</dt>
              <dd
                className={`figures mt-0.5 font-semibold ${
                  activePoint.generalGovBalancePctGdp >= 0
                    ? "text-surplus"
                    : "text-deficit"
                }`}
              >
                {formatPct(activePoint.generalGovBalancePctGdp, locale, {
                  signed: true,
                })}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  );
}
