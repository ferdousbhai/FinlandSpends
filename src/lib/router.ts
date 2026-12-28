import {
  ALL_JURISDICTIONS,
  SITE_URL,
  TIER_ORDER,
  getJurisdictionBySlug,
  getJurisdictionsByTier,
  type JurisdictionBudget,
  type Locale,
  type TierId,
} from "@/data";
import { t } from "@/i18n/messages";
import { DEFAULT_COMPARE_SLUGS } from "./presets";

export const MAX_COMPARE_PEERS = 6;

const VALID_TIERS = new Set<TierId>(TIER_ORDER);
const BY_GLOBAL_SLUG = new Map<string, JurisdictionBudget>(
  ALL_JURISDICTIONS.map((j) => [j.slug, j]),
);

export function isValidLocale(value: string | undefined): value is Locale {
  return value === "en" || value === "fi";
}

export function isValidTier(value: string | null | undefined): value is TierId {
  return value !== null && value !== undefined && VALID_TIERS.has(value as TierId);
}

export function findJurisdictionBySlug(
  slug: string,
): JurisdictionBudget | undefined {
  return BY_GLOBAL_SLUG.get(slug);
}

export type AppRoute =
  | { kind: "root-redirect" }
  | { kind: "home"; locale: Locale }
  | { kind: "compare"; locale: Locale }
  | { kind: "embed-compare"; locale: Locale }
  | { kind: "methodology"; locale: Locale }
  | { kind: "budget"; locale: Locale; slug: string; jurisdiction: JurisdictionBudget }
  | { kind: "not-found"; locale: Locale; pathname: string };

/**
 * Parse a pathname into a strictly typed route matching the frozen Worker contract:
 * - /{en|fi}
 * - /{en|fi}/compare
 * - /{en|fi}/embed/compare
 * - /{en|fi}/methodology
 * - /{en|fi}/budget/:slug (validated against all 61 jurisdictions)
 * - anything else -> not-found (except bare "/" -> root-redirect)
 */
export function parseRoute(pathname: string): AppRoute {
  const cleaned = pathname.replace(/\/+$/, "") || "/";
  if (cleaned === "/") {
    return { kind: "root-redirect" };
  }

  const segments = cleaned.slice(1).split("/");
  const maybeLocale = segments[0];

  if (!isValidLocale(maybeLocale)) {
    return { kind: "not-found", locale: "en", pathname: cleaned };
  }

  const locale: Locale = maybeLocale;
  const rest = segments.slice(1);

  if (rest.length === 0) {
    return { kind: "home", locale };
  }
  if (rest.length === 1 && rest[0] === "compare") {
    return { kind: "compare", locale };
  }
  if (rest.length === 1 && rest[0] === "methodology") {
    return { kind: "methodology", locale };
  }
  if (rest.length === 2 && rest[0] === "embed" && rest[1] === "compare") {
    return { kind: "embed-compare", locale };
  }
  if (rest.length === 2 && rest[0] === "budget") {
    let decodedSlug = rest[1];
    try {
      decodedSlug = decodeURIComponent(rest[1]);
    } catch {
      return { kind: "not-found", locale, pathname: cleaned };
    }
    const jurisdiction = findJurisdictionBySlug(decodedSlug);
    if (jurisdiction) {
      return { kind: "budget", locale, slug: jurisdiction.slug, jurisdiction };
    }
    return { kind: "not-found", locale, pathname: cleaned };
  }

  return { kind: "not-found", locale, pathname: cleaned };
}

export interface SanitizedCompareParams {
  tier: TierId;
  slugs: string[];
  /** Slugs dropped because they belong to a different tier or do not exist. */
  rejectedSlugs: string[];
  /** True when query parameters had to be normalized/sanitized. */
  wasSanitized: boolean;
}

/**
 * Strictly tier-locked comparison query parser.
 * Never mixes jurisdictions from different government tiers.
 */
