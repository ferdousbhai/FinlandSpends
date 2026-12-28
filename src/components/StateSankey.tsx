import { useId, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import {
  formatEur,
  formatPct,
  formatPerCapita,
  getText,
  type Locale,
  type SankeyFlowItem,
  type StateBudgetSummary,
} from "@/data";
import { t } from "@/i18n/messages";
import { buildSankeyCsv } from "@/lib/csv";
import { buildBudgetPath } from "@/lib/router";
import {
  SANKEY_BANK_WIDTH,
  computePositiveBarPct,
  layoutSankeyBank,
  type SankeyBand,
} from "@/lib/scales";
import { DownloadButton } from "./DownloadButton";
import { AppLink } from "./RouterContext";

export type StateYearKey = "2025" | "2024" | "2026";

interface StateSankeyProps {
  locale: Locale;
  selectedYear: StateYearKey;
  onSelectYear: (year: StateYearKey) => void;
  summary: StateBudgetSummary;
}

const STACK_HEIGHT = 296;
const MIN_SLOT = 28;
const MIN_HEIGHT = 478;
const ENGRAVED_PITCH = 5.5;

const round2 = (v: number) => Number(v.toFixed(2));

/** Cubic Bezier S-curve with flatter spine tangency for clean editorial ribbons. */
function silkyCurveSegment(fromY: number, toY: number): string {
  const w = SANKEY_BANK_WIDTH;
  const c1 = round2(w * 0.54);
  const c2 = round2(w * 0.42);
  return `C${c1} ${round2(fromY)} ${c2} ${round2(toY)} ${w} ${round2(toY)}`;
}

function silkyRibbonPath(band: SankeyBand): string {
  const w = SANKEY_BANK_WIDTH;
  const half = Math.max(band.thickness, 1.5) / 2;
  const y0Top = round2(band.innerY - half);
  const y0Bot = round2(band.innerY + half);
  const y1Top = round2(band.outerY - half);
  const y1Bot = round2(band.outerY + half);
  const c1 = round2(w * 0.54);
  const c2 = round2(w * 0.42);
  return [
    `M0 ${y0Top}`,
    `C${c1} ${y0Top} ${c2} ${y1Top} ${w} ${y1Top}`,
    `V${y1Bot}`,
    `C${c2} ${y1Bot} ${c1} ${y0Bot} 0 ${y0Bot}Z`,
  ].join("");
}

/** Parallel flow lines seated on a shared spine grid so line density reflects euro scale. */
function engravedFlowLinesPath(band: SankeyBand, stackTop: number): string {
  const top = band.innerY - band.thickness / 2;
  const first = Math.ceil((top - stackTop) / ENGRAVED_PITCH - 0.5);
  const last = Math.ceil(
    (top + band.thickness - stackTop) / ENGRAVED_PITCH - 0.5,
  );
  const starts: number[] = [];
  for (let i = first; i < last; i++) {
    starts.push(stackTop + (i + 0.5) * ENGRAVED_PITCH);
  }
  if (starts.length === 0) {
    starts.push(band.innerY);
  }
  return starts
    .map(
      (y) =>
        `M0 ${round2(y)}${silkyCurveSegment(y, band.outerY + (y - band.innerY))}`,
    )
    .join("");
}

function silkyEdgePaths(band: SankeyBand): string {
  const half = Math.max(band.thickness, 1.5) / 2;
  const y0Top = band.innerY - half;
  const y0Bot = band.innerY + half;
  const y1Top = band.outerY - half;
  const y1Bot = band.outerY + half;
  return [
    `M0 ${round2(y0Top)}${silkyCurveSegment(y0Top, y1Top)}`,
    `M0 ${round2(y0Bot)}${silkyCurveSegment(y0Bot, y1Bot)}`,
  ].join("");
}

function getFlowStroke(flow: SankeyFlowItem): string {
  if (flow.kind === "deficit") return "#b42318";
  if (flow.kind === "surplus") return "#0e7c5b";
  if (flow.kind === "revenue") return "#003580";
  if (flow.code === "36") return "#9a5b13";
  return "#1d56a6";
}

function getFlowGradientId(prefix: string, flow: SankeyFlowItem): string {
  if (flow.kind === "deficit") return `${prefix}-deficit`;
  if (flow.kind === "surplus") return `${prefix}-surplus`;
  if (flow.kind === "revenue") return `${prefix}-revenue`;
  if (flow.code === "36") return `${prefix}-interest`;
  return `${prefix}-spending`;
}

function getActiveRowBg(flow: SankeyFlowItem): string {
  if (flow.kind === "deficit") return "bg-deficit-soft/90";
  if (flow.kind === "surplus") return "bg-surplus-soft/90";
  if (flow.code === "36") return "bg-amber-soft/90";
  return "bg-finnish-blue-light/85";
}

export function StateSankey({
  locale,
  selectedYear,
  onSelectYear,
  summary,
}: StateSankeyProps) {
  const gradPrefix = useId().replace(/:/g, "");
  const [hoveredFlowId, setHoveredFlowId] = useState<string | null>(null);
  const [pinnedFlowId, setPinnedFlowId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<"inflows" | "outflows">("outflows");

  const activeFlowId = hoveredFlowId ?? pinnedFlowId;
  const { sankey } = summary;

  const { inflowLayout, outflowLayout, sharedHeight } = useMemo(() => {
    const inAmounts = sankey.inflows.map((f) => f.amountEur);
    const outAmounts = sankey.outflows.map((f) => f.amountEur);

    const firstIn = layoutSankeyBank(inAmounts, {
      total: sankey.scaleTotalEur,
      stackHeight: STACK_HEIGHT,
      minSlot: MIN_SLOT,
      minHeight: MIN_HEIGHT,
      minGap: 5,
    });
    const firstOut = layoutSankeyBank(outAmounts, {
      total: sankey.scaleTotalEur,
      stackHeight: STACK_HEIGHT,
      minSlot: MIN_SLOT,
      minHeight: MIN_HEIGHT,
      minGap: 5,
    });
    const maxH = Math.max(firstIn.height, firstOut.height);

    return {
      inflowLayout: layoutSankeyBank(inAmounts, {
        total: sankey.scaleTotalEur,
        stackHeight: STACK_HEIGHT,
        minSlot: MIN_SLOT,
        minHeight: maxH,
        minGap: 5,
      }),
      outflowLayout: layoutSankeyBank(outAmounts, {
        total: sankey.scaleTotalEur,
        stackHeight: STACK_HEIGHT,
        minSlot: MIN_SLOT,
        minHeight: maxH,
        minGap: 5,
      }),
      sharedHeight: maxH,
    };
  }, [sankey]);

  const activeMeta = useMemo(() => {
    if (!activeFlowId) return null;
    const inIdx = sankey.inflows.findIndex((f) => f.id === activeFlowId);
    if (inIdx >= 0) {
      return {
        flow: sankey.inflows[inIdx],
        band: inflowLayout.bands[inIdx],
        side: "in" as const,
      };
    }
    const outIdx = sankey.outflows.findIndex((f) => f.id === activeFlowId);
    if (outIdx >= 0) {
      return {
        flow: sankey.outflows[outIdx],
        band: outflowLayout.bands[outIdx],
        side: "out" as const,
      };
    }
    return null;
  }, [activeFlowId, sankey, inflowLayout, outflowLayout]);

  const activeFlow = activeMeta?.flow ?? null;

  const yearOptions: readonly { key: StateYearKey; label: string }[] = [
    { key: "2025", label: t(locale, "year2025Actuals") },
    { key: "2024", label: t(locale, "year2024Actuals") },
    { key: "2026", label: t(locale, "year2026Budget") },
  ];

  const revenueSharePct =
    sankey.scaleTotalEur > 0
      ? Math.min(100, (sankey.totalRevenueEur / sankey.scaleTotalEur) * 100)
      : 0;
  const deficitSharePct = Math.max(0, 100 - revenueSharePct);

  const mobileFlows =
    mobileTab === "inflows" ? sankey.inflows : sankey.outflows;
  const mobileMaxAmount = Math.max(...mobileFlows.map((f) => f.amountEur), 0);

  const tooltipTopPx = activeMeta
    ? Math.max(
        10,
        Math.min(sharedHeight - 108, activeMeta.band.outerY - 46),
      )
    : 0;

  return (
    <section
      aria-labelledby="state-sankey-heading"
      className="fs-card p-4 sm:p-6"
    >
      {/* Header & year switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <h2
          id="state-sankey-heading"
          className="fs-display text-xl sm:text-2xl"
        >
          {t(locale, "sankeyHeading")}
        </h2>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label={t(locale, "sankeyHeading")}
            className="fs-segmented"
          >
            {yearOptions.map((opt) => {
              const selected = opt.key === selectedYear;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    onSelectYear(opt.key);
                    setHoveredFlowId(null);
                    setPinnedFlowId(null);
                  }}
                  className="fs-segmented-btn sm:text-[13px]"
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <DownloadButton
            label={t(locale, "downloadCsv")}
            filename={`finland-state-budget-${summary.fiscalYear}.csv`}
            mimeType="text/csv;charset=utf-8;"
            getContent={() => buildSankeyCsv(summary, locale)}
            compact
          />
          <AppLink
            to={buildBudgetPath(locale, "finland")}
            className="inline-flex items-center gap-1 text-xs font-medium text-finnish-blue hover:text-finnish-blue-deep hover:underline sm:text-sm"
          >
            <span>{t(locale, "sankeyViewStateDetail")}</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </AppLink>
        </div>
      </div>

      {/* Live readout bar (fixed minimum height avoids layout jump on hover) */}
      <div
        aria-live="polite"
        className="mt-4 flex min-h-[46px] flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-[2px] border border-border bg-paper-subtle px-3.5 py-2.5 text-sm transition-colors"
        style={
          activeFlow
            ? { borderLeftWidth: "3px", borderLeftColor: getFlowStroke(activeFlow) }
            : undefined
        }
      >
        {activeFlow ? (
          <>
            <div className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block size-2 shrink-0 rounded-full"
                style={{ backgroundColor: getFlowStroke(activeFlow) }}
              />
              <span className="truncate font-semibold text-ink">
                {getText(activeFlow.name, locale)}
              </span>
              <span className="fs-mono-code shrink-0 rounded-[2px] border border-border bg-surface px-1.5 py-0.5 text-muted">
                {activeFlow.code}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm">
              <span>
                <span className="text-muted">
                  {t(locale, "sankeyExactAmount")}:{" "}
                </span>
                <strong className="figures font-semibold text-ink">
                  {formatEur(activeFlow.amountEur, locale, { compact: false })}
                </strong>
              </span>
              <span>
                <span className="text-muted">
                  {t(locale, "sankeyShareOfTotal")}:{" "}
                </span>
                <strong className="figures font-semibold text-ink">
                  {formatPct(activeFlow.sharePct, locale)}
                </strong>
              </span>
              <span>
                <span className="text-muted">
                  {t(locale, "kpiPerPerson")}:{" "}
                </span>
                <strong className="figures font-semibold text-ink">
                  {formatPerCapita(activeFlow.perCapitaEur, locale)}
                </strong>
              </span>
              {pinnedFlowId && (
                <button
                  type="button"
                  onClick={() => {
                    setHoveredFlowId(null);
                    setPinnedFlowId(null);
                  }}
                  className="cursor-pointer text-xs font-medium text-finnish-blue hover:underline"
                >
                  {t(locale, "sankeyResetSelection")}
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs sm:text-sm">
              <span>
                <span className="text-muted">{t(locale, "kpiRevenue")}: </span>
                <strong className="figures font-semibold text-finnish-blue">
                  {formatEur(summary.totalRevenueExclBorrowingEur, locale)}
                </strong>
              </span>
              <span aria-hidden="true" className="hidden h-3.5 w-px bg-border sm:inline-block" />
              <span>
                <span className="text-muted">{t(locale, "kpiSpending")}: </span>
                <strong className="figures font-semibold text-ink">
                  {formatEur(summary.totalSpendingEur, locale)}
                </strong>
              </span>
              <span aria-hidden="true" className="hidden h-3.5 w-px bg-border sm:inline-block" />
              <span>
                <span className="text-muted">
                  {summary.fiscalBalanceEur >= 0
                    ? t(locale, "kpiSurplus")
                    : t(locale, "kpiDeficit")}
                  :{" "}
                </span>
                <strong
                  className={
                    summary.fiscalBalanceEur >= 0
                      ? "fs-balance-pos text-xs sm:text-[13px]"
                      : "fs-balance-neg text-xs sm:text-[13px]"
                  }
                >
                  {formatEur(summary.fiscalBalanceEur, locale, { signed: true })}
                </strong>
              </span>
              <span aria-hidden="true" className="hidden h-3.5 w-px bg-border sm:inline-block" />
              <span>
                <span className="text-muted">
                  {t(locale, "kpiDebtInterest")}:{" "}
                </span>
                <strong className="figures font-semibold text-amber-accent">
                  {formatEur(summary.debtInterestEur, locale)}
                </strong>
              </span>
            </div>
            <span className="hidden text-xs text-subtle lg:inline">
              {t(locale, "sankeyHoverHint")}
            </span>
          </>
        )}
      </div>

      {/* Desktop responsive SVG Sankey */}
      <div className="mt-5 hidden lg:block">
        <div className="mb-2.5 grid grid-cols-[276px_minmax(0,1fr)_286px] xl:grid-cols-[324px_minmax(0,1fr)_334px] items-baseline border-b border-border pb-2 text-xs font-medium text-muted">
          <div className="pr-3 text-right">{t(locale, "sankeyInflows")}</div>
          <div className="text-center">
            {t(locale, "sankeyCenterLabel")}{" "}
            <span className="figures font-semibold text-ink">
              {formatEur(sankey.scaleTotalEur, locale)}
            </span>
          </div>
          <div className="pl-3">{t(locale, "sankeyOutflows")}</div>
        </div>

        <div
          className="relative grid grid-cols-[276px_minmax(0,1fr)_286px] xl:grid-cols-[324px_minmax(0,1fr)_334px] items-stretch"
          onPointerLeave={() => setHoveredFlowId(null)}
        >
          {/* Left labels (Inflows) */}
          <div className="relative" style={{ height: sharedHeight }}>
            {sankey.inflows.map((flow, idx) => {
              const band = inflowLayout.bands[idx];
              const isActive = activeFlowId === flow.id;
              const isDimmed = activeFlowId !== null && !isActive;
              const isDeficit = flow.kind === "deficit";
              return (
                <button
                  key={flow.id}
                  type="button"
                  onMouseEnter={() => setHoveredFlowId(flow.id)}
                  onFocus={() => setHoveredFlowId(flow.id)}
                  onBlur={() => setHoveredFlowId(null)}
                  onClick={() =>
                    setPinnedFlowId((prev) => (prev === flow.id ? null : flow.id))
                  }
                  style={{ top: band.slotTop, height: band.slotHeight }}
                  className={`absolute inset-x-0 flex cursor-pointer items-center justify-end gap-2.5 rounded-[2px] pl-2 pr-3 text-right text-xs transition-all duration-150 ${
                    isActive
                      ? getActiveRowBg(flow)
                      : "hover:bg-paper-subtle/75"
                  } ${isDimmed ? "opacity-35" : "opacity-100"}`}
                >
                  <span
                    className={`min-w-0 truncate ${
                      isDeficit
                        ? "font-semibold text-deficit"
                        : isActive
                          ? "font-semibold text-finnish-blue"
                          : "text-ink"
                    }`}
                    title={getText(flow.name, locale)}
                  >
                    {getText(flow.name, locale)}
                  </span>
                  <span
                    className={`figures min-w-[4.75rem] shrink-0 whitespace-nowrap text-right font-semibold ${
                      isDeficit
                        ? "text-deficit"
                        : isActive
                          ? "text-finnish-blue"
                          : "text-ink"
                    }`}
                  >
                    {formatEur(flow.amountEur, locale)}
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-3 w-[2px] shrink-0 rounded-full transition-opacity"
                    style={{
                      backgroundColor: getFlowStroke(flow),
                      opacity: isActive ? 1 : 0.45,
                    }}
                  />
                </button>
              );
            })}
          </div>

          {/* Center SVG banks + proportional two-tone spine + opposite-bank floating tooltip */}
          <div
            className="relative flex items-stretch"
            style={{ height: sharedHeight }}
          >
            {/* Inflow bank (mirrored: outer on left, spine on right) */}
            <svg
              key={`in-${selectedYear}`}
              viewBox={`0 0 ${SANKEY_BANK_WIDTH} ${sharedHeight}`}
              preserveAspectRatio="none"
              className="fs-river-in block h-full flex-1"
              role="img"
              aria-label={t(locale, "sankeyInflows")}
            >
              <defs>
                <linearGradient
                  id={`${gradPrefix}-revenue`}
                  gradientUnits="userSpaceOnUse"
                  x1="0"
                  x2={SANKEY_BANK_WIDTH}
                >
                  <stop offset="0" stopColor="#003580" stopOpacity="0.16" />
                  <stop offset="0.7" stopColor="#003580" stopOpacity="0.34" />
                  <stop offset="1" stopColor="#003580" stopOpacity="0.44" />
                </linearGradient>
                <linearGradient
                  id={`${gradPrefix}-deficit`}
                  gradientUnits="userSpaceOnUse"
                  x1="0"
                  x2={SANKEY_BANK_WIDTH}
                >
                  <stop offset="0" stopColor="#b42318" stopOpacity="0.2" />
                  <stop offset="0.7" stopColor="#b42318" stopOpacity="0.42" />
                  <stop offset="1" stopColor="#b42318" stopOpacity="0.54" />
                </linearGradient>
                <linearGradient
                  id={`${gradPrefix}-surplus`}
                  gradientUnits="userSpaceOnUse"
                  x1="0"
                  x2={SANKEY_BANK_WIDTH}
                >
                  <stop offset="0" stopColor="#0e7c5b" stopOpacity="0.18" />
                  <stop offset="1" stopColor="#0e7c5b" stopOpacity="0.46" />
                </linearGradient>
              </defs>
              <g transform={`translate(${SANKEY_BANK_WIDTH} 0) scale(-1 1)`}>
                {sankey.inflows.map((flow, idx) => {
                  const band = inflowLayout.bands[idx];
                  const isActive = activeFlowId === flow.id;
                  const isDimmed = activeFlowId !== null && !isActive;
                  const stroke = getFlowStroke(flow);
                  return (
                    <g
                      key={flow.id}
                      className="cursor-pointer transition-opacity duration-150"
                      opacity={isDimmed ? 0.14 : 1}
                      onMouseEnter={() => setHoveredFlowId(flow.id)}
                      onClick={() =>
                        setPinnedFlowId((prev) =>
                          prev === flow.id ? null : flow.id,
                        )
                      }
                    >
                      <path
                        d={silkyRibbonPath(band)}
                        fill={`url(#${getFlowGradientId(gradPrefix, flow)})`}
                        fillOpacity={isActive ? 1 : 0.72}
                        stroke="transparent"
                        strokeWidth={8}
                        vectorEffect="non-scaling-stroke"
                      />
                      <path
                        d={engravedFlowLinesPath(band, inflowLayout.stackTop)}
                        fill="none"
                        stroke={stroke}
                        strokeOpacity={isActive ? 0.42 : 0.2}
                        strokeWidth={isActive ? 1.15 : 0.85}
                        vectorEffect="non-scaling-stroke"
                        pointerEvents="none"
                      />
                      {isActive && (
                        <path
                          d={silkyEdgePaths(band)}
                          fill="none"
                          stroke={stroke}
                          strokeOpacity={0.85}
                          strokeWidth={1.35}
                          vectorEffect="non-scaling-stroke"
                          pointerEvents="none"
                        />
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>

            {/* Proportional center budget spine (revenue blue + borrowing crimson) */}
            <div className="relative w-[7px] shrink-0" aria-hidden="true">
              <div
                className="absolute inset-x-0 flex flex-col overflow-hidden rounded-[1px]"
                style={{
                  top: inflowLayout.stackTop,
                  height: STACK_HEIGHT,
                  opacity: activeMeta ? 0.32 : 1,
                  transition: "opacity 150ms ease",
                }}
              >
                <div
                  className="w-full bg-finnish-blue"
                  style={{ height: `${revenueSharePct.toFixed(2)}%` }}
                />
                {deficitSharePct > 0 && (
                  <div
                    className="mt-px w-full flex-1 bg-deficit"
                    style={{ height: `${deficitSharePct.toFixed(2)}%` }}
                  />
                )}
              </div>

              {activeMeta && (
                <div
                  className="pointer-events-none absolute inset-x-[-1px] rounded-[1px] ring-1 ring-white"
                  style={{
                    top:
                      activeMeta.band.innerY -
                      Math.max(activeMeta.band.thickness, 2.5) / 2,
                    height: Math.max(activeMeta.band.thickness, 2.5),
                    backgroundColor: getFlowStroke(activeMeta.flow),
                  }}
                />
              )}
            </div>

            {/* Outflow bank (spine on left, outer on right) */}
            <svg
              key={`out-${selectedYear}`}
              viewBox={`0 0 ${SANKEY_BANK_WIDTH} ${sharedHeight}`}
              preserveAspectRatio="none"
              className="fs-river-out block h-full flex-1"
              role="img"
              aria-label={t(locale, "sankeyOutflows")}
            >
              <defs>
                <linearGradient
                  id={`${gradPrefix}-spending`}
                  gradientUnits="userSpaceOnUse"
                  x1="0"
                  x2={SANKEY_BANK_WIDTH}
                >
                  <stop offset="0" stopColor="#1d56a6" stopOpacity="0.16" />
                  <stop offset="0.7" stopColor="#1d56a6" stopOpacity="0.33" />
                  <stop offset="1" stopColor="#1d56a6" stopOpacity="0.44" />
                </linearGradient>
                <linearGradient
                  id={`${gradPrefix}-interest`}
                  gradientUnits="userSpaceOnUse"
                  x1="0"
                  x2={SANKEY_BANK_WIDTH}
                >
                  <stop offset="0" stopColor="#9a5b13" stopOpacity="0.22" />
                  <stop offset="0.7" stopColor="#9a5b13" stopOpacity="0.44" />
                  <stop offset="1" stopColor="#9a5b13" stopOpacity="0.56" />
                </linearGradient>
              </defs>
              {sankey.outflows.map((flow, idx) => {
                const band = outflowLayout.bands[idx];
                const isActive = activeFlowId === flow.id;
                const isDimmed = activeFlowId !== null && !isActive;
                const stroke = getFlowStroke(flow);
                return (
                  <g
                    key={flow.id}
                    className="cursor-pointer transition-opacity duration-150"
                    opacity={isDimmed ? 0.14 : 1}
                    onMouseEnter={() => setHoveredFlowId(flow.id)}
                    onClick={() =>
                      setPinnedFlowId((prev) =>
                        prev === flow.id ? null : flow.id,
                      )
                    }
                  >
                    <path
                      d={silkyRibbonPath(band)}
                      fill={`url(#${getFlowGradientId(gradPrefix, flow)})`}
                      fillOpacity={isActive ? 1 : 0.72}
                      stroke="transparent"
                      strokeWidth={8}
                      vectorEffect="non-scaling-stroke"
                    />
                    <path
                      d={engravedFlowLinesPath(band, outflowLayout.stackTop)}
                      fill="none"
                      stroke={stroke}
                      strokeOpacity={isActive ? 0.42 : 0.2}
                      strokeWidth={isActive ? 1.15 : 0.85}
                      vectorEffect="non-scaling-stroke"
                      pointerEvents="none"
                    />
                    {isActive && (
                      <path
                        d={silkyEdgePaths(band)}
                        fill="none"
                        stroke={stroke}
                        strokeOpacity={0.85}
                        strokeWidth={1.35}
                        vectorEffect="non-scaling-stroke"
                        pointerEvents="none"
                      />
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Anchored floating tooltip placed inside the opposite dimmed bank so it never covers ribbons or labels */}
            {activeMeta && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute z-20 w-[min(212px,calc(50%-18px))] rounded-[2px] border border-border-strong bg-surface/98 p-3 shadow-[0_8px_24px_rgb(15_23_42/0.12)] backdrop-blur-xs transition-[top] duration-150 ${
                  activeMeta.side === "in" ? "right-2" : "left-2"
                }`}
                style={{
                  top: tooltipTopPx,
                  borderLeftWidth: "3px",
                  borderLeftColor: getFlowStroke(activeMeta.flow),
                }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-ink">
                    {getText(activeMeta.flow.name, locale)}
                  </span>
                  <span className="fs-mono-code shrink-0 text-subtle">
                    {activeMeta.flow.code}
                  </span>
                </div>
                <div className="figures mt-1.5 text-base font-semibold tracking-tight text-ink">
                  {formatEur(activeMeta.flow.amountEur, locale, {
                    compact: false,
                  })}
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-border pt-1.5 text-[11px] text-muted">
                  <span className="figures font-medium text-ink">
                    {formatPct(activeMeta.flow.sharePct, locale)}
                  </span>
                  <span className="figures">
                    {formatPerCapita(activeMeta.flow.perCapitaEur, locale)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Right labels (Outflows — amount placed directly beside ribbon for instant scanning) */}
          <div className="relative" style={{ height: sharedHeight }}>
            {sankey.outflows.map((flow, idx) => {
              const band = outflowLayout.bands[idx];
              const isActive = activeFlowId === flow.id;
              const isDimmed = activeFlowId !== null && !isActive;
              const isInterest = flow.code === "36";
              return (
                <button
                  key={flow.id}
                  type="button"
                  onMouseEnter={() => setHoveredFlowId(flow.id)}
                  onFocus={() => setHoveredFlowId(flow.id)}
                  onBlur={() => setHoveredFlowId(null)}
                  onClick={() =>
                    setPinnedFlowId((prev) => (prev === flow.id ? null : flow.id))
                  }
                  style={{ top: band.slotTop, height: band.slotHeight }}
                  className={`absolute inset-x-0 flex cursor-pointer items-center gap-2.5 rounded-[2px] pl-3 pr-2 text-left text-xs transition-all duration-150 ${
                    isActive
                      ? getActiveRowBg(flow)
                      : "hover:bg-paper-subtle/75"
                  } ${isDimmed ? "opacity-35" : "opacity-100"}`}
                >
                  <span
                    aria-hidden="true"
                    className="h-3 w-[2px] shrink-0 rounded-full transition-opacity"
                    style={{
                      backgroundColor: getFlowStroke(flow),
                      opacity: isActive ? 1 : 0.45,
                    }}
                  />
                  <span
                    className={`figures min-w-[4.75rem] shrink-0 whitespace-nowrap text-right font-semibold ${
                      isInterest
                        ? "text-amber-accent"
                        : isActive
                          ? "text-finnish-blue"
                          : "text-ink"
                    }`}
                  >
                    {formatEur(flow.amountEur, locale)}
                  </span>
                  <span
                    className={`min-w-0 truncate ${
                      isInterest
                        ? "font-medium text-amber-accent"
                        : isActive
                          ? "font-semibold text-finnish-blue"
                          : "text-ink"
                    }`}
                    title={getText(flow.name, locale)}
                  >
                    {getText(flow.name, locale)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Clean mobile / tablet interactive flow breakdown (zero horizontal overflow) */}
      <div className="mt-4 lg:hidden">
        <div className="mb-3.5">
          <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block size-2 rounded-[1px] bg-finnish-blue"
              />
              {t(locale, "kpiRevenue")}{" "}
              <strong className="figures font-semibold text-finnish-blue">
                {formatPct(revenueSharePct, locale)}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block size-2 rounded-[1px] bg-deficit"
              />
              {t(locale, "kpiDeficit")}{" "}
              <strong className="figures font-semibold text-deficit">
                {formatPct(deficitSharePct, locale)}
              </strong>
            </span>
          </div>
          <div className="flex h-2.5 w-full overflow-hidden rounded-[1px] bg-track">
            <div
              className="h-full bg-finnish-blue"
              style={{ width: `${revenueSharePct.toFixed(2)}%` }}
            />
            {deficitSharePct > 0 && (
              <div
                className="ml-px h-full flex-1 bg-deficit"
                style={{ width: `${deficitSharePct.toFixed(2)}%` }}
              />
            )}
          </div>
        </div>

        <div className="fs-segmented grid w-full grid-cols-2">
          <button
            type="button"
            aria-pressed={mobileTab === "inflows"}
            onClick={() => setMobileTab("inflows")}
            className="fs-segmented-btn text-center"
          >
            {t(locale, "sankeyInflows")}{" "}
            <span className="figures opacity-80">({sankey.inflows.length})</span>
          </button>
          <button
            type="button"
            aria-pressed={mobileTab === "outflows"}
            onClick={() => setMobileTab("outflows")}
            className="fs-segmented-btn text-center"
          >
            {t(locale, "sankeyOutflows")}{" "}
            <span className="figures opacity-80">({sankey.outflows.length})</span>
          </button>
        </div>

        <ul className="mt-3 divide-y divide-border">
          {mobileFlows.map((flow) => {
            const pct = computePositiveBarPct(flow.amountEur, mobileMaxAmount);
            const isSelected = activeFlowId === flow.id;
            const barColor =
              flow.kind === "deficit"
                ? "bg-deficit"
                : flow.code === "36"
                  ? "bg-amber-accent"
                  : flow.kind === "revenue"
                    ? "bg-finnish-blue"
                    : "bg-finnish-blue-mid";
            return (
              <li key={flow.id}>
                <button
                  type="button"
                  onClick={() =>
                    setPinnedFlowId((prev) =>
                      prev === flow.id ? null : flow.id,
                    )
                  }
                  className={`w-full cursor-pointer py-2.5 text-left transition-colors ${
                    isSelected
                      ? "-mx-2 rounded-[2px] bg-finnish-blue-light/65 px-2"
                      : ""
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="min-w-0 truncate font-medium text-ink">
                      {getText(flow.name, locale)}
                    </span>
                    <span className="figures shrink-0 font-semibold text-ink">
                      {formatEur(flow.amountEur, locale)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2.5">
                    <div className="h-2 flex-1 overflow-hidden rounded-[1px] bg-track">
                      <div
                        className={`h-full rounded-r-[1px] ${barColor}`}
                        style={{ width: `${Math.max(pct, 1).toFixed(2)}%` }}
                      />
                    </div>
                    <span className="figures w-11 shrink-0 text-right text-[11px] font-medium text-muted">
                      {formatPct(flow.sharePct, locale)}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
