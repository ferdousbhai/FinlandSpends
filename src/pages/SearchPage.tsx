import { useEffect, useMemo, useState } from "react";
import { ArrowRight, RotateCcw, Search, X } from "lucide-react";
import {
  TIER_ORDER,
  formatEur,
  formatPct,
  formatPerCapita,
  getJurisdictionBySlug,
  getText,
  type Locale,
  type TierId,
} from "@/data";
import {
  SEARCH_INDEX_STATS,
  searchSpending,
  type SearchResult,
  type SearchResultKind,
} from "@/data/search";
import { t, type MessageKey } from "@/i18n/messages";
import {
  buildCompareWithPeersPath,
  buildLeadsPath,
  buildSearchPath,
  parseSearchParams,
} from "@/lib/router";
import { AppLink, useRouter } from "@/components/RouterContext";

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

const KIND_OPTIONS: readonly {
  id: "all" | SearchResultKind;
  labelKey: MessageKey;
  count: number;
}[] = [
  { id: "all", labelKey: "searchAllKinds", count: SEARCH_INDEX_STATS.total },
  {
    id: "jurisdiction",
    labelKey: "searchKindJurisdiction",
    count: SEARCH_INDEX_STATS.jurisdictions,
  },
  {
    id: "ministry",
    labelKey: "searchKindMinistry",
    count: SEARCH_INDEX_STATS.ministries,
  },
  {
    id: "cofog",
    labelKey: "searchKindCofog",
    count: SEARCH_INDEX_STATS.cofog,
  },
  {
    id: "category",
    labelKey: "searchKindCategory",
    count: SEARCH_INDEX_STATS.categories,
  },
  {
    id: "outlier",
    labelKey: "searchKindOutlier",
    count: SEARCH_INDEX_STATS.outliers,
  },
];

const KIND_LABEL_KEY: Record<SearchResultKind, MessageKey> = {
  jurisdiction: "searchKindJurisdiction",
  ministry: "searchKindMinistry",
  cofog: "searchKindCofog",
  category: "searchKindCategory",
  outlier: "searchKindOutlier",
};

const EXAMPLE_QUERIES: Record<Locale, readonly string[]> = {
  en: ["Helsinki", "sote", "Defence", "deficit", "Kela", "Jyväskylä"],
  fi: ["Helsinki", "sote", "Puolustus", "alijäämä", "Kela", "Jyväskylä"],
};

function resolveResultHref(result: SearchResult, locale: Locale): string {
  if (result.kind === "outlier") {
    return buildLeadsPath(locale, result.slug);
  }
  return `/${locale}${result.path}`;
}

interface SearchPageProps {
  locale: Locale;
}

