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
import { buildAtlasCsv } from "@/lib/csv";
import {
  MAX_COMPARE_PEERS,
  buildBudgetPath,
  buildComparePath,
} from "@/lib/router";
import { computeMaxAbs } from "@/lib/scales";
import { DivergingBar, PositiveBar } from "./DivergingBar";
import { DownloadButton } from "./DownloadButton";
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

  const renderSortButton = (col: SortColumn, label: string) => {
    const isActive = sortColumn === col;
    return (
      <button
        type="button"
        onClick={() => handleSort(col)}
        className={`group inline-flex cursor-pointer items-center justify-end gap-1 py-2.5 text-right whitespace-nowrap transition-colors ${
          isActive
            ? "font-semibold text-finnish-blue"
            : "font-medium text-muted hover:text-ink"
        }`}
      >
        {isActive ? (
          <SortIcon
            className="size-3.5 shrink-0 text-finnish-blue"
            aria-hidden="true"
          />
        ) : (
          <ArrowDown
            className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-45"
            aria-hidden="true"
          />
        )}
        <span>{label}</span>
      </button>
    );
  };

  return (
    <section
      id="atlas"
      aria-labelledby="atlas-heading"
      className="fs-card scroll-mt-20 p-4 sm:p-6"
    >
      {/* Editorial header + commanding tier total */}
      <div className="flex flex-col gap-4 pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id="atlas-heading" className="fs-display text-xl sm:text-2xl">
              {t(locale, "atlasHeading")}
            </h2>
            <span className="fs-pill fs-mono-code text-muted">
              {tierSummary.esaSectorCode} · {tierSummary.fiscalYear}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <span className="fs-display-figure text-3xl text-ink sm:text-4xl">
              {formatEur(tierSummary.esaTotalSpendingEur, locale)}
            </span>
            <span className="text-sm text-muted">
              {t(locale, "tierEsaTotalLabel")} ·{" "}
              <strong className="font-medium text-ink">
                {getText(tierSummary.shortName, locale)}
              </strong>
            </span>
            <span className="fs-pill fs-pill-blue">
              <span>{t(locale, "tierMedianLabel")}:</span>
              <strong className="figures font-semibold">
                {formatPerCapita(tierSummary.medianPerCapitaEur, locale)}
              </strong>
            </span>
          </div>
        </div>

        {(activeTier === "county" || activeTier === "municipality") && (
          <div className="fs-callout max-w-xl space-y-1">
            <p>{t(locale, "atlasSoteNoteShort")}</p>
            <p>{t(locale, "atlasHelsinkiNoteShort")}</p>
          </div>
        )}
      </div>

      {/* Strict 4-tier tab bar */}
      <div
        role="tablist"
        aria-label={t(locale, "atlasTierLabel")}
        className="fs-tab-bar"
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
              className="fs-tab"
            >
              <span>{t(locale, TIER_LABEL_KEY[tierId])}</span>
              <span
                className={`figures rounded-[2px] px-1.5 py-0.5 text-[11px] leading-none ${
                  isActive
                    ? "bg-finnish-blue-light font-semibold text-finnish-blue"
                    : "bg-paper-subtle text-subtle"
                }`}
              >
                {summary.entityCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search + center-zero legend + compare selection toolbar */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          {tierItems.length > 2 && (
            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(locale, "atlasSearchPlaceholder")}
                aria-label={t(locale, "atlasSearchPlaceholder")}
                className="fs-input w-full py-1.5 pr-8 pl-8 text-sm"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={t(locale, "atlasClearSearch")}
                  className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-subtle hover:text-ink"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          )}

          <span className="hidden items-center gap-2 text-xs text-muted lg:inline-flex">
            <span
              aria-hidden="true"
              className="inline-flex items-center gap-1"
            >
              <span className="inline-block size-2 rounded-[1px] bg-deficit" />
              <span className="inline-block size-2 rounded-[1px] bg-surplus" />
            </span>
            <span>{t(locale, "atlasCenterZeroCaption")}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
          <label className="flex items-center gap-2 text-xs text-muted md:hidden">
            <span>{t(locale, "atlasSortBy")}</span>
            <select
              value={sortColumn}
              onChange={(e) => {
                setSortColumn(e.target.value as SortColumn);
                setDescending(true);
              }}
              className="fs-input px-2 py-1 text-xs"
            >
              {sortOptions.map((opt) => (
                <option key={opt.col} value={opt.col}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <DownloadButton
            label={t(locale, "downloadCsv")}
            filename={`finlandspends-${activeTier}-2025.csv`}
            mimeType="text/csv;charset=utf-8;"
            getContent={() => buildAtlasCsv(activeTier, filteredAndSorted, locale)}
            compact
          />

          {selectedSlugs.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <AppLink
                to={buildComparePath(locale, activeTier, selectedSlugs)}
                className="fs-btn-primary py-1.5 text-xs"
              >
                <span>
                  {t(locale, "atlasCompareAction")} ({selectedSlugs.length})
                </span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </AppLink>
              <button
                type="button"
                onClick={() => setSelectedSlugs([])}
                className="fs-btn-secondary py-1.5 text-xs text-muted"
              >
                {t(locale, "atlasClearCompare")}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Desktop editorial table */}
      <div className="mt-4 hidden md:block">
        <table className="fs-table">
          <thead>
            <tr>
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
                className="px-3 text-right"
              >
                {renderSortButton("totalSpendingEur", t(locale, "colSpending"))}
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
                className="w-60 px-3 text-right"
              >
                {renderSortButton("perCapitaEur", t(locale, "colPerPerson"))}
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
                className="w-64 px-3 text-right"
              >
                {renderSortButton("fiscalBalanceEur", t(locale, "colBalance"))}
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
                className="pl-3 text-right"
              >
                {renderSortButton("population", t(locale, "colPopulation"))}
              </th>
            </tr>
          </thead>

          <tbody>
            {filteredAndSorted.map((j) => {
              const checked = selectedSlugs.includes(j.slug);
              const isSpendingSorted = sortColumn === "totalSpendingEur";
              const isPerCapitaSorted = sortColumn === "perCapitaEur";
              const isPopulationSorted = sortColumn === "population";

              return (
                <tr
                  key={j.id}
                  className={
                    checked
                      ? "bg-finnish-blue-light/55 hover:bg-finnish-blue-light/75!"
                      : undefined
                  }
                >
                  <td className="py-3 pr-3">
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
                          className="size-4 shrink-0 cursor-pointer rounded-[2px] border-border-strong accent-finnish-blue disabled:cursor-not-allowed disabled:opacity-40"
                        />
                      )}
                      <AppLink
                        to={buildBudgetPath(locale, j.slug)}
                        className="group flex min-w-0 items-baseline gap-2"
                      >
                        <span className="truncate font-medium text-ink transition-colors group-hover:text-finnish-blue group-hover:underline">
                          {getText(j.shortName, locale)}
                        </span>
                        <span className="fs-mono-code shrink-0 text-subtle">
                          {j.officialCode}
                        </span>
                      </AppLink>
                    </div>
                  </td>
                  <td
                    className={`figures py-3 px-3 text-right whitespace-nowrap ${
                      isSpendingSorted
                        ? "font-semibold text-ink"
                        : "font-medium text-muted"
                    }`}
                  >
                    {formatEur(j.totalSpendingEur, locale)}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-3">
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
                      <span
                        className={`figures w-20 shrink-0 text-right text-xs whitespace-nowrap ${
                          isPerCapitaSorted
                            ? "font-semibold text-ink"
                            : "font-medium text-muted"
                        }`}
                      >
                        {formatPerCapita(j.perCapitaEur, locale)}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <DivergingBar
                      value={j.fiscalBalanceEur}
                      maxAbs={maxAbsBalance}
                      heightClass="h-2"
                      valueLabel={formatEur(j.fiscalBalanceEur, locale, {
                        signed: true,
                      })}
                    />
                  </td>
                  <td
                    className={`figures py-3 pl-3 text-right text-xs whitespace-nowrap ${
                      isPopulationSorted
                        ? "font-semibold text-ink"
                        : "text-muted"
                    }`}
                  >
                    {formatPopulation(j.population, locale)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {filteredAndSorted.length === 0 && (
          <p className="py-10 text-center text-sm text-muted">
            {t(locale, "atlasNoMatches")}
          </p>
        )}
      </div>

      {/* Mobile card list (zero horizontal overflow at 390px) */}
      <div className="mt-4 divide-y divide-border md:hidden">
        {filteredAndSorted.map((j) => {
          const checked = selectedSlugs.includes(j.slug);
          const balanceBadgeClass =
            j.fiscalBalanceEur > 0
              ? "fs-balance-pos"
              : j.fiscalBalanceEur < 0
                ? "fs-balance-neg"
                : "fs-balance-zero";

          return (
            <div
              key={j.id}
              className={`py-3.5 transition-colors ${
                checked ? "-mx-2 rounded-[2px] bg-finnish-blue-light/55 px-2" : ""
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  {canCompareMultiple && (
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCompareSlug(j.slug)}
                      disabled={
                        !checked && selectedSlugs.length >= MAX_COMPARE_PEERS
                      }
                      aria-label={`${t(locale, "atlasSelectForCompare")}: ${getText(j.shortName, locale)}`}
                      className="size-4 shrink-0 rounded-[2px] accent-finnish-blue"
                    />
                  )}
                  <AppLink
                    to={buildBudgetPath(locale, j.slug)}
                    className="min-w-0 truncate text-sm font-semibold text-ink hover:text-finnish-blue"
                  >
                    {getText(j.shortName, locale)}
                  </AppLink>
                  <span className="fs-mono-code shrink-0 text-subtle">
                    {j.officialCode}
                  </span>
                </div>
                <span
                  className={`figures shrink-0 text-sm ${
                    sortColumn === "fiscalBalanceEur"
                      ? `${balanceBadgeClass} text-xs`
                      : "font-semibold text-ink"
                  }`}
                >
                  {formatPrimaryMobileMetric(j)}
                </span>
              </div>

              <div className="mt-2">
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

              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                <span className="figures font-medium text-ink">
                  {formatEur(j.totalSpendingEur, locale)}
                </span>
                <span className="figures">
                  {formatPerCapita(j.perCapitaEur, locale)}
                </span>
                <span
                  className={`figures font-medium ${
                    j.fiscalBalanceEur > 0
                      ? "text-surplus"
                      : j.fiscalBalanceEur < 0
                        ? "text-deficit"
                        : "text-muted"
                  }`}
                >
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
          <p className="py-10 text-center text-sm text-muted">
            {t(locale, "atlasNoMatches")}
          </p>
        )}
      </div>
    </section>
  );
}
