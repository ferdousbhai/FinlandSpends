import {
  ALL_JURISDICTIONS,
  TIER_ORDER,
  formatEur,
  formatPct,
  formatPerCapita,
  formatPopulation,
  getTierSummary,
  overview,
  sources,
} from "@/data";
import { ALL_OUTLIERS } from "@/data/outliers";
import { SEARCH_INDEX_STATS } from "@/data/search";
import { TAX_RATES_2025 } from "@/data/tax";
import { CANONICAL_ORIGIN, escapeXml } from "./constants";

export function buildRobotsTxt(): string {
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /en/embed/",
    "Disallow: /fi/embed/",
    "",
    `Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml`,
    "",
  ].join("\n");
}

interface SitemapEntry {
  pathSuffix: string;
  priority: string;
  changefreq: string;
}

export function buildSitemapXml(): string {
  const lastmod = overview.generatedAt.slice(0, 10);

  const baseRoutes: SitemapEntry[] = [
    { pathSuffix: "", priority: "1.0", changefreq: "monthly" },
    { pathSuffix: "/leads", priority: "0.9", changefreq: "monthly" },
    { pathSuffix: "/compare", priority: "0.8", changefreq: "monthly" },
    { pathSuffix: "/tax", priority: "0.8", changefreq: "monthly" },
    { pathSuffix: "/search", priority: "0.7", changefreq: "monthly" },
    { pathSuffix: "/methodology", priority: "0.7", changefreq: "monthly" },
  ];

  const jurisdictionRoutes: SitemapEntry[] = ALL_JURISDICTIONS.map((j) => ({
    pathSuffix: `/budget/${j.slug}`,
    priority: j.tier === "state" ? "0.9" : "0.7",
    changefreq: "monthly",
  }));

  const entries = [...baseRoutes, ...jurisdictionRoutes];
  const urlNodes: string[] = [];

  for (const entry of entries) {
    const enUrl = `${CANONICAL_ORIGIN}/en${entry.pathSuffix}`;
    const fiUrl = `${CANONICAL_ORIGIN}/fi${entry.pathSuffix}`;

    for (const loc of [enUrl, fiUrl]) {
      urlNodes.push(
        [
          "  <url>",
          `    <loc>${escapeXml(loc)}</loc>`,
          `    <lastmod>${escapeXml(lastmod)}</lastmod>`,
          `    <changefreq>${entry.changefreq}</changefreq>`,
          `    <priority>${entry.priority}</priority>`,
          `    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enUrl)}" />`,
          `    <xhtml:link rel="alternate" hreflang="fi" href="${escapeXml(fiUrl)}" />`,
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(enUrl)}" />`,
          "  </url>",
        ].join("\n"),
      );
    }
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urlNodes,
    "</urlset>",
    "",
  ].join("\n");
}

