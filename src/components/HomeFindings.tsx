import { ArrowRight } from "lucide-react";
import {
  TIER_ORDER,
  formatEur,
  formatPct,
  formatPerCapita,
  getJurisdictionsByTier,
  getText,
  type Locale,
  type TierId,
} from "@/data";
import {
  ALL_OUTLIERS,
  OUTLIER_KIND_LABELS,
  getHomeFindings,
  type FiscalOutlier,
} from "@/data/outliers";
import { t, type MessageKey } from "@/i18n/messages";
import {
  buildBudgetPath,
  buildComparePath,
  buildLeadsPath,
} from "@/lib/router";
import {
  formatOutlierHeadlineFigure,
  getOutlierBorderClass,
} from "./OutlierMetricBar";
import { AppLink } from "./RouterContext";

const TIER_LABEL_KEY: Record<TierId, MessageKey> = {
  state: "tierState",
  county: "tierCounty",
  municipality: "tierMunicipality",
  social_security: "tierSocialSecurity",
};

const TIER_PILL_CLASS: Record<TierId, string> = {
  state: "fs-pill fs-pill-blue",
  county: "fs-pill fs-pill-deficit",
  municipality: "fs-pill fs-pill-amber",
  social_security: "fs-pill fs-pill-surplus",
};

/**
 * Pick 4 high-signal findings spanning all 4 strictly separated Finnish tiers
 * (State, Counties, Municipalities, Social Security) without mixing medians.
 */
function pickFourTierFindings(): FiscalOutlier[] {
  const candidates = getHomeFindings(8);
  const picked: FiscalOutlier[] = [];
  const seenTiers = new Set<TierId>();

  for (const tier of TIER_ORDER) {
    const match = candidates.find((item) => item.tier === tier);
    if (match) {
      picked.push(match);
      seenTiers.add(tier);
    }
  }

  for (const item of candidates) {
    if (picked.length >= 4) break;
    if (!picked.some((p) => p.id === item.id) && !seenTiers.has(item.tier)) {
      picked.push(item);
    }
  }

  return picked.slice(0, 4);
}

function formatPeerContext(outlier: FiscalOutlier, locale: Locale): string {
  const hasMeaningfulMedian = getJurisdictionsByTier(outlier.tier).length > 2;
  if (
    hasMeaningfulMedian &&
    outlier.metricUnit === "eur_per_capita" &&
    outlier.peerMedianEur !== undefined
  ) {
    const signed =
      outlier.kind === "deficit_pressure" || outlier.kind === "surplus_leader";
    return `${t(locale, "findingsVsPeerMedian")}: ${formatPerCapita(outlier.peerMedianEur, locale, { signed })}`;
  }
  if (hasMeaningfulMedian && outlier.peerMedianPct !== undefined) {
    return `${t(locale, "findingsVsPeerMedian")}: ${formatPct(outlier.peerMedianPct, locale)}`;
  }
  if (hasMeaningfulMedian && outlier.peerMedianEur !== undefined) {
    return `${t(locale, "findingsVsPeerMedian")}: ${formatEur(outlier.peerMedianEur, locale, { signed: true })}`;
  }
  if (outlier.deltaPct !== undefined) {
    return `${formatPct(outlier.deltaPct, locale, { signed: true })} ${t(locale, "kpiOfRevenue")}`;
  }
  return getText(outlier.metricLabel, locale);
}

interface HomeFindingsProps {
  locale: Locale;
}

export function HomeFindings({ locale }: HomeFindingsProps) {
  const findings = pickFourTierFindings();

  return (
    <section aria-labelledby="findings-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
        <h2 id="findings-heading" className="fs-display text-xl sm:text-2xl">
          {t(locale, "findingsHeading")}
        </h2>
        <AppLink
          to={buildLeadsPath(locale)}
          className="inline-flex items-center gap-1 text-xs font-medium text-finnish-blue hover:text-finnish-blue-deep hover:underline sm:text-sm"
        >
          <span>
            {t(locale, "findingsViewAll")} ({ALL_OUTLIERS.length})
          </span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </AppLink>
      </div>

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {findings.map((outlier) => {
          const { text: figure, toneClass } = formatOutlierHeadlineFigure(
            outlier,
            locale,
          );
          const borderClass = getOutlierBorderClass(outlier);
          const canCompare = outlier.compareIds.length > 1;
          const secondaryHref = canCompare
            ? buildComparePath(locale, outlier.tier, outlier.compareIds)
            : buildBudgetPath(locale, outlier.jurisdictionSlug);
          const secondaryLabel = canCompare
            ? t(locale, "findingsComparePeers")
            : t(locale, "leadsViewBudget");

          return (
            <article
              key={outlier.id}
              className={`fs-finding-card ${borderClass} flex flex-col justify-between gap-3`}
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={TIER_PILL_CLASS[outlier.tier]}>
                      {t(locale, TIER_LABEL_KEY[outlier.tier])}
                    </span>
                    <span className="text-xs text-muted">
                      {getText(OUTLIER_KIND_LABELS[outlier.kind], locale)}
                    </span>
                  </div>
                  <span className="fs-mono-code text-subtle">
                    {outlier.fiscalYear}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pt-0.5">
                  <span
                    className={`fs-display-figure text-2xl sm:text-[1.75rem] ${toneClass}`}
                  >
                    {figure}
                  </span>
                  <span className="figures text-xs text-muted">
                    {formatPeerContext(outlier, locale)}
                  </span>
                </div>

                <h3 className="text-sm leading-5 font-semibold text-ink sm:text-[15px]">
                  <AppLink
                    to={buildLeadsPath(locale, outlier.id)}
                    className="hover:text-finnish-blue hover:underline"
                  >
                    {getText(outlier.title, locale)}
                  </AppLink>
                </h3>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
                <AppLink
                  to={buildLeadsPath(locale, outlier.id)}
                  className="inline-flex items-center gap-1 font-medium text-finnish-blue hover:underline"
                >
                  <span>{t(locale, "findingsOpenOutlier")}</span>
                  <ArrowRight className="size-3" aria-hidden="true" />
                </AppLink>
                <AppLink
                  to={secondaryHref}
                  className="font-medium text-muted hover:text-ink hover:underline"
                >
                  {secondaryLabel}
                </AppLink>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