export function SearchPage({ locale }: SearchPageProps) {
  const { search, navigate } = useRouter();
  const parsed = useMemo(() => parseSearchParams(search), [search]);

  const [query, setQuery] = useState<string>(parsed.query);
  const [tierFilter, setTierFilter] = useState<"all" | TierId>(parsed.tier);
  const [kindFilter, setKindFilter] = useState<"all" | SearchResultKind>(
    parsed.kind,
  );

  useEffect(() => {
    setQuery(parsed.query);
    setTierFilter(parsed.tier);
    setKindFilter(parsed.kind);
  }, [parsed.query, parsed.tier, parsed.kind]);

  // Debounce URL sync while typing so back/forward history stays clean.
  useEffect(() => {
    const targetPath = buildSearchPath(locale, {
      query,
      tier: tierFilter,
      kind: kindFilter,
    });
    const currentPath = `/${locale}/search${search}`;
    if (targetPath === currentPath) return;

    const timer = window.setTimeout(() => {
      navigate(targetPath, { replace: true });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [locale, query, tierFilter, kindFilter, search, navigate]);

  const results = useMemo(
    () =>
      searchSpending(query, {
        tier: tierFilter === "all" ? undefined : tierFilter,
        kind: kindFilter === "all" ? undefined : kindFilter,
        limit: 100,
      }),
    [query, tierFilter, kindFilter],
  );

  const isFiltered =
    query.trim().length > 0 || tierFilter !== "all" || kindFilter !== "all";

  const resetSearch = () => {
    setQuery("");
    setTierFilter("all");
    setKindFilter("all");
  };

  return (
    <div className="fs-shell space-y-6 py-6 sm:py-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="fs-display text-2xl sm:text-3xl">
          {t(locale, "searchTitle")}
        </h1>
        <span className="fs-mono-code text-muted">
          {results.length} {t(locale, "searchResultsLabel")}
        </span>
      </div>

      {/* Search bar + Kind pills + Tier tabs */}
      <section className="fs-card p-4 sm:p-5 space-y-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(locale, "searchPlaceholder")}
            aria-label={t(locale, "searchPlaceholder")}
            className="fs-input w-full py-2.5 pr-9 pl-9 text-sm sm:text-base"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={t(locale, "atlasClearSearch")}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-subtle hover:text-ink"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {/* Example queries when input is blank */}
        {!query.trim() && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted">{t(locale, "searchTryExamples")}</span>
            {EXAMPLE_QUERIES[locale].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setQuery(sample)}
                className="cursor-pointer rounded-[2px] border border-border bg-paper-subtle px-2 py-0.5 text-ink transition-colors hover:border-finnish-blue hover:text-finnish-blue"
              >
                {sample}
              </button>
            ))}
          </div>
        )}

        {/* Kind filter pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {KIND_OPTIONS.map((opt) => {
            const active = kindFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setKindFilter(opt.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-finnish-blue bg-finnish-blue text-white"
                    : "border-border bg-paper-subtle text-ink hover:border-finnish-blue hover:text-finnish-blue"
                }`}
              >
                <span>{t(locale, opt.labelKey)}</span>
                <span
                  className={`figures text-[11px] ${
                    active ? "text-white/85" : "text-muted"
                  }`}
                >
                  {opt.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Tier tab bar */}
        <div
          role="tablist"
          aria-label={t(locale, "atlasTierLabel")}
          className="fs-tab-bar"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tierFilter === "all"}
            onClick={() => setTierFilter("all")}
            className="fs-tab"
          >
            {t(locale, "searchAllTiers")}
          </button>
          {TIER_ORDER.map((tierId) => (
            <button
              key={tierId}
              type="button"
              role="tab"
              aria-selected={tierFilter === tierId}
              onClick={() => setTierFilter(tierId)}
              className="fs-tab"
            >
              {t(locale, TIER_LABEL_KEY[tierId])}
            </button>
          ))}
        </div>
      </section>

      {/* Results list */}
      {results.length === 0 ? (
        <div className="fs-card flex flex-wrap items-center justify-between gap-3 p-6">
          <p className="text-sm text-muted">{t(locale, "searchNoMatches")}</p>
          {isFiltered && (
            <button
              type="button"
              onClick={resetSearch}
              className="fs-btn-secondary text-xs"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>{t(locale, "searchReset")}</span>
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-2.5">
          {results.map((item) => {
            const href = resolveResultHref(item, locale);
            const jurisdiction =
              item.kind === "jurisdiction"
                ? getJurisdictionBySlug(item.tier, item.slug)
                : undefined;

            return (
              <li key={item.id} className="fs-card fs-card-hover p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={TIER_PILL_CLASS[item.tier]}>
                        {t(locale, TIER_LABEL_KEY[item.tier])}
                      </span>
                      <span className="fs-pill text-muted">
                        {t(locale, KIND_LABEL_KEY[item.kind])}
                      </span>
                      {item.code && (
                        <span className="fs-mono-code text-subtle">
                          {item.code}
                        </span>
                      )}
                    </div>

                    <div className="text-sm font-semibold text-ink sm:text-base">
                      <AppLink
                        to={href}
                        className="hover:text-finnish-blue hover:underline"
                      >
                        {getText(item.title, locale)}
                      </AppLink>
                    </div>

                    <p className="text-xs text-muted">
                      {getText(item.subtitle, locale)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <div className="figures text-right">
                      {item.perCapitaEur !== undefined ? (
                        <>
                          <div className="text-sm font-semibold text-ink">
                            {formatEur(item.amountEur ?? 0, locale)}
                          </div>
                          <div className="text-xs text-muted">
                            {formatPerCapita(item.perCapitaEur, locale)}
                          </div>
                        </>
                      ) : item.deltaPct !== undefined ? (
                        <div
                          className={`text-sm font-semibold ${
                            item.deltaPct < 0
                              ? "text-deficit"
                              : "text-finnish-blue"
                          }`}
                        >
                          {formatPct(item.deltaPct, locale, { signed: true })}
                        </div>
                      ) : item.amountEur !== undefined ? (
                        <div className="text-sm font-semibold text-ink">
                          {formatEur(item.amountEur, locale)}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <AppLink
                        to={href}
                        className="inline-flex items-center gap-1 font-medium text-finnish-blue hover:underline"
                      >
                        <span>{t(locale, "searchOpenItem")}</span>
                        <ArrowRight className="size-3" aria-hidden="true" />
                      </AppLink>
                      {jurisdiction && jurisdiction.tier !== "state" && (
                        <>
                          <span className="text-border-strong" aria-hidden="true">
                            ·
                          </span>
                          <AppLink
                            to={buildCompareWithPeersPath(locale, jurisdiction)}
                            className="font-medium text-muted hover:text-ink hover:underline"
                          >
                            {t(locale, "searchComparePeers")}
                          </AppLink>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
