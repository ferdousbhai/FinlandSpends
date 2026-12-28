import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ExternalLink } from "lucide-react";
import {
  formatEur,
  formatPct,
  getSourceById,
  getText,
  type Locale,
} from "@/data";
import {
  TAX_RATES_2025,
  calculateTaxReceipt,
  type TaxAgeGroup,
  type TaxAllocationLine,
} from "@/data/tax";
import { t, type MessageKey } from "@/i18n/messages";
import { buildTaxReceiptCsv } from "@/lib/csv";
import {
  MAX_TAX_INCOME_EUR,
  buildBudgetPath,
  buildTaxPath,
  parseTaxSearch,
} from "@/lib/router";
import { PositiveBar } from "@/components/DivergingBar";
import { AppLink, useRouter } from "@/components/RouterContext";
import { ShareToolkit } from "@/components/ShareToolkit";

const INCOME_PRESETS: readonly { amount: number; isMedian?: boolean }[] = [
  { amount: 35_000 },
  { amount: 48_000, isMedian: true },
  { amount: 75_000 },
  { amount: 120_000 },
];

const AGE_GROUPS: readonly { id: TaxAgeGroup; labelKey: MessageKey }[] = [
  { id: "under53", labelKey: "taxAgeUnder53" },
  { id: "53-62", labelKey: "taxAge53To62" },
  { id: "63-64", labelKey: "taxAge63To64" },
  { id: "65+", labelKey: "taxAge65Plus" },
];

