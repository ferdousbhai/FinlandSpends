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

const API_ENDPOINTS: readonly {
  method: "GET" | "POST / GET";
  path: string;
  href?: string;
  descKey: MessageKey;
}[] = [
  {
    method: "GET",
    path: "/api/v1/health",
    href: "/api/v1/health",
    descKey: "apiHealthDesc",
  },
  {
    method: "GET",
    path: "/api/v1/overview",
    href: "/api/v1/overview",
    descKey: "apiOverviewDesc",
  },
  {
    method: "GET",
    path: "/api/v1/tiers",
    href: "/api/v1/tiers",
    descKey: "apiTiersDesc",
  },
  {
    method: "GET",
    path: "/api/v1/jurisdictions",
    href: "/api/v1/jurisdictions",
    descKey: "apiJurisdictionsDesc",
  },
  {
    method: "GET",
    path: "/api/v1/jurisdictions/:slug",
    href: "/api/v1/jurisdictions/helsinki",
    descKey: "apiJurisdictionDetailDesc",
  },
  {
    method: "GET",
    path: "/api/v1/compare",
    href: "/api/v1/compare?tier=municipality&ids=helsinki,espoo,tampere",
    descKey: "apiCompareDesc",
  },
  {
    method: "GET",
    path: "/api/v1/anomalies",
    href: "/api/v1/anomalies",
    descKey: "apiAnomaliesDesc",
  },
  {
    method: "GET",
    path: "/api/v1/briefing",
    href: "/api/v1/briefing",
    descKey: "apiBriefingDesc",
  },
  {
    method: "GET",
    path: "/api/v1/search",
    href: "/api/v1/search?q=helsinki",
    descKey: "apiSearchDesc",
  },
  {
    method: "GET",
    path: "/api/v1/tax",
    href: "/api/v1/tax?income=48000&municipality=helsinki",
    descKey: "apiTaxDesc",
  },
  {
    method: "GET",
    path: "/api/v1/sources",
    href: "/api/v1/sources",
    descKey: "apiSourcesDesc",
  },
  {
    method: "GET",
    path: "/api/v1/openapi.json",
    href: "/api/v1/openapi.json",
    descKey: "apiOpenApiDesc",
  },
  {
    method: "GET",
    path: "/feeds/outliers.xml",
    href: "/feeds/outliers.xml",
    descKey: "apiRssDesc",
  },
  {
    method: "POST / GET",
    path: "/api/mcp",
    href: "/api/mcp",
    descKey: "apiMcpDesc",
  },
];

