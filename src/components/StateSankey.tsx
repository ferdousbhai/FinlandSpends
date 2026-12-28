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
import { buildBudgetPath } from "@/lib/router";
import {
  SANKEY_BANK_WIDTH,
  computePositiveBarPct,
  layoutSankeyBank,
  sankeyCenterLinePath,
  sankeyRibbonPath,
} from "@/lib/scales";
import { AppLink } from "./RouterContext";

export type StateYearKey = "2025" | "2024" | "2026";

interface StateSankeyProps {
  locale: Locale;
  selectedYear: StateYearKey;
  onSelectYear: (year: StateYearKey) => void;
  summary: StateBudgetSummary;
}

const STACK_HEIGHT = 286;
const MIN_SLOT = 27;
const MIN_HEIGHT = 468;

function getFlowStroke(flow: SankeyFlowItem): string {
  if (flow.kind === "deficit") return "#9b2c2c";
  if (flow.kind === "surplus") return "#1b6b46";
  if (flow.kind === "revenue") return "#003580";
  if (flow.code === "36") return "#8c5a2b";
  return "#2a5ca3";
}

function getFlowGradientId(prefix: string, flow: SankeyFlowItem): string {
  if (flow.kind === "deficit") return `${prefix}-deficit`;
  if (flow.kind === "revenue") return `${prefix}-revenue`;
  if (flow.code === "36") return `${prefix}-interest`;
  return `${prefix}-spending`;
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

  const activeFlow = useMemo(() => {
    if (!activeFlowId) return null;
    return (
      sankey.inflows.find((f) => f.id === activeFlowId) ??
      sankey.outflows.find((f) => f.id === activeFlowId) ??
      null
    );
  }, [activeFlowId, sankey]);

  const { inflowLayout, outflowLayout, sharedHeight } = useMemo(() => {
    const inAmounts = sankey.inflows.map((f) => f.amountEur);
    const outAmounts = sankey.outflows.map((f) => f.amountEur);

    const firstIn = layoutSankeyBank(inAmounts, {
      total: sankey.scaleTotalEur,
      stackHeight: STACK_HEIGHT,
      minSlot: MIN_SLOT,
      minHeight: MIN_HEIGHT,
      minGap: 4,
    });
    const firstOut = layoutSankeyBank(outAmounts, {
      total: sankey.scaleTotalEur,
      stackHeight: STACK_HEIGHT,
      minSlot: MIN_SLOT,
      minHeight: MIN_HEIGHT,
      minGap: 4,
    });
    const maxH = Math.max(firstIn.height, firstOut.height);

    return {
      inflowLayout: layoutSankeyBank(inAmounts, {
        total: sankey.scaleTotalEur,
        stackHeight: STACK_HEIGHT,
        minSlot: MIN_SLOT,
        minHeight: maxH,
        minGap: 4,
      }),
      outflowLayout: layoutSankeyBank(outAmounts, {
        total: sankey.scaleTotalEur,
        stackHeight: STACK_HEIGHT,
        minSlot: MIN_SLOT,
        minHeight: maxH,
        minGap: 4,
      }),
      sharedHeight: maxH,
    };
  }, [sankey]);

  const yearOptions: readonly { key: StateYearKey; label: string }[] = [
    { key: "2025", label: t(locale, "year2025Actuals") },
    { key: "2024", label: t(locale, "year2024Actuals") },
    { key: "2026", label: t(locale, "year2026Budget") },
  ];

  const revenueSharePct =
    sankey.scaleTotalEur > 0
      ? (sankey.totalRevenueEur / sankey.scaleTotalEur) * 100
      : 0;
  const deficitSharePct = Math.max(0, 100 - revenueSharePct);

  const mobileFlows = mobileTab === "inflows" ? sankey.inflows : sankey.outflows;
  const mobileMaxAmount = Math.max(...mobileFlows.map((f) => f.amountEur), 0);

  return (
    <section
      aria-labelledby="state-sankey-heading"
      className="border border-border bg-surface p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2
            id="state-sankey-heading"
            className="editorial-heading text-xl font-semibold text-ink sm:text-2xl"
          >
            {t(locale, "sankeyHeading")}
          </h2>
          <span className="figures text-sm text-muted">
            {summary.fiscalYear}{" "}
            {summary.kind === "budget"
              ? t(locale, "kindBudget")
              : t(locale, "kindActual")}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label={t(locale, "sankeyHeading")}
            className="inline-flex border border-border bg-paper p-0.5 text-xs sm:text-sm"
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
                  className={`cursor-pointer px-2.5 py-1.5 font-medium transition-colors ${
                    selected
                      ? "bg-finnish-blue text-white"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <AppLink
            to={buildBudgetPath(locale, "finland")}
            className="inline-flex items-center gap-1 text-xs font-medium text-finnish-blue hover:underline sm:text-sm"
          >
            <span>{t(locale, "sankeyViewStateDetail")}</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </AppLink>
        </div>
      </div>

      {/* Live interactive readout strip (works on hover, focus, and tap) */}
      <div
        aria-live="polite"
        className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border border-border bg-paper px-3.5 py-2.5 text-sm"
      >
        {activeFlow ? (
          <>
            <div className="min-w-0 flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: getFlowStroke(activeFlow) }}
              />
              <span className="font-semibold text-ink truncate">
                {getText(activeFlow.name, locale)}
              </span>
              <span className="figures shrink-0 text-xs text-muted">
                {activeFlow.code}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm">
              <span>
                <span className="text-muted">{t(locale, "sankeyExactAmount")}: </span>
                <strong className="figures font-semibold text-ink">
                  {formatEur(activeFlow.amountEur, locale, { compact: false })}
                </strong>
              </span>
              <span>
                <span className="text-muted">{t(locale, "sankeyShareOfTotal")}: </span>
                <strong className="figures font-semibold text-ink">
                  {formatPct(activeFlow.sharePct, locale)}
                </strong>
              </span>
              <span>
                <span className="text-muted">{t(locale, "kpiPerPerson")}: </span>
                <strong className="figures font-semibold text-ink">
                  {formatPerCapita(activeFlow.perCapitaEur, locale)}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setHoveredFlowId(null);
                  setPinnedFlowId(null);
                }}
                className="cursor-pointer text-xs text-finnish-blue hover:underline"
              >
                {t(locale, "sankeyResetSelection")}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm">
              <span>
                <span className="text-muted">{t(locale, "kpiRevenue")}: </span>
                <strong className="figures font-semibold text-finnish-blue">
                  {formatEur(summary.totalRevenueExclBorrowingEur, locale)}
                </strong>
              </span>
              <span>
                <span className="text-muted">{t(locale, "kpiSpending")}: </span>
                <strong className="figures font-semibold text-ink">
                  {formatEur(summary.totalSpendingEur, locale)}
                </strong>
              </span>
              <span>
                <span className="text-muted">
                  {summary.fiscalBalanceEur >= 0
                    ? t(locale, "kpiSurplus")
                    : t(locale, "kpiDeficit")}
                  :{" "}
                </span>
                <strong
                  className={`figures font-semibold ${
                    summary.fiscalBalanceEur >= 0
                      ? "text-surplus"
                      : "text-deficit"
                  }`}
                >
                  {formatEur(summary.fiscalBalanceEur, locale, { signed: true })}
                </strong>
              </span>
              <span>
                <span className="text-muted">{t(locale, "kpiDebtInterest")}: </span>
                <strong className="figures font-semibold text-amber-accent">
                  {formatEur(summary.debtInterestEur, locale)}
                </strong>
              </span>
            </div>
            <span className="text-xs text-muted">
              {t(locale, "sankeyHoverHint")}
            </span>
          </>
        )}
      </div>

      {/* Desktop responsive SVG Sankey */}
      <div className="mt-5 hidden lg:block">
        <div className="mb-2 grid grid-cols-[245px_minmax(0,1fr)_255px] xl:grid-cols-[295px_minmax(0,1fr)_315px] text-xs font-medium text-muted">
          <div className="text-right pr-3">{t(locale, "sankeyInflows")}</div>
          <div className="text-center">
            {t(locale, "sankeyCenterLabel")}{" "}
            <span className="figures font-semibold text-ink">
              {formatEur(sankey.scaleTotalEur, locale)}
            </span>
          </div>
          <div className="pl-3">{t(locale, "sankeyOutflows")}</div>
        </div>

        <div
          className="grid grid-cols-[245px_minmax(0,1fr)_255px] xl:grid-cols-[295px_minmax(0,1fr)_315px] items-stretch"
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
                  className={`absolute inset-x-0 flex cursor-pointer items-center justify-end gap-2 pr-3 text-right text-xs transition-opacity ${
                    isDimmed ? "opacity-35" : "opacity-100"
                  }`}
                >
                  <span
                    className={`truncate ${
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
                    className={`figures shrink-0 font-medium ${
                      isDeficit ? "text-deficit" : "text-muted"
                    }`}
                  >
                    {formatEur(flow.amountEur, locale)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Center SVG banks + vertical spine */}
          <div className="flex items-stretch" style={{ height: sharedHeight }}>
            {/* Inflow bank (mirrored: outer on left, spine on right) */}
            <svg
              viewBox={`0 0 ${SANKEY_BANK_WIDTH} ${sharedHeight}`}
              preserveAspectRatio="none"
              className="block h-full flex-1"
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
                  <stop offset="0" stopColor="#003580" stopOpacity="0.22" />
                  <stop offset="1" stopColor="#003580" stopOpacity="0.48" />
                </linearGradient>
                <linearGradient
                  id={`${gradPrefix}-deficit`}
                  gradientUnits="userSpaceOnUse"
                  x1="0"
                  x2={SANKEY_BANK_WIDTH}
                >
                  <stop offset="0" stopColor="#9b2c2c" stopOpacity="0.26" />
                  <stop offset="1" stopColor="#9b2c2c" stopOpacity="0.56" />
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
                      opacity={isDimmed ? 0.2 : 1}
                      onMouseEnter={() => setHoveredFlowId(flow.id)}
                      onClick={() =>
                        setPinnedFlowId((prev) =>
                          prev === flow.id ? null : flow.id,
                        )
                      }
                    >
                      <path
                        d={sankeyRibbonPath(band)}
                        fill={`url(#${getFlowGradientId(gradPrefix, flow)})`}
                        fillOpacity={isActive ? 1 : 0.72}
                        stroke="transparent"
                        strokeWidth={6}
                        vectorEffect="non-scaling-stroke"
                      />
                      <path
                        d={sankeyCenterLinePath(band)}
                        fill="none"
                        stroke={stroke}
                        strokeOpacity={isActive ? 0.95 : 0.45}
                        strokeWidth={isActive ? 1.8 : 1}
                        vectorEffect="non-scaling-stroke"
                        pointerEvents="none"
                      />
                    </g>
                  );
                })}
              </g>
            </svg>

            {/* Center budget spine */}
            <div className="relative w-3 shrink-0" aria-hidden="true">
              <div
                className="absolute inset-x-0 rounded-[2px] bg-finnish-blue"
                style={{
                  top: inflowLayout.stackTop,
                  height: STACK_HEIGHT,
                }}
              />
            </div>

            {/* Outflow bank (spine on left, outer on right) */}
            <svg
              viewBox={`0 0 ${SANKEY_BANK_WIDTH} ${sharedHeight}`}
              preserveAspectRatio="none"
              className="block h-full flex-1"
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
                  <stop offset="0" stopColor="#2a5ca3" stopOpacity="0.22" />
                  <stop offset="1" stopColor="#2a5ca3" stopOpacity="0.46" />
                </linearGradient>
                <linearGradient
                  id={`${gradPrefix}-interest`}
                  gradientUnits="userSpaceOnUse"
                  x1="0"
                  x2={SANKEY_BANK_WIDTH}
                >
                  <stop offset="0" stopColor="#8c5a2b" stopOpacity="0.28" />
                  <stop offset="1" stopColor="#8c5a2b" stopOpacity="0.58" />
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
                    opacity={isDimmed ? 0.2 : 1}
                    onMouseEnter={() => setHoveredFlowId(flow.id)}
                    onClick={() =>
                      setPinnedFlowId((prev) =>
                        prev === flow.id ? null : flow.id,
                      )
                    }
                  >
                    <path
                      d={sankeyRibbonPath(band)}
                      fill={`url(#${getFlowGradientId(gradPrefix, flow)})`}
                      fillOpacity={isActive ? 1 : 0.72}
                      stroke="transparent"
                      strokeWidth={6}
                      vectorEffect="non-scaling-stroke"
                    />
                    <path
                      d={sankeyCenterLinePath(band)}
                      fill="none"
                      stroke={stroke}
                      strokeOpacity={isActive ? 0.95 : 0.45}
                      strokeWidth={isActive ? 1.8 : 1}
                      vectorEffect="non-scaling-stroke"
                      pointerEvents="none"
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Right labels (Outflows) */}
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
                  className={`absolute inset-x-0 flex cursor-pointer items-center justify-between gap-2 pl-3 text-left text-xs transition-opacity ${
                    isDimmed ? "opacity-35" : "opacity-100"
                  }`}
                >
                  <span
                    className={`truncate ${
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
                  <span className="figures shrink-0 font-medium text-muted">
                    {formatEur(flow.amountEur, locale)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compact mobile / tablet interactive flow breakdown (zero horizontal overflow) */}
      <div className="mt-4 lg:hidden">
        <div className="mb-3">
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>
              {t(locale, "kpiRevenue")}{" "}
              <strong className="figures text-finnish-blue">
                {formatPct(revenueSharePct, locale)}
              </strong>
            </span>
            <span>
              {t(locale, "kpiDeficit")}{" "}
              <strong className="figures text-deficit">
                {formatPct(deficitSharePct, locale)}
              </strong>
            </span>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-[2px] bg-linen">
            <div
              className="h-full bg-finnish-blue"
              style={{ width: `${revenueSharePct.toFixed(2)}%` }}
            />
            <div
              className="h-full bg-deficit"
              style={{ width: `${deficitSharePct.toFixed(2)}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 border border-border bg-paper p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMobileTab("inflows")}
            className={`cursor-pointer py-1.5 font-medium ${
              mobileTab === "inflows"
                ? "bg-finnish-blue text-white"
                : "text-muted"
            }`}
          >
            {t(locale, "sankeyInflows")} ({sankey.inflows.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("outflows")}
            className={`cursor-pointer py-1.5 font-medium ${
              mobileTab === "outflows"
                ? "bg-finnish-blue text-white"
                : "text-muted"
            }`}
          >
            {t(locale, "sankeyOutflows")} ({sankey.outflows.length})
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
                  : "bg-finnish-blue";
            return (
              <li key={flow.id}>
                <button
                  type="button"
                  onClick={() =>
                    setPinnedFlowId((prev) =>
                      prev === flow.id ? null : flow.id,
                    )
                  }
                  className={`w-full cursor-pointer py-2 text-left transition-colors ${
                    isSelected ? "bg-finnish-blue-light/50 px-1.5 -mx-1.5" : ""
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-ink">
                      {getText(flow.name, locale)}
                    </span>
                    <span className="figures shrink-0 text-ink font-semibold">
                      {formatEur(flow.amountEur, locale)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-[2px] bg-linen">
                      <div
                        className={`h-full rounded-[2px] ${barColor}`}
                        style={{ width: `${Math.max(pct, 1).toFixed(2)}%` }}
                      />
                    </div>
                    <span className="figures w-11 shrink-0 text-right text-[11px] text-muted">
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
