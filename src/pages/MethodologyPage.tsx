import { ExternalLink } from "lucide-react";
import {
  TIER_ORDER,
  formatEur,
  formatPerCapita,
  getText,
  getTierSummary,
  sources,
  type Locale,
} from "@/data";
import { t, type MessageKey } from "@/i18n/messages";

interface MethodologyPageProps {
  locale: Locale;
}

const API_ENDPOINTS: readonly { path: string; descKey: MessageKey }[] = [
  { path: "/api/v1/health", descKey: "apiHealthDesc" },
  { path: "/api/v1/overview", descKey: "apiOverviewDesc" },
  { path: "/api/v1/tiers", descKey: "apiTiersDesc" },
  { path: "/api/v1/jurisdictions", descKey: "apiJurisdictionsDesc" },
  { path: "/api/v1/jurisdictions/:slug", descKey: "apiJurisdictionDetailDesc" },
  { path: "/api/v1/compare", descKey: "apiCompareDesc" },
  { path: "/api/v1/sources", descKey: "apiSourcesDesc" },
];

export function MethodologyPage({ locale }: MethodologyPageProps) {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="editorial-heading text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
        {t(locale, "methodologyTitle")}
      </h1>

      {/* 4 strictly separated tiers */}
      <section aria-labelledby="meth-tiers-heading" className="space-y-4">
        <h2
          id="meth-tiers-heading"
          className="editorial-heading text-xl font-semibold text-ink"
        >
          {t(locale, "methodologyTiersHeading")}
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {TIER_ORDER.map((tierId) => {
            const tier = getTierSummary(tierId);
            return (
              <article
                key={tier.tier}
                className="border border-border bg-surface p-4 sm:p-5 space-y-2.5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold text-ink">
                    {getText(tier.name, locale)}
                  </h3>
                  <span className="figures text-xs font-medium text-finnish-blue">
                    {tier.esaSectorCode} · {tier.entityCount}{" "}
                    {tier.entityCount === 1
                      ? t(locale, "tierEntity")
                      : t(locale, "tierEntities")}
                  </span>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                  <span>
                    {t(locale, "tierEsaTotalLabel")}:{" "}
                    <strong className="figures font-medium text-ink">
                      {formatEur(tier.esaTotalSpendingEur, locale)}
                    </strong>
                  </span>
                  <span>
                    {t(locale, "tierMedianLabel")}:{" "}
                    <strong className="figures font-medium text-ink">
                      {formatPerCapita(tier.medianPerCapitaEur, locale)}
                    </strong>
                  </span>
                </div>

                <p className="text-sm leading-6 text-ink">
                  {getText(tier.description, locale)}
                </p>
                <p className="text-xs leading-5 text-muted">
                  {getText(tier.accountingNote, locale)}
                </p>
                {tier.discontinuityNote && (
                  <p className="border-l-2 border-deficit bg-paper px-3 py-1.5 text-xs leading-5 text-ink">
                    {getText(tier.discontinuityNote, locale)}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* 2023 Sote reform, 2025 TE reform & Helsinki HVA90 */}
      <section
        aria-labelledby="meth-reforms-heading"
        className="border border-border bg-surface p-4 sm:p-6 space-y-3"
      >
        <h2
          id="meth-reforms-heading"
          className="editorial-heading text-xl font-semibold text-ink"
        >
          {t(locale, "methodologyReformsHeading")}
        </h2>
        <div className="max-w-3xl space-y-2.5 text-sm leading-6 text-ink">
          <p>{t(locale, "methodologyReformBody1")}</p>
          <p>{t(locale, "methodologyReformBody2")}</p>
          <p>{t(locale, "methodologyReformBody3")}</p>
        </div>
      </section>

      {/* Official Provenance Table */}
      <section
        aria-labelledby="meth-sources-heading"
        className="border border-border bg-surface p-4 sm:p-6"
      >
        <h2
          id="meth-sources-heading"
          className="editorial-heading text-xl font-semibold text-ink"
        >
          {t(locale, "methodologySourcesHeading")} ({sources.length})
        </h2>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-ink/25 text-xs font-medium text-muted">
                <th scope="col" className="py-2 pr-3 text-left font-medium">
                  {t(locale, "colAgency")}
                </th>
                <th scope="col" className="py-2 px-3 text-left font-medium">
                  {t(locale, "colDataset")}
                </th>
                <th scope="col" className="py-2 px-3 text-left font-medium">
                  {t(locale, "colYears")}
                </th>
                <th scope="col" className="py-2 pl-3 text-left font-medium">
                  {t(locale, "colBasis")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sources.map((src) => (
                <tr key={src.id} className="align-top">
                  <td className="py-2.5 pr-3 font-medium text-ink whitespace-nowrap">
                    {getText(src.agency, locale)}
                  </td>
                  <td className="py-2.5 px-3">
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-finnish-blue hover:underline"
                    >
                      <span>{getText(src.title, locale)}</span>
                      <ExternalLink
                        className="size-3 shrink-0"
                        aria-hidden="true"
                      />
                    </a>
                    <div className="mt-0.5 font-mono text-[11px] text-muted">
                      {src.tableOrEndpoint}
                    </div>
                  </td>
                  <td className="figures py-2.5 px-3 text-muted whitespace-nowrap">
                    {src.fiscalYears.length > 2
                      ? `${src.fiscalYears[0]}–${src.fiscalYears[src.fiscalYears.length - 1]}`
                      : src.fiscalYears.join(", ")}
                  </td>
                  <td className="py-2.5 pl-3 text-muted">
                    {getText(src.accountingBasis, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Public JSON API summary */}
      <section
        aria-labelledby="meth-api-heading"
        className="border border-border bg-surface p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="meth-api-heading"
            className="editorial-heading text-xl font-semibold text-ink"
          >
            {t(locale, "methodologyApiHeading")}
          </h2>
          <span className="text-xs text-muted">
            {t(locale, "methodologyApiNote")}
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-ink/25 text-xs font-medium text-muted">
                <th scope="col" className="py-2 pr-3 text-left font-medium">
                  {t(locale, "colEndpoint")}
                </th>
                <th scope="col" className="py-2 pl-3 text-left font-medium">
                  {t(locale, "colDescription")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {API_ENDPOINTS.map((ep) => (
                <tr key={ep.path}>
                  <td className="py-2 pr-3 font-mono text-xs text-finnish-blue whitespace-nowrap">
                    GET {ep.path}
                  </td>
                  <td className="py-2 pl-3 text-muted">
                    {t(locale, ep.descKey)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
