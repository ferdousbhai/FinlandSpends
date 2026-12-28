import {
  ALL_JURISDICTIONS,
  TIER_ORDER,
  computeMedian,
  getJurisdictionsByTier,
  getPeerRank,
  getSourceById,
  getSourcesForJurisdiction,
  getTierSummary,
  overview,
  sources,
  tiers,
  type JurisdictionBudget,
  type PeerRankMetric,
  type TierId,
} from "@/data";
import {
  ALL_OUTLIERS,
  getHomeFindings,
  getOutliersByTier,
  getTierPerCapitaDistribution,
  type FiscalOutlier,
  type OutlierKind,
  type OutlierSeverity,
} from "@/data/outliers";
import {
  SEARCH_INDEX_STATS,
  searchSpending,
  type SearchResultKind,
} from "@/data/search";
import {
  TAX_RATES_2025,
  calculateTaxReceipt,
  getMunicipalityTaxInfo,
} from "@/data/tax";
import {
  CANONICAL_ORIGIN,
  MAX_TAX_INCOME_EUR,
  VALID_OUTLIER_KINDS,
  VALID_OUTLIER_SEVERITIES,
  VALID_SEARCH_KINDS,
  applySecurityHeaders,
  isValidOutlierKind,
  isValidOutlierSeverity,
  isValidSearchKind,
  isValidTier,
  parseTaxAgeGroup,
} from "./constants";
import { buildOpenApiSpec } from "./openapi";

const BY_SLUG = new Map<string, JurisdictionBudget>(
  ALL_JURISDICTIONS.map((j) => [j.slug, j]),
);

const RANK_METRICS: readonly PeerRankMetric[] = [
  "totalSpendingEur",
  "perCapitaEur",
  "fiscalBalanceEur",
  "balancePerCapitaEur",
] as const;

const STRICT_NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
const STRICT_INT_RE = /^[+-]?\d+$/;

export function getJurisdictionByUniqueSlug(
  slug: string,
): JurisdictionBudget | undefined {
  return BY_SLUG.get(slug);
}

export function buildPeerRanks(jurisdiction: JurisdictionBudget) {
  return {
    totalSpendingEur: getPeerRank(jurisdiction, "totalSpendingEur"),
    perCapitaEur: getPeerRank(jurisdiction, "perCapitaEur"),
    fiscalBalanceEur: getPeerRank(jurisdiction, "fiscalBalanceEur"),
    balancePerCapitaEur: getPeerRank(jurisdiction, "balancePerCapitaEur"),
  };
}

export function buildTierMedians(tier: TierId) {
  const peers = getJurisdictionsByTier(tier);
  const medians = {} as Record<PeerRankMetric, number>;
  for (const metric of RANK_METRICS) {
    medians[metric] = computeMedian(peers.map((p) => p[metric]));
  }
  return medians;
}

export function summarizeJurisdiction(j: JurisdictionBudget) {
  return {
    id: j.id,
    slug: j.slug,
    tier: j.tier,
    officialCode: j.officialCode,
    name: j.name,
    shortName: j.shortName,
    fiscalYear: j.fiscalYear,
    dataKind: j.dataKind,
    population: j.population,
    totalSpendingEur: j.totalSpendingEur,
    totalRevenueEur: j.totalRevenueEur,
    fiscalBalanceEur: j.fiscalBalanceEur,
    perCapitaEur: j.perCapitaEur,
    revenuePerCapitaEur: j.revenuePerCapitaEur,
    balancePerCapitaEur: j.balancePerCapitaEur,
    annualMarginEur: j.annualMarginEur,
    grossDebtEur: j.grossDebtEur,
    debtPerCapitaEur: j.debtPerCapitaEur,
    peerRanks: buildPeerRanks(j),
    urls: {
      en: `${CANONICAL_ORIGIN}/en/budget/${j.slug}`,
      fi: `${CANONICAL_ORIGIN}/fi/budget/${j.slug}`,
    },
  };
}

