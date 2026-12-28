import {
  formatEur,
  formatPct,
  formatPerCapita,
  getTierSummary,
  overview,
  type JurisdictionBudget,
  type Locale,
} from "@/data";
import { ALL_OUTLIERS, getOutlierById } from "@/data/outliers";
import { SEARCH_INDEX_STATS } from "@/data/search";
import { TAX_RATES_2025 } from "@/data/tax";
import { getJurisdictionByUniqueSlug } from "./api";
import { CANONICAL_ORIGIN } from "./constants";

export type MatchedPageRoute =
  | { kind: "home"; locale: Locale }
  | { kind: "leads"; locale: Locale }
  | { kind: "compare"; locale: Locale }
  | { kind: "tax"; locale: Locale }
  | { kind: "search"; locale: Locale }
  | { kind: "embed-compare"; locale: Locale }
  | { kind: "embed-outlier"; locale: Locale }
  | { kind: "embed-budget"; locale: Locale }
  | { kind: "methodology"; locale: Locale }
  | { kind: "budget"; locale: Locale; jurisdiction: JurisdictionBudget }
  | { kind: "not-found"; locale: Locale };

export interface PageMeta {
  locale: Locale;
  status: 200 | 404;
  isEmbed: boolean;
  title: string;
  description: string;
  robots: string;
  canonicalUrl?: string;
  alternates?: {
    en: string;
    fi: string;
    xDefault: string;
  };
  rssFeedUrl?: string;
  rssFeedTitle?: string;
  ogType: "website" | "article";
  ogUrl: string;
  ogImageUrl: string;
  ogImageAlt: string;
  jsonLd?: Record<string, unknown>;
}

function parseLocaleSegment(segment: string): Locale | null {
  if (segment === "en" || segment === "fi") return segment;
  return null;
}

function inferFallbackLocale(pathname: string): Locale {
  return pathname === "/fi" || pathname.startsWith("/fi/") ? "fi" : "en";
}

export function matchPageRoute(pathname: string): MatchedPageRoute {
  if (pathname.includes("//")) {
    return { kind: "not-found", locale: inferFallbackLocale(pathname) };
  }

  const segments = pathname.split("/").filter((s) => s.length > 0);
  if (segments.length === 0) {
    return { kind: "not-found", locale: "en" };
  }

  const locale = parseLocaleSegment(segments[0]);
  if (!locale) {
    return { kind: "not-found", locale: inferFallbackLocale(pathname) };
  }

  if (segments.length === 1) {
    return { kind: "home", locale };
  }

  if (segments.length === 2) {
    switch (segments[1]) {
      case "leads":
        return { kind: "leads", locale };
      case "compare":
        return { kind: "compare", locale };
      case "tax":
        return { kind: "tax", locale };
      case "search":
        return { kind: "search", locale };
      case "methodology":
        return { kind: "methodology", locale };
      default:
        return { kind: "not-found", locale };
    }
  }

  if (segments.length === 3 && segments[1] === "embed") {
    switch (segments[2]) {
      case "compare":
        return { kind: "embed-compare", locale };
      case "outlier":
        return { kind: "embed-outlier", locale };
      case "budget":
        return { kind: "embed-budget", locale };
      default:
        return { kind: "not-found", locale };
    }
  }

  if (segments.length === 3 && segments[1] === "budget") {
    let decodedSlug: string;
    try {
      decodedSlug = decodeURIComponent(segments[2]);
    } catch {
      return { kind: "not-found", locale };
    }
    const jurisdiction = getJurisdictionByUniqueSlug(decodedSlug);
    if (jurisdiction) {
      return { kind: "budget", locale, jurisdiction };
    }
    return { kind: "not-found", locale };
  }

  return { kind: "not-found", locale };
}

/**
 * If a request path ends with a trailing slash (e.g. /en/ or /fi/leads/) AND
 * stripping trailing slashes resolves to a valid canonical page route, return the
 * canonical stripped pathname. Returns null for root "/" and invalid paths.
 */
export function resolveTrailingSlashRedirect(pathname: string): string | null {
  if (pathname.length <= 1 || !pathname.endsWith("/")) return null;
  const stripped = pathname.replace(/\/+$/, "");
  if (!stripped) return null;
  const match = matchPageRoute(stripped);
  return match.kind === "not-found" ? null : stripped;
}

