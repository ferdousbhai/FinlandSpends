import taxRatesJson from "../../data/tax-rates.json";
import {
  countyJurisdictions,
  getJurisdictionBySlug,
  getStateJurisdiction,
} from "./index";
import type {
  BilingualText,
  BreakdownItem,
  JurisdictionBudget,
} from "./types";

export type TaxAgeGroup = "under53" | "53-62" | "63-64" | "65+";

export interface StateTaxBracket {
  minEur: number;
  baseTaxEur: number;
  marginalRatePct: number;
}

export interface MunicipalTaxRateEntry {
  municipalitySlug: string;
  officialCode: string;
  name: BilingualText;
  countySlug: string;
  countyOfficialCode: string;
  municipalTaxRatePct: number;
  evLutChurchRatePct: number;
  orthodoxChurchRatePct: number;
}

export interface TaxRatesDataset {
  fiscalYear: number;
  generatedAt: string;
  stateIncomeTaxBrackets: StateTaxBracket[];
  deductions: {
    workIncomeDeductionMaxEur: number;
    basicDeductionMaxEur: number;
    basicDeductionPhaseOutRatePct: number;
    earnedIncomeCreditRatePct: number;
    earnedIncomeCreditMaxEur: number;
    earnedIncomeCreditSenior65MaxEur: number;
    earnedIncomeCreditPhaseOutThreshold1Eur: number;
    earnedIncomeCreditPhaseOutRate1Pct: number;
    earnedIncomeCreditPhaseOutThreshold2Eur: number;
    earnedIncomeCreditPhaseOutRate2Pct: number;
  };
  socialContributions: {
    tyelEmployeeUnder53And63PlusPct: number;
    tyelEmployeeAge53To62Pct: number;
    unemploymentEmployeePct: number;
    healthMedicalCareEarnedPct: number;
    healthMedicalCarePensionBenefitPct: number;
    healthDailyAllowancePct: number;
    healthDailyAllowanceThresholdEur: number;
  };
  yleTax: {
    thresholdEur: number;
    ratePct: number;
    maxEur: number;
  };
  vat: {
    standardRatePct: number;
    reducedFoodBooksTransitPct: number;
    reducedPressPct: number;
    weightedConsumptionVatSharePct: number;
    methodologyNote: BilingualText;
  };
  municipalStats: {
    mainlandWeightedAveragePct: number;
    coveredCitiesMedianPct: number;
    coveredCitiesMinPct: number;
    coveredCitiesMaxPct: number;
  };
  municipalities: MunicipalTaxRateEntry[];
  sourceIds: string[];
}

export interface TaxReceiptInput {
  grossIncomeEur: number;
  municipalitySlug: string;
  ageGroup?: TaxAgeGroup;
  includeChurchTax?: boolean;
  includeEstimatedVat?: boolean;
}

export interface TaxAllocationLine {
  code: string;
  slug: string;
  name: BilingualText;
  sharePct: number;
  amountEur: number;
}

export interface TaxReceiptResult {
  fiscalYear: number;
  grossIncomeEur: number;
  netTakeHomeEur: number;
  municipalitySlug: string;
  municipalityName: BilingualText;
  municipalTaxRatePct: number;
  countySlug: string;
  countyName: BilingualText;
  ageGroup: TaxAgeGroup;
  includeChurchTax: boolean;
  includeEstimatedVat: boolean;
  effectiveDirectTaxRatePct: number;
  effectiveTotalTaxRatePct: number;
  marginalTaxRatePct: number;
  summary: {
    stateIncomeTaxEur: number;
    yleTaxEur: number;
    estimatedVatEur: number;
    stateTotalEur: number;
    municipalityTaxEur: number;
    churchTaxEur: number;
    pensionContributionEur: number;
    unemploymentContributionEur: number;
    healthInsuranceMedicalEur: number;
    healthInsuranceDailyEur: number;
    socialSecurityTotalEur: number;
    totalDirectTaxesAndContributionsEur: number;
    totalWithVatEur: number;
    /** Subset of stateTotalEur transferred to the resident's wellbeing services county (not double-counted). */
    countyStateFundedShareEur: number;
  };
  deductions: {
    workIncomeDeductionEur: number;
    mandatorySocialDeductionEur: number;
    basicDeductionEur: number;
    earnedIncomeCreditEur: number;
    stateTaxableIncomeEur: number;
    municipalTaxableIncomeEur: number;
  };
  stateMinistries: TaxAllocationLine[];
  municipalityFunctions: TaxAllocationLine[];
  countyServices: {
    stateFunded: true;
    stateTransferShareOfStateBudgetPct: number;
    totalCountyAllocationEur: number;
    fundingNote: BilingualText;
    breakdown: TaxAllocationLine[];
  };
  socialSecurityBreakdown: TaxAllocationLine[];
  vatMethodologyNote: BilingualText;
  sourceIds: string[];
}

