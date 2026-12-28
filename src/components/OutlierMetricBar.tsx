import {
  formatEur,
  formatPct,
  formatPerCapita,
  getText,
  type Locale,
} from "@/data";
import {
  getTierPerCapitaDistribution,
  type FiscalOutlier,
} from "@/data/outliers";
import { t } from "@/i18n/messages";
import { computeMaxAbs } from "@/lib/scales";
import { DivergingBar, PositiveBar } from "./DivergingBar";

export function formatOutlierHeadlineFigure(
  outlier: FiscalOutlier,
  locale: Locale,
): { text: string; toneClass: string } {
  if (
    outlier.kind === "per_capita_high" ||
    outlier.kind === "per_capita_low"
  ) {
    const pct = outlier.deltaPct ?? 0;
    return {
      text: formatPct(pct, locale, { signed: true }),
      toneClass:
        outlier.kind === "per_capita_high" ? "text-finnish-blue" : "text-fjord",
    };
  }

  if (outlier.kind === "deficit_pressure") {
    if (
      outlier.metricUnit === "eur_per_capita" &&
      outlier.metricValueEur !== undefined
    ) {
      return {
        text: formatPerCapita(outlier.metricValueEur, locale, { signed: true }),
        toneClass: "text-deficit",
      };
    }
    return {
      text: getText(outlier.metricFormatted, locale),
      toneClass: "text-deficit",
    };
  }

  if (outlier.kind === "surplus_leader") {
    if (
      outlier.metricUnit === "eur_per_capita" &&
      outlier.metricValueEur !== undefined
    ) {
      return {
        text: formatPerCapita(outlier.metricValueEur, locale, { signed: true }),
        toneClass: "text-surplus",
      };
    }
    return {
      text: getText(outlier.metricFormatted, locale),
      toneClass: "text-surplus",
    };
  }

  if (outlier.kind === "sector_divergence") {
    const isPos = (outlier.metricValueEur ?? 0) >= 0;
    return {
      text: getText(outlier.metricFormatted, locale),
      toneClass: isPos ? "text-surplus" : "text-deficit",
    };
  }

  if (outlier.kind === "debt_pressure") {
    if (
      outlier.metricUnit === "eur_per_capita" &&
      outlier.metricValueEur !== undefined
    ) {
      return {
        text: formatPerCapita(outlier.metricValueEur, locale, {
          signed: outlier.metricValueEur < 0,
        }),
        toneClass:
          outlier.metricValueEur < 0 ? "text-deficit" : "text-amber-accent",
      };
    }
    return {
      text:
        outlier.deltaPct !== undefined && outlier.deltaPct > 50
          ? formatPct(outlier.deltaPct, locale, { signed: true })
          : getText(outlier.metricFormatted, locale),
      toneClass: "text-amber-accent",
    };
  }

  if (
    outlier.kind === "function_share_outlier" &&
    outlier.metricValuePct !== undefined
  ) {
    return {
      text: formatPct(outlier.metricValuePct, locale),
      toneClass: "text-finnish-blue",
    };
  }

  if (outlier.metricValuePct !== undefined && outlier.metricUnit === "pct") {
    return {
      text: formatPct(outlier.metricValuePct, locale),
      toneClass: "text-deficit",
    };
  }

  return {
    text: getText(outlier.metricFormatted, locale),
    toneClass: "text-finnish-blue",
  };
}

/**
 * Clean non-redundant secondary figure/context below the large headline metric.
 * Avoids repeating the exact headline number side-by-side.
 */
export function formatOutlierSubcaption(
  outlier: FiscalOutlier,
  headlineText: string,
  locale: Locale,
): string {
  const formatted = getText(outlier.metricFormatted, locale).trim();
  const headline = headlineText.trim();
  if (formatted === headline) {
    return getText(outlier.metricLabel, locale);
  }
  if (formatted.startsWith(`${headline} (`) && formatted.endsWith(")")) {
    return formatted.slice(headline.length + 2, -1);
  }
  if (formatted.startsWith(`${headline} `)) {
    const rest = formatted.slice(headline.length + 1).trim();
    if (outlier.metricValueEur !== undefined && outlier.metricUnit === "pct") {
      return `${formatEur(outlier.metricValueEur, locale)} · ${rest}`;
    }
    return rest;
  }
  return formatted;
}

/** Semantic left border class matching the outlier's fiscal direction and severity. */
export function getOutlierBorderClass(outlier: FiscalOutlier): string {
  if (
    outlier.kind === "surplus_leader" ||
    (outlier.kind === "sector_divergence" && (outlier.metricValueEur ?? 0) > 0)
  ) {
    return "border-l-[3px] border-l-surplus";
  }
  return `fs-finding-${outlier.severity}`;
}

interface OutlierMetricBarProps {
  outlier: FiscalOutlier;
  locale: Locale;
}

/**
 * Same-tier peer-median visual comparison bar for an individual fiscal outlier.
 * Uses center-zero DivergingBar for signed balances and zero-anchored PositiveBar
 * with a crisp vertical peer-median marker for positive per-capita / share metrics.
 */