export function enrichOutlier(o: FiscalOutlier) {
  const compareQuery = `tier=${o.tier}&ids=${o.compareIds.join(",")}`;
  return {
    ...o,
    sources: o.sourceIds
      .map((sid) => getSourceById(sid))
      .filter((s): s is NonNullable<typeof s> => s !== undefined),
    urls: {
      en: `${CANONICAL_ORIGIN}/en/leads#${o.id}`,
      fi: `${CANONICAL_ORIGIN}/fi/leads#${o.id}`,
      budgetEn: `${CANONICAL_ORIGIN}/en/budget/${o.jurisdictionSlug}`,
      budgetFi: `${CANONICAL_ORIGIN}/fi/budget/${o.jurisdictionSlug}`,
      compareEn: `${CANONICAL_ORIGIN}/en/compare?${compareQuery}`,
      compareFi: `${CANONICAL_ORIGIN}/fi/compare?${compareQuery}`,
      embedEn: `${CANONICAL_ORIGIN}/en/embed/outlier?id=${encodeURIComponent(o.id)}`,
      embedFi: `${CANONICAL_ORIGIN}/fi/embed/outlier?id=${encodeURIComponent(o.id)}`,
    },
  };
}

export function queryFilteredOutliers(filters: {
  tier?: TierId;
  severity?: OutlierSeverity;
  kind?: OutlierKind;
}) {
  const matched = ALL_OUTLIERS.filter((o) => {
    if (filters.tier && o.tier !== filters.tier) return false;
    if (filters.severity && o.severity !== filters.severity) return false;
    if (filters.kind && o.kind !== filters.kind) return false;
    return true;
  });

  const tierDistributions = filters.tier
    ? { [filters.tier]: getTierPerCapitaDistribution(filters.tier) }
    : Object.fromEntries(
        TIER_ORDER.map((t) => [t, getTierPerCapitaDistribution(t)]),
      );

  return {
    siteUrl: CANONICAL_ORIGIN,
    feedUrl: `${CANONICAL_ORIGIN}/feeds/outliers.xml`,
    note: "All outliers are computed strictly within Finland's 4 separate government tiers (state, county, municipality, social_security); tiers are never mixed.",
    count: matched.length,
    filters: {
      tier: filters.tier ?? null,
      severity: filters.severity ?? null,
      kind: filters.kind ?? null,
    },
    tierDistributions,
    anomalies: matched.map(enrichOutlier),
  };
}

export function buildSoteReformNote() {
  const y2022 = overview.history.find((h) => h.year === 2022);
  const y2023 = overview.history.find((h) => h.year === 2023);
  const y2025 = overview.history.find((h) => h.year === 2025);
  return {
    effectiveDate: "2023-01-01",
    summary: {
      en: "On 1 January 2023, responsibility for healthcare, social care, and rescue services moved from Finnish municipalities (ESA S13131) to 21 newly created wellbeing services counties plus Helsinki's separated HVA90 division (ESA S13132), funded by central State transfers rather than local income tax. Never compare pre-2023 and post-2023 municipal or State spending series without accounting for this break.",
      fi: "Sosiaali-, terveys- ja pelastuspalvelujen järjestämisvastuu siirtyi 1.1.2023 kunnilta (EKT S13131) 21 uudelle hyvinvointialueelle sekä Helsingin erilliselle sosiaali-, terveys- ja pelastustoimialalle (HVA90, EKT S13132). Hyvinvointialueilla ei ole verotusoikeutta, vaan ne rahoitetaan valtion budjetista. Ennen ja jälkeen vuoden 2023 olevia kuntien tai valtion aikasarjoja ei pidä verrata huomioimatta tätä aikasarjakatkosta.",
    },
    seriesBreakEur: {
      municipalities2022Eur: y2022?.municipalitiesSpendingEur ?? null,
      municipalities2023Eur: y2023?.municipalitiesSpendingEur ?? null,
      counties2023Eur: y2023?.countiesSpendingEur ?? null,
      counties2025Eur: y2025?.countiesSpendingEur ?? null,
      state2022Eur: y2022?.stateSpendingEur ?? null,
      state2023Eur: y2023?.stateSpendingEur ?? null,
    },
  };
}

