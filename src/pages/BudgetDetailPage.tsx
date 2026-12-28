import { useState } from "react";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import {
  formatEur,
  formatPct,
  formatPerCapita,
  formatPopulation,
  getPeerRank,
  getSourcesForJurisdiction,
  getText,
  getTierSummary,
  type BreakdownItem,
  type JurisdictionBudget,
  type Locale,
} from "@/data";
import { t, type MessageKey } from "@/i18n/messages";
import { buildCompareWithPeersPath, buildHomePath } from "@/lib/router";
import { PositiveBar } from "@/components/DivergingBar";
import { AppLink } from "@/components/RouterContext";

interface BudgetDetailPageProps {
  locale: Locale;
  jurisdiction: JurisdictionBudget;
}

function BreakdownList({
  items,
  locale,
  tone,
}: {
  items: readonly BreakdownItem[];
  locale: Locale;
  tone: "blue" | "slate" | "amber";
}) {
  const maxEur = Math.max(...items.map((i) => i.amountEur), 0);

  return (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <li key={item.code} className="py-3 first:pt-1 last:pb-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <div className="min-w-0 flex items-baseline gap-2">
              <span className="figures shrink-0 text-xs text-muted">
                {item.code}
              </span>
              <span className="font-medium text-ink">
                {getText(item.name, locale)}
              </span>
            </div>
            <div className="figures shrink-0 flex items-baseline gap-3 text-xs sm:text-sm">
              <strong className="font-semibold text-ink">
                {formatEur(item.amountEur, locale)}
              </strong>
              <span className="text-muted">
                {formatPct(item.sharePct, locale)}
              </span>
              <span className="text-muted">
                {formatPerCapita(item.perCapitaEur, locale)}
              </span>
            </div>
          </div>
          <div className="mt-1.5">
            <PositiveBar
              value={item.amountEur}
              maxValue={maxEur}
              tone={item.code === "36" ? "amber" : tone}
              heightClass="h-2"
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function BudgetDetailPage({
  locale,
  jurisdiction: j,
}: BudgetDetailPageProps) {
  const [spendingView, setSpendingView] = useState<"primary" | "cofog">(
    "primary",
  );

  const tierSummary = getTierSummary(j.tier);
  const spendRank = getPeerRank(j, "totalSpendingEur");
  const perCapitaRank = getPeerRank(j, "perCapitaEur");
  const balanceRank = getPeerRank(j, "fiscalBalanceEur");
  const jurisdictionSources = getSourcesForJurisdiction(j);

  const showRank = spendRank.total > 1;
  const balanceTone =
    j.fiscalBalanceEur > 0
      ? "text-surplus"
      : j.fiscalBalanceEur < 0
        ? "text-deficit"
        : "text-muted";

  const hasCofog =
    Array.isArray(j.cofogBreakdown) && j.cofogBreakdown.length > 0;
  const activeSpendingItems =
    spendingView === "cofog" && j.cofogBreakdown
      ? j.cofogBreakdown
      : j.spendingBreakdown;

  const isEconomicFallbackMunicipality =
    j.tier === "municipality" &&
    (j.spendingBreakdown[0]?.code.startsWith("MC-") ?? false);

  const submetricRows: Array<{
    key: MessageKey;
    value: number;
    signed?: boolean;
  }> = [];

  if (j.officialSubmetrics) {
    const sub = j.officialSubmetrics;
    if (sub.healthcareOperatingEur !== undefined) {
      submetricRows.push({
        key: "subHealthcare",
        value: sub.healthcareOperatingEur,
      });
    }
    if (sub.socialCareOperatingEur !== undefined) {
      submetricRows.push({
        key: "subSocialCare",
        value: sub.socialCareOperatingEur,
      });
    }
    if (sub.soteTotalOperatingEur !== undefined) {
      submetricRows.push({
        key: "subSoteTotal",
        value: sub.soteTotalOperatingEur,
      });
    }
    if (sub.auditedSurplusDeficitEur !== undefined) {
      submetricRows.push({
        key: "subAuditedResult",
        value: sub.auditedSurplusDeficitEur,
        signed: true,
      });
    }
    if (sub.accumulatedSurplusDeficitEur !== undefined) {
      submetricRows.push({
        key: "subAccumulatedResult",
        value: sub.accumulatedSurplusDeficitEur,
        signed: true,
      });
    }
    if (sub.taxRevenueEur !== undefined) {
      submetricRows.push({
        key: "subTaxRevenue",
        value: sub.taxRevenueEur,
      });
    }
    if (sub.centralGovernmentTransfersEur !== undefined) {
      submetricRows.push({
        key: "subStateTransfers",
        value: sub.centralGovernmentTransfersEur,
      });
    }
    if (sub.operatingIncomeEur !== undefined) {
      submetricRows.push({
        key: "subOperatingIncome",
        value: sub.operatingIncomeEur,
      });
    }
    if (sub.depreciationsEur !== undefined) {
      submetricRows.push({
        key: "subDepreciations",
        value: sub.depreciationsEur,
      });
    }
  }

  const extraKpis: Array<{
    label: string;
    value: string;
    sub?: string;
    toneClass?: string;
  }> = [];

  if (j.grossDebtEur !== undefined) {
    const subParts: string[] = [];
    if (j.debtPerCapitaEur !== undefined) {
      subParts.push(formatPerCapita(j.debtPerCapitaEur, locale));
    }
    if (j.debtToGdpPct !== undefined) {
      subParts.push(
        `${formatPct(j.debtToGdpPct, locale)} ${t(locale, "kpiOfGdp")}`,
      );
    }
    extraKpis.push({
      label: t(locale, "kpiGrossDebt"),
      value: formatEur(j.grossDebtEur, locale),
      sub: subParts.join(" · "),
    });
  }

  if (j.annualMarginEur !== undefined) {
    extraKpis.push({
      label: t(locale, "kpiAnnualMargin"),
      value: formatEur(j.annualMarginEur, locale, { signed: true }),
      toneClass: j.annualMarginEur >= 0 ? "text-surplus" : "text-deficit",
    });
  }

  if (j.debtInterestEur !== undefined) {
    extraKpis.push({
      label: t(locale, "kpiDebtInterest"),
      value: formatEur(j.debtInterestEur, locale),
      sub:
        j.debtInterestShareOfRevenuePct !== undefined
          ? `${formatPct(j.debtInterestShareOfRevenuePct, locale, { decimals: 2 })} ${t(locale, "kpiOfRevenue")}`
          : undefined,
      toneClass: "text-amber-accent",
    });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Breadcrumb + Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <AppLink
            to={`${buildHomePath(locale)}#atlas`}
            className="inline-flex items-center gap-1 hover:text-finnish-blue"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>{t(locale, "detailBackToAtlas")}</span>
          </AppLink>

          <div className="flex flex-wrap items-center gap-2">
            <span className="border border-border bg-surface px-2 py-0.5 font-medium text-ink">
              {getText(tierSummary.shortName, locale)} ({tierSummary.esaSectorCode})
            </span>
            <span className="figures">
              {j.officialCode} · {t(locale, "fyPrefix")} {j.fiscalYear}{" "}
              {j.dataKind === "budget"
                ? t(locale, "kindBudget")
                : j.dataKind === "estimate"
                  ? t(locale, "kindEstimate")
                  : t(locale, "kindActual")}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="editorial-heading text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {getText(j.name, locale)}
          </h1>

          <AppLink
            to={buildCompareWithPeersPath(locale, j)}
            className="inline-flex items-center gap-1.5 border border-finnish-blue bg-finnish-blue px-3.5 py-2 text-xs font-medium text-white hover:bg-finnish-blue-mid transition-colors sm:text-sm"
          >
            <span>{t(locale, "detailComparePeers")}</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </AppLink>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <dl className="grid grid-cols-1 gap-px border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-surface p-4">
          <dt className="flex items-center justify-between gap-2 text-xs font-medium text-muted">
            <span>{t(locale, "kpiSpending")}</span>
            {showRank && (
              <span className="figures border border-border bg-paper px-1.5 py-0.5 text-[11px] text-ink">
                #{spendRank.rank} {t(locale, "detailRankOf")} {spendRank.total}
              </span>
            )}
          </dt>
          <dd className="figures mt-1.5 text-2xl font-semibold text-ink">
            {formatEur(j.totalSpendingEur, locale)}
          </dd>
          <dd className="figures mt-1 text-xs text-muted">
            {formatEur(j.totalSpendingEur, locale, { compact: false })}
          </dd>
        </div>

        <div className="bg-surface p-4">
          <dt className="flex items-center justify-between gap-2 text-xs font-medium text-muted">
            <span>{t(locale, "kpiPerPerson")}</span>
            {showRank && (
              <span className="figures border border-finnish-blue/25 bg-finnish-blue-light px-1.5 py-0.5 text-[11px] font-medium text-finnish-blue">
                #{perCapitaRank.rank} {t(locale, "detailRankOf")}{" "}
                {perCapitaRank.total}
              </span>
            )}
          </dt>
          <dd className="figures mt-1.5 text-2xl font-semibold text-finnish-blue">
            {formatPerCapita(j.perCapitaEur, locale)}
          </dd>
          <dd className="figures mt-1 text-xs text-muted">
            {t(locale, "detailVsMedian")}:{" "}
            {formatPerCapita(perCapitaRank.peerMedian, locale)}
          </dd>
        </div>

        <div className="bg-surface p-4">
          <dt className="text-xs font-medium text-muted">
            {t(locale, "kpiRevenue")}
          </dt>
          <dd className="figures mt-1.5 text-2xl font-semibold text-ink">
            {formatEur(j.totalRevenueEur, locale)}
          </dd>
          <dd className="figures mt-1 text-xs text-muted">
            {formatPerCapita(j.revenuePerCapitaEur, locale)} ·{" "}
            {t(locale, "kpiPopulation")}: {formatPopulation(j.population, locale)}
          </dd>
        </div>

        <div className="bg-surface p-4">
          <dt className="flex items-center justify-between gap-2 text-xs font-medium text-muted">
            <span>{t(locale, "kpiBalance")}</span>
            {showRank && (
              <span className="figures border border-border bg-paper px-1.5 py-0.5 text-[11px] text-ink">
                #{balanceRank.rank} {t(locale, "detailRankOf")}{" "}
                {balanceRank.total}
              </span>
            )}
          </dt>
          <dd className={`figures mt-1.5 text-2xl font-semibold ${balanceTone}`}>
            {formatEur(j.fiscalBalanceEur, locale, { signed: true })}
          </dd>
          <dd className={`figures mt-1 text-xs ${balanceTone}`}>
            {formatPerCapita(j.balancePerCapitaEur, locale, { signed: true })}
          </dd>
        </div>
      </dl>

      {/* Secondary Debt / Margin / Interest KPI strip when present */}
      {extraKpis.length > 0 && (
        <dl
          className={`grid grid-cols-1 gap-px border border-border bg-border ${
            extraKpis.length === 1
              ? "sm:grid-cols-1"
              : extraKpis.length === 2
                ? "sm:grid-cols-2"
                : "sm:grid-cols-3"
          }`}
        >
          {extraKpis.map((item) => (
            <div key={item.label} className="bg-surface p-4">
              <dt className="text-xs font-medium text-muted">{item.label}</dt>
              <dd
                className={`figures mt-1 text-xl font-semibold ${
                  item.toneClass ?? "text-ink"
                }`}
              >
                {item.value}
              </dd>
              {item.sub && (
                <dd className="figures mt-0.5 text-xs text-muted">{item.sub}</dd>
              )}
            </div>
          ))}
        </dl>
      )}

      {/* Spending & Revenue Breakdowns */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="border border-border bg-surface p-4 sm:p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <h2 className="editorial-heading text-lg font-semibold text-ink">
              {t(locale, "detailSpendingBreakdown")}
            </h2>

            {hasCofog && (
              <div className="inline-flex border border-border bg-paper p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSpendingView("primary")}
                  className={`cursor-pointer px-2 py-1 font-medium ${
                    spendingView === "primary"
                      ? "bg-finnish-blue text-white"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {t(locale, "detailViewBudgetary")}
                </button>
                <button
                  type="button"
                  onClick={() => setSpendingView("cofog")}
                  className={`cursor-pointer px-2 py-1 font-medium ${
                    spendingView === "cofog"
                      ? "bg-finnish-blue text-white"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {t(locale, "detailViewCofog")}
                </button>
              </div>
            )}
          </div>

          <div className="mt-3">
            <BreakdownList
              items={activeSpendingItems}
              locale={locale}
              tone="blue"
            />
          </div>
        </section>

        <section className="border border-border bg-surface p-4 sm:p-5 lg:col-span-5">
          <div className="border-b border-border pb-3">
            <h2 className="editorial-heading text-lg font-semibold text-ink">
              {t(locale, "detailRevenueBreakdown")}
            </h2>
          </div>

          <div className="mt-3">
            <BreakdownList
              items={j.revenueBreakdown}
              locale={locale}
              tone="slate"
            />
          </div>
        </section>
      </div>

      {/* Official Submetrics when available */}
      {submetricRows.length > 0 && (
        <section className="border border-border bg-surface p-4 sm:p-5">
          <h2 className="editorial-heading text-lg font-semibold text-ink border-b border-border pb-3">
            {t(locale, "detailOfficialSubmetrics")}
          </h2>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {submetricRows.map((row) => {
              const tone = row.signed
                ? row.value > 0
                  ? "text-surplus"
                  : row.value < 0
                    ? "text-deficit"
                    : "text-ink"
                : "text-ink";
              return (
                <div
                  key={row.key}
                  className="flex items-baseline justify-between gap-2 border-b border-border/60 pb-2 text-sm"
                >
                  <dt className="text-muted">{t(locale, row.key)}</dt>
                  <dd className={`figures font-semibold ${tone}`}>
                    {formatEur(row.value, locale, { signed: row.signed })}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      )}

      {/* Accounting Basis, Official Notes & Sources */}
      <section className="border border-border bg-surface p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
            {t(locale, "detailAccountingBasis")}
          </h2>
          <p className="mt-1 text-sm text-ink">
            {getText(j.accountingBasis, locale)}
          </p>
        </div>

        {((j.notes && j.notes.length > 0) || isEconomicFallbackMunicipality) && (
          <div className="border-t border-border pt-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
              {t(locale, "detailNotesHeading")}
            </h2>
            <ul className="mt-2 space-y-2 text-sm leading-6 text-ink">
              {j.notes?.map((note, idx) => (
                <li
                  key={idx}
                  className="border-l-2 border-finnish-blue bg-paper px-3 py-2"
                >
                  {getText(note, locale)}
                </li>
              ))}
              {isEconomicFallbackMunicipality && (
                <li className="border-l-2 border-finnish-blue bg-paper px-3 py-2">
                  {t(locale, "detailKajaaniNote")}
                </li>
              )}
            </ul>
          </div>
        )}

        <div className="border-t border-border pt-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
            {t(locale, "detailSourcesHeading")}
          </h2>
          <ul className="mt-2 divide-y divide-border text-sm">
            {jurisdictionSources.map((src) => (
              <li
                key={src.id}
                className="flex flex-wrap items-baseline justify-between gap-2 py-2"
              >
                <div className="min-w-0">
                  <span className="font-medium text-ink">
                    {getText(src.agency, locale)}:
                  </span>{" "}
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-finnish-blue hover:underline"
                  >
                    <span>{getText(src.title, locale)}</span>
                    <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                  </a>
                </div>
                <span className="figures text-xs text-muted">
                  {src.tableOrEndpoint}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