function ogImageForJurisdiction(
  jurisdiction: JurisdictionBudget,
  locale: Locale,
): string {
  if (jurisdiction.tier === "county") {
    return `${CANONICAL_ORIGIN}/og/counties-${locale}.png`;
  }
  if (jurisdiction.tier === "municipality") {
    return `${CANONICAL_ORIGIN}/og/municipalities-${locale}.png`;
  }
  return `${CANONICAL_ORIGIN}/og/${locale}.png`;
}

export function buildPageMeta(
  match: MatchedPageRoute,
  searchParams?: URLSearchParams,
): PageMeta {
  const { locale } = match;
  const isFi = locale === "fi";
  const rssFeedUrl = `${CANONICAL_ORIGIN}/feeds/outliers.xml?lang=${locale}`;
  const rssFeedTitle = isFi
    ? "Finland Spends: Julkisen talouden poikkeamat (RSS)"
    : "Finland Spends: Official Fiscal Outliers (RSS)";

  if (match.kind === "home") {
    const enUrl = `${CANONICAL_ORIGIN}/en`;
    const fiUrl = `${CANONICAL_ORIGIN}/fi`;
    const ggSpend = formatEur(
      overview.generalGovConsolidatedSpendingEur,
      locale,
    );
    const stateSpend = formatEur(
      overview.stateActuals2025.totalSpendingEur,
      locale,
    );
    const debtPct = formatPct(overview.generalGovEdpDebtPctGdp, locale);

    return {
      locale,
      status: 200,
      isEmbed: false,
      title: isFi
        ? "Finland Spends — Suomen julkisen talouden menot"
        : "Finland Spends — Official Finnish Public Spending Explorer",
      description: isFi
        ? `Tutki Suomen ${ggSpend} julkisia menoja neljällä erillisellä tasolla: valtio (${stateSpend}), 23 hyvinvointialuetta, 35 kuntaa ja sosiaaliturvarahastot. Velka ${debtPct} BKT:sta (2025).`
        : `Explore Finland's ${ggSpend} public spending across 4 separate tiers: central state (${stateSpend}), 23 wellbeing counties, 35 municipalities, and social security funds. Public debt ${debtPct} of GDP (FY 2025).`,
      robots: "index, follow",
      canonicalUrl: isFi ? fiUrl : enUrl,
      alternates: { en: enUrl, fi: fiUrl, xDefault: enUrl },
      rssFeedUrl,
      rssFeedTitle,
      ogType: "website",
      ogUrl: isFi ? fiUrl : enUrl,
      ogImageUrl: `${CANONICAL_ORIGIN}/og/${locale}.png`,
      ogImageAlt: isFi
        ? "Finland Spends — Suomen julkisen talouden menot 2025"
        : "Finland Spends — Official Finnish Public Spending FY 2025",
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "Finland Spends",
        url: isFi ? fiUrl : enUrl,
        inLanguage: locale,
        description: isFi
          ? "Kaksikielinen Suomen julkisen talouden avoimen datan palvelu."
          : "Bilingual explorer of official Finnish public spending across four government tiers.",
        potentialAction: {
          "@type": "SearchAction",
          target: `${CANONICAL_ORIGIN}/${locale}/search?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
        publisher: {
          "@type": "Organization",
          name: "Finland Spends",
          url: CANONICAL_ORIGIN,
        },
      },
    };
  }

  if (match.kind === "leads") {
    const enUrl = `${CANONICAL_ORIGIN}/en/leads`;
    const fiUrl = `${CANONICAL_ORIGIN}/fi/leads`;
    const count = ALL_OUTLIERS.length;

    return {
      locale,
      status: 200,
      isEmbed: false,
      title: isFi
        ? "Julkisen talouden poikkeamat — Finland Spends"
        : "Finnish Fiscal Outliers & Leads — Finland Spends",
      description: isFi
        ? `${count} lähteistettyä budjettipoikkeamaa neljällä erillisellä hallintotasolla: alijäämät, velka- ja korkopaineet sekä asukaskohtaiset erot vuoden 2025 virallisesta datasta.`
        : `${count} source-cited fiscal outliers computed strictly within Finland's 4 separate government tiers: audited deficits, debt pressures, per-capita gaps, and service-mix shifts (FY 2025).`,
      robots: "index, follow",
      canonicalUrl: isFi ? fiUrl : enUrl,
      alternates: { en: enUrl, fi: fiUrl, xDefault: enUrl },
      rssFeedUrl,
      rssFeedTitle,
      ogType: "website",
      ogUrl: isFi ? fiUrl : enUrl,
      ogImageUrl: `${CANONICAL_ORIGIN}/og/leads-${locale}.png`,
      ogImageAlt: isFi
        ? "Finland Spends — Julkisen talouden poikkeamat 2025"
        : "Finland Spends — Official Fiscal Outliers FY 2025",
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: isFi
          ? "Julkisen talouden poikkeamat"
          : "Finnish Fiscal Outliers & Leads",
        url: isFi ? fiUrl : enUrl,
        inLanguage: locale,
        numberOfItems: count,
      },
    };
  }

  if (match.kind === "tax") {
    const enUrl = `${CANONICAL_ORIGIN}/en/tax`;
    const fiUrl = `${CANONICAL_ORIGIN}/fi/tax`;
    const muniCount = TAX_RATES_2025.municipalities.length;

    return {
      locale,
      status: 200,
      isEmbed: false,
      title: isFi
        ? "Suomalaisen veronmaksajan kuitti (2025) — Finland Spends"
        : "Finnish Taxpayer Receipt (2025) — Finland Spends",
      description: isFi
        ? `Laske vuoden 2025 virallinen verokuitti Finlex-säädösten ja ${muniCount} kunnan veroprosenttien perusteella: katso mihin eurosi menevät valtiossa, kunnassa, hyvinvointialueella ja sosiaaliturvassa.`
        : `Calculate your official 2025 Finnish taxpayer receipt using Finlex statutes and ${muniCount} municipal tax rates to see where your euros go across State ministries, your city, state-funded county care, and social security.`,
      robots: "index, follow",
      canonicalUrl: isFi ? fiUrl : enUrl,
      alternates: { en: enUrl, fi: fiUrl, xDefault: enUrl },
      ogType: "website",
      ogUrl: isFi ? fiUrl : enUrl,
      ogImageUrl: `${CANONICAL_ORIGIN}/og/tax-${locale}.png`,
      ogImageAlt: isFi
        ? "Finland Spends — Suomalaisen veronmaksajan kuitti 2025"
        : "Finland Spends — 2025 Finnish Taxpayer Receipt",
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        name: isFi
          ? "Suomalaisen veronmaksajan kuitti 2025"
          : "Finnish Taxpayer Receipt 2025",
        url: isFi ? fiUrl : enUrl,
        inLanguage: locale,
        applicationCategory: "FinanceApplication",
        operatingSystem: "Any",
      },
    };
  }

  if (match.kind === "search") {
    const enUrl = `${CANONICAL_ORIGIN}/en/search`;
    const fiUrl = `${CANONICAL_ORIGIN}/fi/search`;

    return {
      locale,
      status: 200,
      isEmbed: false,
      title: isFi
        ? "Hae julkisia menoja — Finland Spends"
        : "Search Finnish Public Spending — Finland Spends",
      description: isFi
        ? `Kaksikielinen haku ${SEARCH_INDEX_STATS.total} kohteesta: 61 julkisyhteisöä, 15 ministeriötä, 10 COFOG-tehtäväluokkaa, palveluluokat ja 37 budjettipoikkeamaa.`
        : `Bilingual EN/FI search across ${SEARCH_INDEX_STATS.total} indexed items: 61 jurisdictions, 15 State ministries, 10 COFOG functions, service categories, and 37 fiscal outliers.`,
      robots: "index, follow",
      canonicalUrl: isFi ? fiUrl : enUrl,
      alternates: { en: enUrl, fi: fiUrl, xDefault: enUrl },
      ogType: "website",
      ogUrl: isFi ? fiUrl : enUrl,
      ogImageUrl: `${CANONICAL_ORIGIN}/og/${locale}.png`,
      ogImageAlt: isFi
        ? "Finland Spends — Julkisen talouden haku"
        : "Finland Spends — Public Spending Search",
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "SearchResultsPage",
        name: isFi
          ? "Hae Suomen julkisia menoja"
          : "Search Finnish Public Spending",
        url: isFi ? fiUrl : enUrl,
        inLanguage: locale,
      },
    };
  }

  if (match.kind === "compare") {
    const enUrl = `${CANONICAL_ORIGIN}/en/compare`;
    const fiUrl = `${CANONICAL_ORIGIN}/fi/compare`;
    return {
      locale,
      status: 200,
      isEmbed: false,
      title: isFi
        ? "Vertaile julkisia budjetteja — Finland Spends"
        : "Compare Finnish Public Budgets — Finland Spends",
      description: isFi
        ? "Vertaile hyvinvointialueita, kuntia ja sosiaaliturvarahastoja rinnakkain samalla hallintotasolla ilman tasojen sekoittamista."
        : "Compare wellbeing services counties, municipalities, and social security funds side by side within strictly separated government tiers.",
      robots: "index, follow",
      canonicalUrl: isFi ? fiUrl : enUrl,
      alternates: { en: enUrl, fi: fiUrl, xDefault: enUrl },
      ogType: "website",
      ogUrl: isFi ? fiUrl : enUrl,
      ogImageUrl: `${CANONICAL_ORIGIN}/og/compare-${locale}.png`,
      ogImageAlt: isFi
        ? "Finland Spends — Budjettivertailu"
        : "Finland Spends — Side-by-Side Budget Comparison",
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: isFi
          ? "Vertaile julkisia budjetteja"
          : "Compare Finnish Public Budgets",
        url: isFi ? fiUrl : enUrl,
        inLanguage: locale,
      },
    };
  }

  if (match.kind === "embed-compare") {
    const enUrl = `${CANONICAL_ORIGIN}/en/compare`;
    const fiUrl = `${CANONICAL_ORIGIN}/fi/compare`;
    return {
      locale,
      status: 200,
      isEmbed: true,
      title: isFi
        ? "Upotettava budjettivertailu — Finland Spends"
        : "Embedded Budget Comparison — Finland Spends",
      description: isFi
        ? "Upotettava Finland Spends -budjettivertailu virallisesta vuoden 2025 tilinpäätösdatasta."
        : "Embeddable Finland Spends peer budget comparison from official FY 2025 public accounts.",
      robots: "noindex, follow",
      canonicalUrl: isFi ? fiUrl : enUrl,
      alternates: { en: enUrl, fi: fiUrl, xDefault: enUrl },
      ogType: "website",
      ogUrl: isFi ? fiUrl : enUrl,
      ogImageUrl: `${CANONICAL_ORIGIN}/og/compare-${locale}.png`,
      ogImageAlt: isFi
        ? "Finland Spends — Budjettivertailu"
        : "Finland Spends — Budget Comparison",
    };
  }

  if (match.kind === "embed-outlier") {
    const enUrl = `${CANONICAL_ORIGIN}/en/leads`;
    const fiUrl = `${CANONICAL_ORIGIN}/fi/leads`;
    const idParam = searchParams?.get("id")?.trim();
    const outlier = idParam ? getOutlierById(idParam) : undefined;
    return {
      locale,
      status: 200,
      isEmbed: true,
      title: outlier
        ? `${outlier.title[locale]} — Finland Spends`
        : isFi
          ? "Upotettava budjettipoikkeama — Finland Spends"
          : "Embedded Fiscal Outlier — Finland Spends",
      description: outlier
        ? outlier.summary[locale]
        : isFi
          ? "Upotettava Finland Spends -poikkeamakortti virallisesta vuoden 2025 tilinpäätösdatasta."
          : "Embeddable Finland Spends fiscal outlier card from official FY 2025 public accounts.",
      robots: "noindex, follow",
      canonicalUrl: isFi ? fiUrl : enUrl,
      alternates: { en: enUrl, fi: fiUrl, xDefault: enUrl },
      ogType: "article",
      ogUrl: isFi ? fiUrl : enUrl,
      ogImageUrl: `${CANONICAL_ORIGIN}/og/leads-${locale}.png`,
      ogImageAlt: isFi
        ? "Finland Spends — Julkisen talouden poikkeama"
        : "Finland Spends — Fiscal Outlier Card",
    };
  }

  if (match.kind === "embed-budget") {
    const slugParam = (
      searchParams?.get("slug") ?? searchParams?.get("id")
    )?.trim();
    const jurisdiction = slugParam
      ? getJurisdictionByUniqueSlug(slugParam)
      : undefined;
    const enUrl = jurisdiction
      ? `${CANONICAL_ORIGIN}/en/budget/${jurisdiction.slug}`
      : `${CANONICAL_ORIGIN}/en`;
    const fiUrl = jurisdiction
      ? `${CANONICAL_ORIGIN}/fi/budget/${jurisdiction.slug}`
      : `${CANONICAL_ORIGIN}/fi`;

    return {
      locale,
      status: 200,
      isEmbed: true,
      title: jurisdiction
        ? isFi
          ? `${jurisdiction.name.fi} (${jurisdiction.fiscalYear}) — Upotus — Finland Spends`
          : `${jurisdiction.name.en} Budget (${jurisdiction.fiscalYear}) — Embed — Finland Spends`
        : isFi
          ? "Upotettava budjettikortti — Finland Spends"
          : "Embedded Budget Summary — Finland Spends",
      description: jurisdiction
        ? isFi
          ? `${jurisdiction.name.fi}: menot ${formatEur(jurisdiction.totalSpendingEur, "fi")} (${formatPerCapita(jurisdiction.perCapitaEur, "fi")}), tulos ${formatEur(jurisdiction.fiscalBalanceEur, "fi", { signed: true })}.`
          : `${jurisdiction.name.en}: ${formatEur(jurisdiction.totalSpendingEur, "en")} spending (${formatPerCapita(jurisdiction.perCapitaEur, "en")}/person), ${formatEur(jurisdiction.fiscalBalanceEur, "en", { signed: true })} balance.`
        : isFi
          ? "Upotettava Finland Spends -budjettikortti virallisesta vuoden 2025 tilinpäätösdatasta."
          : "Embeddable Finland Spends budget summary card from official FY 2025 public accounts.",
      robots: "noindex, follow",
      canonicalUrl: isFi ? fiUrl : enUrl,
      alternates: { en: enUrl, fi: fiUrl, xDefault: enUrl },
      ogType: "article",
      ogUrl: isFi ? fiUrl : enUrl,
      ogImageUrl: jurisdiction
        ? ogImageForJurisdiction(jurisdiction, locale)
        : `${CANONICAL_ORIGIN}/og/${locale}.png`,
      ogImageAlt: jurisdiction
        ? jurisdiction.name[locale]
        : "Finland Spends",
    };
  }

  if (match.kind === "methodology") {
    const enUrl = `${CANONICAL_ORIGIN}/en/methodology`;
    const fiUrl = `${CANONICAL_ORIGIN}/fi/methodology`;
    return {
      locale,
      status: 200,
      isEmbed: false,
      title: isFi
        ? "Menetelmät ja viralliset lähteet — Finland Spends"
        : "Methodology & Official Sources — Finland Spends",
      description: isFi
        ? "Neljän hallintotason erottelu, vuoden 2023 sote-uudistuksen katkos, viralliset Tilastokeskuksen, Valtiokonttorin ja Finlexin lähteet sekä julkinen API, RSS ja MCP."
        : "Four-tier accounting methodology, 2023 sote reform discontinuity notes, official Statistics Finland, State Treasury, and Finlex sources, plus REST API, RSS, and MCP.",
      robots: "index, follow",
      canonicalUrl: isFi ? fiUrl : enUrl,
      alternates: { en: enUrl, fi: fiUrl, xDefault: enUrl },
      ogType: "article",
      ogUrl: isFi ? fiUrl : enUrl,
      ogImageUrl: `${CANONICAL_ORIGIN}/og/${locale}.png`,
      ogImageAlt: isFi
        ? "Finland Spends — Menetelmät ja lähteet"
        : "Finland Spends — Methodology & Official Sources",
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "Dataset",
        name: isFi
          ? "Finland Spends — Suomen julkisen talouden aineisto (2025)"
          : "Finland Spends — Official Finnish Public Spending Dataset (FY 2025)",
        url: isFi ? fiUrl : enUrl,
        inLanguage: ["en", "fi"],
        creator: {
          "@type": "Organization",
          name: "Finland Spends",
          url: CANONICAL_ORIGIN,
        },
        distribution: {
          "@type": "DataDownload",
          encodingFormat: "application/json",
          contentUrl: `${CANONICAL_ORIGIN}/api/v1/overview`,
        },
      },
    };
  }

  if (match.kind === "budget") {
    const j = match.jurisdiction;
    const tierSummary = getTierSummary(j.tier);
    const enUrl = `${CANONICAL_ORIGIN}/en/budget/${j.slug}`;
    const fiUrl = `${CANONICAL_ORIGIN}/fi/budget/${j.slug}`;
    const currentUrl = isFi ? fiUrl : enUrl;
    const name = j.name[locale];
    const spend = formatEur(j.totalSpendingEur, locale);
    const perCapita = formatPerCapita(j.perCapitaEur, locale);
    const balance = formatEur(j.fiscalBalanceEur, locale, { signed: true });

    return {
      locale,
      status: 200,
      isEmbed: false,
      title: isFi
        ? `${name} (${j.fiscalYear}) — Finland Spends`
        : `${name} Budget (${j.fiscalYear}) — Finland Spends`,
      description: isFi
        ? `${name} (${j.fiscalYear}): menot ${spend} (${perCapita}), tulos ${balance}. Taso: ${tierSummary.shortName.fi} (${tierSummary.esaSectorCode}).`
        : `${name} FY ${j.fiscalYear} budget: ${spend} spending (${perCapita}/person), ${balance} fiscal balance. Tier: ${tierSummary.shortName.en} (${tierSummary.esaSectorCode}).`,
      robots: "index, follow",
      canonicalUrl: currentUrl,
      alternates: { en: enUrl, fi: fiUrl, xDefault: enUrl },
      ogType: "article",
      ogUrl: currentUrl,
      ogImageUrl: ogImageForJurisdiction(j, locale),
      ogImageAlt: isFi
        ? `${name} — julkinen talous ${j.fiscalYear}`
        : `${name} — FY ${j.fiscalYear} Public Budget`,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "Dataset",
        name: isFi
          ? `${name} — julkiset menot ${j.fiscalYear}`
          : `${name} — FY ${j.fiscalYear} Public Spending`,
        description: isFi
          ? `Viralliset menot ${spend} (${perCapita}), tulos ${balance}.`
          : `Official spending ${spend} (${perCapita}/person), fiscal balance ${balance}.`,
        url: currentUrl,
        inLanguage: locale,
        temporalCoverage: String(j.fiscalYear),
        distribution: {
          "@type": "DataDownload",
          encodingFormat: "application/json",
          contentUrl: `${CANONICAL_ORIGIN}/api/v1/jurisdictions/${j.slug}`,
        },
      },
    };
  }

  return {
    locale,
    status: 404,
    isEmbed: false,
    title: isFi
      ? "Sivua ei löytynyt (404) — Finland Spends"
      : "Page Not Found (404) — Finland Spends",
    description: isFi
      ? "Haettua sivua tai hallintoyksikköä ei löytynyt Finland Spends -palvelusta."
      : "The requested page or Finnish public jurisdiction could not be found on Finland Spends.",
    robots: "noindex, follow",
    ogType: "website",
    ogUrl: `${CANONICAL_ORIGIN}/${locale}`,
    ogImageUrl: `${CANONICAL_ORIGIN}/og/${locale}.png`,
    ogImageAlt: "Finland Spends",
  };
}

function escapeHtmlAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeHtmlText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
}

export function renderHeadTags(meta: PageMeta): string {
  const ogLocale = meta.locale === "fi" ? "fi_FI" : "en_US";
  const ogAltLocale = meta.locale === "fi" ? "en_US" : "fi_FI";

  const tags: string[] = [
    `<title>${escapeHtmlText(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta name="robots" content="${escapeHtmlAttr(meta.robots)}" />`,
    `<meta name="theme-color" content="#003580" />`,
    `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`,
    `<link rel="manifest" href="/manifest.webmanifest" />`,
  ];

  if (meta.canonicalUrl) {
    tags.push(
      `<link rel="canonical" href="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
    );
  }
  if (meta.alternates) {
    tags.push(
      `<link rel="alternate" hreflang="en" href="${escapeHtmlAttr(meta.alternates.en)}" />`,
      `<link rel="alternate" hreflang="fi" href="${escapeHtmlAttr(meta.alternates.fi)}" />`,
      `<link rel="alternate" hreflang="x-default" href="${escapeHtmlAttr(meta.alternates.xDefault)}" />`,
    );
  }
  if (meta.rssFeedUrl && meta.rssFeedTitle) {
    tags.push(
      `<link rel="alternate" type="application/rss+xml" title="${escapeHtmlAttr(meta.rssFeedTitle)}" href="${escapeHtmlAttr(meta.rssFeedUrl)}" />`,
    );
  }

  tags.push(
    `<meta property="og:type" content="${meta.ogType}" />`,
    `<meta property="og:site_name" content="Finland Spends" />`,
    `<meta property="og:locale" content="${ogLocale}" />`,
    `<meta property="og:locale:alternate" content="${ogAltLocale}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(meta.ogUrl)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(meta.ogImageUrl)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:type" content="image/png" />`,
    `<meta property="og:image:alt" content="${escapeHtmlAttr(meta.ogImageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(meta.ogImageUrl)}" />`,
  );

  if (meta.jsonLd) {
    tags.push(
      `<script type="application/ld+json">${serializeJsonLd(meta.jsonLd)}</script>`,
    );
  }

  return `\n    ${tags.join("\n    ")}\n  `;
}

interface HtmlRewriterElement {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  append(content: string, options?: { html?: boolean }): void;
  remove(): void;
}

interface HtmlRewriterLike {
  on(
    selector: string,
    handlers: { element?: (el: HtmlRewriterElement) => void },
  ): HtmlRewriterLike;
  transform(response: Response): Response;
}

type HtmlRewriterCtor = new () => HtmlRewriterLike;

function getNativeHtmlRewriter(): HtmlRewriterCtor | undefined {
  const maybe = (globalThis as { HTMLRewriter?: unknown }).HTMLRewriter;
  return typeof maybe === "function" ? (maybe as HtmlRewriterCtor) : undefined;
}

/**
 * Fallback head rewriter for Node/Vitest where global HTMLRewriter is absent.
 * Produces identical head metadata to the Cloudflare Workers HTMLRewriter path.
 */
function rewriteHtmlString(html: string, meta: PageMeta): string {
  let out = html;

  if (/<html\b[^>]*>/i.test(out)) {
    out = out.replace(/<html\b([^>]*)>/i, (_full, attrs: string) => {
      if (/\blang\s*=/i.test(attrs)) {
        return `<html${attrs.replace(/\blang\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, `lang="${meta.locale}"`)}>`;
      }
      return `<html lang="${meta.locale}"${attrs}>`;
    });
  }

  out = out.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, "");
  out = out.replace(
    /<meta\b[^>]*\b(?:name\s*=\s*["'](?:description|robots|theme-color|twitter:[^"']+)["']|property\s*=\s*["']og:[^"']+["'])[^>]*\/?>/gi,
    "",
  );
  out = out.replace(
    /<link\b[^>]*\brel\s*=\s*["'](?:canonical|alternate|icon|manifest)["'][^>]*\/?>/gi,
    "",
  );
  out = out.replace(
    /<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi,
    "",
  );

  const headTags = renderHeadTags(meta);
  if (/<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, `${headTags}</head>`);
  } else {
    out = `${headTags}${out}`;
  }
  return out;
}

export async function rewriteHtmlDocument(
  assetResponse: Response,
  meta: PageMeta,
  headers: Headers,
): Promise<Response> {
  const NativeRewriter = getNativeHtmlRewriter();
  if (NativeRewriter) {
    const headTags = renderHeadTags(meta);
    const rewriter = new NativeRewriter()
      .on("html", {
        element(el) {
          el.setAttribute("lang", meta.locale);
        },
      })
      .on("title", {
        element(el) {
          el.remove();
        },
      })
      .on("meta", {
        element(el) {
          const name = (el.getAttribute("name") ?? "").toLowerCase();
          const prop = (el.getAttribute("property") ?? "").toLowerCase();
          if (
            name === "description" ||
            name === "robots" ||
            name === "theme-color" ||
            name.startsWith("twitter:") ||
            prop.startsWith("og:")
          ) {
            el.remove();
          }
        },
      })
      .on("link", {
        element(el) {
          const rel = (el.getAttribute("rel") ?? "").toLowerCase();
          if (
            rel === "canonical" ||
            rel === "alternate" ||
            rel === "icon" ||
            rel === "manifest"
          ) {
            el.remove();
          }
        },
      })
      .on("script", {
        element(el) {
          if (
            (el.getAttribute("type") ?? "").toLowerCase() ===
            "application/ld+json"
          ) {
            el.remove();
          }
        },
      })
      .on("head", {
        element(el) {
          el.append(headTags, { html: true });
        },
      });

    const transformed = rewriter.transform(assetResponse);
    return new Response(transformed.body, {
      status: meta.status,
      headers,
    });
  }

  const rawHtml = await assetResponse.text();
  const rewritten = rewriteHtmlString(rawHtml, meta);
  return new Response(rewritten, {
    status: meta.status,
    headers,
  });
}