export function buildBriefingPayload() {
  const tierSnapshots = TIER_ORDER.map((tierId) => {
    const summary = getTierSummary(tierId);
    const tierOutliers = getOutliersByTier(tierId);
    return {
      tier: tierId,
      summary,
      perCapitaDistribution: getTierPerCapitaDistribution(tierId),
      peerMedians: buildTierMedians(tierId),
      outlierCount: tierOutliers.length,
      topFindings: tierOutliers.slice(0, 3).map(enrichOutlier),
    };
  });

  return {
    siteUrl: CANONICAL_ORIGIN,
    generatedAt: overview.generatedAt,
    latestActualYear: overview.latestActualYear,
    latestBudgetYear: overview.latestBudgetYear,
    population: overview.population,
    nationalOverview: {
      generalGovConsolidatedSpendingEur:
        overview.generalGovConsolidatedSpendingEur,
      generalGovConsolidatedRevenueEur:
        overview.generalGovConsolidatedRevenueEur,
      generalGovBalanceEur: overview.generalGovBalanceEur,
      generalGovPerCapitaEur: overview.generalGovPerCapitaEur,
      generalGovEdpDebtEur: overview.generalGovEdpDebtEur,
      generalGovEdpDebtPctGdp: overview.generalGovEdpDebtPctGdp,
      generalGovBalancePctGdp: overview.generalGovBalancePctGdp,
      generalGovCofog: overview.generalGovCofog,
    },
    state2025Actual: {
      fiscalYear: overview.stateActuals2025.fiscalYear,
      kind: overview.stateActuals2025.kind,
      totalSpendingEur: overview.stateActuals2025.totalSpendingEur,
      totalRevenueExclBorrowingEur:
        overview.stateActuals2025.totalRevenueExclBorrowingEur,
      fiscalBalanceEur: overview.stateActuals2025.fiscalBalanceEur,
      netBorrowingEur: overview.stateActuals2025.netBorrowingEur,
      debtInterestEur: overview.stateActuals2025.debtInterestEur,
      topMinistries: overview.stateActuals2025.ministries.slice(0, 6),
    },
    state2026Budget: {
      fiscalYear: overview.stateBudget2026.fiscalYear,
      kind: overview.stateBudget2026.kind,
      totalSpendingEur: overview.stateBudget2026.totalSpendingEur,
      totalRevenueExclBorrowingEur:
        overview.stateBudget2026.totalRevenueExclBorrowingEur,
      fiscalBalanceEur: overview.stateBudget2026.fiscalBalanceEur,
      netBorrowingEur: overview.stateBudget2026.netBorrowingEur,
      debtInterestEur: overview.stateBudget2026.debtInterestEur,
      topMinistries: overview.stateBudget2026.ministries.slice(0, 6),
    },
    tiers: tierSnapshots,
    headlineFindings: getHomeFindings(5).map(enrichOutlier),
    soteReform2023Note: buildSoteReformNote(),
    officialSources: sources,
    links: {
      siteEn: `${CANONICAL_ORIGIN}/en`,
      siteFi: `${CANONICAL_ORIGIN}/fi`,
      leadsEn: `${CANONICAL_ORIGIN}/en/leads`,
      leadsFi: `${CANONICAL_ORIGIN}/fi/leads`,
      taxEn: `${CANONICAL_ORIGIN}/en/tax`,
      taxFi: `${CANONICAL_ORIGIN}/fi/tax`,
      rssFeed: `${CANONICAL_ORIGIN}/feeds/outliers.xml`,
      openApi: `${CANONICAL_ORIGIN}/api/v1/openapi.json`,
      mcp: `${CANONICAL_ORIGIN}/api/mcp`,
    },
  };
}

function parseOptionalBooleanParam(
  raw: string | null,
  defaultValue: boolean,
  name: string,
): { value: boolean; error?: undefined } | { value?: undefined; error: string } {
  if (raw === null || raw.trim() === "") {
    return { value: defaultValue };
  }
  const lower = raw.trim().toLowerCase();
  if (lower === "true" || lower === "1") return { value: true };
  if (lower === "false" || lower === "0") return { value: false };
  return {
    error: `Invalid boolean parameter "${name}": "${raw}". Expected true or false.`,
  };
}