export function MethodologyPage({ locale }: MethodologyPageProps) {
  return (
    <div className="fs-shell space-y-8 py-6 sm:py-8">
      <h1 className="fs-display text-2xl sm:text-3xl">
        {t(locale, "methodologyTitle")}
      </h1>

      {/* 4 strictly separated tiers */}
      <section aria-labelledby="meth-tiers-heading" className="space-y-4">
        <h2 id="meth-tiers-heading" className="fs-display text-xl">
          {t(locale, "methodologyTiersHeading")}
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {TIER_ORDER.map((tierId) => {
            const tier = getTierSummary(tierId);
            return (
              <article
                key={tier.tier}
                className="fs-card space-y-2.5 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold text-ink">
                    {getText(tier.name, locale)}
                  </h3>
                  <span className="fs-mono-code font-medium text-finnish-blue">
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
                  {tier.entityCount > 2 && (
                    <span>
                      {t(locale, "tierMedianLabel")}:{" "}
                      <strong className="figures font-medium text-ink">
                        {formatPerCapita(tier.medianPerCapitaEur, locale)}
                      </strong>
                    </span>
                  )}
                </div>

                <p className="text-sm leading-6 text-ink">
                  {getText(tier.description, locale)}
                </p>
                <p className="text-xs leading-5 text-muted">
                  {getText(tier.accountingNote, locale)}
                </p>
                {tier.discontinuityNote && (
                  <p className="fs-callout fs-callout-deficit text-xs">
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
        className="fs-card space-y-3 p-4 sm:p-6"
      >
        <h2 id="meth-reforms-heading" className="fs-display text-xl">
          {t(locale, "methodologyReformsHeading")}
        </h2>
        <div className="max-w-3xl space-y-2.5 text-sm leading-6 text-ink">
          <p>{t(locale, "methodologyReformBody1")}</p>
          <p>{t(locale, "methodologyReformBody2")}</p>
          <p>{t(locale, "methodologyReformBody3")}</p>
        </div>
      </section>

      {/* 2025 Finlex Taxpayer Receipt Statutes */}
      <section
        aria-labelledby="meth-tax-heading"
        className="fs-card space-y-3 p-4 sm:p-6"
      >
        <h2 id="meth-tax-heading" className="fs-display text-xl">
          {t(locale, "methodologyTaxHeading")}
        </h2>
        <div className="max-w-3xl space-y-2.5 text-sm leading-6 text-ink">
          <p>{t(locale, "methodologyTaxBody1")}</p>
          <p>{t(locale, "methodologyTaxBody2")}</p>
        </div>
      </section>

      {/* Official Provenance Table */}
      <section
        aria-labelledby="meth-sources-heading"
        className="fs-card p-4 sm:p-6"
      >
        <h2 id="meth-sources-heading" className="fs-display text-xl">
          {t(locale, "methodologySourcesHeading")} ({sources.length})
        </h2>

        <div className="mt-4 overflow-x-auto">
          <table className="fs-table w-full min-w-[640px] table-fixed text-xs sm:text-sm">
            <thead>
              <tr>
                <th
                  scope="col"
                  className="w-[18%] py-2 pr-3 text-left font-medium"
                >
                  {t(locale, "colAgency")}
                </th>
                <th
                  scope="col"
                  className="w-[37%] py-2 px-3 text-left font-medium"
                >
                  {t(locale, "colDataset")}
                </th>
                <th
                  scope="col"
                  className="w-[11%] py-2 px-3 text-left font-medium"
                >
                  {t(locale, "colYears")}
                </th>
                <th
                  scope="col"
                  className="w-[34%] py-2 pl-3 text-left font-medium"
                >
                  {t(locale, "colBasis")}
                </th>
              </tr>
            </thead>
            <tbody>
              {sources.map((src) => (
                <tr key={src.id} className="align-top">
                  <td className="py-2.5 pr-3 font-medium whitespace-normal break-words text-ink">
                    {getText(src.agency, locale)}
                  </td>
                  <td className="py-2.5 px-3 break-words">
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
                    <div className="fs-mono-code mt-0.5 break-all text-muted">
                      {src.tableOrEndpoint}
                    </div>
                  </td>
                  <td className="figures py-2.5 px-3 whitespace-nowrap text-muted">
                    {src.fiscalYears.length > 2
                      ? `${src.fiscalYears[0]}–${src.fiscalYears[src.fiscalYears.length - 1]}`
                      : src.fiscalYears.join(", ")}
                  </td>
                  <td className="py-2.5 pl-3 break-words text-muted">
                    {getText(src.accountingBasis, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Public JSON API, RSS & Remote MCP summary */}
      <section
        id="api"
        aria-labelledby="meth-api-heading"
        className="fs-card scroll-mt-20 p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="meth-api-heading" className="fs-display text-xl">
            {t(locale, "methodologyApiHeading")}
          </h2>
          <span className="text-xs text-muted">
            {t(locale, "methodologyApiNote")}
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="fs-table min-w-[560px] text-xs sm:text-sm">
            <thead>
              <tr>
                <th scope="col" className="py-2 pr-3 text-left font-medium">
                  {t(locale, "colEndpoint")}
                </th>
                <th scope="col" className="py-2 pl-3 text-left font-medium">
                  {t(locale, "colDescription")}
                </th>
              </tr>
            </thead>
            <tbody>
              {API_ENDPOINTS.map((ep) => (
                <tr key={ep.path}>
                  <td className="py-2 pr-3 font-mono text-xs whitespace-nowrap text-finnish-blue">
                    {ep.href ? (
                      <a href={ep.href} className="hover:underline">
                        {ep.method} {ep.path}
                      </a>
                    ) : (
                      <span>
                        {ep.method} {ep.path}
                      </span>
                    )}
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
