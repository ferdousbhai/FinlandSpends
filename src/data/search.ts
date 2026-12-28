import {
  ALL_JURISDICTIONS,
  countyJurisdictions,
  formatEur,
  formatPerCapita,
  getStateJurisdiction,
  getTierSummary,
  municipalityJurisdictions,
  overview,
} from "./index";
import { ALL_OUTLIERS, OUTLIER_KIND_LABELS } from "./outliers";
import type { BilingualText, TierId } from "./types";

export type SearchResultKind =
  | "jurisdiction"
  | "ministry"
  | "cofog"
  | "category"
  | "outlier";

export interface SearchOptions {
  tier?: TierId;
  kind?: SearchResultKind;
  limit?: number;
}

export interface SearchResult {
  id: string;
  kind: SearchResultKind;
  tier: TierId;
  slug: string;
  jurisdictionSlug?: string;
  code?: string;
  title: BilingualText;
  subtitle: BilingualText;
  amountEur?: number;
  perCapitaEur?: number;
  deltaPct?: number;
  score: number;
  /** Locale-agnostic path suffix (prefix with /en or /fi). */
  path: string;
}

interface IndexedEntry {
  result: Omit<SearchResult, "score">;
  primaryTerms: string[];
  secondaryTerms: string[];
  baseWeight: number;
}

/**
 * Normalize text for bilingual EN + FI matching: lowercase + strip Finnish/Nordic
 * diacritics (ä -> a, ö -> o, å -> a) so both "jyväskylä" and "jyvaskyla" match.
 */
function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[–—/_-]+/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const TIER_SEARCH_SYNONYMS: Record<TierId, string[]> = {
  state: ["state", "valtio", "central government", "valtionhallinto", "s1311"],
  county: [
    "county",
    "counties",
    "wellbeing services county",
    "hyvinvointialue",
    "hyvinvointialueet",
    "sote",
    "s13132",
  ],
  municipality: [
    "municipality",
    "municipalities",
    "city",
    "cities",
    "kunta",
    "kunnat",
    "kaupunki",
    "s13131",
  ],
  social_security: [
    "social security",
    "sosiaaliturva",
    "sosiaaliturvarahastot",
    "pension",
    "elake",
    "kela",
    "tyel",
    "s1314",
  ],
};

