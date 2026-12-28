import { SITE_URL, TIER_ORDER, type Locale, type TierId } from "@/data";
import {
  OUTLIER_KIND_LABELS,
  type OutlierKind,
  type OutlierSeverity,
} from "@/data/outliers";
import type { SearchResultKind } from "@/data/search";
import type { TaxAgeGroup } from "@/data/tax";

export const CANONICAL_ORIGIN = SITE_URL;
export const CANONICAL_HOST = new URL(SITE_URL).hostname;
export const WWW_HOST = `www.${CANONICAL_HOST}`;

export const MAX_TAX_INCOME_EUR = 10_000_000;

export const VALID_OUTLIER_KINDS: readonly OutlierKind[] = Object.keys(
  OUTLIER_KIND_LABELS,
) as OutlierKind[];

export const VALID_OUTLIER_SEVERITIES: readonly OutlierSeverity[] = [
  "high",
  "medium",
  "low",
] as const;

export const VALID_SEARCH_KINDS: readonly SearchResultKind[] = [
  "jurisdiction",
  "ministry",
  "cofog",
  "category",
  "outlier",
] as const;

export const VALID_TAX_AGE_GROUPS_INPUT = [
  "under53",
  "53to62",
  "63plus",
  "53-62",
  "63-64",
  "65+",
  "65plus",
] as const;

const VALID_TIERS = new Set<string>(TIER_ORDER);
const VALID_OUTLIER_KIND_SET = new Set<string>(VALID_OUTLIER_KINDS);
const VALID_OUTLIER_SEVERITY_SET = new Set<string>(VALID_OUTLIER_SEVERITIES);
const VALID_SEARCH_KIND_SET = new Set<string>(VALID_SEARCH_KINDS);

export function isValidTier(value: string | null | undefined): value is TierId {
  return typeof value === "string" && VALID_TIERS.has(value);
}

export function isValidOutlierKind(
  value: string | null | undefined,
): value is OutlierKind {
  return typeof value === "string" && VALID_OUTLIER_KIND_SET.has(value);
}

export function isValidOutlierSeverity(
  value: string | null | undefined,
): value is OutlierSeverity {
  return typeof value === "string" && VALID_OUTLIER_SEVERITY_SET.has(value);
}

export function isValidSearchKind(
  value: string | null | undefined,
): value is SearchResultKind {
  return typeof value === "string" && VALID_SEARCH_KIND_SET.has(value);
}

/**
 * Parse Finnish tax age-group query/MCP parameters, accepting both canonical
 * TaxAgeGroup identifiers ("under53", "53-62", "63-64", "65+") and URL-safe
 * aliases ("53to62", "63plus", "65plus").
 */
export function parseTaxAgeGroup(
  raw: string | null | undefined,
): { value: TaxAgeGroup; error?: undefined } | { value?: undefined; error: string } {
  if (raw === null || raw === undefined || raw.trim() === "") {
    return { value: "under53" };
  }
  // Unencoded "+"" in query strings arrives as trailing space ("65 ")
  if (raw === "65 ") {
    return { value: "65+" };
  }
  const normalized = raw.trim().toLowerCase();
  switch (normalized) {
    case "under53":
      return { value: "under53" };
    case "53-62":
    case "53to62":
      return { value: "53-62" };
    case "63-64":
    case "63plus":
      return { value: "63-64" };
    case "65+":
    case "65plus":
      return { value: "65+" };
    default:
      return {
        error: `Invalid ageGroup "${raw}". Expected one of: under53, 53to62, 63plus, 53-62, 63-64, 65+.`,
      };
  }
}

export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function isLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower === "[::1]" ||
    lower.endsWith(".localhost")
  );
}

/**
 * Determine canonical domain/HTTPS redirect target strictly from `request.url`.
 * Never reads or trusts raw X-Forwarded-Host / X-Forwarded-Proto headers.
 */
export function getCanonicalRedirectUrl(url: URL): string | null {
  const hostname = url.hostname.toLowerCase();
  if (isLocalHostname(hostname)) {
    return null;
  }

  const isWww = hostname === WWW_HOST;
  const isCanonicalHttp =
    hostname === CANONICAL_HOST && url.protocol !== "https:";

  if (isWww || isCanonicalHttp) {
    return `${CANONICAL_ORIGIN}${url.pathname}${url.search}`;
  }

  return null;
}

/**
 * Negotiate EN vs FI from an RFC 9110 Accept-Language header with quality weights.
 * Prefers "fi" only when Finnish has a positive q-value strictly greater than English
 * (or equal to English when Finnish appears first). Defaults to "en".
 */
export function negotiateLocale(acceptLanguage: string | null): Locale {
  if (!acceptLanguage) return "en";

  let bestFi = -1;
  let bestEn = -1;
  let firstFiOrder = Number.POSITIVE_INFINITY;
  let firstEnOrder = Number.POSITIVE_INFINITY;

  const parts = acceptLanguage.split(",");
  for (let i = 0; i < parts.length; i++) {
    const raw = parts[i].trim();
    if (!raw) continue;
    const segments = raw.split(";").map((s) => s.trim());
    const langTag = segments[0].toLowerCase();
    if (!langTag) continue;

    let q = 1;
    for (let j = 1; j < segments.length; j++) {
      const seg = segments[j].toLowerCase();
      if (seg.startsWith("q=")) {
        const parsed = Number.parseFloat(seg.slice(2));
        q = Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed)) : 0;
      }
    }

    if (langTag === "fi" || langTag.startsWith("fi-")) {
      if (q > bestFi) {
        bestFi = q;
        firstFiOrder = i;
      }
    } else if (langTag === "en" || langTag.startsWith("en-")) {
      if (q > bestEn) {
        bestEn = q;
        firstEnOrder = i;
      }
    }
  }

  if (bestFi <= 0) return "en";
  if (bestEn <= 0) return "fi";
  if (bestFi > bestEn) return "fi";
  if (bestFi === bestEn && firstFiOrder < firstEnOrder) return "fi";
  return "en";
}

export interface SecurityHeaderOptions {
  allowFrameEmbed?: boolean;
  upgradeInsecure?: boolean;
}

export function buildContentSecurityPolicy(
  options?: SecurityHeaderOptions,
): string {
  const frameAncestors = options?.allowFrameEmbed ? "*" : "'none'";
  const directives = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
  ];
  if (options?.upgradeInsecure) {
    directives.push("upgrade-insecure-requests");
  }
  return directives.join("; ");
}

export function applySecurityHeaders(
  headers: Headers,
  options?: SecurityHeaderOptions,
): Headers {
  headers.set(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains",
  );
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=()",
  );
  headers.set("Content-Security-Policy", buildContentSecurityPolicy(options));
  return headers;
}

export function withResponseHeaders(
  response: Response,
  extraHeaders: Record<string, string>,
  securityOptions?: SecurityHeaderOptions,
  stripBody = false,
): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(extraHeaders)) {
    headers.set(key, value);
  }
  applySecurityHeaders(headers, securityOptions);
  return new Response(stripBody ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