export const TAX_RATES_2025: TaxRatesDataset = taxRatesJson as TaxRatesDataset;

const MUNICIPAL_TAX_BY_SLUG = new Map<string, MunicipalTaxRateEntry>(
  TAX_RATES_2025.municipalities.map((m) => [m.municipalitySlug, m]),
);

/**
 * Official 2025 mapping from every municipality slug in data/municipalities.json
 * to its exact wellbeing services county slug in data/counties.json
 * (verified against Statistics Finland kunta_1_20250101#hyvinvointialue_1_20250101).
 */
export const MUNICIPAL_TO_COUNTY: Readonly<Record<string, string>> =
  Object.freeze(
    Object.fromEntries(
      TAX_RATES_2025.municipalities.map((m) => [
        m.municipalitySlug,
        m.countySlug,
      ]),
    ),
  );

// Real share of State on-budget expenditure routed to county central-government transfers (2025)
const STATE_COUNTY_TRANSFER_SHARE: number = (() => {
  const state = getStateJurisdiction();
  const totalCountyStateTransfersEur = countyJurisdictions.reduce((sum, c) => {
    const stateRev = c.revenueBreakdown.find(
      (r) =>
        r.code === "STATE-FUND" || r.slug === "central-government-funding",
    );
    return sum + (stateRev?.amountEur ?? 0);
  }, 0);
  if (state.totalSpendingEur <= 0) return 0;
  return totalCountyStateTransfersEur / state.totalSpendingEur;
})();

export function getMunicipalityTaxInfo(
  municipalitySlug: string,
): MunicipalTaxRateEntry | undefined {
  return MUNICIPAL_TAX_BY_SLUG.get(municipalitySlug);
}