function buildSearchIndex(): IndexedEntry[] {
  const entries: IndexedEntry[] = [];

  // 1. All 61 official jurisdictions across all 4 tiers
  for (const j of ALL_JURISDICTIONS) {
    const tierSum = getTierSummary(j.tier);
    entries.push({
      result: {
        id: `jurisdiction:${j.id}`,
        kind: "jurisdiction",
        tier: j.tier,
        slug: j.slug,
        jurisdictionSlug: j.slug,
        code: j.officialCode,
        title: j.name,
        subtitle: {
          en: `${tierSum.shortName.en} · ${formatEur(j.totalSpendingEur, "en")} (${formatPerCapita(j.perCapitaEur, "en")}/person)`,
          fi: `${tierSum.shortName.fi} · ${formatEur(j.totalSpendingEur, "fi")} (${formatPerCapita(j.perCapitaEur, "fi")})`,
        },
        amountEur: j.totalSpendingEur,
        perCapitaEur: j.perCapitaEur,
        path: `/budget/${j.slug}`,
      },
      primaryTerms: [
        j.name.en,
        j.name.fi,
        j.shortName.en,
        j.shortName.fi,
        j.slug,
        j.officialCode,
      ].map(normalizeSearchText),
      secondaryTerms: [
        tierSum.name.en,
        tierSum.name.fi,
        ...TIER_SEARCH_SYNONYMS[j.tier],
      ].map(normalizeSearchText),
      baseWeight: 20 + Math.min(10, Math.log10(Math.max(1, j.totalSpendingEur))),
    });
  }

  // 2. All 15 Central State ministries (data/state.json)
  const state = getStateJurisdiction();
  for (const m of state.spendingBreakdown) {
    entries.push({
      result: {
        id: `ministry:${m.code}-${m.slug}`,
        kind: "ministry",
        tier: "state",
        slug: m.slug,
        jurisdictionSlug: state.slug,
        code: m.code,
        title: m.name,
        subtitle: {
          en: `State Ministry (Title ${m.code}) · ${formatEur(m.amountEur, "en")} (${m.sharePct.toFixed(1)}% of State budget)`,
          fi: `Valtion hallinnonala (Pääluokka ${m.code}) · ${formatEur(m.amountEur, "fi")} (${m.sharePct.toFixed(1).replace(".", ",")} % budjetista)`,
        },
        amountEur: m.amountEur,
        perCapitaEur: m.perCapitaEur,
        path: `/budget/${state.slug}`,
      },
      primaryTerms: [m.name.en, m.name.fi, m.slug, `title ${m.code}`, m.code].map(
        normalizeSearchText,
      ),
      secondaryTerms: [
        "ministry",
        "ministerio",
        "hallinnonala",
        "state budget",
        "valtion budjetti",
        ...TIER_SEARCH_SYNONYMS.state,
      ].map(normalizeSearchText),
      baseWeight: 18 + Math.min(8, Math.log10(Math.max(1, m.amountEur))),
    });
  }

  // 3. All 10 General Government COFOG functions (overview.generalGovCofog)
  for (const cofog of overview.generalGovCofog) {
    entries.push({
      result: {
        id: `cofog:${cofog.code}-${cofog.slug}`,
        kind: "cofog",
        tier: "state",
        slug: cofog.slug,
        jurisdictionSlug: state.slug,
        code: cofog.code,
        title: cofog.name,
        subtitle: {
          en: `COFOG ${cofog.code} (General Government) · ${formatEur(cofog.amountEur, "en")} (${cofog.sharePct.toFixed(1)}%)`,
          fi: `COFOG ${cofog.code} (Julkisyhteisöt) · ${formatEur(cofog.amountEur, "fi")} (${cofog.sharePct.toFixed(1).replace(".", ",")} %)`,
        },
        amountEur: cofog.amountEur,
        perCapitaEur: cofog.perCapitaEur,
        path: `/budget/${state.slug}`,
      },
      primaryTerms: [cofog.name.en, cofog.name.fi, cofog.slug, cofog.code].map(
        normalizeSearchText,
      ),
      secondaryTerms: [
        "cofog",
        "function",
        "tehtavaluokka",
        "general government",
        "julkisyhteisot",
      ].map(normalizeSearchText),
      baseWeight: 16 + Math.min(8, Math.log10(Math.max(1, cofog.amountEur))),
    });
  }

  // 4. Distinct functional spending categories across Counties and Municipalities
  const categoryBuckets = new Map<
    string,
    {
      tier: TierId;
      code: string;
      slug: string;
      name: BilingualText;
      totalEur: number;
      count: number;
    }
  >();

  for (const j of [...countyJurisdictions, ...municipalityJurisdictions]) {
    for (const item of j.spendingBreakdown) {
      const key = `${j.tier}:${item.slug}`;
      const existing = categoryBuckets.get(key);
      if (existing) {
        existing.totalEur += item.amountEur;
        existing.count += 1;
      } else {
        categoryBuckets.set(key, {
          tier: j.tier,
          code: item.code,
          slug: item.slug,
          name: item.name,
          totalEur: item.amountEur,
          count: 1,
        });
      }
    }
  }

  for (const bucket of categoryBuckets.values()) {
    const tierSum = getTierSummary(bucket.tier);
    entries.push({
      result: {
        id: `category:${bucket.tier}:${bucket.slug}`,
        kind: "category",
        tier: bucket.tier,
        slug: bucket.slug,
        code: bucket.code,
        title: bucket.name,
        subtitle: {
          en: `${tierSum.shortName.en} service category (${bucket.count} peers) · ${formatEur(bucket.totalEur, "en")}`,
          fi: `${tierSum.shortName.fi} palveluluokka (${bucket.count} yksikköä) · ${formatEur(bucket.totalEur, "fi")}`,
        },
        amountEur: bucket.totalEur,
        path: `/compare?tier=${bucket.tier}`,
      },
      primaryTerms: [
        bucket.name.en,
        bucket.name.fi,
        bucket.slug,
        bucket.code,
      ].map(normalizeSearchText),
      secondaryTerms: [
        tierSum.name.en,
        tierSum.name.fi,
        ...TIER_SEARCH_SYNONYMS[bucket.tier],
      ].map(normalizeSearchText),
      baseWeight: 14 + Math.min(6, Math.log10(Math.max(1, bucket.totalEur))),
    });
  }

  // 5. All fiscal outliers (ALL_OUTLIERS)
  for (const outlier of ALL_OUTLIERS) {
    const kindLabel = OUTLIER_KIND_LABELS[outlier.kind];
    entries.push({
      result: {
        id: `outlier:${outlier.id}`,
        kind: "outlier",
        tier: outlier.tier,
        slug: outlier.id,
        jurisdictionSlug: outlier.jurisdictionSlug,
        title: outlier.title,
        subtitle: {
          en: `${kindLabel.en} · ${outlier.metricFormatted.en}`,
          fi: `${kindLabel.fi} · ${outlier.metricFormatted.fi}`,
        },
        amountEur: outlier.metricValueEur,
        deltaPct: outlier.deltaPct,
        path: `/leads?id=${outlier.id}`,
      },
      primaryTerms: [
        outlier.title.en,
        outlier.title.fi,
        outlier.id,
        outlier.jurisdictionSlug,
      ].map(normalizeSearchText),
      secondaryTerms: [
        outlier.summary.en,
        outlier.summary.fi,
        outlier.metricLabel.en,
        outlier.metricLabel.fi,
        kindLabel.en,
        kindLabel.fi,
        ...TIER_SEARCH_SYNONYMS[outlier.tier],
      ].map(normalizeSearchText),
      baseWeight: 15 + outlier.score * 0.1,
    });
  }

  return entries;
}

