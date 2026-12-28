import { useEffect, useMemo, useState } from "react";
import { Check, Code2, Link2, Plus, X } from "lucide-react";
import {
  TIER_ORDER,
  formatEur,
  formatPct,
  formatPerCapita,
  formatPopulation,
  getJurisdictionBySlug,
  getJurisdictionsByTier,
  getPeerRank,
  getText,
  getTierSummary,
  overview,
  type JurisdictionBudget,
  type Locale,
  type TierId,
} from "@/data";
import { t, type MessageKey } from "@/i18n/messages";
import { COMPARE_PRESETS, DEFAULT_COMPARE_SLUGS } from "@/lib/presets";
import {
  MAX_COMPARE_PEERS,
  buildAbsoluteCompareUrl,
  buildBudgetPath,
  buildComparePath,
  buildEmbedIframeCode,
  parseCompareSearch,
} from "@/lib/router";
import { computeMaxAbs } from "@/lib/scales";
import { DivergingBar, PositiveBar } from "@/components/DivergingBar";
import { AppLink, useRouter } from "@/components/RouterContext";

const TIER_LABEL_KEY: Record<TierId, MessageKey> = {
  state: "tierState",
  county: "tierCounty",
  municipality: "tierMunicipality",
  social_security: "tierSocialSecurity",
};

interface ComparePageProps {
  locale: Locale;
}