export function getCountyForMunicipality(
  municipalitySlug: string,
): JurisdictionBudget | undefined {
  const countySlug = MUNICIPAL_TO_COUNTY[municipalitySlug];
  if (!countySlug) return undefined;
  return getJurisdictionBySlug("county", countySlug);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Largest-remainder integer allocation so category lines sum exactly to totalEur.
 */
function allocateProportionally(
  items: readonly BreakdownItem[],
  totalEur: number,
): TaxAllocationLine[] {
  const target = Math.max(0, Math.round(totalEur));
  const rawTotal = items.reduce((s, item) => s + Math.max(0, item.amountEur), 0);

  if (target === 0 || rawTotal <= 0) {
    return items.map((item) => ({
      code: item.code,
      slug: item.slug,
      name: item.name,
      sharePct: item.sharePct,
      amountEur: 0,
    }));
  }

  const exact = items.map((item) => {
    const weight = Math.max(0, item.amountEur) / rawTotal;
    const rawVal = weight * target;
    const floorVal = Math.floor(rawVal);
    return {
      item,
      weight,
      floorVal,
      remainder: rawVal - floorVal,
    };
  });

  let remaining = target - exact.reduce((s, x) => s + x.floorVal, 0);
  const byRemainder = exact
    .map((entry, idx) => ({ idx, remainder: entry.remainder }))
    .sort((a, b) => b.remainder - a.remainder);

  const amounts = exact.map((x) => x.floorVal);
  for (let i = 0; i < byRemainder.length && remaining > 0; i++) {
    amounts[byRemainder[i].idx] += 1;
    remaining -= 1;
  }

  return exact.map((entry, idx) => ({
    code: entry.item.code,
    slug: entry.item.slug,
    name: entry.item.name,
    sharePct: round2(entry.weight * 100),
    amountEur: amounts[idx],
  }));
}

interface RawDirectTaxComputation {
  tyel: number;
  unemployment: number;
  dailyAllowance: number;
  workDeduction: number;
  mandatorySocialDeduction: number;
  basicDeduction: number;
  earnedIncomeCredit: number;
  stateTaxableIncome: number;
  municipalTaxableIncome: number;
  stateIncomeTax: number;
  municipalityTax: number;
  churchTax: number;
  medicalCareFee: number;
  yleTax: number;
  totalDirect: number;
}

function computeDirectTaxesUnrounded(
  grossIncomeEur: number,
  muniEntry: MunicipalTaxRateEntry,
  ageGroup: TaxAgeGroup,
  includeChurchTax: boolean,
): RawDirectTaxComputation {
  const G = Math.max(0, grossIncomeEur);
  if (G === 0) {
    return {
      tyel: 0,
      unemployment: 0,
      dailyAllowance: 0,
      workDeduction: 0,
      mandatorySocialDeduction: 0,
      basicDeduction: 0,
      earnedIncomeCredit: 0,
      stateTaxableIncome: 0,
      municipalTaxableIncome: 0,
      stateIncomeTax: 0,
      municipalityTax: 0,
      churchTax: 0,
      medicalCareFee: 0,
      yleTax: 0,
      totalDirect: 0,
    };
  }

  const sc = TAX_RATES_2025.socialContributions;
  const ded = TAX_RATES_2025.deductions;

  // 1. Statutory employee social contributions (deductible under TVL 96 §)
  const tyelRate =
    (ageGroup === "53-62"
      ? sc.tyelEmployeeAge53To62Pct
      : sc.tyelEmployeeUnder53And63PlusPct) / 100;
  const tyel = G * tyelRate;

  // Employee unemployment insurance applies ages 18–64 (0% at 65+)
  const unemploymentRate =
    ageGroup === "65+" ? 0 : sc.unemploymentEmployeePct / 100;
  const unemployment = G * unemploymentRate;

  // Daily allowance contribution applies when wage income >= €16,862 (Finlex 694/2024)
  const dailyAllowance =
    G >= sc.healthDailyAllowanceThresholdEur
      ? G * (sc.healthDailyAllowancePct / 100)
      : 0;

  // 2. Standard wage deduction (TVL 95 §) -> puhdas ansiotulo (net earned income)
  const workDeduction = Math.min(G, ded.workIncomeDeductionMaxEur);
  const netEarnedIncome = Math.max(0, G - workDeduction);

  // 3. Taxable earned income before municipal basic deduction
  const mandatorySocialDeduction = tyel + unemployment + dailyAllowance;
  const stateTaxableIncome = Math.max(
    0,
    netEarnedIncome - mandatorySocialDeduction,
  );

  // 4. Basic deduction in municipal taxation (TVL 106 §, Finlex 702/2024)
  const basicDeduction = Math.max(
    0,
    Math.min(
      stateTaxableIncome,
      ded.basicDeductionMaxEur -
        (ded.basicDeductionPhaseOutRatePct / 100) *
          Math.max(0, stateTaxableIncome - ded.basicDeductionMaxEur),
    ),
  );
  const municipalTaxableIncome = Math.max(
    0,
    stateTaxableIncome - basicDeduction,
  );

  // 5. Progressive State income tax (Finlex 701/2024)
  let grossStateIncomeTax = 0;
  const brackets = TAX_RATES_2025.stateIncomeTaxBrackets;
  for (let i = brackets.length - 1; i >= 0; i--) {
    const b = brackets[i];
    if (stateTaxableIncome >= b.minEur) {
      grossStateIncomeTax =
        b.baseTaxEur +
        (stateTaxableIncome - b.minEur) * (b.marginalRatePct / 100);
      break;
    }
  }

  // 6. Gross municipal tax, optional church tax, and Kela medical care fee
  const grossMunicipalTax =
    municipalTaxableIncome * (muniEntry.municipalTaxRatePct / 100);
  const grossChurchTax = includeChurchTax
    ? municipalTaxableIncome * (muniEntry.evLutChurchRatePct / 100)
    : 0;
  const grossMedicalCareFee =
    municipalTaxableIncome * (sc.healthMedicalCareEarnedPct / 100);

  // 7. Earned income tax credit (työtulovähennys, TVL 125 §, Finlex 702/2024)
  const creditCap =
    ageGroup === "65+"
      ? ded.earnedIncomeCreditSenior65MaxEur
      : ded.earnedIncomeCreditMaxEur;
  let earnedIncomeCredit = Math.min(
    creditCap,
    G * (ded.earnedIncomeCreditRatePct / 100),
  );
  if (netEarnedIncome > ded.earnedIncomeCreditPhaseOutThreshold1Eur) {
    const slice1 = Math.min(
      netEarnedIncome - ded.earnedIncomeCreditPhaseOutThreshold1Eur,
      ded.earnedIncomeCreditPhaseOutThreshold2Eur -
        ded.earnedIncomeCreditPhaseOutThreshold1Eur,
    );
    earnedIncomeCredit -= slice1 * (ded.earnedIncomeCreditPhaseOutRate1Pct / 100);
  }
  if (netEarnedIncome > ded.earnedIncomeCreditPhaseOutThreshold2Eur) {
    const slice2 =
      netEarnedIncome - ded.earnedIncomeCreditPhaseOutThreshold2Eur;
    earnedIncomeCredit -= slice2 * (ded.earnedIncomeCreditPhaseOutRate2Pct / 100);
  }
  earnedIncomeCredit = Math.max(0, earnedIncomeCredit);

  // Deduct credit from State tax first, then proportionally from municipal + church + medical care
  const creditUsedState = Math.min(grossStateIncomeTax, earnedIncomeCredit);
  const stateIncomeTax = grossStateIncomeTax - creditUsedState;
  const remainingCredit = earnedIncomeCredit - creditUsedState;
  const otherGrossSum =
    grossMunicipalTax + grossChurchTax + grossMedicalCareFee;

  let municipalityTax = grossMunicipalTax;
  let churchTax = grossChurchTax;
  let medicalCareFee = grossMedicalCareFee;
  if (remainingCredit > 0 && otherGrossSum > 0) {
    const creditUsedOther = Math.min(otherGrossSum, remainingCredit);
    municipalityTax -=
      creditUsedOther * (grossMunicipalTax / otherGrossSum);
    churchTax -= creditUsedOther * (grossChurchTax / otherGrossSum);
    medicalCareFee -=
      creditUsedOther * (grossMedicalCareFee / otherGrossSum);
  }

  // 8. Public broadcasting tax (Yle-vero, Finlex 920/2024)
  const yleTax = Math.min(
    TAX_RATES_2025.yleTax.maxEur,
    Math.max(
      0,
      (netEarnedIncome - TAX_RATES_2025.yleTax.thresholdEur) *
        (TAX_RATES_2025.yleTax.ratePct / 100),
    ),
  );

  const totalDirect =
    stateIncomeTax +
    yleTax +
    municipalityTax +
    churchTax +
    medicalCareFee +
    tyel +
    unemployment +
    dailyAllowance;

  return {
    tyel,
    unemployment,
    dailyAllowance,
    workDeduction,
    mandatorySocialDeduction,
    basicDeduction,
    earnedIncomeCredit,
    stateTaxableIncome,
    municipalTaxableIncome,
    stateIncomeTax,
    municipalityTax,
    churchTax,
    medicalCareFee,
    yleTax,
    totalDirect,
  };
}

/**
 * Estimate annual consumption VAT paid from net disposable income using
 * Finland's official 2025 VAT rates (25.5% / 14% / 10%) and a smooth
 * income-adjusted consumption propensity (0.94 at low incomes tapering to 0.68).
 */
function estimateAnnualVatEur(
  grossIncomeEur: number,
  disposableIncomeEur: number,
): number {
  if (grossIncomeEur <= 0 || disposableIncomeEur <= 0) return 0;
  // Smooth consumption propensity: 0.94 up to €20k gross, tapering smoothly to 0.68 by €180k+
  const t = Math.max(0, Math.min(1, (grossIncomeEur - 20_000) / 160_000));
  const consumptionPropensity = 0.94 - t * 0.26;
  const estimatedConsumption = disposableIncomeEur * consumptionPropensity;
  return (
    estimatedConsumption *
    (TAX_RATES_2025.vat.weightedConsumptionVatSharePct / 100)
  );
}

/**
 * Calculate an exact 2025 Finnish taxpayer receipt allocating taxes and statutory
 * social contributions across Finland's 4 government tiers using official Finlex
 * 2025 statutes and audited 2025 State, County, and Municipal spending shares.
 */
export function calculateTaxReceipt(input: TaxReceiptInput): TaxReceiptResult {
  const gross = Number.isFinite(input.grossIncomeEur)
    ? Math.max(0, Math.round(input.grossIncomeEur))
    : 0;
  const ageGroup: TaxAgeGroup = input.ageGroup ?? "under53";
  const includeChurchTax = input.includeChurchTax ?? false;
  const includeEstimatedVat = input.includeEstimatedVat ?? true;

  const muniEntry = MUNICIPAL_TAX_BY_SLUG.get(input.municipalitySlug);
  if (!muniEntry) {
    throw new Error(
      `Unknown municipality slug "${input.municipalitySlug}" for Finnish tax receipt`,
    );
  }

  const municipality = getJurisdictionBySlug(
    "municipality",
    muniEntry.municipalitySlug,
  );
  const county = getJurisdictionBySlug("county", muniEntry.countySlug);
  const state = getStateJurisdiction();
  if (!municipality || !county) {
    throw new Error(
      `Jurisdiction data missing for ${muniEntry.municipalitySlug} / ${muniEntry.countySlug}`,
    );
  }

  const raw = computeDirectTaxesUnrounded(
    gross,
    muniEntry,
    ageGroup,
    includeChurchTax,
  );

  const stateIncomeTaxEur = Math.round(raw.stateIncomeTax);
  const yleTaxEur = Math.round(raw.yleTax);
  const municipalityTaxEur = Math.round(raw.municipalityTax);
  const churchTaxEur = Math.round(raw.churchTax);
  const pensionContributionEur = Math.round(raw.tyel);
  const unemploymentContributionEur = Math.round(raw.unemployment);
  const healthInsuranceMedicalEur = Math.round(raw.medicalCareFee);
  const healthInsuranceDailyEur = Math.round(raw.dailyAllowance);

  const socialSecurityTotalEur =
    pensionContributionEur +
    unemploymentContributionEur +
    healthInsuranceMedicalEur +
    healthInsuranceDailyEur;

  const totalDirectTaxesAndContributionsEur =
    stateIncomeTaxEur +
    yleTaxEur +
    municipalityTaxEur +
    churchTaxEur +
    socialSecurityTotalEur;

  const netTakeHomeEur = Math.max(
    0,
    gross - totalDirectTaxesAndContributionsEur,
  );

  const estimatedVatEur = includeEstimatedVat
    ? Math.round(estimateAnnualVatEur(gross, netTakeHomeEur))
    : 0;

  const stateTotalEur = stateIncomeTaxEur + yleTaxEur + estimatedVatEur;
  const totalWithVatEur =
    totalDirectTaxesAndContributionsEur + estimatedVatEur;

  // Portion of the taxpayer's State tax routed to their resident wellbeing services county
  const countyStateFundedShareEur = Math.round(
    stateTotalEur * STATE_COUNTY_TRANSFER_SHARE,
  );

  // Local marginal direct tax rate via +€100 finite difference
  let marginalTaxRatePct = 0;
  if (gross > 0) {
    const plus100 = computeDirectTaxesUnrounded(
      gross + 100,
      muniEntry,
      ageGroup,
      includeChurchTax,
    );
    marginalTaxRatePct = round1(
      Math.max(0, Math.min(100, plus100.totalDirect - raw.totalDirect)),
    );
  }

  const effectiveDirectTaxRatePct =
    gross > 0 ? round1((totalDirectTaxesAndContributionsEur / gross) * 100) : 0;
  const effectiveTotalTaxRatePct =
    gross > 0 ? round1((totalWithVatEur / gross) * 100) : 0;

  const stateMinistries = allocateProportionally(
    state.spendingBreakdown,
    stateTotalEur,
  );
  const municipalityFunctions = allocateProportionally(
    municipality.spendingBreakdown,
    municipalityTaxEur,
  );
  const countyBreakdown = allocateProportionally(
    county.spendingBreakdown,
    countyStateFundedShareEur,
  );

  const healthTotal = healthInsuranceMedicalEur + healthInsuranceDailyEur;
  const socialItemsRaw = [
    {
      code: "S13141-TYEL",
      slug: "employment-pensions-tyel",
      name: {
        en: "Employment Pensions (TyEL)",
        fi: "Työeläkemaksu (TyEL)",
      },
      amountEur: pensionContributionEur,
    },
    {
      code: "S13149-KELA",
      slug: "kela-health-insurance",
      name: {
        en: "Kela Health Insurance (Medical & Daily Allowance)",
        fi: "Kelan sairausvakuutus (sairaanhoito- ja päivärahamaksu)",
      },
      amountEur: healthTotal,
    },
    {
      code: "S13149-TVR",
      slug: "employment-fund-unemployment",
      name: {
        en: "Employment Fund (Unemployment Insurance)",
        fi: "Työllisyysrahasto (työttömyysvakuutusmaksu)",
      },
      amountEur: unemploymentContributionEur,
    },
  ];
  const socialSecurityBreakdown: TaxAllocationLine[] = socialItemsRaw.map(
    (s) => ({
      ...s,
      sharePct:
        socialSecurityTotalEur > 0
          ? round2((s.amountEur / socialSecurityTotalEur) * 100)
          : 0,
    }),
  );

  const transferSharePct = round1(STATE_COUNTY_TRANSFER_SHARE * 100);
  const transferShareFi = transferSharePct.toFixed(1).replace(".", ",");
  const isHelsinkiSote = county.slug === "helsinki-sote";
  const fundingNote: BilingualText = isHelsinkiSote
    ? {
        en: `State-funded: Helsinki's social, health, and rescue division does not levy a separate regional tax. Roughly ${transferSharePct}% of central State spending transfers to counties and Helsinki's health and social division via the Ministry of Finance, so this allocation is already included inside your State tax total above.`,
        fi: `Valtion rahoittama: Helsingin sosiaali-, terveys- ja pelastustoimialalla ei ole erillistä alueveroa. Noin ${transferShareFi} % valtion budjettimenoista siirretään valtiovarainministeriön kautta hyvinvointialueille ja Helsingin sote- ja pelastustoimialalle, joten tämä osuus sisältyy jo yllä olevaan valtion veroon.`,
      }
    : {
        en: `State-funded: Finnish wellbeing services counties do not levy local income taxes. Roughly ${transferSharePct}% of central State spending transfers directly to counties via the Ministry of Finance, so this allocation is already included inside your State tax total above.`,
        fi: `Valtion rahoittama: Hyvinvointialueilla ei ole verotusoikeutta. Noin ${transferShareFi} % valtion budjettimenoista siirretään valtiovarainministeriön kautta hyvinvointialueille, joten tämä osuus sisältyy jo yllä olevaan valtion veroon.`,
      };

  return {
    fiscalYear: TAX_RATES_2025.fiscalYear,
    grossIncomeEur: gross,
    netTakeHomeEur,
    municipalitySlug: muniEntry.municipalitySlug,
    municipalityName: municipality.name,
    municipalTaxRatePct: muniEntry.municipalTaxRatePct,
    countySlug: county.slug,
    countyName: county.name,
    ageGroup,
    includeChurchTax,
    includeEstimatedVat,
    effectiveDirectTaxRatePct,
    effectiveTotalTaxRatePct,
    marginalTaxRatePct,
    summary: {
      stateIncomeTaxEur,
      yleTaxEur,
      estimatedVatEur,
      stateTotalEur,
      municipalityTaxEur,
      churchTaxEur,
      pensionContributionEur,
      unemploymentContributionEur,
      healthInsuranceMedicalEur,
      healthInsuranceDailyEur,
      socialSecurityTotalEur,
      totalDirectTaxesAndContributionsEur,
      totalWithVatEur,
      countyStateFundedShareEur,
    },
    deductions: {
      workIncomeDeductionEur: Math.round(raw.workDeduction),
      mandatorySocialDeductionEur: Math.round(raw.mandatorySocialDeduction),
      basicDeductionEur: Math.round(raw.basicDeduction),
      earnedIncomeCreditEur: Math.round(raw.earnedIncomeCredit),
      stateTaxableIncomeEur: Math.round(raw.stateTaxableIncome),
      municipalTaxableIncomeEur: Math.round(raw.municipalTaxableIncome),
    },
    stateMinistries,
    municipalityFunctions,
    countyServices: {
      stateFunded: true,
      stateTransferShareOfStateBudgetPct: transferSharePct,
      totalCountyAllocationEur: countyStateFundedShareEur,
      fundingNote,
      breakdown: countyBreakdown,
    },
    socialSecurityBreakdown,
    vatMethodologyNote: TAX_RATES_2025.vat.methodologyNote,
    sourceIds: Array.from(
      new Set([
        ...TAX_RATES_2025.sourceIds,
        "valtiokonttori-budjettitalous",
        "valtiokonttori-kuntatalous-httpa",
        "valtiokonttori-kuntatalous-kktpa",
      ]),
    ),
  };
}
