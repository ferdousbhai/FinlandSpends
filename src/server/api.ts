import {
  ALL_JURISDICTIONS,
  TIER_ORDER,
  computeMedian,
  getJurisdictionsByTier,
  getPeerRank,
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
  CANONICAL_ORIGIN,
  applySecurityHeaders,
  isValidTier,
} from "./constants";

const BY_SLUG = new Map<string, JurisdictionBudget>(
  ALL_JURISDICTIONS.map((j) => [j.slug, j]),
);

const RANK_METRICS: readonly PeerRankMetric[] = [
  "totalSpendingEur",
  "perCapitaEur",
  "fiscalBalanceEur",
  "balancePerCapitaEur",
] as const;

export function getJurisdictionByUniqueSlug(
  slug: string,
): JurisdictionBudget | undefined {
  return BY_SLUG.get(slug);
}

function buildPeerRanks(jurisdiction: JurisdictionBudget) {
  return {
    totalSpendingEur: getPeerRank(jurisdiction, "totalSpendingEur"),
    perCapitaEur: getPeerRank(jurisdiction, "perCapitaEur"),
    fiscalBalanceEur: getPeerRank(jurisdiction, "fiscalBalanceEur"),
    balancePerCapitaEur: getPeerRank(jurisdiction, "balancePerCapitaEur"),
  };
}

function buildTierMedians(tier: TierId) {
  const peers = getJurisdictionsByTier(tier);
  const medians = {} as Record<PeerRankMetric, number>;
  for (const metric of RANK_METRICS) {
    medians[metric] = computeMedian(peers.map((p) => p[metric]));
  }
  return medians;
}

function summarizeJurisdiction(j: JurisdictionBudget) {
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
  const pathname = url.pathname.endsWith("/") && url.pathname.length > 1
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
