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
import {
  OUTLIER_KIND_LABELS,
  type OutlierKind,
  type OutlierSeverity,
} from "@/data/outliers";
import type { SearchResultKind } from "@/data/search";
import { getMunicipalityTaxInfo, type TaxAgeGroup } from "@/data/tax";
import { t } from "@/i18n/messages";
import { DEFAULT_COMPARE_SLUGS } from "./presets";

export const MAX_COMPARE_PEERS = 6;
export const DEFAULT_TAX_INCOME_EUR = 48_000;
export const DEFAULT_TAX_CITY_SLUG = "helsinki";
export const MAX_TAX_INCOME_EUR = 1_000_000;

const VALID_TIERS = new Set<TierId>(TIER_ORDER);
const VALID_SEVERITIES = new Set<OutlierSeverity>(["high", "medium", "low"]);
const VALID_OUTLIER_KINDS = new Set<string>(Object.keys(OUTLIER_KIND_LABELS));
const VALID_SEARCH_KINDS = new Set<SearchResultKind>([
  "jurisdiction",
  "ministry",
  "cofog",
  "category",
  "outlier",
]);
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
  | { kind: "leads"; locale: Locale }
  | { kind: "tax"; locale: Locale }
  | { kind: "search"; locale: Locale }
  | { kind: "compare"; locale: Locale }
  | { kind: "embed-compare"; locale: Locale }
  | { kind: "embed-outlier"; locale: Locale }
  | { kind: "embed-budget"; locale: Locale }
  | { kind: "methodology"; locale: Locale }
  | { kind: "budget"; locale: Locale; slug: string; jurisdiction: JurisdictionBudget }
  | { kind: "not-found"; locale: Locale; pathname: string };

