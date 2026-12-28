import { useMemo, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp, Search, X } from "lucide-react";
import {
  TIER_ORDER,
  formatEur,
  formatPerCapita,
  formatPopulation,
  getJurisdictionsByTier,
  getText,
  getTierSummary,
  type JurisdictionBudget,
  type Locale,
  type TierId,
} from "@/data";
import { t, type MessageKey } from "@/i18n/messages";
import {
  MAX_COMPARE_PEERS,
  buildBudgetPath,
  buildComparePath,
} from "@/lib/router";
import { computeMaxAbs } from "@/lib/scales";
import { DivergingBar, PositiveBar } from "./DivergingBar";
import { AppLink } from "./RouterContext";

type SortColumn =
  | "totalSpendingEur"
  | "perCapitaEur"
  | "fiscalBalanceEur"
  | "population";

const TIER_LABEL_KEY: Record<TierId, MessageKey> = {
  state: "tierState",
  county: "tierCounty",
  municipality: "tierMunicipality",
  social_security: "tierSocialSecurity",
};

interface BudgetAtlasProps {
  locale: Locale;
}

export function BudgetAtlas({ locale }: BudgetAtlasProps) {
  const [activeTier, setActiveTier] = useState<TierId>("county");
  const [sortColumn, setSortColumn] = useState<SortColumn>("totalSpendingEur");
  const [descending, setDescending] = useState(true);
  const [query, setQuery] = useState("");
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);

  const tierSummary = getTierSummary(activeTier);
  const tierItems = getJurisdictionsByTier(activeTier);

  const handleSelectTier = (nextTier: TierId) => {
    setActiveTier(nextTier);
    setQuery("");
    // Strictly reset selection on tier change so cross-tier mixing is impossible.
    setSelectedSlugs([]);
  };

  const handleSort = (col: SortColumn) => {
    if (sortColumn === col) {
      setDescending((prev) => !prev);
    } else {
      setSortColumn(col);
      setDescending(true);
    }
  };

  const toggleCompareSlug = (slug: string) => {
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) {
        return prev.filter((s) => s !== slug);
      }
      if (prev.length >= MAX_COMPARE_PEERS) {
        return prev;
      }
      return [...prev, slug];
    });
  };

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? tierItems.filter((item) => {
          const nameEn = item.name.en.toLowerCase();
          const nameFi = item.name.fi.toLowerCase();
          const shortEn = item.shortName.en.toLowerCase();
          const shortFi = item.shortName.fi.toLowerCase();
          const code = item.officialCode.toLowerCase();
          return (
            nameEn.includes(q) ||
            nameFi.includes(q) ||
            shortEn.includes(q) ||
            shortFi.includes(q) ||
            code.includes(q)
          );
        })
      : tierItems;

    return [...filtered].sort((a, b) => {
      const diff = b[sortColumn] - a[sortColumn];
      return descending ? diff : -diff;
    });
  }, [tierItems, query, sortColumn, descending]);

  // Scales are computed strictly within the active tier (never mixed across tiers).
  const maxPerCapita = useMemo(
    () => Math.max(...tierItems.map((j) => j.perCapitaEur), 0),
    [tierItems],
  );
  const maxSpending = useMemo(
    () => Math.max(...tierItems.map((j) => j.totalSpendingEur), 0),
    [tierItems],
  );
  const maxPopulation = useMemo(
    () => Math.max(...tierItems.map((j) => j.population), 0),
    [tierItems],
  );
  const maxAbsBalance = useMemo(
    () => computeMaxAbs(tierItems.map((j) => j.fiscalBalanceEur)),
    [tierItems],
  );

  const canCompareMultiple = tierItems.length > 1;
  const SortIcon = descending ? ArrowDown : ArrowUp;

  const sortOptions: readonly { col: SortColumn; label: string }[] = [
    { col: "totalSpendingEur", label: t(locale, "colSpending") },
    { col: "perCapitaEur", label: t(locale, "colPerPerson") },
    { col: "fiscalBalanceEur", label: t(locale, "colBalance") },
    { col: "population", label: t(locale, "colPopulation") },
  ];

  const formatPrimaryMobileMetric = (j: JurisdictionBudget): string => {
    switch (sortColumn) {
      case "totalSpendingEur":
        return formatEur(j.totalSpendingEur, locale);
      case "perCapitaEur":
        return formatPerCapita(j.perCapitaEur, locale);
      case "fiscalBalanceEur":
        return formatEur(j.fiscalBalanceEur, locale, { signed: true });
      case "population":
        return formatPopulation(j.population, locale);
    }
  };

  return (
    <section
      id="atlas"
      aria-labelledby="atlas-heading"
      className="scroll-mt-20 border border-border bg-surface p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="atlas-heading"
          className="editorial-heading text-xl font-semibold text-ink sm:text-2xl"
        >
          {t(locale, "atlasHeading")}
        </h2>
        <span className="figures text-xs text-muted">
          {tierSummary.esaSectorCode} · {tierSummary.fiscalYear}
        </span>
      </div>

      {/* Strict 4-tier tabs */}
      <div
        role="tablist"
        aria-label={t(locale, "atlasTierLabel")}
        className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-b border-ink/20"
      >
        {TIER_ORDER.map((tierId) => {
          const summary = getTierSummary(tierId);
          const isActive = tierId === activeTier;
          return (
            <button
              key={tierId}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleSelectTier(tierId)}
              className={`-mb-px cursor-pointer border-b-2 pb-2.5 pt-1 text-sm font-medium transition-colors sm:text-base ${
                isActive
                  ? "border-finnish-blue text-finnish-blue"
                  : "border-transparent text-muted hover:text-ink"
              }`}
            >
              <span>{t(locale, TIER_LABEL_KEY[tierId])}</span>{" "}
              <span className="figures text-xs text-muted">
                {summary.entityCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* Per-tier summary metrics & sote / Helsinki comparability notes */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="inline-flex items-center gap-1.5 border border-finnish-blue/25 bg-finnish-blue-light px-2.5 py-1 text-xs font-medium text-finnish-blue">
          <span>{t(locale, "tierMedianLabel")}:</span>
          <strong className="figures font-semibold">
            {formatPerCapita(tierSummary.medianPerCapitaEur, locale)}
          </strong>
        </span>
        <span className="text-xs text-muted">
          {t(locale, "tierEsaTotalLabel")} ({tierSummary.esaSectorCode}):{" "}
          <strong className="figures font-medium text-ink">
            {formatEur(tierSummary.esaTotalSpendingEur, locale)}
          </strong>
        </span>
        <span className="text-xs text-muted">
          {t(locale, "atlasCenterZeroCaption")}
        </span>
      </div>

      {(activeTier === "county" || activeTier === "municipality") && (
        <div className="mt-3 space-y-1 border-l-2 border-finnish-blue bg-paper px-3 py-2 text-xs leading-5 text-muted">
          <p>{t(locale, "atlasSoteNoteShort")}</p>
          <p>{t(locale, "atlasHelsinkiNoteShort")}</p>
        </div>
      )}

      {/* Search + mobile sort + quick compare action bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {tierItems.length > 2 ? (
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(locale, "atlasSearchPlaceholder")}
              aria-label={t(locale, "atlasSearchPlaceholder")}
              className="w-full border border-border bg-paper py-1.5 pr-8 pl-8 text-sm text-ink placeholder:text-muted"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={t(locale, "atlasClearSearch")}
                className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-muted hover:text-ink"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        ) : (
          <div />
        )}

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-muted md:hidden">
            <span>{t(locale, "atlasSortBy")}</span>
            <select
              value={sortColumn}
              onChange={(e) => {
                setSortColumn(e.target.value as SortColumn);
                setDescending(true);
              }}
              className="border border-border bg-paper px-2 py-1 text-xs text-ink"
            >
              {sortOptions.map((opt) => (
                <option key={opt.col} value={opt.col}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {selectedSlugs.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border border-finnish-blue/30 bg-finnish-blue-light px-2.5 py-1 text-xs">
              <AppLink
                to={buildComparePath(locale, activeTier, selectedSlugs)}
                className="inline-flex items-center gap-1 font-semibold text-finnish-blue hover:underline"
              >
                <span>
                  {t(locale, "atlasCompareAction")} ({selectedSlugs.length})
                </span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </AppLink>
              <button
                type="button"
                onClick={() => setSelectedSlugs([])}
                className="cursor-pointer border-l border-finnish-blue/20 pl-2 text-muted hover:text-ink"
              >
                {t(locale, "atlasClearCompare")}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Desktop table */}
      <div className="mt-4 hidden md:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-ink/25 text-xs font-medium text-muted">
              <th scope="col" className="py-2.5 pr-3 text-left font-medium">
                {t(locale, "colJurisdiction")}
              </th>
              <th
                scope="col"
                aria-sort={
                  sortColumn === "totalSpendingEur"
                    ? descending
                      ? "descending"
                      : "ascending"
                    : undefined
                }
                className="py-2.5 px-3 text-right font-medium"
              >
                <button
                  type="button"
                  onClick={() => handleSort("totalSpendingEur")}
                  className={`inline-flex cursor-pointer items-center gap-1 hover:text-ink ${
                    sortColumn === "totalSpendingEur"
                      ? "font-semibold text-finnish-blue"
                      : ""
                  }`}
                >
                  {sortColumn === "totalSpendingEur" && (
                    <SortIcon className="size-3.5" aria-hidden="true" />
                  )}
                  {t(locale, "colSpending")}
                </button>
              </th>
              <th
                scope="col"
                aria-sort={
                  sortColumn === "perCapitaEur"
                    ? descending
                      ? "descending"
                      : "ascending"
                    : undefined
                }
                className="w-56 py-2.5 px-3 text-right font-medium"
              >
                <button
                  type="button"
                  onClick={() => handleSort("perCapitaEur")}
                  className={`inline-flex cursor-pointer items-center gap-1 hover:text-ink ${
                    sortColumn === "perCapitaEur"
                      ? "font-semibold text-finnish-blue"
                      : ""
                  }`}
                >
                  {sortColumn === "perCapitaEur" && (
                    <SortIcon className="size-3.5" aria-hidden="true" />
                  )}
                  {t(locale, "colPerPerson")}
                </button>
              </th>
              <th
                scope="col"
                aria-sort={
                  sortColumn === "fiscalBalanceEur"
                    ? descending
                      ? "descending"
                      : "ascending"
                    : undefined
                }
                className="w-60 py-2.5 px-3 text-right font-medium"
              >
                <button
                  type="button"
                  onClick={() => handleSort("fiscalBalanceEur")}
                  className={`inline-flex cursor-pointer items-center gap-1 hover:text-ink ${
                    sortColumn === "fiscalBalanceEur"
                      ? "font-semibold text-finnish-blue"
                      : ""
                  }`}
                >
                  {sortColumn === "fiscalBalanceEur" && (
                    <SortIcon className="size-3.5" aria-hidden="true" />
                  )}
                  {t(locale, "colBalance")}
                </button>
              </th>
              <th
                scope="col"
                aria-sort={
                  sortColumn === "population"
                    ? descending
                      ? "descending"
                      : "ascending"
                    : undefined
                }
                className="py-2.5 pl-3 text-right font-medium"
              >
                <button
                  type="button"
                  onClick={() => handleSort("population")}
                  className={`inline-flex cursor-pointer items-center gap-1 hover:text-ink ${
                    sortColumn === "population"
                      ? "font-semibold text-finnish-blue"
                      : ""
                  }`}
                >
                  {sortColumn === "population" && (
                    <SortIcon className="size-3.5" aria-hidden="true" />
                  )}
                  {t(locale, "colPopulation")}
                </button>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border">
            {filteredAndSorted.map((j) => {
              const checked = selectedSlugs.includes(j.slug);
              const balanceTone =
                j.fiscalBalanceEur > 0
                  ? "text-surplus"
                  : j.fiscalBalanceEur < 0
                    ? "text-deficit"
                    : "text-muted";
              return (
                <tr
                  key={j.id}
                  className="hover:bg-paper/80 transition-colors"
                >
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2.5">
                      {canCompareMultiple && (
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCompareSlug(j.slug)}
                          disabled={
                            !checked && selectedSlugs.length >= MAX_COMPARE_PEERS
                          }
                          aria-label={`${t(locale, "atlasSelectForCompare")}: ${getText(j.shortName, locale)}`}
                          className="size-3.5 shrink-0 accent-finnish-blue cursor-pointer"
                        />
                      )}
                      <AppLink
                        to={buildBudgetPath(locale, j.slug)}
                        className="group min-w-0 flex items-baseline gap-2"
                      >
                        <span className="font-medium text-ink group-hover:text-finnish-blue group-hover:underline truncate">
                          {getText(j.shortName, locale)}
                        </span>
                        <span className="figures shrink-0 text-[11px] text-muted">
                          {j.officialCode}
                        </span>
                      </AppLink>
                    </div>
                  </td>
                  <td className="figures py-2.5 px-3 text-right font-medium text-ink whitespace-nowrap">
                    {formatEur(j.totalSpendingEur, locale)}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1">
                        <PositiveBar
                          value={j.perCapitaEur}
                          maxValue={maxPerCapita}
                          medianValue={
                            tierItems.length > 1
                              ? tierSummary.medianPerCapitaEur
                              : undefined
                          }
                          heightClass="h-2"
                        />
                      </div>
                      <span className="figures w-24 shrink-0 text-right text-xs font-medium text-ink whitespace-nowrap">
                        {formatPerCapita(j.perCapitaEur, locale)}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1">
                        <DivergingBar
                          value={j.fiscalBalanceEur}
                          maxAbs={maxAbsBalance}
                          heightClass="h-2"
                        />
                      </div>
                      <span
                        className={`figures w-24 shrink-0 text-right text-xs font-medium whitespace-nowrap ${balanceTone}`}
                      >
                        {formatEur(j.fiscalBalanceEur, locale, { signed: true })}
                      </span>
                    </div>
                  </td>
                  <td className="figures py-2.5 pl-3 text-right text-xs text-muted whitespace-nowrap">
                    {formatPopulation(j.population, locale)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {filteredAndSorted.length === 0 && (
          <p className="py-8 text-center text-sm text-muted">
            {t(locale, "atlasNoMatches")}
          </p>
        )}
      </div>

      {/* Mobile card list (zero horizontal overflow at 390px) */}
      <div className="mt-4 divide-y divide-border md:hidden">
        {filteredAndSorted.map((j) => {
          const checked = selectedSlugs.includes(j.slug);
          const balanceTone =
            j.fiscalBalanceEur > 0
              ? "text-surplus"
              : j.fiscalBalanceEur < 0
                ? "text-deficit"
                : "text-muted";
          return (
            <div key={j.id} className="py-3">
              <div className="flex items-baseline justify-between gap-2">
                <div className="min-w-0 flex items-center gap-2">
                  {canCompareMultiple && (
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCompareSlug(j.slug)}
                      disabled={
                        !checked && selectedSlugs.length >= MAX_COMPARE_PEERS
                      }
                      aria-label={`${t(locale, "atlasSelectForCompare")}: ${getText(j.shortName, locale)}`}
                      className="size-3.5 shrink-0 accent-finnish-blue"
                    />
                  )}
                  <AppLink
                    to={buildBudgetPath(locale, j.slug)}
                    className="truncate text-sm font-medium text-ink hover:text-finnish-blue"
                  >
                    {getText(j.shortName, locale)}
                  </AppLink>
                </div>
                <span
                  className={`figures shrink-0 text-sm font-semibold ${
                    sortColumn === "fiscalBalanceEur" ? balanceTone : "text-ink"
                  }`}
                >
                  {formatPrimaryMobileMetric(j)}
                </span>
              </div>

              <div className="mt-1.5">
                {sortColumn === "fiscalBalanceEur" ? (
                  <DivergingBar
                    value={j.fiscalBalanceEur}
                    maxAbs={maxAbsBalance}
                    heightClass="h-2"
                  />
                ) : sortColumn === "perCapitaEur" ? (
                  <PositiveBar
                    value={j.perCapitaEur}
                    maxValue={maxPerCapita}
                    medianValue={
                      tierItems.length > 1
                        ? tierSummary.medianPerCapitaEur
                        : undefined
                    }
                    heightClass="h-2"
                  />
                ) : sortColumn === "population" ? (
                  <PositiveBar
                    value={j.population}
                    maxValue={maxPopulation}
                    heightClass="h-2"
                  />
                ) : (
                  <PositiveBar
                    value={j.totalSpendingEur}
                    maxValue={maxSpending}
                    heightClass="h-2"
                  />
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
                <span className="figures">
                  {formatEur(j.totalSpendingEur, locale)}
                </span>
                <span className="figures">
                  {formatPerCapita(j.perCapitaEur, locale)}
                </span>
                <span className={`figures ${balanceTone}`}>
                  {formatEur(j.fiscalBalanceEur, locale, { signed: true })}
                </span>
                <span className="figures">
                  {formatPopulation(j.population, locale)}
                </span>
              </div>
            </div>
          );
        })}

        {filteredAndSorted.length === 0 && (
          <p className="py-8 text-center text-sm text-muted">
            {t(locale, "atlasNoMatches")}
          </p>
        )}
      </div>
    </section>
  );
}
