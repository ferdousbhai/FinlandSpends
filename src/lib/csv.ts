import {
  formatPct,
  getText,
  getTierSummary,
  type JurisdictionBudget,
  type Locale,
  type StateBudgetSummary,
  type TierId,
} from "@/data";
import { OUTLIER_KIND_LABELS, type FiscalOutlier } from "@/data/outliers";
import type { TaxReceiptResult } from "@/data/tax";

const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

/**
 * RFC 4180 CSV cell escaping with OWASP spreadsheet formula-injection neutralization.
 * Finite numeric values remain raw numbers; string cells starting with =, +, -, @, tab,
 * or CR are prefixed with a leading single quote so spreadsheets never execute them.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }

  let str = String(value);
  if (FORMULA_TRIGGER.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function buildCsv(
  headers: readonly string[],
  rows: readonly (readonly unknown[])[],
): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  return `${lines.join("\n")}\n`;
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType: string,
): void {
  if (typeof document === "undefined" || typeof URL === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildSankeyCsv(
  summary: StateBudgetSummary,
  locale: Locale,
): string {
  const headers = [
    "Fiscal Year",
    "Kind",
    "Side",
    "Code",
    "Name",
    "Amount (EUR)",
    "Share (%)",
    "Per Capita (EUR)",
  ];
  const rows: unknown[][] = [];
  for (const flow of summary.sankey.inflows) {
    rows.push([
      summary.fiscalYear,
      summary.kind,
      flow.kind,
      flow.code,
      getText(flow.name, locale),
      flow.amountEur,
      flow.sharePct,
      flow.perCapitaEur,
    ]);
  }
  for (const flow of summary.sankey.outflows) {
    rows.push([
      summary.fiscalYear,
      summary.kind,
      flow.kind,
      flow.code,
      getText(flow.name, locale),
      flow.amountEur,
      flow.sharePct,
      flow.perCapitaEur,
    ]);
  }
  return buildCsv(headers, rows);
}

export function buildAtlasCsv(
  tier: TierId,
  jurisdictions: readonly JurisdictionBudget[],
  locale: Locale,
): string {
  const tierInfo = getTierSummary(tier);
  const headers = [
    "Tier",
    "ESA Sector",
    "Official Code",
    "Slug",
    "Name",
    "Fiscal Year",
    "Population",
    "Spending (EUR)",
    "Revenue (EUR)",
    "Fiscal Balance (EUR)",
    "Spending Per Capita (EUR)",
    "Balance Per Capita (EUR)",
    "Gross Debt (EUR)",
  ];
  const rows = jurisdictions.map((j) => [
    getText(tierInfo.shortName, locale),
    tierInfo.esaSectorCode,
    j.officialCode,
    j.slug,
    getText(j.name, locale),
    j.fiscalYear,
    j.population,
    j.totalSpendingEur,
    j.totalRevenueEur,
    j.fiscalBalanceEur,
    j.perCapitaEur,
    j.balancePerCapitaEur,
    j.grossDebtEur ?? "",
  ]);
  return buildCsv(headers, rows);
}

export function buildBudgetDetailCsv(
  j: JurisdictionBudget,
  locale: Locale,
): string {
  const headers = [
    "Jurisdiction",
    "Official Code",
    "Tier",
    "Fiscal Year",
    "Side",
    "Line Code",
    "Category",
    "Amount (EUR)",
    "Share (%)",
    "Per Capita (EUR)",
  ];
  const name = getText(j.name, locale);
  const rows: unknown[][] = [];
  for (const item of j.spendingBreakdown) {
    rows.push([
      name,
      j.officialCode,
      j.tier,
      j.fiscalYear,
      "spending",
      item.code,
      getText(item.name, locale),
      item.amountEur,
      item.sharePct,
      item.perCapitaEur,
    ]);
  }
  for (const item of j.revenueBreakdown) {
    rows.push([
      name,
      j.officialCode,
      j.tier,
      j.fiscalYear,
      "revenue",
      item.code,
      getText(item.name, locale),
      item.amountEur,
      item.sharePct,
      item.perCapitaEur,
    ]);
  }
  return buildCsv(headers, rows);
}

export function buildCompareCsv(
  tier: TierId,
  jurisdictions: readonly JurisdictionBudget[],
  locale: Locale,
): string {
  return buildAtlasCsv(tier, jurisdictions, locale);
}

export function buildStateYearsCompareCsv(
  years: readonly StateBudgetSummary[],
  locale: Locale,
): string {
  const headers = [
    "Fiscal Year",
    "Kind",
    "Section",
    "Code",
    "Name",
    "Amount (EUR)",
    "Share (%)",
    "Per Capita (EUR)",
  ];
  const rows: unknown[][] = [];
  for (const sy of years) {
    const pop = sy.sankey.population || 1;
    rows.push([
      sy.fiscalYear,
      sy.kind,
      "summary",
      "SPENDING",
      locale === "fi" ? "Budjettimenot yhteensä" : "Total on-budget spending",
      sy.totalSpendingEur,
      100,
      Math.round(sy.totalSpendingEur / pop),
    ]);
    rows.push([
      sy.fiscalYear,
      sy.kind,
      "summary",
      "REVENUE",
      locale === "fi"
        ? "Tulot ilman lainanottoa"
        : "Revenue excluding borrowing",
      sy.totalRevenueExclBorrowingEur,
      "",
      Math.round(sy.totalRevenueExclBorrowingEur / pop),
    ]);
    rows.push([
      sy.fiscalYear,
      sy.kind,
      "summary",
      "BALANCE",
      locale === "fi" ? "Yli-/alijäämä" : "Fiscal balance",
      sy.fiscalBalanceEur,
      "",
      Math.round(sy.fiscalBalanceEur / pop),
    ]);
    rows.push([
      sy.fiscalYear,
      sy.kind,
      "summary",
      "DEBT_INTEREST",
      locale === "fi" ? "Valtionvelan korkomenot" : "Debt interest",
      sy.debtInterestEur,
      "",
      Math.round(sy.debtInterestEur / pop),
    ]);
    for (const m of sy.ministries) {
      rows.push([
        sy.fiscalYear,
        sy.kind,
        "ministry",
        m.code,
        getText(m.name, locale),
        m.amountEur,
        m.sharePct,
        m.perCapitaEur,
      ]);
    }
  }
  return buildCsv(headers, rows);
}

export function buildOutliersCsv(
  outliers: readonly FiscalOutlier[],
  locale: Locale,
): string {
  const headers = [
    "ID",
    "Tier",
    "Kind",
    "Severity",
    "Score",
    "Fiscal Year",
    "Jurisdiction Slug",
    "Title",
    "Metric",
    "Metric Formatted",
    "Metric Value (EUR)",
    "Peer Median (EUR)",
    "Delta (%)",
    "Summary",
    "Caveat",
  ];
  const rows = outliers.map((o) => [
    o.id,
    o.tier,
    getText(OUTLIER_KIND_LABELS[o.kind], locale),
    o.severity,
    o.score,
    o.fiscalYear,
    o.jurisdictionSlug,
    getText(o.title, locale),
    getText(o.metricLabel, locale),
    getText(o.metricFormatted, locale),
    o.metricValueEur ?? "",
    o.peerMedianEur ?? "",
    o.deltaPct ?? "",
    getText(o.summary, locale),
    getText(o.caveat, locale),
  ]);
  return buildCsv(headers, rows);
}

export function buildTaxReceiptCsv(
  receipt: TaxReceiptResult,
  locale: Locale,
): string {
  const headers = [
    "Section",
    "Code",
    "Item",
    "Amount (EUR)",
    "Share (%)",
    "Note",
  ];
  const rows: unknown[][] = [
    [
      "summary",
      "GROSS",
      locale === "fi" ? "Bruttotulot" : "Gross annual income",
      receipt.grossIncomeEur,
      100,
      `${getText(receipt.municipalityName, locale)} (${formatPct(receipt.municipalTaxRatePct, locale, { decimals: 2 })})`,
    ],
    [
      "summary",
      "DIRECT",
      locale === "fi"
        ? "Välittömät verot ja maksut"
        : "Direct taxes & contributions",
      receipt.summary.totalDirectTaxesAndContributionsEur,
      receipt.effectiveDirectTaxRatePct,
      "",
    ],
    [
      "summary",
      "VAT",
      locale === "fi" ? "Arvioitu ALV" : "Estimated consumption VAT",
      receipt.summary.estimatedVatEur,
      "",
      receipt.includeEstimatedVat
        ? locale === "fi"
          ? "sisältyy"
          : "included"
        : locale === "fi"
          ? "ei sisälly"
          : "excluded",
    ],
    [
      "summary",
      "NET",
      locale === "fi" ? "Nettotulot" : "Net take-home pay",
      receipt.netTakeHomeEur,
      "",
      "",
    ],
  ];

  for (const line of receipt.stateMinistries) {
    rows.push([
      "state_ministry",
      line.code,
      getText(line.name, locale),
      line.amountEur,
      line.sharePct,
      "",
    ]);
  }
  for (const line of receipt.countyServices.breakdown) {
    rows.push([
      "county_state_funded",
      line.code,
      getText(line.name, locale),
      line.amountEur,
      line.sharePct,
      locale === "fi"
        ? "Valtion rahoittama (sisältyy valtion veroon)"
        : "State-funded (included in State total)",
    ]);
  }
  for (const line of receipt.municipalityFunctions) {
    rows.push([
      "municipality",
      line.code,
      getText(line.name, locale),
      line.amountEur,
      line.sharePct,
      getText(receipt.municipalityName, locale),
    ]);
  }
  for (const line of receipt.socialSecurityBreakdown) {
    rows.push([
      "social_security",
      line.code,
      getText(line.name, locale),
      line.amountEur,
      line.sharePct,
      "",
    ]);
  }

  return buildCsv(headers, rows);
}