/**
 * Parse a pathname into a strictly typed route matching the Worker contract:
 * - /{en|fi}
 * - /{en|fi}/leads
 * - /{en|fi}/tax
 * - /{en|fi}/search
 * - /{en|fi}/compare
 * - /{en|fi}/embed/{compare|outlier|budget}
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
  if (rest.length === 1 && rest[0] === "leads") {
    return { kind: "leads", locale };
  }
  if (rest.length === 1 && rest[0] === "tax") {
    return { kind: "tax", locale };
  }
  if (rest.length === 1 && rest[0] === "search") {
    return { kind: "search", locale };
  }
  if (rest.length === 1 && rest[0] === "compare") {
    return { kind: "compare", locale };
  }
  if (rest.length === 1 && rest[0] === "methodology") {
    return { kind: "methodology", locale };
  }
  if (rest.length === 2 && rest[0] === "embed") {
    if (rest[1] === "compare") {
      return { kind: "embed-compare", locale };
    }
    if (rest[1] === "outlier") {
      return { kind: "embed-outlier", locale };
    }
    if (rest[1] === "budget") {
      return { kind: "embed-budget", locale };
    }
    return { kind: "not-found", locale, pathname: cleaned };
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

export interface ParsedTaxParams {
  incomeEur: number;
  citySlug: string;
  ageGroup: TaxAgeGroup;
  includeChurchTax: boolean;
  includeEstimatedVat: boolean;
}

function normalizeAgeGroup(raw: string | null): TaxAgeGroup {
  if (!raw) return "under53";
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === "53-62" || cleaned === "53to62") return "53-62";
  if (cleaned === "63-64") return "63-64";
  if (cleaned === "65+" || cleaned === "65plus" || cleaned === "63plus") {
    return "65+";
  }
  return "under53";
}

export function parseTaxSearch(search: string): ParsedTaxParams {
  const params = new URLSearchParams(search);
  const rawIncome = params.get("income");
  let incomeEur = DEFAULT_TAX_INCOME_EUR;
  if (rawIncome !== null && rawIncome.trim() !== "") {
    const parsedNum = Number(rawIncome);
    if (Number.isFinite(parsedNum)) {
      incomeEur = Math.max(
        0,
        Math.min(MAX_TAX_INCOME_EUR, Math.round(parsedNum)),
      );
    }
  }

  const rawCity = (params.get("city") ?? params.get("municipality") ?? "")
    .trim()
    .toLowerCase();
  const citySlug =
    rawCity && getMunicipalityTaxInfo(rawCity) ? rawCity : DEFAULT_TAX_CITY_SLUG;

  const ageGroup = normalizeAgeGroup(
    params.get("age") ?? params.get("ageGroup"),
  );
  const rawChurch = (params.get("church") ?? "").trim().toLowerCase();
  const includeChurchTax = rawChurch === "1" || rawChurch === "true";

  const rawVat = (params.get("vat") ?? "").trim().toLowerCase();
  const includeEstimatedVat = rawVat !== "0" && rawVat !== "false";

  return {
    incomeEur,
    citySlug,
    ageGroup,
    includeChurchTax,
    includeEstimatedVat,
  };
}

export interface ParsedLeadsParams {
  selectedId: string | null;
  tier: "all" | TierId;
  severity: "all" | OutlierSeverity;
  kind: "all" | OutlierKind;
}

export function parseLeadsSearch(search: string, hash: string): ParsedLeadsParams {
  const params = new URLSearchParams(search);
  const rawHash = hash.replace(/^#/, "").trim();
  const rawId = (rawHash || params.get("id") || "").trim();
  const rawTier = params.get("tier");
  const rawSeverity = params.get("severity");
  const rawKind = params.get("kind");

  return {
    selectedId: rawId || null,
    tier: isValidTier(rawTier) ? rawTier : "all",
    severity:
      rawSeverity && VALID_SEVERITIES.has(rawSeverity as OutlierSeverity)
        ? (rawSeverity as OutlierSeverity)
        : "all",
    kind:
      rawKind && VALID_OUTLIER_KINDS.has(rawKind)
        ? (rawKind as OutlierKind)
        : "all",
  };
}

export interface ParsedSearchParams {
  query: string;
  tier: "all" | TierId;
  kind: "all" | SearchResultKind;
}

export function parseSearchParams(search: string): ParsedSearchParams {
  const params = new URLSearchParams(search);
  const query = params.get("q") ?? "";
  const rawTier = params.get("tier");
  const rawKind = params.get("kind");

  return {
    query,
    tier: isValidTier(rawTier) ? rawTier : "all",
    kind:
      rawKind && VALID_SEARCH_KINDS.has(rawKind as SearchResultKind)
        ? (rawKind as SearchResultKind)
        : "all",
  };
}

export function buildHomePath(locale: Locale): string {
  return `/${locale}`;
}

export function buildLeadsPath(locale: Locale, outlierId?: string): string {
  if (!outlierId) return `/${locale}/leads`;
  return `/${locale}/leads#${encodeURIComponent(outlierId)}`;
}

export function buildTaxPath(
  locale: Locale,
  params?: Partial<ParsedTaxParams>,
): string {
  if (!params) return `/${locale}/tax`;
  const sp = new URLSearchParams();
  if (params.incomeEur !== undefined) {
    sp.set("income", String(Math.round(params.incomeEur)));
  }
  if (params.citySlug) {
    sp.set("city", params.citySlug);
  }
  if (params.ageGroup && params.ageGroup !== "under53") {
    sp.set("age", params.ageGroup);
  }
  if (params.includeChurchTax) {
    sp.set("church", "1");
  }
  if (params.includeEstimatedVat === false) {
    sp.set("vat", "0");
  }
  const qs = sp.toString();
  return qs ? `/${locale}/tax?${qs}` : `/${locale}/tax`;
}

export function buildSearchPath(
  locale: Locale,
  params?: Partial<ParsedSearchParams>,
): string {
  if (!params) return `/${locale}/search`;
  const sp = new URLSearchParams();
  if (params.query?.trim()) {
    sp.set("q", params.query.trim());
  }
  if (params.tier && params.tier !== "all") {
    sp.set("tier", params.tier);
  }
  if (params.kind && params.kind !== "all") {
    sp.set("kind", params.kind);
  }
  const qs = sp.toString();
  return qs ? `/${locale}/search?${qs}` : `/${locale}/search`;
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

export function buildEmbedOutlierPath(
  locale: Locale,
  outlierId: string,
): string {
  return `/${locale}/embed/outlier?id=${encodeURIComponent(outlierId)}`;
}

export function buildEmbedBudgetPath(locale: Locale, slug: string): string {
  return `/${locale}/embed/budget?slug=${encodeURIComponent(slug)}`;
}

export function buildAbsoluteUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function buildIframeSnippet(
  embedPath: string,
  title: string,
  height = 420,
): string {
  const src = buildAbsoluteUrl(embedPath);
  const escapedTitle = title.replaceAll('"', "&quot;");
  return `<iframe src="${src}" title="${escapedTitle}" width="100%" height="${height}" style="border:0;max-width:100%;" loading="lazy"></iframe>`;
}

export function buildAbsoluteCompareUrl(
  locale: Locale,
  tier: TierId,
  slugs: readonly string[],
): string {
  return buildAbsoluteUrl(buildComparePath(locale, tier, slugs));
}

export function buildEmbedIframeCode(
  locale: Locale,
  tier: TierId,
  slugs: readonly string[],
): string {
  return buildIframeSnippet(
    buildEmbedComparePath(locale, tier, slugs),
    t(locale, "embedTitle"),
    460,
  );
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

/** Swap locale prefix in current pathname + search + hash cleanly. */
export function switchLocaleHref(
  pathname: string,
  search: string,
  targetLocale: Locale,
  hash = "",
): string {
  const route = parseRoute(pathname);
  switch (route.kind) {
    case "home":
    case "root-redirect":
      return `/${targetLocale}${hash}`;
    case "leads":
      return `/${targetLocale}/leads${search}${hash}`;
    case "tax":
      return `/${targetLocale}/tax${search}${hash}`;
    case "search":
      return `/${targetLocale}/search${search}${hash}`;
    case "compare":
      return `/${targetLocale}/compare${search}${hash}`;
    case "embed-compare":
      return `/${targetLocale}/embed/compare${search}`;
    case "embed-outlier":
      return `/${targetLocale}/embed/outlier${search}`;
    case "embed-budget":
      return `/${targetLocale}/embed/budget${search}`;
    case "methodology":
      return `/${targetLocale}/methodology${hash}`;
    case "budget":
      return `/${targetLocale}/budget/${encodeURIComponent(route.slug)}${hash}`;
    case "not-found":
      return `/${targetLocale}`;
  }
}
