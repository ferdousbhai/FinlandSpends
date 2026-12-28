import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ExternalLink, RotateCcw, Rss } from "lucide-react";
import {
  TIER_ORDER,
  formatPerCapita,
  formatPopulation,
  getSourceById,
  getText,
  type Locale,
  type TierId,
} from "@/data";
import {
  ALL_OUTLIERS,
  OUTLIER_KIND_LABELS,
  getOutliersByTier,
  getTierPerCapitaDistribution,
  type FiscalOutlier,
  type OutlierKind,
  type OutlierSeverity,
} from "@/data/outliers";
import { t, type MessageKey } from "@/i18n/messages";
import { buildOutliersCsv } from "@/lib/csv";
import {
  buildBudgetPath,
  buildComparePath,
  buildEmbedOutlierPath,
  buildLeadsPath,
  parseLeadsSearch,
} from "@/lib/router";
import { ExportButtons } from "@/components/DownloadButton";
import {
  OutlierMetricBar,
  formatOutlierHeadlineFigure,
  formatOutlierSubcaption,
  getOutlierBorderClass,
} from "@/components/OutlierMetricBar";
import { AppLink, useRouter } from "@/components/RouterContext";
import { ShareToolkit } from "@/components/ShareToolkit";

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

const SEVERITY_PILL_CLASS: Record<OutlierSeverity, string> = {
  high: "fs-pill fs-pill-deficit",
  medium: "fs-pill fs-pill-amber",
  low: "fs-pill",
};

const SEVERITY_LABEL_KEY: Record<OutlierSeverity, MessageKey> = {
  high: "leadsSeverityHigh",
  medium: "leadsSeverityMedium",
  low: "leadsSeverityLow",
};

const ALL_KINDS = Object.keys(OUTLIER_KIND_LABELS) as OutlierKind[];

interface LeadsPageProps {
  locale: Locale;
}

