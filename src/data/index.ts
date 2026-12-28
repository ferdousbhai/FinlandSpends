import countiesData from "../../data/counties.json";
import municipalitiesData from "../../data/municipalities.json";
import overviewData from "../../data/overview.json";
import socialSecurityData from "../../data/social-security.json";
import sourcesData from "../../data/sources.json";
import stateData from "../../data/state.json";
import tiersData from "../../data/tiers.json";
import type {
  BilingualText,
  DataSource,
  JurisdictionBudget,
  Locale,
  NationalOverview,
  TierId,
  TierSummary,
} from "./types";

export * from "./types";

export const SITE_URL = "https://finlandspends.com";

export const TIER_ORDER: readonly TierId[] = [
  "state",
  "county",
  "municipality",
  "social_security",
] as const;

export const overview: NationalOverview = overviewData as NationalOverview;
export const tiers: TierSummary[] = tiersData as TierSummary[];
export const stateJurisdictions: JurisdictionBudget[] =
  stateData as JurisdictionBudget[];
export const countyJurisdictions: JurisdictionBudget[] =
  countiesData as JurisdictionBudget[];
export const municipalityJurisdictions: JurisdictionBudget[] =
  municipalitiesData as JurisdictionBudget[];
export const socialSecurityJurisdictions: JurisdictionBudget[] =
  socialSecurityData as JurisdictionBudget[];
export const sources: DataSource[] = sourcesData as DataSource[];

export const ALL_JURISDICTIONS: readonly JurisdictionBudget[] = [
  ...stateJurisdictions,
  ...countyJurisdictions,
  ...municipalityJurisdictions,
  ...socialSecurityJurisdictions,
];

const TIER_MAP = new Map<TierId, TierSummary>(tiers.map((t) => [t.tier, t]));
const BY_ID = new Map<string, JurisdictionBudget>(
  ALL_JURISDICTIONS.map((j) => [j.id, j]),
);
const BY_TIER_SLUG = new Map<string, JurisdictionBudget>(
  ALL_JURISDICTIONS.map((j) => [`${j.tier}:${j.slug}`, j]),
);
const SOURCE_MAP = new Map<string, DataSource>(sources.map((s) => [s.id, s]));

export function getTierSummary(tier: TierId): TierSummary {
  const found = TIER_MAP.get(tier);
  if (!found) {
    throw new Error(`Unknown tier: ${tier}`);
  }
  return found;
}

export function getJurisdictionsByTier(tier: TierId): JurisdictionBudget[] {
  switch (tier) {
    case "state":
      return stateJurisdictions;
    case "county":
      return countyJurisdictions;
    case "municipality":
      return municipalityJurisdictions;
    case "social_security":
      return socialSecurityJurisdictions;
  }
}

export function getJurisdictionById(id: string): JurisdictionBudget | undefined {
  return BY_ID.get(id);
}

export function getJurisdictionBySlug(
  tier: TierId,
  slug: string,
): JurisdictionBudget | undefined {
  return BY_TIER_SLUG.get(`${tier}:${slug}`);
}

export function getStateJurisdiction(): JurisdictionBudget {
  const first = stateJurisdictions[0];
  if (!first) {
    throw new Error("State jurisdiction data is missing");
  }
  return first;
}

export function getSourceById(id: string): DataSource | undefined {
  return SOURCE_MAP.get(id);
}

export function getSourcesForJurisdiction(
  jurisdiction: JurisdictionBudget,
): DataSource[] {
  return jurisdiction.sourceIds
    .map((id) => SOURCE_MAP.get(id))
    .filter((s): s is DataSource => s !== undefined);
}

export function getText(text: BilingualText, locale: Locale): string {
  return locale === "fi" ? text.fi : text.en;
}

export type PeerRankMetric =
  | "totalSpendingEur"
  | "perCapitaEur"
  | "fiscalBalanceEur"
  | "balancePerCapitaEur";

export function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/**
 * Compute strictly same-tier peer rank (1 = highest value) and same-tier peer median.
 * Never mixes Finland's 4 government tiers.
 */
