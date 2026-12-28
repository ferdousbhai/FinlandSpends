import { useState } from "react";
import {
  formatEur,
  formatPct,
  formatPerCapita,
  formatPopulation,
  overview,
  type Locale,
} from "@/data";
import { t } from "@/i18n/messages";
import { BudgetAtlas } from "@/components/BudgetAtlas";
import { HistoricalChart } from "@/components/HistoricalChart";
import { StateSankey, type StateYearKey } from "@/components/StateSankey";

interface HomePageProps {
  locale: Locale;
}

export function HomePage({ locale }: HomePageProps) {
  const [stateYear, setStateYear] = useState<StateYearKey>("2025");

  const activeStateSummary =
    stateYear === "2024"
      ? overview.stateActuals2024
      : stateYear === "2026"
        ? overview.stateBudget2026
        : overview.stateActuals2025;

  const genGovBalanceTone =
    overview.generalGovBalanceEur >= 0 ? "text-surplus" : "text-deficit";
  const stateBalanceTone =
    activeStateSummary.fiscalBalanceEur >= 0 ? "text-surplus" : "text-deficit";

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
      {/* National Overview Header + Compact 4-KPI Strip */}
      <section aria-labelledby="home-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4">
          <h1
            id="home-title"
            className="editorial-heading text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
          >
            {t(locale, "homeTitle")}
          </h1>
          <span className="figures text-xs font-medium text-muted">
            {t(locale, "fyPrefix")} {overview.latestActualYear} ·{" "}
            {t(locale, "esaStandard")}
          </span>
        </div>

        <dl className="grid grid-cols-1 gap-px border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          <div className="bg-surface p-4">
            <dt className="text-xs font-medium text-muted">
              {t(locale, "kpiGeneralGov")}
            </dt>
            <dd className="figures mt-1.5 text-2xl font-semibold tracking-tight text-ink">
              {formatEur(overview.generalGovConsolidatedSpendingEur, locale)}
            </dd>
            <dd className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
              <span className="figures">
                {formatPerCapita(overview.generalGovPerCapitaEur, locale)}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`figures font-medium ${genGovBalanceTone}`}>
                {formatPct(overview.generalGovBalancePctGdp, locale, {
                  signed: true,
                })}{" "}
                {t(locale, "kpiOfGdp")}
              </span>
            </dd>
          </div>

          <div className="bg-surface p-4">
            <dt className="text-xs font-medium text-muted">
              {t(locale, "kpiCentralState")} · {activeStateSummary.fiscalYear}
            </dt>
            <dd className="figures mt-1.5 text-2xl font-semibold tracking-tight text-finnish-blue">
              {formatEur(activeStateSummary.totalSpendingEur, locale)}
            </dd>
            <dd className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
              <span>{t(locale, "kpiOnBudget")}</span>
              <span aria-hidden="true">·</span>
              <span className={`figures font-medium ${stateBalanceTone}`}>
                {formatEur(activeStateSummary.fiscalBalanceEur, locale, {
                  signed: true,
                })}
              </span>
            </dd>
          </div>

          <div className="bg-surface p-4">
            <dt className="text-xs font-medium text-muted">
              {t(locale, "kpiEdpDebt")}
            </dt>
            <dd className="figures mt-1.5 text-2xl font-semibold tracking-tight text-ink">
              {formatPct(overview.generalGovEdpDebtPctGdp, locale)}
            </dd>
            <dd className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
              <span>{t(locale, "kpiOfGdp")}</span>
              <span aria-hidden="true">·</span>
              <span className="figures">
                {formatEur(overview.generalGovEdpDebtEur, locale)}
              </span>
            </dd>
          </div>

          <div className="bg-surface p-4">
            <dt className="text-xs font-medium text-muted">
              {t(locale, "kpiPopulation")}
            </dt>
            <dd className="figures mt-1.5 text-2xl font-semibold tracking-tight text-ink">
              {formatPopulation(overview.population, locale)}
            </dd>
            <dd className="mt-1 text-xs text-muted">
              31.12.{overview.latestActualYear} · StatFin
            </dd>
          </div>
        </dl>
      </section>

      {/* Interactive Revenue -> Spending State Sankey */}
      <StateSankey
        locale={locale}
        selectedYear={stateYear}
        onSelectYear={setStateYear}
        summary={activeStateSummary}
      />

      {/* 4-Tier Strict-Separated Budget Atlas */}
      <BudgetAtlas locale={locale} />

      {/* 2020-2025 Historical Trend Chart with 2023 Sote Discontinuity */}
      <HistoricalChart locale={locale} history={overview.history} />
    </div>
  );
}
