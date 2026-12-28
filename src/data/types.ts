export type Locale = "en" | "fi";

export interface BilingualText {
  en: string;
  fi: string;
}

/**
 * Finland's 4 strictly separated public-spending tiers.
 * Never mix incomparable tiers on one scale, median, or peer ranking.
 */
export type TierId =
  | "state"
  | "county"
  | "municipality"
  | "social_security";

export type FiscalYearKind = "actual" | "estimate" | "budget";

export interface DataSource {
  id: string;
  agency: BilingualText;
  title: BilingualText;
  tableOrEndpoint: string;
  url: string;
  fiscalYears: number[];
  retrievedAt: string;
  accountingBasis: BilingualText;
}

export interface BreakdownItem {
  code: string;
  slug: string;
  name: BilingualText;
  /** Exact euro amount (integer EUR). */
  amountEur: number;
  /** Share of parent total (0..100, rounded to 2 decimal places). */
  sharePct: number;
  /** Math.round(amountEur / population). */
  perCapitaEur: number;
  children?: BreakdownItem[];
}

export interface SankeyFlowItem {
  id: string;
  code: string;
  kind: "revenue" | "deficit" | "spending" | "surplus";
  name: BilingualText;
  amountEur: number;
  sharePct: number;
  perCapitaEur: number;
}

export interface BudgetSankey {
  fiscalYear: number;
  kind: FiscalYearKind;
  population: number;
  totalRevenueEur: number;
  totalSpendingEur: number;
  /** Signed balance: revenue - spending (negative = deficit, positive = surplus). */
  fiscalBalanceEur: number;
  /** Math.max(totalRevenueEur, totalSpendingEur); both inflows and outflows sum to this exact value. */
  scaleTotalEur: number;
  inflows: SankeyFlowItem[];
  outflows: SankeyFlowItem[];
}

export interface JurisdictionOfficialSubmetrics {
  healthcareOperatingEur?: number;
  socialCareOperatingEur?: number;
  soteTotalOperatingEur?: number;
  auditedSurplusDeficitEur?: number;
  accumulatedSurplusDeficitEur?: number;
  taxRevenueEur?: number;
  centralGovernmentTransfersEur?: number;
  operatingIncomeEur?: number;
  depreciationsEur?: number;
}

export interface JurisdictionBudget {
  id: string;
  slug: string;
  tier: TierId;
  officialCode: string;
  businessId?: string;
  name: BilingualText;
  shortName: BilingualText;
  fiscalYear: number;
  dataKind: FiscalYearKind;
  accountingBasis: BilingualText;
  population: number;
  totalSpendingEur: number;
  totalRevenueEur: number;
  /** Signed balance (positive = surplus, negative = deficit). */
  fiscalBalanceEur: number;
  /** Math.round(totalSpendingEur / population). */
  perCapitaEur: number;
  /** Math.round(totalRevenueEur / population). */
  revenuePerCapitaEur: number;
  /** Math.round(fiscalBalanceEur / population). */
  balancePerCapitaEur: number;
  /** Annual contribution margin (Vuosikate) for municipalities & counties. */
  annualMarginEur?: number;
  grossDebtEur?: number;
  debtPerCapitaEur?: number;
  debtToGdpPct?: number;
  debtInterestEur?: number;
  debtInterestShareOfRevenuePct?: number;
  /** Primary administrative or functional spending breakdown; sums to totalSpendingEur. */
  spendingBreakdown: BreakdownItem[];
  /** Secondary ESA 2010 COFOG breakdown when primary uses budgetary administrative classification. */
  cofogBreakdown?: BreakdownItem[];
  cofogTotalEur?: number;
  /** Revenue breakdown; sums to totalRevenueEur. */
  revenueBreakdown: BreakdownItem[];
  officialSubmetrics?: JurisdictionOfficialSubmetrics;
  notes?: BilingualText[];
  sourceIds: string[];
}

export interface TierSummary {
  tier: TierId;
  esaSectorCode: string;
  name: BilingualText;
  shortName: BilingualText;
  description: BilingualText;
  accountingNote: BilingualText;
  discontinuityNote?: BilingualText;
  fiscalYear: number;
  entityCount: number;
  /** Official ESA 2010 non-consolidated sector totals from StatFin (15ah / 12a6). */
  esaTotalSpendingEur: number;
  esaTotalRevenueEur: number;
  esaFiscalBalanceEur: number;
  esaPerCapitaEur: number;
  esaCofogBreakdown: BreakdownItem[];
  /** Totals across the included jurisdiction records in this tier. */
  coveredSpendingEur: number;
  coveredPopulation: number;
  medianPerCapitaEur: number;
  minPerCapitaEur: number;
  maxPerCapitaEur: number;
}

export interface HistoricalYearPoint {
  year: number;
  population: number;
  generalGovConsolidatedSpendingEur: number;
  generalGovConsolidatedRevenueEur: number;
  generalGovBalanceEur: number;
  generalGovEdpDebtEur: number;
  generalGovEdpDebtPctGdp: number;
  generalGovBalancePctGdp: number;
  stateSpendingEur: number;
  stateBalanceEur: number;
  stateEdpDebtEur: number;
  stateBudgetaryDebtEur: number;
  stateDebtInterestEur: number;
  countiesSpendingEur: number;
  municipalitiesSpendingEur: number;
  socialSecuritySpendingEur: number;
}

export interface StateBudgetSummary {
  fiscalYear: number;
  kind: FiscalYearKind;
  totalRevenueExclBorrowingEur: number;
  totalSpendingEur: number;
  fiscalBalanceEur: number;
  netBorrowingEur: number;
  debtInterestEur: number;
  ministries: BreakdownItem[];
  revenues: BreakdownItem[];
  sankey: BudgetSankey;
}

export interface NationalOverview {
  generatedAt: string;
  latestActualYear: number;
  latestBudgetYear: number;
  population: number;
  generalGovConsolidatedSpendingEur: number;
  generalGovConsolidatedRevenueEur: number;
  generalGovBalanceEur: number;
  generalGovPerCapitaEur: number;
  generalGovEdpDebtEur: number;
  generalGovEdpDebtPctGdp: number;
  generalGovBalancePctGdp: number;
  generalGovCofog: BreakdownItem[];
  stateActuals2025: StateBudgetSummary;
  stateActuals2024: StateBudgetSummary;
  stateBudget2026: StateBudgetSummary;
  history: HistoricalYearPoint[];
}
