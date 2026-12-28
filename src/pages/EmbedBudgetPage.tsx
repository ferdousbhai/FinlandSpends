import { useMemo } from "react";
import { ExternalLink } from "lucide-react";
import {
  formatEur,
  formatPct,
  formatPerCapita,
  formatPopulation,
  getPeerRank,
  getStateJurisdiction,
  getText,
  getTierSummary,
  type Locale,
} from "@/data";
import { t } from "@/i18n/messages";
import {
  buildAbsoluteUrl,
  buildBudgetPath,
  buildHomePath,
  findJurisdictionBySlug,
} from "@/lib/router";
import { PositiveBar } from "@/components/DivergingBar";
import { useRouter } from "@/components/RouterContext";

interface EmbedBudgetPageProps {
  locale: Locale;
}

/**
 * Chromeless journalist embed summary card for any of the 61 jurisdictions.
 * Route: /{en|fi}/embed/budget?slug=<slug>
 */
export function EmbedBudgetPage({ locale }: EmbedBudgetPageProps) {
  const { search } = useRouter();
  const { jurisdiction, requestedSlug } = useMemo(() => {
    const params = new URLSearchParams(search);
    const raw = (params.get("slug") ?? params.get("id") ?? "").trim().toLowerCase();
    if (!raw) {
      return { jurisdiction: getStateJurisdiction(), requestedSlug: "" };
    }
    return {
      jurisdiction: findJurisdictionBySlug(raw),
      requestedSlug: raw,
    };
  }, [search]);

  if (!jurisdiction) {
    const atlasUrl = buildAbsoluteUrl(buildHomePath(locale));
    return (
      <div className="min-h-screen bg-surface p-4 text-ink">
        <div className="mx-auto max-w-xl rounded-[2px] border border-border bg-surface p-4 space-y-2">
          <p className="text-sm font-medium text-ink">
            {t(locale, "embedBudgetNotFound")}
            {requestedSlug && (
              <span className="fs-mono-code ml-2 text-muted">
                {requestedSlug}
              </span>
            )}
          </p>
          <a
            href={atlasUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-finnish-blue hover:underline"
          >
            <span>{t(locale, "embedAttribution")}</span>
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  const tierSummary = getTierSummary(jurisdiction.tier);
  const perCapitaRank = getPeerRank(jurisdiction, "perCapitaEur");
  const topCategories = jurisdiction.spendingBreakdown.slice(0, 4);
  const maxCatEur = Math.max(...topCategories.map((c) => c.amountEur), 0);
  const fullUrl = buildAbsoluteUrl(buildBudgetPath(locale, jurisdiction.slug));

  const balanceTone =
    jurisdiction.fiscalBalanceEur > 0
      ? "text-surplus"
      : jurisdiction.fiscalBalanceEur < 0
        ? "text-deficit"
        : "text-muted";

  return (
    <div className="min-h-screen bg-surface p-3 sm:p-4 text-ink">
      <article className="mx-auto max-w-xl fs-card p-4 space-y-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2.5">
          <div>
            <h1 className="fs-display text-base text-ink sm:text-lg">
              {getText(jurisdiction.name, locale)}
            </h1>
            <p className="fs-mono-code mt-0.5 text-muted">
              {getText(tierSummary.shortName, locale)} ({tierSummary.esaSectorCode}) ·{" "}
              {jurisdiction.officialCode} · {t(locale, "fyPrefix")}{" "}
              {jurisdiction.fiscalYear}
            </p>
          </div>
          {perCapitaRank.total > 1 && (
            <span className="fs-pill fs-pill-blue figures">
              {t(locale, "embedPeerRank")}: #{perCapitaRank.rank}{" "}
              {t(locale, "detailRankOf")} {perCapitaRank.total}
            </span>
          )}
        </div>

        {/* 4 compact KPIs */}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <dt className="text-[11px] text-muted">{t(locale, "kpiSpending")}</dt>
            <dd className="figures mt-0.5 text-base font-semibold text-ink">
              {formatEur(jurisdiction.totalSpendingEur, locale)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted">{t(locale, "colPerPerson")}</dt>
            <dd className="figures mt-0.5 text-base font-semibold text-finnish-blue">
              {formatPerCapita(jurisdiction.perCapitaEur, locale)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted">{t(locale, "kpiBalance")}</dt>
            <dd className={`figures mt-0.5 text-base font-semibold ${balanceTone}`}>
              {formatEur(jurisdiction.fiscalBalanceEur, locale, { signed: true })}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted">
              {perCapitaRank.total > 1
                ? t(locale, "tierMedianLabel")
                : t(locale, "kpiPopulation")}
            </dt>
            <dd className="figures mt-0.5 text-base font-semibold text-ink">
              {perCapitaRank.total > 1
                ? formatPerCapita(perCapitaRank.peerMedian, locale)
                : formatPopulation(jurisdiction.population, locale)}
            </dd>
          </div>
        </dl>

        {/* Top 4 spending categories */}
        <div className="space-y-2 border-t border-border pt-3">
          <div className="text-[11px] font-medium text-muted">
            {t(locale, "embedTopCategories")}
          </div>
          <ul className="space-y-2">
            {topCategories.map((item) => (
              <li key={item.code} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-ink">
                    {getText(item.name, locale)}
                  </span>
                  <span className="figures shrink-0 whitespace-nowrap text-muted">
                    <strong className="font-semibold text-ink">
                      {formatEur(item.amountEur, locale)}
                    </strong>{" "}
                    ({formatPct(item.sharePct, locale)})
                  </span>
                </div>
                <PositiveBar
                  value={item.amountEur}
                  maxValue={maxCatEur}
                  tone={item.code === "36" ? "amber" : "blue"}
                  heightClass="h-1.5"
                />
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5 text-[11px] text-muted">
          <span>StatFin · Valtiokonttori</span>
          <a
            href={fullUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-finnish-blue hover:underline"
          >
            <span>{t(locale, "embedAttribution")}</span>
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </div>
      </article>
    </div>
  );
}