export function ComparePage({ locale }: ComparePageProps) {
  const { search, navigate } = useRouter();
  const parsed = useMemo(() => parseCompareSearch(search), [search]);

  const [tier, setTier] = useState<TierId>(parsed.tier);
  const [slugs, setSlugs] = useState<string[]>(parsed.slugs);
  const [rejectedNotice, setRejectedNotice] = useState<string[]>(
    parsed.rejectedSlugs,
  );
  const [balanceMode, setBalanceMode] = useState<"total" | "perCapita">("total");
  const [copiedTarget, setCopiedTarget] = useState<"link" | "embed" | null>(
    null,
  );

  // Sync state when URL search changes externally (e.g., browser back/forward or nav click).
  useEffect(() => {
    setTier(parsed.tier);
    setSlugs(parsed.slugs);
    if (parsed.rejectedSlugs.length > 0) {
      setRejectedNotice(parsed.rejectedSlugs);
    }
  }, [parsed.tier, parsed.slugs.join(","), parsed.rejectedSlugs.join(",")]);

  // Normalize canonical URL whenever tier/slugs are sanitized or updated.
  useEffect(() => {
    const canonicalPath = buildComparePath(locale, tier, slugs);
    const current = `/${locale}/compare${search}`;
    if (canonicalPath !== current) {
      navigate(canonicalPath, { replace: true });
    }
  }, [locale, tier, slugs, search, navigate]);

  const tierSummary = getTierSummary(tier);
  const tierPeers = getJurisdictionsByTier(tier);

  const selectedJurisdictions = useMemo(
    () =>
      slugs
        .map((s) => getJurisdictionBySlug(tier, s))
        .filter((j): j is JurisdictionBudget => j !== undefined),
    [tier, slugs],
  );

  const availableToAdd = useMemo(
    () => tierPeers.filter((p) => !slugs.includes(p.slug)),
    [tierPeers, slugs],
  );

  const handleTierChange = (nextTier: TierId) => {
    setTier(nextTier);
    setSlugs([...DEFAULT_COMPARE_SLUGS[nextTier]]);
    setRejectedNotice([]);
  };

  const handlePreset = (presetTier: TierId, presetSlugs: readonly string[]) => {
    setTier(presetTier);
    setSlugs([...presetSlugs]);
    setRejectedNotice([]);
  };

  const handleAddSlug = (slug: string) => {
    if (!slug || slugs.includes(slug) || slugs.length >= MAX_COMPARE_PEERS) {
      return;
    }
    setSlugs((prev) => [...prev, slug]);
    setRejectedNotice([]);
  };

  const handleRemoveSlug = (slug: string) => {
    if (slugs.length <= 1) return;
    setSlugs((prev) => prev.filter((s) => s !== slug));
    setRejectedNotice([]);
  };

  const copyText = async (target: "link" | "embed", value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((curr) => (curr === target ? null : curr));
      }, 2000);
    } catch {
      // Fallback for non-secure preview contexts
      const textarea = document.createElement("textarea");
      textarea.value = value;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((curr) => (curr === target ? null : curr));
      }, 2000);
    }
  };

  const shareUrl = buildAbsoluteCompareUrl(locale, tier, slugs);
  const embedCode = buildEmbedIframeCode(locale, tier, slugs);

  const maxPerCapita = Math.max(
    tierSummary.medianPerCapitaEur,
    ...selectedJurisdictions.map((j) => j.perCapitaEur),
    0,
  );

  const balanceValues = selectedJurisdictions.map((j) =>
    balanceMode === "total" ? j.fiscalBalanceEur : j.balancePerCapitaEur,
  );
  const maxAbsBalance = computeMaxAbs(balanceValues);

  const hasDebt = selectedJurisdictions.some((j) => j.grossDebtEur !== undefined);
  const hasMargin = selectedJurisdictions.some(
    (j) => j.annualMarginEur !== undefined,
  );
  const hasMixedMunicipalBasis =
    tier === "municipality" &&
    selectedJurisdictions.some((j) =>
      j.spendingBreakdown[0]?.code.startsWith("MC-"),
    ) &&
    selectedJurisdictions.some((j) =>
      j.spendingBreakdown[0]?.code.startsWith("M-"),
    );

  // Union of spending categories across selected peers for breakdown comparison
  const comparisonCategories = useMemo(() => {
    const map = new Map<
      string,
      { code: string; name: { en: string; fi: string }; totalAcross: number }
    >();
    for (const j of selectedJurisdictions) {
      for (const item of j.spendingBreakdown) {
        const existing = map.get(item.code);
        if (existing) {
          existing.totalAcross += item.amountEur;
        } else {
          map.set(item.code, {
            code: item.code,
            name: item.name,
            totalAcross: item.amountEur,
          });
        }
      }
    }
    return [...map.values()].sort((a, b) => b.totalAcross - a.totalAcross);
  }, [selectedJurisdictions]);

  // State multi-year comparison series when tier === "state"
  const stateYears = useMemo(
    () => [
      overview.stateActuals2024,
      overview.stateActuals2025,
      overview.stateBudget2026,
    ],
    [],
  );
  const maxStateBalanceAbs = computeMaxAbs(
    stateYears.map((s) => s.fiscalBalanceEur),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header + Journalist Share & Embed actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="editorial-heading text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {t(locale, "compareTitle")}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => copyText("link", shareUrl)}
            className="inline-flex cursor-pointer items-center gap-1.5 border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-finnish-blue hover:text-finnish-blue transition-colors"
          >
            {copiedTarget === "link" ? (
              <Check className="size-3.5 text-surplus" aria-hidden="true" />
            ) : (
              <Link2 className="size-3.5" aria-hidden="true" />
            )}
            <span>
              {copiedTarget === "link"
                ? t(locale, "compareCopied")
                : t(locale, "compareCopyLink")}
            </span>
          </button>

          <button
            type="button"
            onClick={() => copyText("embed", embedCode)}
            className="inline-flex cursor-pointer items-center gap-1.5 border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-finnish-blue hover:text-finnish-blue transition-colors"
          >
            {copiedTarget === "embed" ? (
              <Check className="size-3.5 text-surplus" aria-hidden="true" />
            ) : (
              <Code2 className="size-3.5" aria-hidden="true" />
            )}
            <span>
              {copiedTarget === "embed"
                ? t(locale, "compareCopied")
                : t(locale, "compareCopyEmbed")}
            </span>
          </button>
        </div>
      </div>

      {/* Presets + Tier Lock Control Card */}
      <section className="border border-border bg-surface p-4 sm:p-5 space-y-4">
        {/* One-click Finnish Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted mr-1">
            {t(locale, "comparePresetsLabel")}:
          </span>
          {COMPARE_PRESETS.map((preset) => {
            const isActivePreset =
              tier === preset.tier &&
              slugs.length === preset.slugs.length &&
              preset.slugs.every((s, idx) => slugs[idx] === s);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handlePreset(preset.tier, preset.slugs)}
                className={`cursor-pointer border px-2.5 py-1 text-xs font-medium transition-colors ${
                  isActivePreset
                    ? "border-finnish-blue bg-finnish-blue text-white"
                    : "border-border bg-paper text-ink hover:border-finnish-blue hover:text-finnish-blue"
                }`}
              >
                {t(locale, preset.labelKey)}
              </button>
            );
          })}
        </div>

        {/* Strict Tier Tabs */}
        <div
          role="tablist"
          aria-label={t(locale, "atlasTierLabel")}
          className="flex flex-wrap gap-x-5 gap-y-1 border-b border-ink/20"
        >
          {TIER_ORDER.map((tierId) => {
            const summary = getTierSummary(tierId);
            const active = tierId === tier;
            return (
              <button
                key={tierId}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleTierChange(tierId)}
                className={`-mb-px cursor-pointer border-b-2 pb-2 pt-1 text-sm font-medium transition-colors ${
                  active
                    ? "border-finnish-blue text-finnish-blue"
                    : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {t(locale, TIER_LABEL_KEY[tierId])}{" "}
                <span className="figures text-xs text-muted">
                  {summary.entityCount}
                </span>
              </button>
            );
          })}
        </div>

        {rejectedNotice.length > 0 && (
          <div className="flex items-center justify-between gap-2 border-l-2 border-deficit bg-deficit-soft px-3 py-2 text-xs text-deficit">
            <span>
              {t(locale, "compareCrossTierNotice")}{" "}
              <code className="font-mono">{rejectedNotice.join(", ")}</code>
            </span>
            <button
              type="button"
              onClick={() => setRejectedNotice([])}
              aria-label={t(locale, "atlasClearSearch")}
              className="cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {/* Active Peer Chips + Same-tier Picker */}
        {tierPeers.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            {selectedJurisdictions.map((j) => (
              <span
                key={j.id}
                className="inline-flex items-center gap-1.5 border border-finnish-blue/30 bg-finnish-blue-light px-2.5 py-1 text-xs font-medium text-finnish-blue"
              >
                <AppLink
                  to={buildBudgetPath(locale, j.slug)}
                  className="hover:underline"
                >
                  {getText(j.shortName, locale)}
                </AppLink>
                {selectedJurisdictions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveSlug(j.slug)}
                    aria-label={`${t(locale, "compareRemovePeer")} ${getText(j.shortName, locale)}`}
                    className="cursor-pointer text-finnish-blue/70 hover:text-finnish-blue"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </span>
            ))}

            {availableToAdd.length > 0 && slugs.length < MAX_COMPARE_PEERS ? (
              <label className="inline-flex items-center gap-1 border border-border bg-paper px-2 py-1 text-xs text-muted">
                <Plus className="size-3.5" aria-hidden="true" />
                <select
                  value=""
                  aria-label={t(locale, "compareAddPeer")}
                  onChange={(e) => handleAddSlug(e.target.value)}
                  className="cursor-pointer bg-transparent pr-1 text-xs text-ink focus:outline-none"
                >
                  <option value="">{t(locale, "compareAddPeer")}...</option>
                  {availableToAdd.map((peer) => (
                    <option key={peer.id} value={peer.slug}>
                      {getText(peer.shortName, locale)} ({peer.officialCode})
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              slugs.length >= MAX_COMPARE_PEERS && (
                <span className="text-xs text-muted">
                  {t(locale, "compareMaxReached")}
                </span>
              )
            )}
          </div>
        )}
      </section>

      {/* State tier special view: 2024 Actuals vs 2025 Actuals vs 2026 Budget */}
      {tier === "state" ? (
        <section className="space-y-6">
          <div className="border border-border bg-surface p-4 sm:p-6">
            <h2 className="editorial-heading text-xl font-semibold text-ink">
              {t(locale, "compareStateYearsHeading")}
            </h2>
            <p className="mt-1 text-xs text-muted sm:text-sm">
              {t(locale, "compareStateYearsNote")}
            </p>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-ink/25 text-xs font-medium text-muted">
                    <th scope="col" className="py-2 pr-3 text-left font-medium">
                      {t(locale, "colJurisdiction")}
                    </th>
                    <th scope="col" className="py-2 px-3 text-right font-medium">
                      {t(locale, "kpiSpending")}
                    </th>
                    <th scope="col" className="py-2 px-3 text-right font-medium">
                      {t(locale, "kpiRevenue")}
                    </th>
                    <th scope="col" className="w-48 py-2 px-3 text-right font-medium">
                      {t(locale, "colBalance")}
                    </th>
                    <th scope="col" className="py-2 pl-3 text-right font-medium">
                      {t(locale, "kpiDebtInterest")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {stateYears.map((sy) => (
                    <tr key={sy.fiscalYear}>
                      <td className="py-2.5 pr-3 font-medium text-ink">
                        {sy.fiscalYear}{" "}
                        <span className="text-xs font-normal text-muted">
                          {sy.kind === "budget"
                            ? t(locale, "kindBudget")
                            : t(locale, "kindActual")}
                        </span>
                      </td>
                      <td className="figures py-2.5 px-3 text-right font-medium">
                        {formatEur(sy.totalSpendingEur, locale)}
                      </td>
                      <td className="figures py-2.5 px-3 text-right text-muted">
                        {formatEur(sy.totalRevenueExclBorrowingEur, locale)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1">
                            <DivergingBar
                              value={sy.fiscalBalanceEur}
                              maxAbs={maxStateBalanceAbs}
                              heightClass="h-2"
                            />
                          </div>
                          <span
                            className={`figures w-20 shrink-0 text-right text-xs font-medium ${
                              sy.fiscalBalanceEur >= 0
                                ? "text-surplus"
                                : "text-deficit"
                            }`}
                          >
                            {formatEur(sy.fiscalBalanceEur, locale, {
                              signed: true,
                            })}
                          </span>
                        </div>
                      </td>
                      <td className="figures py-2.5 pl-3 text-right text-amber-accent font-medium">
                        {formatEur(sy.debtInterestEur, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="border border-border bg-surface p-4 sm:p-6">
            <h2 className="editorial-heading text-lg font-semibold text-ink">
              {t(locale, "compareBreakdownHeading")}
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-ink/25 text-xs font-medium text-muted">
                    <th scope="col" className="py-2 pr-3 text-left font-medium">
                      {t(locale, "compareCategoryCol")}
                    </th>
                    {stateYears.map((sy) => (
                      <th
                        key={sy.fiscalYear}
                        scope="col"
                        className="figures py-2 px-3 text-right font-medium"
                      >
                        {sy.fiscalYear}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {overview.stateActuals2025.ministries.map((m) => (
                    <tr key={m.code}>
                      <td className="py-2 pr-3 text-ink">
                        <span className="figures mr-2 text-xs text-muted">
                          {m.code}
                        </span>
                        {getText(m.name, locale)}
                      </td>
                      {stateYears.map((sy) => {
                        const match = sy.ministries.find(
                          (item) => item.code === m.code,
                        );
                        return (
                          <td
                            key={sy.fiscalYear}
                            className="figures py-2 px-3 text-right whitespace-nowrap"
                          >
                            {match ? (
                              <span>
                                <strong className="font-medium text-ink">
                                  {formatEur(match.amountEur, locale)}
                                </strong>{" "}
                                <span className="text-xs text-muted">
                                  ({formatPct(match.sharePct, locale)})
                                </span>
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* Visual Bars: Per-capita (zero-anchored + tier median) & Balance (diverging center-zero) */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Per-capita comparison */}
            <div className="border border-border bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
                <h2 className="editorial-heading text-lg font-semibold text-ink">
                  {t(locale, "comparePerCapitaHeading")}
                </h2>
                <span className="inline-flex items-center gap-1 border border-finnish-blue/25 bg-finnish-blue-light px-2 py-0.5 text-xs font-medium text-finnish-blue">
                  <span>{t(locale, "tierMedianLabel")}:</span>
                  <strong className="figures">
                    {formatPerCapita(tierSummary.medianPerCapitaEur, locale)}
                  </strong>
                </span>
              </div>

              <div className="mt-4 space-y-3.5">
                {selectedJurisdictions.map((j) => (
                  <div key={j.id}>
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                      <AppLink
                        to={buildBudgetPath(locale, j.slug)}
                        className="truncate font-medium text-ink hover:text-finnish-blue hover:underline"
                      >
                        {getText(j.shortName, locale)}
                      </AppLink>
                      <span className="figures shrink-0 font-semibold text-ink">
                        {formatPerCapita(j.perCapitaEur, locale)}
                      </span>
                    </div>
                    <PositiveBar
                      value={j.perCapitaEur}
                      maxValue={maxPerCapita}
                      medianValue={tierSummary.medianPerCapitaEur}
                      heightClass="h-3"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Fiscal balance diverging center-zero comparison */}
            <div className="border border-border bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <h2 className="editorial-heading text-lg font-semibold text-ink">
                  {t(locale, "compareBalanceHeading")}
                </h2>
                <div className="inline-flex border border-border bg-paper p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setBalanceMode("total")}
                    className={`cursor-pointer px-2 py-0.5 font-medium ${
                      balanceMode === "total"
                        ? "bg-finnish-blue text-white"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {t(locale, "compareBalanceModeTotal")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBalanceMode("perCapita")}
                    className={`cursor-pointer px-2 py-0.5 font-medium ${
                      balanceMode === "perCapita"
                        ? "bg-finnish-blue text-white"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {t(locale, "compareBalanceModePerCapita")}
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-3.5">
                {selectedJurisdictions.map((j) => {
                  const val =
                    balanceMode === "total"
                      ? j.fiscalBalanceEur
                      : j.balancePerCapitaEur;
                  const tone =
                    val > 0
                      ? "text-surplus"
                      : val < 0
                        ? "text-deficit"
                        : "text-muted";
                  return (
                    <div key={j.id}>
                      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                        <AppLink
                          to={buildBudgetPath(locale, j.slug)}
                          className="truncate font-medium text-ink hover:text-finnish-blue hover:underline"
                        >
                          {getText(j.shortName, locale)}
                        </AppLink>
                        <span className={`figures shrink-0 font-semibold ${tone}`}>
                          {balanceMode === "total"
                            ? formatEur(val, locale, { signed: true })
                            : formatPerCapita(val, locale, { signed: true })}
                        </span>
                      </div>
                      <DivergingBar
                        value={val}
                        maxAbs={maxAbsBalance}
                        heightClass="h-3"
                      />
                    </div>
                  );
                })}
              </div>

              <p className="mt-3 text-[11px] text-muted">
                {t(locale, "atlasCenterZeroCaption")}
              </p>
            </div>
          </section>

          {/* Side-by-side KPI table */}
          <section className="border border-border bg-surface p-4 sm:p-5">
            <h2 className="editorial-heading text-lg font-semibold text-ink">
              {t(locale, "compareKpiTableHeading")}
            </h2>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-ink/25 text-xs font-medium text-muted">
                    <th scope="col" className="py-2 pr-3 text-left font-medium">
                      {t(locale, "colJurisdiction")}
                    </th>
                    <th scope="col" className="py-2 px-2.5 text-right font-medium">
                      {t(locale, "kpiSpending")}
                    </th>
                    <th scope="col" className="py-2 px-2.5 text-right font-medium">
                      {t(locale, "kpiRevenue")}
                    </th>
                    <th scope="col" className="py-2 px-2.5 text-right font-medium">
                      {t(locale, "colBalance")}
                    </th>
                    <th scope="col" className="py-2 px-2.5 text-right font-medium">
                      {t(locale, "colPerPerson")}
                    </th>
                    {hasMargin && (
                      <th
                        scope="col"
                        className="py-2 px-2.5 text-right font-medium"
                      >
                        {t(locale, "kpiAnnualMargin")}
                      </th>
                    )}
                    {hasDebt && (
                      <th
                        scope="col"
                        className="py-2 px-2.5 text-right font-medium"
                      >
                        {t(locale, "kpiGrossDebt")}
                      </th>
                    )}
                    <th scope="col" className="py-2 px-2.5 text-right font-medium">
                      {t(locale, "colPopulation")}
                    </th>
                    <th scope="col" className="py-2 pl-2.5 text-right font-medium">
                      {t(locale, "compareRankCol")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {selectedJurisdictions.map((j) => {
                    const rank = getPeerRank(j, "perCapitaEur");
                    const balTone =
                      j.fiscalBalanceEur > 0
                        ? "text-surplus"
                        : j.fiscalBalanceEur < 0
                          ? "text-deficit"
                          : "text-muted";
                    return (
                      <tr key={j.id}>
                        <td className="py-2.5 pr-3 font-medium">
                          <AppLink
                            to={buildBudgetPath(locale, j.slug)}
                            className="text-ink hover:text-finnish-blue hover:underline"
                          >
                            {getText(j.shortName, locale)}
                          </AppLink>
                        </td>
                        <td className="figures py-2.5 px-2.5 text-right font-medium whitespace-nowrap">
                          {formatEur(j.totalSpendingEur, locale)}
                        </td>
                        <td className="figures py-2.5 px-2.5 text-right text-muted whitespace-nowrap">
                          {formatEur(j.totalRevenueEur, locale)}
                        </td>
                        <td
                          className={`figures py-2.5 px-2.5 text-right font-medium whitespace-nowrap ${balTone}`}
                        >
                          {formatEur(j.fiscalBalanceEur, locale, {
                            signed: true,
                          })}
                        </td>
                        <td className="figures py-2.5 px-2.5 text-right font-semibold whitespace-nowrap">
                          {formatPerCapita(j.perCapitaEur, locale)}
                        </td>
                        {hasMargin && (
                          <td className="figures py-2.5 px-2.5 text-right text-muted whitespace-nowrap">
                            {j.annualMarginEur !== undefined
                              ? formatEur(j.annualMarginEur, locale, {
                                  signed: true,
                                })
                              : "—"}
                          </td>
                        )}
                        {hasDebt && (
                          <td className="figures py-2.5 px-2.5 text-right text-muted whitespace-nowrap">
                            {j.grossDebtEur !== undefined
                              ? formatEur(j.grossDebtEur, locale)
                              : "—"}
                          </td>
                        )}
                        <td className="figures py-2.5 px-2.5 text-right text-muted whitespace-nowrap">
                          {formatPopulation(j.population, locale)}
                        </td>
                        <td className="figures py-2.5 pl-2.5 text-right text-xs text-muted whitespace-nowrap">
                          #{rank.rank} {t(locale, "detailRankOf")} {rank.total}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Category breakdown comparison */}
          <section className="border border-border bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="editorial-heading text-lg font-semibold text-ink">
                {t(locale, "compareBreakdownHeading")}
              </h2>
              <span className="text-xs text-muted">
                {t(locale, "compareShareLabel")} · {t(locale, "colPerPerson")}
              </span>
            </div>

            {hasMixedMunicipalBasis && (
              <p className="mt-2 border-l-2 border-finnish-blue bg-paper px-3 py-1.5 text-xs text-muted">
                {t(locale, "compareKajaaniMixedNote")}
              </p>
            )}

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-ink/25 text-xs font-medium text-muted">
                    <th scope="col" className="py-2 pr-3 text-left font-medium">
                      {t(locale, "compareCategoryCol")}
                    </th>
                    {selectedJurisdictions.map((j) => (
                      <th
                        key={j.id}
                        scope="col"
                        className="py-2 px-3 text-right font-medium"
                      >
                        {getText(j.shortName, locale)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {comparisonCategories.map((cat) => (
                    <tr key={cat.code}>
                      <td className="py-2 pr-3 text-ink">
                        <span className="figures mr-2 text-xs text-muted">
                          {cat.code}
                        </span>
                        {getText(cat.name, locale)}
                      </td>
                      {selectedJurisdictions.map((j) => {
                        const match = j.spendingBreakdown.find(
                          (item) => item.code === cat.code,
                        );
                        return (
                          <td
                            key={j.id}
                            className="figures py-2 px-3 text-right whitespace-nowrap"
                          >
                            {match ? (
                              <div>
                                <div className="font-medium text-ink">
                                  {formatPct(match.sharePct, locale)}
                                </div>
                                <div className="text-[11px] text-muted">
                                  {formatPerCapita(match.perCapitaEur, locale)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