const SEARCH_INDEX: readonly IndexedEntry[] = buildSearchIndex();

export const SEARCH_INDEX_STATS = {
  total: SEARCH_INDEX.length,
  jurisdictions: SEARCH_INDEX.filter((e) => e.result.kind === "jurisdiction")
    .length,
  ministries: SEARCH_INDEX.filter((e) => e.result.kind === "ministry").length,
  cofog: SEARCH_INDEX.filter((e) => e.result.kind === "cofog").length,
  categories: SEARCH_INDEX.filter((e) => e.result.kind === "category").length,
  outliers: SEARCH_INDEX.filter((e) => e.result.kind === "outlier").length,
} as const;

function scoreEntry(
  entry: IndexedEntry,
  normalizedQuery: string,
  tokens: readonly string[],
): number {
  let score = 0;

  // Exact or prefix phrase boost on primary labels
  for (const term of entry.primaryTerms) {
    if (!term) continue;
    if (term === normalizedQuery) {
      score = Math.max(score, 120);
    } else if (term.startsWith(normalizedQuery)) {
      score = Math.max(score, 95);
    } else if (term.includes(` ${normalizedQuery}`)) {
      score = Math.max(score, 85);
    } else if (term.includes(normalizedQuery)) {
      score = Math.max(score, 72);
    }
  }

  // Secondary full-phrase boost
  if (score === 0) {
    for (const term of entry.secondaryTerms) {
      if (!term) continue;
      if (term.includes(normalizedQuery)) {
        score = Math.max(score, 48);
        break;
      }
    }
  }

  // Multi-token AND match across combined fields
  if (tokens.length > 0) {
    const primaryBlob = entry.primaryTerms.join(" ");
    const allBlob = `${primaryBlob} ${entry.secondaryTerms.join(" ")}`;
    let allTokensMatch = true;
    let primaryHits = 0;

    for (const token of tokens) {
      if (!allBlob.includes(token)) {
        allTokensMatch = false;
        break;
      }
      if (primaryBlob.includes(token)) {
        primaryHits += 1;
      }
    }

    if (!allTokensMatch) {
      return 0;
    }

    if (score === 0) {
      score = 35 + (primaryHits / tokens.length) * 35;
    } else if (primaryHits === tokens.length) {
      score += 10;
    }
  }

  if (score === 0) return 0;
  return Math.round((score + entry.baseWeight * 0.25) * 10) / 10;
}

/**
 * Bilingual EN + FI search across all 61 jurisdictions, 15 State ministries,
 * 10 COFOG functions, county/municipal service categories, and fiscal outliers.
 */
export function searchSpending(
  query: string,
  options?: SearchOptions,
): SearchResult[] {
  const limit =
    options?.limit !== undefined && options.limit > 0
      ? Math.min(200, Math.floor(options.limit))
      : 20;

  const filtered = SEARCH_INDEX.filter((entry) => {
    if (options?.tier && entry.result.tier !== options.tier) return false;
    if (options?.kind && entry.result.kind !== options.kind) return false;
    return true;
  });

  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) {
    return [...filtered]
      .sort((a, b) => b.baseWeight - a.baseWeight)
      .slice(0, limit)
      .map((entry) => ({
        ...entry.result,
        score: Math.round(entry.baseWeight * 10) / 10,
      }));
  }

  const tokens = normalizedQuery.split(" ").filter((tok) => tok.length > 0);
  const scored: SearchResult[] = [];

  for (const entry of filtered) {
    const score = scoreEntry(entry, normalizedQuery, tokens);
    if (score > 0) {
      scored.push({
        ...entry.result,
        score,
      });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (b.amountEur ?? 0) - (a.amountEur ?? 0);
  });

  return scored.slice(0, limit);
}