function jsonResponse(
  payload: unknown,
  options: {
    status?: number;
    cacheControl: string;
    isHead?: boolean;
    allow?: string;
    upgradeInsecure: boolean;
  },
): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": options.cacheControl,
  });
  if (options.allow) {
    headers.set("Allow", options.allow);
  }
  applySecurityHeaders(headers, {
    allowFrameEmbed: false,
    upgradeInsecure: options.upgradeInsecure,
  });
  const body = options.isHead ? null : JSON.stringify(payload);
  return new Response(body, {
    status: options.status ?? 200,
    headers,
  });
}

export function handleApiRequest(
  request: Request,
  url: URL,
  upgradeInsecure: boolean,
): Response {
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return jsonResponse(
      {
        error: "Method not allowed",
        allowed: ["GET", "HEAD"],
      },
      {
        status: 405,
        cacheControl: "no-store",
        allow: "GET, HEAD",
        upgradeInsecure,
      },
    );
  }

  const isHead = method === "HEAD";
  const pathname =
    url.pathname.endsWith("/") && url.pathname.length > 1
      ? url.pathname.slice(0, -1)
      : url.pathname;

  if (pathname === "/api/v1/health") {
    return jsonResponse(
      {
        ok: true,
        service: "finlandspends",
        siteUrl: CANONICAL_ORIGIN,
        latestActualYear: overview.latestActualYear,
        latestBudgetYear: overview.latestBudgetYear,
        generatedAt: overview.generatedAt,
        tiers: tiers.length,
        jurisdictions: ALL_JURISDICTIONS.length,
        outliers: ALL_OUTLIERS.length,
        searchItems: SEARCH_INDEX_STATS.total,
        municipalTaxRates: TAX_RATES_2025.municipalities.length,
        sources: sources.length,
      },
      {
        cacheControl: "no-store",
        isHead,
        upgradeInsecure,
      },
    );
  }

  if (pathname === "/api/v1/overview") {
    return jsonResponse(
      {
        siteUrl: CANONICAL_ORIGIN,
        tierOrder: TIER_ORDER,
        overview,
        tiers,
      },
      {
        cacheControl: "public, max-age=3600",
        isHead,
        upgradeInsecure,
      },
    );
  }

  if (pathname === "/api/v1/briefing") {
    return jsonResponse(buildBriefingPayload(), {
      cacheControl: "public, max-age=3600",
      isHead,
      upgradeInsecure,
    });
  }

  if (pathname === "/api/v1/tiers") {
    return jsonResponse(
      {
        siteUrl: CANONICAL_ORIGIN,
        tierOrder: TIER_ORDER,
        count: tiers.length,
        tiers,
      },
      {
        cacheControl: "public, max-age=3600",
        isHead,
        upgradeInsecure,
      },
    );
  }

  if (pathname === "/api/v1/sources") {
    return jsonResponse(
      {
        siteUrl: CANONICAL_ORIGIN,
        count: sources.length,
        sources,
      },
      {
        cacheControl: "public, max-age=3600",
        isHead,
        upgradeInsecure,
      },
    );
  }

  if (pathname === "/api/v1/openapi.json") {
    return jsonResponse(buildOpenApiSpec(CANONICAL_ORIGIN), {
      cacheControl: "public, max-age=3600",
      isHead,
      upgradeInsecure,
    });
  }

  if (pathname === "/api/v1/anomalies") {
    const tierParam = url.searchParams.get("tier");
    const severityParam = url.searchParams.get("severity");
    const kindParam = url.searchParams.get("kind");

    let tier: TierId | undefined;
    if (tierParam !== null && tierParam !== "") {
      if (!isValidTier(tierParam)) {
        return jsonResponse(
          {
            error: "Invalid tier parameter",
            tier: tierParam,
            validTiers: TIER_ORDER,
          },
          { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
        );
      }
      tier = tierParam;
    }

    let severity: OutlierSeverity | undefined;
    if (severityParam !== null && severityParam !== "") {
      if (!isValidOutlierSeverity(severityParam)) {
        return jsonResponse(
          {
            error: "Invalid severity parameter",
            severity: severityParam,
            validSeverities: VALID_OUTLIER_SEVERITIES,
          },
          { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
        );
      }
      severity = severityParam;
    }

    let kind: OutlierKind | undefined;
    if (kindParam !== null && kindParam !== "") {
      if (!isValidOutlierKind(kindParam)) {
        return jsonResponse(
          {
            error: "Invalid kind parameter",
            kind: kindParam,
            validKinds: VALID_OUTLIER_KINDS,
          },
          { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
        );
      }
      kind = kindParam;
    }

    return jsonResponse(queryFilteredOutliers({ tier, severity, kind }), {
      cacheControl: "public, max-age=3600",
      isHead,
      upgradeInsecure,
    });
  }

  if (pathname === "/api/v1/search") {
    const q = (url.searchParams.get("q") ?? "").trim();
    const tierParam = url.searchParams.get("tier");
    const kindParam = url.searchParams.get("kind");
    const limitParam = url.searchParams.get("limit");

    let tier: TierId | undefined;
    if (tierParam !== null && tierParam !== "") {
      if (!isValidTier(tierParam)) {
        return jsonResponse(
          {
            error: "Invalid tier parameter",
            tier: tierParam,
            validTiers: TIER_ORDER,
          },
          { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
        );
      }
      tier = tierParam;
    }

    let kind: SearchResultKind | undefined;
    if (kindParam !== null && kindParam !== "") {
      if (!isValidSearchKind(kindParam)) {
        return jsonResponse(
          {
            error: "Invalid kind parameter",
            kind: kindParam,
            validKinds: VALID_SEARCH_KINDS,
          },
          { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
        );
      }
      kind = kindParam;
    }

    let limit = 20;
    if (limitParam !== null && limitParam.trim() !== "") {
      const trimmed = limitParam.trim();
      if (!STRICT_INT_RE.test(trimmed)) {
        return jsonResponse(
          {
            error: "Invalid limit parameter; expected an integer between 1 and 100",
            limit: limitParam,
          },
          { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
        );
      }
      const parsedLimit = Number.parseInt(trimmed, 10);
      if (!Number.isSafeInteger(parsedLimit)) {
        return jsonResponse(
          {
            error: "Invalid limit parameter; expected an integer between 1 and 100",
            limit: limitParam,
          },
          { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
        );
      }
      limit = Math.max(1, Math.min(100, parsedLimit));
    }

    const rawResults = searchSpending(q, { tier, kind, limit });
    const results = rawResults.map((r) => ({
      ...r,
      urls: {
        en: `${CANONICAL_ORIGIN}/en${r.path}`,
        fi: `${CANONICAL_ORIGIN}/fi${r.path}`,
      },
    }));

    return jsonResponse(
      {
        siteUrl: CANONICAL_ORIGIN,
        query: q,
        filters: {
          tier: tier ?? null,
          kind: kind ?? null,
          limit,
        },
        indexStats: SEARCH_INDEX_STATS,
        count: results.length,
        results,
      },
      {
        cacheControl: "public, max-age=3600",
        isHead,
        upgradeInsecure,
      },
    );
  }

  if (pathname === "/api/v1/tax") {
    const incomeParam = url.searchParams.get("income");
    if (incomeParam === null || incomeParam.trim() === "") {
      return jsonResponse(
        {
          error:
            "Missing income parameter; provide annual gross income in EUR (0 to 10000000)",
        },
        { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
      );
    }

    const trimmedIncome = incomeParam.trim();
    if (!STRICT_NUMBER_RE.test(trimmedIncome)) {
      return jsonResponse(
        {
          error: "Invalid income parameter; expected a non-negative number in EUR",
          income: incomeParam,
        },
        { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
      );
    }

    const grossIncomeEur = Number(trimmedIncome);
    if (
      !Number.isFinite(grossIncomeEur) ||
      grossIncomeEur < 0 ||
      grossIncomeEur > MAX_TAX_INCOME_EUR
    ) {
      return jsonResponse(
        {
          error: `Income out of supported range (0 to ${MAX_TAX_INCOME_EUR} EUR)`,
          income: incomeParam,
        },
        { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
      );
    }

    const municipalityRaw =
      url.searchParams.get("municipality") ?? url.searchParams.get("city");
    const municipalitySlug = (municipalityRaw ?? "").trim().toLowerCase();
    if (!municipalitySlug || !getMunicipalityTaxInfo(municipalitySlug)) {
      return jsonResponse(
        {
          error: "Missing or unknown municipality parameter",
          municipality: municipalityRaw,
          availableMunicipalities: TAX_RATES_2025.municipalities.map(
            (m) => m.municipalitySlug,
          ),
        },
        { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
      );
    }

    const ageParsed = parseTaxAgeGroup(url.searchParams.get("ageGroup"));
    if (ageParsed.error) {
      return jsonResponse(
        {
          error: ageParsed.error,
          ageGroup: url.searchParams.get("ageGroup"),
        },
        { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
      );
    }

    const churchParsed = parseOptionalBooleanParam(
      url.searchParams.get("includeChurchTax"),
      false,
      "includeChurchTax",
    );
    if (churchParsed.error) {
      return jsonResponse(
        { error: churchParsed.error },
        { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
      );
    }

    const vatParsed = parseOptionalBooleanParam(
      url.searchParams.get("includeEstimatedVat"),
      true,
      "includeEstimatedVat",
    );
    if (vatParsed.error) {
      return jsonResponse(
        { error: vatParsed.error },
        { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
      );
    }

    const receipt = calculateTaxReceipt({
      grossIncomeEur,
      municipalitySlug,
      ageGroup: ageParsed.value,
      includeChurchTax: churchParsed.value,
      includeEstimatedVat: vatParsed.value,
    });

    const resolvedSources = receipt.sourceIds
      .map((sid) => getSourceById(sid))
      .filter((s): s is NonNullable<typeof s> => s !== undefined);

    return jsonResponse(
      {
        siteUrl: CANONICAL_ORIGIN,
        ...receipt,
        sources: resolvedSources,
        urls: {
          en: `${CANONICAL_ORIGIN}/en/tax?income=${receipt.grossIncomeEur}&city=${receipt.municipalitySlug}`,
          fi: `${CANONICAL_ORIGIN}/fi/tax?income=${receipt.grossIncomeEur}&city=${receipt.municipalitySlug}`,
        },
      },
      {
        cacheControl: "public, max-age=3600",
        isHead,
        upgradeInsecure,
      },
    );
  }

  if (pathname === "/api/v1/jurisdictions") {
    const tierParam = url.searchParams.get("tier");
    if (tierParam !== null && tierParam !== "") {
      if (!isValidTier(tierParam)) {
        return jsonResponse(
          {
            error: "Invalid tier parameter",
            tier: tierParam,
            validTiers: TIER_ORDER,
          },
          {
            status: 400,
            cacheControl: "no-store",
            isHead,
            upgradeInsecure,
          },
        );
      }

      const list = getJurisdictionsByTier(tierParam);
      return jsonResponse(
        {
          siteUrl: CANONICAL_ORIGIN,
          tier: tierParam,
          tierSummary: getTierSummary(tierParam),
          peerMedians: buildTierMedians(tierParam),
          count: list.length,
          jurisdictions: list.map(summarizeJurisdiction),
        },
        {
          cacheControl: "public, max-age=3600",
          isHead,
          upgradeInsecure,
        },
      );
    }

    const tierCounts = Object.fromEntries(
      TIER_ORDER.map((t) => [t, getJurisdictionsByTier(t).length]),
    );
    return jsonResponse(
      {
        siteUrl: CANONICAL_ORIGIN,
        tier: null,
        note: "Finland's 4 government tiers (state, county, municipality, social_security) are strictly separated in medians and peer ranks. Pass ?tier=<tier> for a single comparable peer group.",
        count: ALL_JURISDICTIONS.length,
        tierCounts,
        jurisdictions: ALL_JURISDICTIONS.map(summarizeJurisdiction),
      },
      {
        cacheControl: "public, max-age=3600",
        isHead,
        upgradeInsecure,
      },
    );
  }

  if (pathname.startsWith("/api/v1/jurisdictions/")) {
    const rawSlug = pathname.slice("/api/v1/jurisdictions/".length);
    if (!rawSlug || rawSlug.includes("/")) {
      return jsonResponse(
        { error: "Jurisdiction not found", slug: rawSlug },
        { status: 404, cacheControl: "no-store", isHead, upgradeInsecure },
      );
    }

    let slug: string;
    try {
      slug = decodeURIComponent(rawSlug).trim();
    } catch {
      return jsonResponse(
        { error: "Malformed jurisdiction slug" },
        { status: 400, cacheControl: "no-store", isHead, upgradeInsecure },
      );
    }

    const jurisdiction = BY_SLUG.get(slug);
    if (!jurisdiction) {
      return jsonResponse(
        { error: "Jurisdiction not found", slug },
        { status: 404, cacheControl: "no-store", isHead, upgradeInsecure },
      );
    }

    return jsonResponse(
      {
        siteUrl: CANONICAL_ORIGIN,
        jurisdiction,
        tierSummary: getTierSummary(jurisdiction.tier),
        peerRanks: buildPeerRanks(jurisdiction),
        sources: getSourcesForJurisdiction(jurisdiction),
        urls: {
          en: `${CANONICAL_ORIGIN}/en/budget/${jurisdiction.slug}`,
          fi: `${CANONICAL_ORIGIN}/fi/budget/${jurisdiction.slug}`,
        },
      },
      {
        cacheControl: "public, max-age=3600",
        isHead,
        upgradeInsecure,
      },
    );
  }

  if (pathname === "/api/v1/compare") {
    const tierParam = url.searchParams.get("tier");
    if (!isValidTier(tierParam)) {
      return jsonResponse(
        {
          error: "Invalid or missing tier parameter",
          tier: tierParam,
          validTiers: TIER_ORDER,
        },
        {
          status: 400,
          cacheControl: "no-store",
          isHead,
          upgradeInsecure,
        },
      );
    }

    const idsParam = url.searchParams.get("ids") ?? "";
    const requestedSlugs = Array.from(
      new Set(
        idsParam
          .split(",")
          .map((s) => s.trim())
          .filter((s) => s.length > 0),
      ),
    );

    if (requestedSlugs.length === 0) {
      return jsonResponse(
        {
          error:
            "Missing ids parameter; provide comma-separated jurisdiction slugs for the requested tier",
          tier: tierParam,
        },
        {
          status: 400,
          cacheControl: "no-store",
          isHead,
          upgradeInsecure,
        },
      );
    }

    const matched: JurisdictionBudget[] = [];
    for (const slug of requestedSlugs) {
      const found = BY_SLUG.get(slug);
      if (!found) {
        return jsonResponse(
          {
            error: "Unknown jurisdiction slug",
            slug,
            tier: tierParam,
          },
          {
            status: 400,
            cacheControl: "no-store",
            isHead,
            upgradeInsecure,
          },
        );
      }
      if (found.tier !== tierParam) {
        return jsonResponse(
          {
            error:
              "Cross-tier comparison is not allowed; all ids must belong to the requested tier",
            slug,
            requestedTier: tierParam,
            actualTier: found.tier,
          },
          {
            status: 400,
            cacheControl: "no-store",
            isHead,
            upgradeInsecure,
          },
        );
      }
      matched.push(found);
    }

    return jsonResponse(
      {
        siteUrl: CANONICAL_ORIGIN,
        tier: tierParam,
        tierSummary: getTierSummary(tierParam),
        peerMedians: buildTierMedians(tierParam),
        count: matched.length,
        jurisdictions: matched.map((j) => ({
          ...j,
          peerRanks: buildPeerRanks(j),
          sources: getSourcesForJurisdiction(j),
          urls: {
            en: `${CANONICAL_ORIGIN}/en/budget/${j.slug}`,
            fi: `${CANONICAL_ORIGIN}/fi/budget/${j.slug}`,
          },
        })),
      },
      {
        cacheControl: "public, max-age=3600",
        isHead,
        upgradeInsecure,
      },
    );
  }

  return jsonResponse(
    {
      error: "API endpoint not found",
      path: url.pathname,
    },
    {
      status: 404,
      cacheControl: "no-store",
      isHead,
      upgradeInsecure,
    },
  );
}