export function getPeerRank(
  jurisdiction: JurisdictionBudget,
  metric: PeerRankMetric,
): { rank: number; total: number; peerMedian: number } {
  const peers = getJurisdictionsByTier(jurisdiction.tier);
  const sorted = [...peers].sort((a, b) => b[metric] - a[metric]);
  const index = sorted.findIndex((p) => p.id === jurisdiction.id);
  const peerMedian = computeMedian(peers.map((p) => p[metric]));
  return {
    rank: index === -1 ? peers.length : index + 1,
    total: peers.length,
    peerMedian,
  };
}

export function formatEur(
  amountEur: number,
  locale: Locale,
  options?: { compact?: boolean; signed?: boolean },
): string {
  const compact = options?.compact ?? true;
  const signed = options?.signed ?? false;
  const sign = signed ? (amountEur > 0 ? "+" : amountEur < 0 ? "−" : "") : amountEur < 0 ? "−" : "";
  const abs = Math.abs(amountEur);
  const intlLocale = locale === "fi" ? "fi-FI" : "en-US";

  if (!compact) {
    const formatted = new Intl.NumberFormat(intlLocale, {
      maximumFractionDigits: 0,
    }).format(Math.round(abs));
    return locale === "fi" ? `${sign}${formatted} €` : `${sign}€${formatted}`;
  }

  if (abs >= 1e9) {
    const decimals = abs >= 1e10 ? 1 : 2;
    const val = new Intl.NumberFormat(intlLocale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(abs / 1e9);
    return locale === "fi" ? `${sign}${val} mrd. €` : `${sign}€${val}B`;
  }
  if (abs >= 1e6) {
    const val = new Intl.NumberFormat(intlLocale, {
      minimumFractionDigits: abs >= 1e8 ? 0 : 1,
      maximumFractionDigits: 1,
    }).format(abs / 1e6);
    return locale === "fi" ? `${sign}${val} milj. €` : `${sign}€${val}M`;
  }
  if (abs >= 1e3) {
    const val = new Intl.NumberFormat(intlLocale, {
      maximumFractionDigits: 0,
    }).format(Math.round(abs / 1e3));
    return locale === "fi" ? `${sign}${val} tuh. €` : `${sign}€${val}k`;
  }
  const val = new Intl.NumberFormat(intlLocale, {
    maximumFractionDigits: 0,
  }).format(Math.round(abs));
  return locale === "fi" ? `${sign}${val} €` : `${sign}€${val}`;
}

export function formatPerCapita(
  amountEur: number,
  locale: Locale,
  options?: { signed?: boolean; includeUnit?: boolean },
): string {
  const signed = options?.signed ?? false;
  const includeUnit = options?.includeUnit ?? true;
  const sign = signed ? (amountEur > 0 ? "+" : amountEur < 0 ? "−" : "") : amountEur < 0 ? "−" : "";
  const abs = Math.abs(Math.round(amountEur));
  const intlLocale = locale === "fi" ? "fi-FI" : "en-US";
  const formatted = new Intl.NumberFormat(intlLocale, {
    maximumFractionDigits: 0,
  }).format(abs);
  if (!includeUnit) {
    return locale === "fi" ? `${sign}${formatted} €` : `${sign}€${formatted}`;
  }
  return locale === "fi" ? `${sign}${formatted} €/as.` : `${sign}€${formatted}/person`;
}

export function formatPeerRank(
  rank: number,
  total: number,
  locale: Locale,
): string {
  return locale === "fi" ? `${rank}. / ${total}` : `#${rank} of ${total}`;
}

export function formatPopulation(population: number, locale: Locale): string {
  const intlLocale = locale === "fi" ? "fi-FI" : "en-US";
  return new Intl.NumberFormat(intlLocale, {
    maximumFractionDigits: 0,
  }).format(Math.round(population));
}

export function formatPct(
  pct: number,
  locale: Locale,
  options?: { signed?: boolean; decimals?: number },
): string {
  const signed = options?.signed ?? false;
  const decimals = options?.decimals ?? 1;
  const sign = signed ? (pct > 0 ? "+" : pct < 0 ? "−" : "") : pct < 0 ? "−" : "";
  const intlLocale = locale === "fi" ? "fi-FI" : "en-US";
  const formatted = new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(pct));
  return locale === "fi" ? `${sign}${formatted} %` : `${sign}${formatted}%`;
}