function AllocationRows({
  items,
  locale,
  tone,
}: {
  items: readonly TaxAllocationLine[];
  locale: Locale;
  tone: "blue" | "slate" | "amber";
}) {
  const maxEur = Math.max(...items.map((item) => item.amountEur), 0);

  return (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <li key={`${item.code}-${item.slug}`} className="py-2.5 first:pt-0.5 last:pb-0">
          <div className="flex items-baseline justify-between gap-3 text-xs sm:text-sm">
            <span className="min-w-0 leading-snug text-ink">
              {getText(item.name, locale)}
            </span>
            <span className="figures shrink-0 whitespace-nowrap text-right">
              <strong className="font-semibold text-ink">
                {formatEur(item.amountEur, locale, { compact: false })}
              </strong>{" "}
              <span className="text-[11px] text-muted">
                ({formatPct(item.sharePct, locale)})
              </span>
            </span>
          </div>
          <div className="mt-1">
            <PositiveBar
              value={item.amountEur}
              maxValue={maxEur}
              tone={item.code === "36" ? "amber" : tone}
              heightClass="h-1.5"
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

interface TaxPageProps {
  locale: Locale;
}

export function TaxPage({ locale }: TaxPageProps) {
  const { search, navigate } = useRouter();
  const parsed = useMemo(() => parseTaxSearch(search), [search]);

  const [incomeEur, setIncomeEur] = useState<number>(parsed.incomeEur);
  const [citySlug, setCitySlug] = useState<string>(parsed.citySlug);
  const [ageGroup, setAgeGroup] = useState<TaxAgeGroup>(parsed.ageGroup);
  const [includeChurchTax, setIncludeChurchTax] = useState<boolean>(
    parsed.includeChurchTax,
  );
  const [includeEstimatedVat, setIncludeEstimatedVat] = useState<boolean>(
    parsed.includeEstimatedVat,
  );

  useEffect(() => {
    setIncomeEur(parsed.incomeEur);
    setCitySlug(parsed.citySlug);
    setAgeGroup(parsed.ageGroup);
    setIncludeChurchTax(parsed.includeChurchTax);
    setIncludeEstimatedVat(parsed.includeEstimatedVat);
  }, [
    parsed.incomeEur,
    parsed.citySlug,
    parsed.ageGroup,
    parsed.includeChurchTax,
    parsed.includeEstimatedVat,
  ]);

  const syncUrl = (next: {
    incomeEur: number;
    citySlug: string;
    ageGroup: TaxAgeGroup;
    includeChurchTax: boolean;
    includeEstimatedVat: boolean;
  }) => {
    const nextPath = buildTaxPath(locale, next);
    navigate(nextPath, { replace: true });
  };

  const updateIncome = (rawValue: number) => {
    const clamped = Math.max(
      0,
      Math.min(MAX_TAX_INCOME_EUR, Math.round(Number.isFinite(rawValue) ? rawValue : 0)),
    );
    setIncomeEur(clamped);
    syncUrl({
      incomeEur: clamped,
      citySlug,
      ageGroup,
      includeChurchTax,
      includeEstimatedVat,
    });
  };

  const updateCity = (nextCity: string) => {
    setCitySlug(nextCity);
    syncUrl({
      incomeEur,
      citySlug: nextCity,
      ageGroup,
      includeChurchTax,
      includeEstimatedVat,
    });
  };

  const updateAge = (nextAge: TaxAgeGroup) => {
    setAgeGroup(nextAge);
    syncUrl({
      incomeEur,
      citySlug,
      ageGroup: nextAge,
      includeChurchTax,
      includeEstimatedVat,
    });
  };

  const updateChurch = (checked: boolean) => {
    setIncludeChurchTax(checked);
    syncUrl({
      incomeEur,
      citySlug,
      ageGroup,
      includeChurchTax: checked,
      includeEstimatedVat,
    });
  };

  const updateVat = (checked: boolean) => {
    setIncludeEstimatedVat(checked);
    syncUrl({
      incomeEur,
      citySlug,
      ageGroup,
      includeChurchTax,
      includeEstimatedVat: checked,
    });
  };

  const sortedMunicipalities = useMemo(() => {
    return [...TAX_RATES_2025.municipalities].sort((a, b) =>
      getText(a.name, locale).localeCompare(
        getText(b.name, locale),
        locale === "fi" ? "fi-FI" : "en-US",
      ),
    );
  }, [locale]);

  const activeMunicipalityEntry = useMemo(
    () =>
      TAX_RATES_2025.municipalities.find(
        (m) => m.municipalitySlug === citySlug,
      ) ?? TAX_RATES_2025.municipalities[0],
    [citySlug],
  );

  const receipt = useMemo(
    () =>
      calculateTaxReceipt({
        grossIncomeEur: incomeEur,
        municipalitySlug: citySlug,
        ageGroup,
        includeChurchTax,
        includeEstimatedVat,
      }),
    [incomeEur, citySlug, ageGroup, includeChurchTax, includeEstimatedVat],
  );

  const sharePath = buildTaxPath(locale, {
    incomeEur,
    citySlug,
    ageGroup,
    includeChurchTax,
    includeEstimatedVat,
  });

  const headlineTotalEur = includeEstimatedVat
    ? receipt.summary.totalWithVatEur
    : receipt.summary.totalDirectTaxesAndContributionsEur;

  const muniAndChurchEur =
    receipt.summary.municipalityTaxEur + receipt.summary.churchTaxEur;

  const mixTotal = Math.max(1, headlineTotalEur);
  const stateMixPct =
    headlineTotalEur > 0
      ? (receipt.summary.stateTotalEur / mixTotal) * 100
      : 0;
  const muniMixPct =
    headlineTotalEur > 0 ? (muniAndChurchEur / mixTotal) * 100 : 0;
  const socialMixPct =
    headlineTotalEur > 0
      ? (receipt.summary.socialSecurityTotalEur / mixTotal) * 100
      : 0;

  const taxSources = useMemo(
    () =>
      receipt.sourceIds
        .map((id) => getSourceById(id))
        .filter((s): s is NonNullable<typeof s> => s !== undefined),
    [receipt.sourceIds],
  );

  const summaryText =
    locale === "fi"
      ? `Vuosituloilla ${formatEur(receipt.grossIncomeEur, "fi", { compact: false })} (${getText(receipt.municipalityName, "fi")}, kunnallisvero ${formatPct(receipt.municipalTaxRatePct, "fi", { decimals: 2 })}): välittömät verot ja maksut ${formatEur(receipt.summary.totalDirectTaxesAndContributionsEur, "fi", { compact: false })} (${formatPct(receipt.effectiveDirectTaxRatePct, "fi")}), marginaalivero ${formatPct(receipt.marginalTaxRatePct, "fi")}.`
      : `On ${formatEur(receipt.grossIncomeEur, "en", { compact: false })} in ${getText(receipt.municipalityName, "en")} (${formatPct(receipt.municipalTaxRatePct, "en", { decimals: 2 })} municipal rate): 2025 direct taxes & contributions are ${formatEur(receipt.summary.totalDirectTaxesAndContributionsEur, "en", { compact: false })} (${formatPct(receipt.effectiveDirectTaxRatePct, "en")} effective, ${formatPct(receipt.marginalTaxRatePct, "en")} marginal).`;

  return (
    <div className="fs-shell space-y-6 py-6 sm:py-8">
      {/* Header + Share / CSV / JSON */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h1 className="fs-display text-2xl sm:text-3xl">
            {t(locale, "taxTitle")}
          </h1>
          <span className="fs-pill text-muted">
            {t(locale, "taxLawBadge")}
          </span>
        </div>

        <ShareToolkit
          locale={locale}
          sharePath={sharePath}
          summaryText={summaryText}
          csvExport={{
            filename: `finlandspends-tax-receipt-${citySlug}-${incomeEur}.csv`,
            getContent: () => buildTaxReceiptCsv(receipt, locale),
          }}
          jsonExport={{
            filename: `finlandspends-tax-receipt-${citySlug}-${incomeEur}.json`,
            getContent: () => `${JSON.stringify(receipt, null, 2)}\n`,
          }}
          compact
        />
      </div>

      {/* Tactile Input Card */}
      <section className="fs-card p-4 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Gross income slider + input + presets */}
          <div className="space-y-3 lg:col-span-5">
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="tax-income-input"
                className="text-xs font-semibold text-muted"
              >
                {t(locale, "taxGrossIncome")}
              </label>
              <div className="relative flex items-center">
                <span
                  className={`pointer-events-none absolute text-sm font-medium text-muted ${
                    locale === "fi" ? "right-2.5" : "left-2.5"
                  }`}
                >
                  €
                </span>
                <input
                  id="tax-income-input"
                  type="number"
                  min={0}
                  max={MAX_TAX_INCOME_EUR}
                  step={500}
                  value={incomeEur}
                  onChange={(e) => updateIncome(Number(e.target.value))}
                  className={`fs-input figures w-32 py-1 text-right text-sm font-semibold ${
                    locale === "fi" ? "pr-7 pl-2.5" : "pr-2.5 pl-6"
                  }`}
                />
              </div>
            </div>

            <input
              type="range"
              aria-label={t(locale, "taxGrossIncome")}
              min={0}
              max={200_000}
              step={1_000}
              value={Math.min(incomeEur, 200_000)}
              onChange={(e) => updateIncome(Number(e.target.value))}
              className="w-full cursor-pointer accent-finnish-blue"
            />

            <div className="flex flex-wrap items-center gap-1.5">
              {INCOME_PRESETS.map((preset) => {
                const active = incomeEur === preset.amount;
                return (
                  <button
                    key={preset.amount}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateIncome(preset.amount)}
                    className={`figures cursor-pointer rounded-[2px] border px-2 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "border-finnish-blue bg-finnish-blue text-white"
                        : "border-border bg-paper-subtle text-ink hover:border-finnish-blue hover:text-finnish-blue"
                    }`}
                  >
                    {formatEur(preset.amount, locale, { compact: false })}
                    {preset.isMedian && (
                      <span
                        className={`ml-1 text-[10px] ${
                          active ? "text-white/85" : "text-muted"
                        }`}
                      >
                        ({t(locale, "taxPresetMedian")})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Municipality dropdown (35 real 2025 municipal rates) */}
          <div className="space-y-2 lg:col-span-4">
            <label
              htmlFor="tax-municipality-select"
              className="block text-xs font-semibold text-muted"
            >
              {t(locale, "taxMunicipality")}
            </label>
            <select
              id="tax-municipality-select"
              value={citySlug}
              onChange={(e) => updateCity(e.target.value)}
              className="fs-input figures w-full px-3 py-2 text-sm font-medium"
            >
              {sortedMunicipalities.map((m) => (
                <option key={m.municipalitySlug} value={m.municipalitySlug}>
                  {getText(m.name, locale)} —{" "}
                  {formatPct(m.municipalTaxRatePct, locale, { decimals: 2 })}
                </option>
              ))}
            </select>
            <div className="text-xs text-muted">
              {t(locale, "taxCountySection")}:{" "}
              <AppLink
                to={buildBudgetPath(locale, receipt.countySlug)}
                className="font-medium text-finnish-blue hover:underline"
              >
                {getText(receipt.countyName, locale)}
              </AppLink>
            </div>
          </div>

          {/* Age bracket */}
          <div className="space-y-2 lg:col-span-3">
            <span className="block text-xs font-semibold text-muted">
              {t(locale, "taxAgeGroup")}
            </span>
            <div
              role="group"
              aria-label={t(locale, "taxAgeGroup")}
              className="fs-segmented w-full"
            >
              {AGE_GROUPS.map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  aria-pressed={ageGroup === grp.id}
                  onClick={() => updateAge(grp.id)}
                  className="fs-segmented-btn figures flex-1"
                >
                  {t(locale, grp.labelKey)}
                </button>
              ))}
            </div>

            <div className="space-y-1.5 pt-1 text-xs text-ink">
              <label className="flex cursor-pointer items-center gap-2 select-none">
                <input
                  type="checkbox"
                  checked={includeEstimatedVat}
                  onChange={(e) => updateVat(e.target.checked)}
                  className="size-3.5 rounded-[2px] accent-finnish-blue"
                />
                <span>{t(locale, "taxIncludeVat")}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 select-none">
                <input
                  type="checkbox"
                  checked={includeChurchTax}
                  onChange={(e) => updateChurch(e.target.checked)}
                  className="size-3.5 rounded-[2px] accent-finnish-blue"
                />
                <span>
                  {t(locale, "taxIncludeChurch")} (
                  <span className="figures">
                    {formatPct(
                      activeMunicipalityEntry.evLutChurchRatePct,
                      locale,
                      { decimals: 2 },
                    )}
                  </span>
                  )
                </span>
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* Receipt KPI Strip */}
      <dl className="fs-kpi-grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <div className="fs-kpi">
          <dt className="fs-kpi-label">{t(locale, "taxTotalTaxes")}</dt>
          <dd className="fs-kpi-value text-finnish-blue">
            {formatEur(headlineTotalEur, locale, { compact: false })}
          </dd>
          <dd className="fs-kpi-sub">
            {t(locale, "taxDirectLabel")}:{" "}
            {formatEur(
              receipt.summary.totalDirectTaxesAndContributionsEur,
              locale,
              { compact: false },
            )}
            {includeEstimatedVat && (
              <>
                {" "}
                · {t(locale, "taxVatLabel")}:{" "}
                {formatEur(receipt.summary.estimatedVatEur, locale, {
                  compact: false,
                })}
              </>
            )}
          </dd>
        </div>

        <div className="fs-kpi">
          <dt className="fs-kpi-label">{t(locale, "taxEffectiveRate")}</dt>
          <dd className="fs-kpi-value">
            {formatPct(receipt.effectiveDirectTaxRatePct, locale)}
          </dd>
          <dd className="fs-kpi-sub">
            {includeEstimatedVat
              ? `${formatPct(receipt.effectiveTotalTaxRatePct, locale)} ${t(locale, "taxEffectiveWithVat")}`
              : `${getText(receipt.municipalityName, locale)} ${formatPct(receipt.municipalTaxRatePct, locale, { decimals: 2 })}`}
          </dd>
        </div>

        <div className="fs-kpi">
          <dt className="fs-kpi-label">{t(locale, "taxMarginalRate")}</dt>
          <dd className="fs-kpi-value">
            {formatPct(receipt.marginalTaxRatePct, locale)}
          </dd>
          <dd className="fs-kpi-sub">{t(locale, "taxNextHundredNote")}</dd>
        </div>

        <div className="fs-kpi">
          <dt className="fs-kpi-label">{t(locale, "taxTakeHome")}</dt>
          <dd className="fs-kpi-value text-surplus">
            {formatEur(receipt.netTakeHomeEur, locale, { compact: false })}
          </dd>
          <dd className="fs-kpi-sub">
            {formatEur(Math.round(receipt.netTakeHomeEur / 12), locale, {
              compact: false,
            })}
            {t(locale, "taxPerMonth")}
          </dd>
        </div>
      </dl>

      {/* Proportional Stacked Bar of Direct Taxes + Contributions (+ VAT) */}
      <section className="fs-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="fs-display text-lg text-ink">
            {t(locale, "taxBreakdownMix")}
          </h2>
          <span className="figures text-sm font-semibold text-ink">
            {formatEur(headlineTotalEur, locale, { compact: false })}
          </span>
        </div>

        <div
          className="flex h-4 w-full overflow-hidden rounded-[2px] bg-track"
          role="img"
          aria-label={t(locale, "taxBreakdownMix")}
        >
          {stateMixPct > 0 && (
            <div
              className="h-full bg-finnish-blue transition-[width] duration-200"
              style={{ width: `${stateMixPct.toFixed(2)}%` }}
            />
          )}
          {muniMixPct > 0 && (
            <div
              className="h-full border-l border-white bg-fjord transition-[width] duration-200"
              style={{ width: `${muniMixPct.toFixed(2)}%` }}
            />
          )}
          {socialMixPct > 0 && (
            <div
              className="h-full border-l border-white bg-amber-accent transition-[width] duration-200"
              style={{ width: `${socialMixPct.toFixed(2)}%` }}
            />
          )}
        </div>

        <dl className="grid grid-cols-1 gap-3 pt-1 text-xs sm:grid-cols-3">
          <div className="flex items-start gap-2">
            <span
              aria-hidden="true"
              className="mt-1 inline-block size-2.5 shrink-0 rounded-[1px] bg-finnish-blue"
            />
            <div className="min-w-0">
              <dt className="font-medium text-ink">
                {t(locale, "taxStateSection")}
              </dt>
              <dd className="figures mt-0.5 text-muted">
                <strong className="text-ink">
                  {formatEur(receipt.summary.stateTotalEur, locale, {
                    compact: false,
                  })}
                </strong>{" "}
                ({formatPct(stateMixPct, locale)}) ·{" "}
                {t(locale, "taxStateIncomeTax")}{" "}
                {formatEur(receipt.summary.stateIncomeTaxEur, locale, {
                  compact: false,
                })}
                , {t(locale, "taxYleTax")}{" "}
                {formatEur(receipt.summary.yleTaxEur, locale, {
                  compact: false,
                })}
                {includeEstimatedVat &&
                  `, ${t(locale, "taxVatLabel")} ${formatEur(receipt.summary.estimatedVatEur, locale, { compact: false })}`}
              </dd>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <span
              aria-hidden="true"
              className="mt-1 inline-block size-2.5 shrink-0 rounded-[1px] bg-fjord"
            />
            <div className="min-w-0">
              <dt className="font-medium text-ink">
                {getText(receipt.municipalityName, locale)}
              </dt>
              <dd className="figures mt-0.5 text-muted">
                <strong className="text-ink">
                  {formatEur(muniAndChurchEur, locale, { compact: false })}
                </strong>{" "}
                ({formatPct(muniMixPct, locale)}) ·{" "}
                {t(locale, "taxMunicipalTax")}{" "}
                {formatEur(receipt.summary.municipalityTaxEur, locale, {
                  compact: false,
                })}
                {includeChurchTax &&
                  `, ${t(locale, "taxChurchTax")} ${formatEur(receipt.summary.churchTaxEur, locale, { compact: false })}`}
              </dd>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <span
              aria-hidden="true"
              className="mt-1 inline-block size-2.5 shrink-0 rounded-[1px] bg-amber-accent"
            />
            <div className="min-w-0">
              <dt className="font-medium text-ink">
                {t(locale, "taxSocialSection")}
              </dt>
              <dd className="figures mt-0.5 text-muted">
                <strong className="text-ink">
                  {formatEur(receipt.summary.socialSecurityTotalEur, locale, {
                    compact: false,
                  })}
                </strong>{" "}
                ({formatPct(socialMixPct, locale)}) ·{" "}
                {t(locale, "taxSocialPensionShort")}{" "}
                {formatEur(receipt.summary.pensionContributionEur, locale, {
                  compact: false,
                })}
                , {t(locale, "taxSocialHealthShort")}{" "}
                {formatEur(
                  receipt.summary.healthInsuranceMedicalEur +
                    receipt.summary.healthInsuranceDailyEur,
                  locale,
                  { compact: false },
                )}
                , {t(locale, "taxSocialUnempShort")}{" "}
                {formatEur(
                  receipt.summary.unemploymentContributionEur,
                  locale,
                  { compact: false },
                )}
              </dd>
            </div>
          </div>
        </dl>
      </section>

      {/* Itemized "Where your euros go" across all 4 tiers */}
      <section aria-labelledby="tax-where-heading" className="space-y-4">
        <h2 id="tax-where-heading" className="fs-display text-xl sm:text-2xl">
          {t(locale, "taxWhereEurosGo")}
        </h2>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* 1. Central State Ministries */}
          <div className="fs-card p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
              <div>
                <h3 className="fs-display text-lg text-ink">
                  {t(locale, "taxStateSection")}
                </h3>
                <AppLink
                  to={buildBudgetPath(locale, "finland")}
                  className="inline-flex items-center gap-1 text-xs font-medium text-finnish-blue hover:underline"
                >
                  <span>{t(locale, "taxOpenJurisdiction")}</span>
                  <ArrowRight className="size-3" aria-hidden="true" />
                </AppLink>
              </div>
              <span className="figures text-lg font-semibold text-finnish-blue">
                {formatEur(receipt.summary.stateTotalEur, locale, {
                  compact: false,
                })}
              </span>
            </div>

            <AllocationRows
              items={receipt.stateMinistries}
              locale={locale}
              tone="blue"
            />
          </div>

          <div className="space-y-5">
            {/* 2. Wellbeing Services County (Explicitly State-funded — zero double counting!) */}
            <div className="fs-card p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-nowrap items-start justify-between gap-3 border-b border-border pb-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="fs-display text-lg text-ink">
                      {getText(receipt.countyName, locale)}
                    </h3>
                    <span className="fs-pill fs-pill-amber">
                      {t(locale, "taxCountyStateFundedBadge")}
                    </span>
                  </div>
                  <AppLink
                    to={buildBudgetPath(locale, receipt.countySlug)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-finnish-blue hover:underline"
                  >
                    <span>{t(locale, "taxOpenJurisdiction")}</span>
                    <ArrowRight className="size-3" aria-hidden="true" />
                  </AppLink>
                </div>
                <span className="figures shrink-0 whitespace-nowrap text-lg font-semibold text-amber-accent">
                  {formatEur(
                    receipt.countyServices.totalCountyAllocationEur,
                    locale,
                    { compact: false },
                  )}
                </span>
              </div>

              <p className="fs-callout">
                {getText(receipt.countyServices.fundingNote, locale)}
              </p>

              <AllocationRows
                items={receipt.countyServices.breakdown}
                locale={locale}
                tone="amber"
              />
            </div>

            {/* 3. Resident Municipality real service functions */}
            <div className="fs-card p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="fs-display text-lg text-ink">
                      {getText(receipt.municipalityName, locale)}
                    </h3>
                    <span className="fs-pill fs-mono-code text-muted">
                      {formatPct(receipt.municipalTaxRatePct, locale, {
                        decimals: 2,
                      })}
                    </span>
                  </div>
                  <AppLink
                    to={buildBudgetPath(locale, receipt.municipalitySlug)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-finnish-blue hover:underline"
                  >
                    <span>{t(locale, "taxOpenJurisdiction")}</span>
                    <ArrowRight className="size-3" aria-hidden="true" />
                  </AppLink>
                </div>
                <span className="figures text-lg font-semibold text-fjord">
                  {formatEur(receipt.summary.municipalityTaxEur, locale, {
                    compact: false,
                  })}
                </span>
              </div>

              <AllocationRows
                items={receipt.municipalityFunctions}
                locale={locale}
                tone="slate"
              />
            </div>

            {/* 4. Social Security Funds */}
            <div className="fs-card p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
                <h3 className="fs-display text-lg text-ink">
                  {t(locale, "taxSocialSection")}
                </h3>
                <span className="figures text-lg font-semibold text-amber-accent">
                  {formatEur(receipt.summary.socialSecurityTotalEur, locale, {
                    compact: false,
                  })}
                </span>
              </div>

              <AllocationRows
                items={receipt.socialSecurityBreakdown}
                locale={locale}
                tone="amber"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2025 Statutory Deductions & Official Sources */}
      <section className="fs-card p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="fs-display text-lg text-ink">
            {t(locale, "taxDeductionsHeading")}
          </h2>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ["taxWorkDeduction", receipt.deductions.workIncomeDeductionEur],
                [
                  "taxMandatorySocial",
                  receipt.deductions.mandatorySocialDeductionEur,
                ],
                ["taxBasicDeduction", receipt.deductions.basicDeductionEur],
                [
                  "taxEarnedIncomeCredit",
                  receipt.deductions.earnedIncomeCreditEur,
                ],
                ["taxStateTaxable", receipt.deductions.stateTaxableIncomeEur],
                [
                  "taxMunicipalTaxable",
                  receipt.deductions.municipalTaxableIncomeEur,
                ],
              ] as const
            ).map(([labelKey, amount]) => (
              <div
                key={labelKey}
                className="flex items-baseline justify-between gap-2 border-b border-border/70 pb-1.5"
              >
                <dt className="text-muted">{t(locale, labelKey)}</dt>
                <dd className="figures font-semibold text-ink">
                  {formatEur(amount, locale, { compact: false })}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {includeEstimatedVat && (
          <p className="fs-callout">
            {getText(receipt.vatMethodologyNote, locale)}
          </p>
        )}

        <details className="border-t border-border pt-3.5">
          <summary className="cursor-pointer text-xs font-semibold text-muted hover:text-finnish-blue">
            {t(locale, "taxSourcesHeading")} ({taxSources.length})
          </summary>
          <ul className="mt-2.5 grid grid-cols-1 gap-x-6 gap-y-2 text-xs md:grid-cols-2">
            {taxSources.map((src) => (
              <li key={src.id} className="min-w-0">
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-finnish-blue hover:underline"
                >
                  <span>{getText(src.title, locale)}</span>
                  <ExternalLink
                    className="ml-1 inline size-3 align-text-top"
                    aria-hidden="true"
                  />
                </a>
                <div className="mt-0.5 text-[11px] text-muted">
                  {getText(src.agency, locale)}
                </div>
              </li>
            ))}
          </ul>
        </details>
      </section>
    </div>
  );
}