export function LeadsPage({ locale }: LeadsPageProps) {
  const { search, hash } = useRouter();
  const parsed = useMemo(() => parseLeadsSearch(search, hash), [search, hash]);

  const [tierFilter, setTierFilter] = useState<"all" | TierId>(parsed.tier);
  const [severityFilter, setSeverityFilter] = useState<"all" | OutlierSeverity>(
    parsed.severity,
  );
  const [kindFilter, setKindFilter] = useState<"all" | OutlierKind>(parsed.kind);
  const [highlightedId, setHighlightedId] = useState<string | null>(
    parsed.selectedId,
  );

  // Sync URL query/hash changes (e.g. clicking a finding on Home or Search).
  useEffect(() => {
    setTierFilter(parsed.tier);
    setSeverityFilter(parsed.severity);
    setKindFilter(parsed.kind);
    setHighlightedId(parsed.selectedId);
  }, [parsed.tier, parsed.severity, parsed.kind, parsed.selectedId]);

  useEffect(() => {
    if (!highlightedId || typeof document === "undefined") return;
    const frame = window.requestAnimationFrame(() => {
      const el = document.getElementById(highlightedId);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [highlightedId]);

  const tierScoped = useMemo(
    () => (tierFilter === "all" ? [...ALL_OUTLIERS] : getOutliersByTier(tierFilter)),
    [tierFilter],
  );

  const availableKinds = useMemo(() => {
    const present = new Set<OutlierKind>(tierScoped.map((o) => o.kind));
    return ALL_KINDS.filter((k) => present.has(k));
  }, [tierScoped]);

  const kindScoped = useMemo(
    () =>
      kindFilter === "all"
        ? tierScoped
        : tierScoped.filter((o) => o.kind === kindFilter),
    [tierScoped, kindFilter],
  );

  const severityCounts = useMemo(() => {
    let high = 0;
    let medium = 0;
    let low = 0;
    for (const o of kindScoped) {
      if (o.severity === "high") high += 1;
      else if (o.severity === "medium") medium += 1;
      else low += 1;
    }
    return { high, medium, low };
  }, [kindScoped]);

  // If switching tier or category drops the active severity to 0, reset cleanly.
  useEffect(() => {
    if (severityFilter !== "all" && severityCounts[severityFilter] === 0) {
      setSeverityFilter("all");
    }
  }, [severityFilter, severityCounts]);

  const filteredOutliers = useMemo(
    () =>
      severityFilter === "all"
        ? kindScoped
        : kindScoped.filter((o) => o.severity === severityFilter),
    [kindScoped, severityFilter],
  );

  // Strictly same-tier distribution shown ONLY when a multi-peer tier is active.
  const tierDistribution = useMemo(() => {
    if (tierFilter === "county" || tierFilter === "municipality") {
      return getTierPerCapitaDistribution(tierFilter);
    }
    return null;
  }, [tierFilter]);

  const isFiltered =
    tierFilter !== "all" || severityFilter !== "all" || kindFilter !== "all";

  const resetFilters = () => {
    setTierFilter("all");
    setSeverityFilter("all");
    setKindFilter("all");
  };

  const handleSelectTier = (nextTier: "all" | TierId) => {
    setTierFilter(nextTier);
    setKindFilter("all");
  };

  return (
    <div className="fs-shell space-y-6 py-6 sm:py-8">
      {/* Header + RSS + Export controls */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="fs-display text-2xl sm:text-3xl">
            {t(locale, "leadsTitle")}
          </h1>
          <p className="text-xs text-muted sm:text-sm">
            {t(locale, "leadsNoCrossTierNote")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/feeds/outliers.xml?lang=${locale}`}
            className="fs-btn-secondary px-2.5 py-1 text-xs"
          >
            <Rss className="size-3.5 text-amber-accent" aria-hidden="true" />
            <span>{t(locale, "leadsRssFeed")}</span>
          </a>
          <ExportButtons
            locale={locale}
            csvFilename={`finlandspends-outliers-${tierFilter}.csv`}
            getCsv={() => buildOutliersCsv(filteredOutliers, locale)}
            jsonFilename={`finlandspends-outliers-${tierFilter}.json`}
            getJson={() =>
              `${JSON.stringify(
                {
                  tier: tierFilter,
                  severity: severityFilter,
                  kind: kindFilter,
                  count: filteredOutliers.length,
                  outliers: filteredOutliers,
                },
                null,
                2,
              )}\n`
            }
          />
        </div>
      </div>

      {/* Tier tab bar & filter controls */}
      <section className="fs-card p-4 sm:p-5 space-y-4">
        <div
          role="tablist"
          aria-label={t(locale, "atlasTierLabel")}
          className="fs-tab-bar"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tierFilter === "all"}
            onClick={() => handleSelectTier("all")}
            className="fs-tab"
          >
            <span>{t(locale, "leadsTierAll")}</span>
            <span
              className={`figures rounded-[2px] px-1.5 py-0.5 text-[11px] leading-none ${
                tierFilter === "all"
                  ? "bg-finnish-blue-light font-semibold text-finnish-blue"
                  : "bg-paper-subtle text-subtle"
              }`}
            >
              {ALL_OUTLIERS.length}
            </span>
          </button>

          {TIER_ORDER.map((tierId) => {
            const count = getOutliersByTier(tierId).length;
            const active = tierFilter === tierId;
            return (
              <button
                key={tierId}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectTier(tierId)}
                className="fs-tab"
              >
                <span>{t(locale, TIER_LABEL_KEY[tierId])}</span>
                <span
                  className={`figures rounded-[2px] px-1.5 py-0.5 text-[11px] leading-none ${
                    active
                      ? "bg-finnish-blue-light font-semibold text-finnish-blue"
                      : "bg-paper-subtle text-subtle"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Plain-language same-tier per-capita distribution strip */}
        {tierDistribution && (
          <div className="rounded-[2px] border border-border bg-paper-subtle px-3.5 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs">
              <span className="font-medium text-ink">
                <span className="figures">{tierDistribution.count}</span>{" "}
                {tierDistribution.tier === "county"
                  ? locale === "fi"
                    ? "hyvinvointialuetta"
                    : "counties"
                  : locale === "fi"
                    ? "kuntaa"
                    : "municipalities"}
              </span>
              <dl className="figures flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
                <div>
                  <dt className="inline">{t(locale, "leadsDistRange")}: </dt>
                  <dd className="inline font-medium text-ink">
                    {locale === "fi"
                      ? formatPopulation(tierDistribution.min, locale)
                      : formatPerCapita(tierDistribution.min, locale, {
                          includeUnit: false,
                        })}
                    –{formatPerCapita(tierDistribution.max, locale)}
                  </dd>
                </div>
                <div>
                  <dt className="inline">
                    {t(locale, "leadsDistMiddleHalf")}:{" "}
                  </dt>
                  <dd className="inline font-medium text-ink">
                    {locale === "fi"
                      ? formatPopulation(tierDistribution.q1, locale)
                      : formatPerCapita(tierDistribution.q1, locale, {
                          includeUnit: false,
                        })}
                    –{formatPerCapita(tierDistribution.q3, locale)}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-finnish-blue">
                    {t(locale, "leadsDistMedian")}:{" "}
                  </dt>
                  <dd className="inline font-semibold text-finnish-blue">
                    {formatPerCapita(tierDistribution.median, locale)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        )}

        {/* Severity pills + Kind dropdown + live count */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label={t(locale, "leadsSeverityLabel")}
              className="fs-segmented max-w-full flex-wrap"
            >
              {(
                [
                  {
                    id: "all",
                    label: t(locale, "leadsSeverityAll"),
                    count: kindScoped.length,
                  },
                  {
                    id: "high",
                    label: `${t(locale, "leadsSeverityHigh")} (${severityCounts.high})`,
                    count: severityCounts.high,
                  },
                  {
                    id: "medium",
                    label: `${t(locale, "leadsSeverityMedium")} (${severityCounts.medium})`,
                    count: severityCounts.medium,
                  },
                  {
                    id: "low",
                    label: `${t(locale, "leadsSeverityLow")} (${severityCounts.low})`,
                    count: severityCounts.low,
                  },
                ] as const
              ).map((opt) => {
                const isDisabled = opt.id !== "all" && opt.count === 0;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isDisabled}
                    aria-pressed={severityFilter === opt.id}
                    onClick={() => setSeverityFilter(opt.id)}
                    className="fs-segmented-btn figures disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <select
              aria-label={t(locale, "leadsKindLabel")}
              value={kindFilter}
              onChange={(e) =>
                setKindFilter(e.target.value as "all" | OutlierKind)
              }
              className="fs-input max-w-full px-2.5 py-1.5 text-xs"
            >
              <option value="all">{t(locale, "leadsKindAll")}</option>
              {availableKinds.map((k) => (
                <option key={k} value={k}>
                  {getText(OUTLIER_KIND_LABELS[k], locale)}
                </option>
              ))}
            </select>

            {isFiltered && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-finnish-blue hover:underline"
              >
                <RotateCcw className="size-3" aria-hidden="true" />
                <span>{t(locale, "leadsResetFilters")}</span>
              </button>
            )}
          </div>

          <span className="fs-mono-code text-muted">
            {filteredOutliers.length} {t(locale, "leadsOfTotal")}{" "}
            {ALL_OUTLIERS.length}
          </span>
        </div>
      </section>

      {/* Outlier cards */}
      {filteredOutliers.length === 0 ? (
        <div className="fs-card flex flex-wrap items-center justify-between gap-3 p-6">
          <p className="text-sm text-muted">{t(locale, "leadsNoMatches")}</p>
          <button
            type="button"
            onClick={resetFilters}
            className="fs-btn-secondary text-xs"
          >
            {t(locale, "leadsResetFilters")}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOutliers.map((outlier) => (
            <OutlierCard
              key={outlier.id}
              outlier={outlier}
              locale={locale}
              isHighlighted={highlightedId === outlier.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function OutlierCard({
  outlier,
  locale,
  isHighlighted,
}: {
  outlier: FiscalOutlier;
  locale: Locale;
  isHighlighted: boolean;
}) {
  const { text: headlineFigure, toneClass } = formatOutlierHeadlineFigure(
    outlier,
    locale,
  );
  const subcaption = formatOutlierSubcaption(outlier, headlineFigure, locale);
  const canCompare = outlier.compareIds.length > 1;
  const resolvedSources = outlier.sourceIds
    .map((id) => getSourceById(id))
    .filter((s): s is NonNullable<typeof s> => s !== undefined);

  const summaryText = `${getText(outlier.title, locale)} — ${getText(outlier.summary, locale)}`;

  return (
    <article
      id={outlier.id}
      className={`fs-finding-card ${getOutlierBorderClass(outlier)} scroll-mt-24 space-y-3.5 ${
        isHighlighted
          ? "ring-2 ring-finnish-blue bg-finnish-blue-light/20"
          : ""
      }`}
    >
      {/* Top badges */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={TIER_PILL_CLASS[outlier.tier]}>
            {t(locale, TIER_LABEL_KEY[outlier.tier])}
          </span>
          <span className="fs-pill text-muted">
            {getText(OUTLIER_KIND_LABELS[outlier.kind], locale)}
          </span>
          <span className={SEVERITY_PILL_CLASS[outlier.severity]}>
            {t(locale, SEVERITY_LABEL_KEY[outlier.severity])}
          </span>
        </div>

        <span className="fs-mono-code text-subtle">
          {t(locale, "fyPrefix")} {outlier.fiscalYear}
        </span>
      </div>

      {/* Main figure + editorial title & summary */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[204px_minmax(0,1fr)] md:items-start md:gap-5">
        <div className="space-y-1">
          <div className={`fs-display-figure whitespace-nowrap text-2xl sm:text-[1.7rem] ${toneClass}`}>
            {headlineFigure}
          </div>
          <div className="figures text-xs text-muted">{subcaption}</div>
        </div>

        <div className="min-w-0 space-y-2">
          <h2 className="fs-display text-lg leading-snug text-ink sm:text-xl">
            {getText(outlier.title, locale)}
          </h2>
          <p className="text-sm leading-6 text-ink/90">
            {getText(outlier.summary, locale)}
          </p>
        </div>
      </div>

      {/* Peer-median comparison bar */}
      <div className="pt-0.5">
        <OutlierMetricBar outlier={outlier} locale={locale} />
      </div>

      {/* Caveat + official source citations */}
      <div className="fs-callout space-y-1.5 overflow-hidden">
        <p>{getText(outlier.caveat, locale)}</p>
        {resolvedSources.length > 0 && (
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-0.5 text-[11px]">
            <span className="font-medium text-ink">
              {t(locale, "leadsSources")}:
            </span>
            {resolvedSources.map((src) => (
                <a
                  key={src.id}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 break-words text-finnish-blue hover:underline"
                >
                  <span>{getText(src.agency, locale)}</span>{" "}
                  <span className="text-muted">
                    ({getText(src.title, locale)})
                  </span>
                  <ExternalLink
                    className="ml-0.5 inline size-2.5 align-text-top"
                    aria-hidden="true"
                  />
                </a>
            ))}
          </div>
        )}
      </div>

      {/* Actions: Compare peers, View budget, Share/Embed toolkit */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-t border-border pt-3">
        <div className="flex flex-wrap items-center gap-2">
          {canCompare && (
            <AppLink
              to={buildComparePath(locale, outlier.tier, outlier.compareIds)}
              className="fs-btn-primary px-2.5 py-1 text-xs"
            >
              <span>{t(locale, "leadsComparePeers")}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </AppLink>
          )}
          <AppLink
            to={buildBudgetPath(locale, outlier.jurisdictionSlug)}
            className="fs-btn-secondary px-2.5 py-1 text-xs"
          >
            <span>{t(locale, "leadsViewBudget")}</span>
          </AppLink>
        </div>

        <ShareToolkit
          locale={locale}
          sharePath={buildLeadsPath(locale, outlier.id)}
          embedPath={buildEmbedOutlierPath(locale, outlier.id)}
          embedTitle={getText(outlier.title, locale)}
          embedHeight={360}
          summaryText={summaryText}
          compact
        />
      </div>
    </article>
  );
}
