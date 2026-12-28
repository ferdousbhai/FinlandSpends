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
import { HomeFindings } from "@/components/HomeFindings";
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
    <div className="fs-shell space-y-8 py-6 sm:py-8">
      {/* National Overview Header + Compact 4-KPI Strip */}
      <section aria-labelledby="home-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4">
          <h1 id="home-title" className="fs-display text-2xl sm:text-3xl">
            {t(locale, "homeTitle")}
          </h1>
          <span className="fs-pill fs-mono-code text-muted">
            {t(locale, "fyPrefix")} {overview.latestActualYear} ·{" "}
            {t(locale, "esaStandard")}
          </span>
        </div>

        <dl className="fs-kpi-grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <div className="fs-kpi">
            <dt className="fs-kpi-label">{t(locale, "kpiGeneralGov")}</dt>
            <dd className="fs-kpi-value">
              {formatEur(overview.generalGovConsolidatedSpendingEur, locale)}
            </dd>
            <dd className="fs-kpi-sub flex flex-wrap items-center gap-x-2">
              <span>
                {formatPerCapita(overview.generalGovPerCapitaEur, locale)}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${genGovBalanceTone}`}>
                {formatPct(overview.generalGovBalancePctGdp, locale, {
                  signed: true,
                })}{" "}
                {t(locale, "kpiOfGdp")}
              </span>
            </dd>
          </div>

          <div className="fs-kpi">
            <dt className="fs-kpi-label">
              {t(locale, "kpiCentralState")} · {activeStateSummary.fiscalYear}
            </dt>
            <dd className="fs-kpi-value text-finnish-blue">
              {formatEur(activeStateSummary.totalSpendingEur, locale)}
            </dd>
            <dd className="fs-kpi-sub flex flex-wrap items-center gap-x-2">
              <span>{t(locale, "kpiOnBudget")}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${stateBalanceTone}`}>
                {formatEur(activeStateSummary.fiscalBalanceEur, locale, {
                  signed: true,
                })}
              </span>
            </dd>
          </div>

          <div className="fs-kpi">
            <dt className="fs-kpi-label">{t(locale, "kpiEdpDebt")}</dt>
            <dd className="fs-kpi-value">
              {formatPct(overview.generalGovEdpDebtPctGdp, locale)}
            </dd>
            <dd className="fs-kpi-sub flex flex-wrap items-center gap-x-2">
              <span>{t(locale, "kpiOfGdp")}</span>
              <span aria-hidden="true">·</span>
              <span>{formatEur(overview.generalGovEdpDebtEur, locale)}</span>
            </dd>
          </div>

          <div className="fs-kpi">
            <dt className="fs-kpi-label">{t(locale, "kpiPopulation")}</dt>
            <dd className="fs-kpi-value">
              {formatPopulation(overview.population, locale)}
            </dd>
            <dd className="fs-kpi-sub">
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

      {/* Scannable 4-Tier Key Fiscal Findings Strip */}
      <HomeFindings locale={locale} />

      {/* 4-Tier Strict-Separated Budget Atlas */}
      <BudgetAtlas locale={locale} />

      {/* 2020-2025 Historical Trend Chart with 2023 Sote Discontinuity */}
      <HistoricalChart locale={locale} history={overview.history} />
    </div>
  );
}