export function parseCompareSearch(search: string): SanitizedCompareParams {
  const params = new URLSearchParams(search);
  const rawTier = params.get("tier");
  const rawIds = params.get("ids") ?? "";

  const requestedSlugs = rawIds
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  let tier: TierId;
  let wasSanitized = false;

  if (isValidTier(rawTier)) {
    tier = rawTier;
  } else {
    if (rawTier !== null && rawTier !== "") {
      wasSanitized = true;
    }
    // If tier omitted, infer only from first valid slug, otherwise default to municipality.
    const firstValid = requestedSlugs
      .map((slug) => findJurisdictionBySlug(slug))
      .find((j): j is JurisdictionBudget => j !== undefined);
    tier = firstValid ? firstValid.tier : "municipality";
    if (rawTier === null) {
      wasSanitized = true;
    }
  }

  const validSlugs: string[] = [];
  const rejectedSlugs: string[] = [];
  const seen = new Set<string>();

  for (const slug of requestedSlugs) {
    if (seen.has(slug)) {
      wasSanitized = true;
      continue;
    }
    seen.add(slug);
    const match = getJurisdictionBySlug(tier, slug);
    if (match) {
      if (validSlugs.length < MAX_COMPARE_PEERS) {
        validSlugs.push(match.slug);
      } else {
        wasSanitized = true;
      }
    } else {
      rejectedSlugs.push(slug);
      wasSanitized = true;
    }
  }

  if (validSlugs.length === 0) {
    const defaults = [...DEFAULT_COMPARE_SLUGS[tier]];
    if (requestedSlugs.length > 0 || rawIds === "") {
      wasSanitized = true;
    }
    return {
      tier,
      slugs: defaults,
      rejectedSlugs,
      wasSanitized,
    };
  }

  return {
    tier,
    slugs: validSlugs,
    rejectedSlugs,
    wasSanitized,
  };
}

export function buildHomePath(locale: Locale): string {
  return `/${locale}`;
}

export function buildMethodologyPath(locale: Locale): string {
  return `/${locale}/methodology`;
}

export function buildBudgetPath(locale: Locale, slug: string): string {
  return `/${locale}/budget/${encodeURIComponent(slug)}`;
}

export function buildComparePath(
  locale: Locale,
  tier: TierId,
  slugs: readonly string[],
): string {
  const tierPart = `tier=${encodeURIComponent(tier)}`;
  if (slugs.length === 0) {
    return `/${locale}/compare?${tierPart}`;
  }
  const idsPart = slugs.map((s) => encodeURIComponent(s)).join(",");
  return `/${locale}/compare?${tierPart}&ids=${idsPart}`;
}

export function buildEmbedComparePath(
  locale: Locale,
  tier: TierId,
  slugs: readonly string[],
): string {
  const tierPart = `tier=${encodeURIComponent(tier)}`;
  if (slugs.length === 0) {
    return `/${locale}/embed/compare?${tierPart}`;
  }
  const idsPart = slugs.map((s) => encodeURIComponent(s)).join(",");
  return `/${locale}/embed/compare?${tierPart}&ids=${idsPart}`;
}

export function buildAbsoluteCompareUrl(
  locale: Locale,
  tier: TierId,
  slugs: readonly string[],
): string {
  return `${SITE_URL}${buildComparePath(locale, tier, slugs)}`;
}

export function buildEmbedIframeCode(
  locale: Locale,
  tier: TierId,
  slugs: readonly string[],
): string {
  const src = `${SITE_URL}${buildEmbedComparePath(locale, tier, slugs)}`;
  const title = t(locale, "embedTitle");
  return `<iframe src="${src}" title="${title}" width="100%" height="460" style="border:0;" loading="lazy"></iframe>`;
}

/** Build a sensible same-tier peer comparison link starting with the given jurisdiction. */
export function buildCompareWithPeersPath(
  locale: Locale,
  jurisdiction: JurisdictionBudget,
): string {
  const peers = getJurisdictionsByTier(jurisdiction.tier);
  if (peers.length <= 1) {
    return buildComparePath(locale, jurisdiction.tier, [jurisdiction.slug]);
  }
  // Pick up to 3 largest same-tier peers excluding the current one.
  const extras = [...peers]
    .filter((p) => p.slug !== jurisdiction.slug)
    .sort((a, b) => b.totalSpendingEur - a.totalSpendingEur)
    .slice(0, 3)
    .map((p) => p.slug);
  return buildComparePath(locale, jurisdiction.tier, [
    jurisdiction.slug,
    ...extras,
  ]);
}

/** Swap locale prefix in current pathname + search cleanly. */
export function switchLocaleHref(
  pathname: string,
  search: string,
  targetLocale: Locale,
): string {
  const route = parseRoute(pathname);
  switch (route.kind) {
    case "home":
    case "root-redirect":
      return `/${targetLocale}`;
    case "compare":
      return `/${targetLocale}/compare${search}`;
    case "embed-compare":
      return `/${targetLocale}/embed/compare${search}`;
    case "methodology":
      return `/${targetLocale}/methodology`;
    case "budget":
      return `/${targetLocale}/budget/${encodeURIComponent(route.slug)}`;
    case "not-found":
      return `/${targetLocale}`;
  }
}