export function OutlierMetricBar({ outlier, locale }: OutlierMetricBarProps) {
  const baselineLabel =
    outlier.tier === "state"
      ? outlier.id.includes("2020")
        ? t(locale, "leadsBaseline2020Label")
        : t(locale, "leadsBaseline2022Label")
      : t(locale, "leadsPeerMedianLabel");

  // 1. Per-capita metrics with a same-tier peer median
  if (
    outlier.metricUnit === "eur_per_capita" &&
    outlier.metricValueEur !== undefined &&
    outlier.peerMedianEur !== undefined
  ) {
    const isSigned =
      outlier.kind === "deficit_pressure" ||
      outlier.kind === "surplus_leader" ||
      outlier.metricValueEur < 0 ||
      outlier.peerMedianEur < 0;

    if (isSigned) {
      const maxAbs = computeMaxAbs([
        outlier.metricValueEur,
        outlier.peerMedianEur,
      ]);
      return (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted">
            <span>{getText(outlier.metricLabel, locale)}</span>
            <span className="figures">
              <strong
                className={
                  outlier.metricValueEur >= 0 ? "text-surplus" : "text-deficit"
                }
              >
                {formatPerCapita(outlier.metricValueEur, locale, {
                  signed: true,
                })}
              </strong>{" "}
              · {baselineLabel}{" "}
              <span className="text-ink">
                {formatPerCapita(outlier.peerMedianEur, locale, {
                  signed: true,
                })}
              </span>
            </span>
          </div>
          <DivergingBar
            value={outlier.metricValueEur}
            maxAbs={maxAbs}
            heightClass="h-2"
          />
        </div>
      );
    }

    const tierDist = getTierPerCapitaDistribution(outlier.tier);
    const scaleMax = Math.max(
      outlier.metricValueEur,
      outlier.peerMedianEur,
      outlier.kind === "per_capita_high" || outlier.kind === "per_capita_low"
        ? tierDist.max
        : outlier.metricValueEur * 1.15,
    );

    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted">
          <span>{getText(outlier.metricLabel, locale)}</span>
          <span className="figures">
            <strong className="text-ink">
              {formatPerCapita(outlier.metricValueEur, locale)}
            </strong>{" "}
            · {baselineLabel}{" "}
            <span className="text-ink">
              {formatPerCapita(outlier.peerMedianEur, locale)}
            </span>
          </span>
        </div>
        <PositiveBar
          value={outlier.metricValueEur}
          maxValue={scaleMax}
          medianValue={outlier.peerMedianEur}
          tone={outlier.kind === "debt_pressure" ? "amber" : "blue"}
          heightClass="h-2"
        />
      </div>
    );
  }

  // 2. Percentage metrics with a baseline / peer median
  if (
    outlier.metricUnit === "pct" &&
    outlier.metricValuePct !== undefined &&
    outlier.peerMedianPct !== undefined
  ) {
    const scaleMax = Math.min(
      100,
      Math.max(outlier.metricValuePct, outlier.peerMedianPct) * 1.15,
    );
    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted">
          <span>{getText(outlier.metricLabel, locale)}</span>
          <span className="figures">
            <strong className="text-ink">
              {formatPct(outlier.metricValuePct, locale)}
            </strong>{" "}
            · {baselineLabel}{" "}
            <span className="text-ink">
              {formatPct(outlier.peerMedianPct, locale)}
            </span>
          </span>
        </div>
        <PositiveBar
          value={outlier.metricValuePct}
          maxValue={scaleMax}
          medianValue={outlier.peerMedianPct}
          tone={outlier.tier === "state" ? "amber" : "blue"}
          heightClass="h-2"
        />
      </div>
    );
  }

  // 3. Total EUR metrics with a baseline or signed balance (omit bar when there is no baseline/peer to compare)
  if (
    outlier.metricValueEur !== undefined &&
    outlier.peerMedianEur !== undefined
  ) {
    if (outlier.metricValueEur < 0 || outlier.kind === "sector_divergence") {
      const maxAbs = computeMaxAbs([
        outlier.metricValueEur,
        outlier.peerMedianEur,
      ]);
      return (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted">
            <span>{getText(outlier.metricLabel, locale)}</span>
            <span className="figures">
              <strong
                className={
                  outlier.metricValueEur >= 0 ? "text-surplus" : "text-deficit"
                }
              >
                {formatEur(outlier.metricValueEur, locale, { signed: true })}
              </strong>{" "}
              · {baselineLabel}{" "}
              <span className="text-ink">
                {formatEur(outlier.peerMedianEur, locale, { signed: true })}
              </span>
            </span>
          </div>
          <DivergingBar
            value={outlier.metricValueEur}
            maxAbs={maxAbs}
            heightClass="h-2"
          />
        </div>
      );
    }

    const scaleMax =
      Math.max(outlier.metricValueEur, outlier.peerMedianEur) * 1.1;
    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted">
          <span>{getText(outlier.metricLabel, locale)}</span>
          <span className="figures">
            <strong className="text-ink">
              {formatEur(outlier.metricValueEur, locale)}
            </strong>{" "}
            · {baselineLabel}{" "}
            <span className="text-ink">
              {formatEur(outlier.peerMedianEur, locale)}
            </span>
          </span>
        </div>
        <PositiveBar
          value={outlier.metricValueEur}
          maxValue={scaleMax}
          medianValue={outlier.peerMedianEur}
          tone={outlier.kind === "debt_pressure" ? "amber" : "blue"}
          heightClass="h-2"
        />
      </div>
    );
  }

  return null;
}
