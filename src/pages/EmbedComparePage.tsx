import { useMemo } from "react";
import { ExternalLink } from "lucide-react";
import {
  formatEur,
  formatPerCapita,
  getJurisdictionBySlug,
  getText,
  getTierSummary,
  overview,
  type JurisdictionBudget,
  type Locale,
} from "@/data";
import { t } from "@/i18n/messages";
import { buildAbsoluteCompareUrl, parseCompareSearch } from "@/lib/router";
import { computeMaxAbs } from "@/lib/scales";
import { DivergingBar, PositiveBar } from "@/components/DivergingBar";
import { useRouter } from "@/components/RouterContext";

interface EmbedComparePageProps {
  locale: Locale;
}

/**
 * Chromeless comparison widget for journalist iframe embeds.
 * Zero top nav, zero footer clutter, single attribution link back to finlandspends.com.
 */
export function EmbedComparePage({ locale }: EmbedComparePageProps) {
  const { search } = useRouter();
  const parsed = useMemo(() => parseCompareSearch(search), [search]);

  const tierSummary = getTierSummary(parsed.tier);
  const selected = useMemo(
    () =>
      parsed.slugs
        .map((s) => getJurisdictionBySlug(parsed.tier, s))
        .filter((j): j is JurisdictionBudget => j !== undefined),
    [parsed.tier, parsed.slugs],
  );

  const compareUrl = buildAbsoluteCompareUrl(locale, parsed.tier, parsed.slugs);

  const hasMeaningfulMedian = tierSummary.entityCount > 2;
  const maxPerCapita = Math.max(
    hasMeaningfulMedian ? tierSummary.medianPerCapitaEur : 0,
    ...selected.map((j) => j.perCapitaEur),
    0,
  );
  const maxAbsBalance = computeMaxAbs(selected.map((j) => j.fiscalBalanceEur));

  const stateYears = [
    overview.stateActuals2024,
    overview.stateActuals2025,
    overview.stateBudget2026,
  ];
  const maxStateSpend = Math.max(...stateYears.map((s) => s.totalSpendingEur), 0);
  const maxStateAbsBalance = computeMaxAbs(
    stateYears.map((s) => s.fiscalBalanceEur),
  );

  return (
    <div className="min-h-screen bg-surface p-4 text-ink">
      <div className="mx-auto max-w-2xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2.5">
          <div className="flex items-baseline gap-2">
            <h1 className="editorial-heading text-base font-semibold text-ink">
              {getText(tierSummary.name, locale)}
            </h1>
            <span className="figures text-xs text-muted">
              {tierSummary.fiscalYear}
            </span>
          </div>
          {hasMeaningfulMedian && (
            <span className="inline-flex items-center gap-1 border border-finnish-blue/25 bg-finnish-blue-light px-2 py-0.5 text-[11px] font-medium text-finnish-blue">
              <span>{t(locale, "tierMedianLabel")}:</span>
              <strong className="figures">
                {formatPerCapita(tierSummary.medianPerCapitaEur, locale)}
              </strong>
            </span>
          )}
        </div>

        {parsed.tier === "state" ? (
          <div className="mt-3 space-y-3">
            {stateYears.map((sy) => (
              <div key={sy.fiscalYear} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-ink">
                    {sy.fiscalYear} ·{" "}
                    <span className="font-normal text-muted">
                      {sy.kind === "budget"
                        ? t(locale, "kindBudget")
                        : t(locale, "kindActual")}
                    </span>
                  </span>
                  <div className="figures flex items-baseline gap-3">
                    <span className="font-semibold text-ink">
                      {formatEur(sy.totalSpendingEur, locale)}
                    </span>
                    <span
                      className={`font-medium ${
                        sy.fiscalBalanceEur >= 0 ? "text-surplus" : "text-deficit"
                      }`}
                    >
                      {formatEur(sy.fiscalBalanceEur, locale, { signed: true })}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <PositiveBar
                    value={sy.totalSpendingEur}
                    maxValue={maxStateSpend}
                    heightClass="h-2"
                  />
                  <DivergingBar
                    value={sy.fiscalBalanceEur}
                    maxAbs={maxStateAbsBalance}
                    heightClass="h-2"
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-2 gap-3 text-[11px] font-medium text-muted">
              <div className="flex items-baseline justify-between gap-2">
                <span>{t(locale, "colJurisdiction")}</span>
                <span>{t(locale, "colPerPerson")}</span>
              </div>
              <div className="text-right">{t(locale, "colBalance")}</div>
            </div>

            {selected.map((j) => {
              const balTone =
                j.fiscalBalanceEur > 0
                  ? "text-surplus"
                  : j.fiscalBalanceEur < 0
                    ? "text-deficit"
                    : "text-muted";
              return (
                <div
                  key={j.id}
                  className="space-y-1 border-t border-border/60 pt-2 first:border-t-0 first:pt-0"
                >
                  <div className="grid grid-cols-2 items-baseline gap-3 text-xs">
                    <div className="flex items-baseline justify-between gap-2 min-w-0">
                      <span className="truncate font-medium text-ink">
                        {getText(j.shortName, locale)}
                      </span>
                      <span className="figures shrink-0 font-semibold text-ink">
                        {formatPerCapita(j.perCapitaEur, locale, {
                          includeUnit: false,
                        })}
                      </span>
                    </div>
                    <div
                      className={`figures text-right font-medium ${balTone}`}
                    >
                      {formatEur(j.fiscalBalanceEur, locale, { signed: true })}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <PositiveBar
                      value={j.perCapitaEur}
                      maxValue={maxPerCapita}
                      medianValue={
                        hasMeaningfulMedian
                          ? tierSummary.medianPerCapitaEur
                          : undefined
                      }
                      heightClass="h-2"
                    />
                    <DivergingBar
                      value={j.fiscalBalanceEur}
                      maxAbs={maxAbsBalance}
                      heightClass="h-2"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-2.5 text-[11px] text-muted">
          <span>{t(locale, "embedSourcesShort")}</span>
          <a
            href={compareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-finnish-blue hover:underline"
          >
            <span>{t(locale, "embedAttribution")}</span>
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