export function buildLlmsTxt(): string {
  const tierLines = TIER_ORDER.map((tierId) => {
    const t = getTierSummary(tierId);
    return `- **${t.name.en}** (\`tier=${t.tier}\`, ESA \`${t.esaSectorCode}\`, ${t.entityCount} entities): ESA total ${formatEur(t.esaTotalSpendingEur, "en")}, covered ${formatEur(t.coveredSpendingEur, "en")}, median ${formatPerCapita(t.medianPerCapitaEur, "en")}/person.`;
  });

  const sourceLines = sources.map(
    (s) =>
      `- ${s.agency.en}: ${s.title.en} (\`${s.tableOrEndpoint}\`) — ${s.url}`,
  );

  return [
    "# Finland Spends",
    "",
    `> Bilingual (EN/FI) public-spending explorer for Finland built from official FY ${overview.latestActualYear} actuals, FY ${overview.latestBudgetYear} State budget, and 2025 Finlex tax statute datasets (${CANONICAL_ORIGIN}).`,
    "",
    "## Headline National Figures (FY 2025 Official Actuals)",
    `- Population: ${formatPopulation(overview.population, "en")}`,
    `- Consolidated General Government (S13): ${formatEur(overview.generalGovConsolidatedSpendingEur, "en")} spending (${formatPerCapita(overview.generalGovPerCapitaEur, "en")}/person), ${formatEur(overview.generalGovConsolidatedRevenueEur, "en")} revenue, ${formatEur(overview.generalGovBalanceEur, "en", { signed: true })} balance (${formatPct(overview.generalGovBalancePctGdp, "en", { signed: true })} of GDP)`,
    `- General Government Gross Debt (EDP): ${formatEur(overview.generalGovEdpDebtEur, "en")} (${formatPct(overview.generalGovEdpDebtPctGdp, "en")} of GDP)`,
    `- Central State On-Budget Actuals (2025): ${formatEur(overview.stateActuals2025.totalSpendingEur, "en")} spending, ${formatEur(overview.stateActuals2025.totalRevenueExclBorrowingEur, "en")} revenue excl. borrowing, ${formatEur(overview.stateActuals2025.fiscalBalanceEur, "en", { signed: true })} balance`,
    `- Central State Effective Budget (2026): ${formatEur(overview.stateBudget2026.totalSpendingEur, "en")} spending, ${formatEur(overview.stateBudget2026.fiscalBalanceEur, "en", { signed: true })} balance`,
    "",
    "## 4 Strictly Separated Government Tiers",
    "Never mix entities from different tiers in medians, peer rankings, or comparison charts. Note the 1 January 2023 sote reform discontinuity (municipalities transferred healthcare, social care, and rescue to wellbeing services counties; Helsinki sotepe is separated as `helsinki-sote` under `county` so Helsinki municipality compares cleanly to Espoo/Tampere/Vantaa).",
    ...tierLines,
    "",
    "## Web Pages (EN & FI)",
    `- Home: ${CANONICAL_ORIGIN}/en | ${CANONICAL_ORIGIN}/fi`,
    `- Fiscal Outliers (${ALL_OUTLIERS.length} same-tier leads): ${CANONICAL_ORIGIN}/en/leads | ${CANONICAL_ORIGIN}/fi/leads`,
    `- Peer Compare (same-tier only): ${CANONICAL_ORIGIN}/en/compare | ${CANONICAL_ORIGIN}/fi/compare`,
    `- Finnish Taxpayer Receipt (${TAX_RATES_2025.municipalities.length} municipal rates): ${CANONICAL_ORIGIN}/en/tax | ${CANONICAL_ORIGIN}/fi/tax`,
    `- Bilingual Search (${SEARCH_INDEX_STATS.total} items): ${CANONICAL_ORIGIN}/en/search | ${CANONICAL_ORIGIN}/fi/search`,
    `- Methodology & Sources: ${CANONICAL_ORIGIN}/en/methodology | ${CANONICAL_ORIGIN}/fi/methodology`,
    `- Jurisdiction Detail (${ALL_JURISDICTIONS.length} entities): ${CANONICAL_ORIGIN}/en/budget/{slug} | ${CANONICAL_ORIGIN}/fi/budget/{slug}`,
    `- Embeddable Cards (noindex): ${CANONICAL_ORIGIN}/en/embed/{compare,outlier,budget}`,
    `- Sitemap (134 canonical URLs): ${CANONICAL_ORIGIN}/sitemap.xml`,
    "",
    "## Public Read-Only JSON API & Feeds",
    `- OpenAPI 3.1.0 Spec: ${CANONICAL_ORIGIN}/api/v1/openapi.json`,
    `- Health: ${CANONICAL_ORIGIN}/api/v1/health`,
    `- National Overview: ${CANONICAL_ORIGIN}/api/v1/overview`,
    `- Executive Fiscal Briefing: ${CANONICAL_ORIGIN}/api/v1/briefing`,
    `- Tier Summaries: ${CANONICAL_ORIGIN}/api/v1/tiers`,
    `- Jurisdictions (optional ?tier=state|county|municipality|social_security): ${CANONICAL_ORIGIN}/api/v1/jurisdictions`,
    `- Single Jurisdiction: ${CANONICAL_ORIGIN}/api/v1/jurisdictions/{slug} (e.g. pirkanmaa, helsinki, finland)`,
    `- Same-Tier Compare: ${CANONICAL_ORIGIN}/api/v1/compare?tier=county&ids=pirkanmaa,southwest-finland,north-ostrobothnia`,
    `- Fiscal Outliers (optional ?tier=&severity=&kind=): ${CANONICAL_ORIGIN}/api/v1/anomalies`,
    `- Bilingual Spending Search (?q=&tier=&kind=&limit=): ${CANONICAL_ORIGIN}/api/v1/search?q=helsinki`,
    `- 2025 Finnish Taxpayer Receipt (?income=50000&municipality=tampere&ageGroup=under53): ${CANONICAL_ORIGIN}/api/v1/tax`,
    `- Official Sources (${sources.length} verified citations): ${CANONICAL_ORIGIN}/api/v1/sources`,
    `- RSS 2.0 Outliers Feed (?lang=en|fi): ${CANONICAL_ORIGIN}/feeds/outliers.xml`,
    "",
    "## Remote MCP Server (Streamable HTTP JSON-RPC 2.0)",
    `- Endpoint (GET server card / POST JSON-RPC 2.0 / OPTIONS CORS): ${CANONICAL_ORIGIN}/api/mcp`,
    "- Read-only tools: `get_finland_overview`, `list_jurisdictions`, `get_jurisdiction_budget`, `compare_peers`, `list_fiscal_outliers`, `calculate_finnish_tax_receipt`, `search_finland_spending`.",
    "",
    "## Official Data Sources",
    ...sourceLines,
    "",
  ].join("\n");
}
