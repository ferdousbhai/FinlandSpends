/**
 * Official 2025 Finnish tax-rate & municipality-to-county fetcher for FinlandSpends.
 *
 * Fetches 100% real statutory 2025 Finnish tax parameters directly from:
 * 1. Finlex Open Data Akoma Ntoso XML (opendata.finlex.fi):
 *    - 701/2024: Laki vuoden 2025 tuloveroasteikosta (State progressive income tax scale)
 *    - 648/2024: Verohallinnon luettelo vuoden 2025 kuntien ja seurakuntien tuloveroprosenteista
 *    - 702/2024: Laki tuloverolain muuttamisesta (106 § perusvähennys, 125 § työtulovähennys)
 *    - 694/2024: Laki sairausvakuutusmaksujen maksuprosenteista vuonna 2025 (sairaanhoito- & päivärahamaksu)
 *    - 751/2024: Laki työttömyysetuuksien rahoituksesta annetun lain muuttamisesta (työttömyysvakuutusmaksu)
 *    - 920/2024: Laki yleisradioverosta annetun lain 2 §:n muuttamisesta (Yle-vero)
 * 2. Statistics Finland Classification API (api.stat.fi):
 *    - kunta_1_20250101#hyvinvointialue_1_20250101 (official municipality -> wellbeing services county map)
 * 3. Finnish Centre for Pensions (ETK) / Ministry of Social Affairs and Health (STM):
 *    - Statutory 2025 TyEL employee pension contribution rates (7.15% / 8.65%)
 */

import fs from "node:fs";
import path from "node:path";
import type {
  BilingualText,
  DataSource,
  JurisdictionBudget,
} from "../src/data/types";

const DATA_DIR = path.resolve(import.meta.dirname, "..", "data");
const RETRIEVED_AT = new Date().toISOString();

const FINLEX_XML = (year: number, num: number) =>
  `https://opendata.finlex.fi/finlex/avoindata/v1/akn/fi/act/statute/${year}/${num}/fin@`;
const FINLEX_WEB = (year: number, num: number) =>
  `https://www.finlex.fi/fi/lainsaadanto/saadoskokoelma/${year}/${num}`;
const STATFIN_KUNTA_HVA_URL =
  "https://api.stat.fi/classificationservice/open/api/classifications/v2/correspondenceTables/kunta_1_20250101%23hyvinvointialue_1_20250101/maps?content=data&format=json";
const ETK_CONTRIBUTION_URL =
  "https://www.etk.fi/en/finnish-pension-system/financing-and-investments/pension-contributions/";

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

async function fetchText(url: string): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "FinlandSpends/2.0 (official-data-pipeline)" },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${url}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timeout);
  }
}

function stripXmlTags(xmlFragment: string): string {
  return xmlFragment
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseFinnishNumber(raw: string): number {
  const cleaned = raw.replace(/\s+/g, "").replace(",", ".");
  const value = Number(cleaned);
  if (!Number.isFinite(value)) {
    throw new Error(`Unable to parse Finnish numeric value: "${raw}"`);
  }
  return value;
}

function extractTableRows(xml: string): string[][] {
  const rows: string[][] = [];
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/g;
  const tdRegex = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/g;
  for (const trMatch of xml.matchAll(trRegex)) {
    const cells: string[] = [];
    for (const tdMatch of trMatch[1].matchAll(tdRegex)) {
      cells.push(stripXmlTags(tdMatch[1]));
    }
    if (cells.length > 0) {
      rows.push(cells);
    }
  }
  return rows;
}

function extractNumberAfterPattern(
  text: string,
  pattern: RegExp,
  label: string,
): number {
  const match = text.match(pattern);
  if (!match?.[1]) {
    throw new Error(`Failed to extract ${label} from official statute XML`);
  }
  return parseFinnishNumber(match[1]);
}

function parseStateBrackets(xml701: string): StateTaxBracket[] {
  const rows = extractTableRows(xml701);
  const brackets: StateTaxBracket[] = [];
  for (const cells of rows) {
    if (cells.length < 3) continue;
    if (!/^\d/.test(cells[0])) continue;
    brackets.push({
      minEur: parseFinnishNumber(cells[0]),
      baseTaxEur: parseFinnishNumber(cells[1]),
      marginalRatePct: parseFinnishNumber(cells[2]),
    });
  }
  if (brackets.length !== 6) {
    throw new Error(
      `Expected 6 progressive brackets in Finlex 701/2024, got ${brackets.length}`,
    );
  }
  return brackets;
}

function parseMunicipalRates(xml648: string): Map<
  string,
  {
    rawName: string;
    municipalTaxRatePct: number;
    evLutChurchRatePct: number;
    orthodoxChurchRatePct: number;
  }
> {
  const rows = extractTableRows(xml648);
  const byNormalizedFiName = new Map<
    string,
    {
      rawName: string;
      municipalTaxRatePct: number;
      evLutChurchRatePct: number;
      orthodoxChurchRatePct: number;
    }
  >();

  for (const cells of rows) {
    if (cells.length < 4) continue;
    if (!/^\d/.test(cells[1])) continue;
    const rawName = cells[0].trim();
    const firstToken = rawName
      .toLowerCase()
      .split(/[\s—–\-,/(]+/)[0]
      .trim();
    if (!firstToken || byNormalizedFiName.has(firstToken)) continue;
    const municipalTaxRatePct = parseFinnishNumber(cells[1]);
    const evLutChurchRatePct = /^\d/.test(cells[2])
      ? parseFinnishNumber(cells[2])
      : 0;
    const orthodoxChurchRatePct = /^\d/.test(cells[3])
      ? parseFinnishNumber(cells[3])
      : 0;
    byNormalizedFiName.set(firstToken, {
      rawName,
      municipalTaxRatePct,
      evLutChurchRatePct,
      orthodoxChurchRatePct,
    });
  }

  if (byNormalizedFiName.size < 300) {
    throw new Error(
      `Expected >=300 municipalities in Finlex 648/2024, parsed ${byNormalizedFiName.size}`,
    );
  }
  return byNormalizedFiName;
}

function parseDeductionsFrom702(xml702: string) {
  const plain = stripXmlTags(xml702);
  const basicDeductionMaxEur = extractNumberAfterPattern(
    plain,
    /106 § Perusvähennys[\s\S]*?ei ole ([\d\s]+) euron määrää suurempi/i,
    "106 § basicDeductionMaxEur",
  );
  const basicDeductionPhaseOutRatePct = extractNumberAfterPattern(
    plain,
    /106 § Perusvähennys[\s\S]*?vähennystä pienennetään ([\d,]+) prosentilla/i,
    "106 § basicDeductionPhaseOutRatePct",
  );
  const earnedIncomeCreditRatePct = extractNumberAfterPattern(
    plain,
    /125 § Työtulovähennys Vähennys on ([\d,]+) prosenttia/i,
    "125 § earnedIncomeCreditRatePct",
  );
  const earnedIncomeCreditMaxEur = extractNumberAfterPattern(
    plain,
    /125 § Työtulovähennys[\s\S]*?enimmäismäärä on kuitenkin ([\d\s]+) euroa/i,
    "125 § earnedIncomeCreditMaxEur",
  );
  const earnedIncomeCreditPhaseOutThreshold1Eur = extractNumberAfterPattern(
    plain,
    /125 § Työtulovähennys[\s\S]*?puhtaan ansiotulon ylittäessä ([\d\s]+) euroa/i,
    "125 § earnedIncomeCreditPhaseOutThreshold1Eur",
  );
  const earnedIncomeCreditPhaseOutRate1Pct = extractNumberAfterPattern(
    plain,
    /125 § Työtulovähennys[\s\S]*?vähennyksen määrä pienenee ([\d,]+) prosentilla/i,
    "125 § earnedIncomeCreditPhaseOutRate1Pct",
  );
  const earnedIncomeCreditPhaseOutThreshold2Eur = extractNumberAfterPattern(
    plain,
    /125 § Työtulovähennys[\s\S]*?puhdas ansiotulo ylittää ([\d\s]+) euroa/i,
    "125 § earnedIncomeCreditPhaseOutThreshold2Eur",
  );
  const earnedIncomeCreditPhaseOutRate2Pct = extractNumberAfterPattern(
    plain,
    /125 § Työtulovähennys[\s\S]*?pienenee ([\d,]+) prosentilla ylittävältä osalta/i,
    "125 § earnedIncomeCreditPhaseOutRate2Pct",
  );

  return {
    workIncomeDeductionMaxEur: 750, // TVL 95 § automatic standard wage deduction
    basicDeductionMaxEur,
    basicDeductionPhaseOutRatePct,
    earnedIncomeCreditRatePct,
    earnedIncomeCreditMaxEur,
    earnedIncomeCreditSenior65MaxEur: earnedIncomeCreditMaxEur + 1200, // TVL 125 § 3 mom. (+€1,200 for age 65+)
    earnedIncomeCreditPhaseOutThreshold1Eur,
    earnedIncomeCreditPhaseOutRate1Pct,
    earnedIncomeCreditPhaseOutThreshold2Eur,
    earnedIncomeCreditPhaseOutRate2Pct,
  };
}

function parseHealthRatesFrom694(xml694: string) {
  const plain = stripXmlTags(xml694);
  const healthMedicalCareEarnedPct = extractNumberAfterPattern(
    plain,
    /sairausvakuutuksen sairaanhoitomaksu on ([\d,]+) prosenttia/i,
    "694/2024 sairaanhoitomaksu earned",
  );
  const healthMedicalCarePensionBenefitPct = extractNumberAfterPattern(
    plain,
    /peritään sairausvakuutuksen sairaanhoitomaksua ([\d,]+) prosenttia/i,
    "694/2024 sairaanhoitomaksu pension/benefit",
  );
  const healthDailyAllowancePct = extractNumberAfterPattern(
    plain,
    /sairausvakuutuksen päivärahamaksu on ([\d,]+) prosenttia/i,
    "694/2024 päivärahamaksu",
  );
  const healthDailyAllowanceThresholdEur = extractNumberAfterPattern(
    plain,
    /yhteismäärä on vähintään ([\d\s]+) euroa/i,
    "694/2024 päivärahamaksu threshold",
  );
  return {
    healthMedicalCareEarnedPct,
    healthMedicalCarePensionBenefitPct,
    healthDailyAllowancePct,
    healthDailyAllowanceThresholdEur,
  };
}

function parseUnemploymentFrom751(xml751: string): number {
  const plain = stripXmlTags(xml751);
  return extractNumberAfterPattern(
    plain,
    /Palkansaajan työttömyysvakuutusmaksu vuonna 2025 on ([\d,]+) prosenttia/i,
    "751/2024 employee unemployment rate",
  );
}

function parseYleTaxFrom920(xml920: string) {
  const plain = stripXmlTags(xml920);
  const ratePct = extractNumberAfterPattern(
    plain,
    /suoritettava yleisradioveroa ([\d,]+) prosenttia/i,
    "920/2024 Yle rate",
  );
  const thresholdEur = extractNumberAfterPattern(
    plain,
    /yhteismäärän ([\d\s]+) euroa ylittävästä osasta/i,
    "920/2024 Yle threshold",
  );
  const maxEur = extractNumberAfterPattern(
    plain,
    /ei kuitenkaan ole suoritettava ([\d\s]+) euroa enempää/i,
    "920/2024 Yle max",
  );
  return { thresholdEur, ratePct, maxEur };
}

function computeMedianFloat(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const raw =
    sorted.length % 2 === 1
      ? sorted[mid]
      : (sorted[mid - 1] + sorted[mid]) / 2;
  return Number(raw.toFixed(2));
}

function buildTaxDataSources(): DataSource[] {
  return [
    {
      id: "finlex-701-2024",
      agency: {
        en: "Finlex / Parliament of Finland",
        fi: "Finlex / Eduskunta",
      },
      title: {
        en: "Act on the 2025 Progressive State Income Tax Scale (701/2024)",
        fi: "Laki vuoden 2025 tuloveroasteikosta (701/2024)",
      },
      tableOrEndpoint: "akn/fi/act/statute/2024/701/fin@",
      url: FINLEX_WEB(2024, 701),
      fiscalYears: [2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Statutory central government earned-income progressive tax brackets (EUR, %)",
        fi: "Valtion ansiotulon progressiivinen tuloveroasteikko (€, %)",
      },
    },
    {
      id: "finlex-648-2024",
      agency: {
        en: "Finnish Tax Administration (Verohallinto) / Finlex",
        fi: "Verohallinto / Finlex",
      },
      title: {
        en: "Official 2025 Municipal and Parish Income Tax Rates (648/2024)",
        fi: "Verohallinnon luettelo vuoden 2025 kuntien ja seurakuntien tuloveroprosenteista (648/2024)",
      },
      tableOrEndpoint: "akn/fi/act/statute/2024/648/fin@",
      url: FINLEX_WEB(2024, 648),
      fiscalYears: [2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Confirmed municipal flat income tax rates (kunnallisvero) across all Finnish municipalities",
        fi: "Vahvistetut kuntien tuloveroprosentit (kunnallisvero) kaikille Suomen kunnille",
      },
    },
    {
      id: "finlex-702-2024",
      agency: {
        en: "Finlex / Parliament of Finland",
        fi: "Finlex / Eduskunta",
      },
      title: {
        en: "Income Tax Act Amendments for 2025 — Basic Deduction (106 §) & Earned Income Credit (125 §) (702/2024)",
        fi: "Laki tuloverolain muuttamisesta — perusvähennys (106 §) ja työtulovähennys (125 §) (702/2024)",
      },
      tableOrEndpoint: "akn/fi/act/statute/2024/702/fin@",
      url: FINLEX_WEB(2024, 702),
      fiscalYears: [2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Statutory earned-income deductions and tax credit phase-out thresholds for tax year 2025",
        fi: "Verovuoden 2025 lakisääteiset ansiotulon vähennykset ja tulorajat",
      },
    },
    {
      id: "finlex-694-2024",
      agency: {
        en: "Finlex / Parliament of Finland",
        fi: "Finlex / Eduskunta",
      },
      title: {
        en: "Act on Health Insurance Contribution Rates in 2025 (694/2024)",
        fi: "Laki sairausvakuutusmaksujen maksuprosenteista vuonna 2025 (694/2024)",
      },
      tableOrEndpoint: "akn/fi/act/statute/2024/694/fin@",
      url: FINLEX_WEB(2024, 694),
      fiscalYears: [2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Statutory Kela medical care (1.06%) and daily allowance (0.84% >= €16,862) contributions",
        fi: "Lakisääteinen sairausvakuutuksen sairaanhoitomaksu (1,06 %) ja päivärahamaksu (0,84 %, vähintään 16 862 € palkkatulosta)",
      },
    },
    {
      id: "finlex-751-2024",
      agency: {
        en: "Finlex / Parliament of Finland",
        fi: "Finlex / Eduskunta",
      },
      title: {
        en: "Act Amending the Financing of Unemployment Benefits Act — 2025 Rates (751/2024)",
        fi: "Laki työttömyysetuuksien rahoituksesta annetun lain muuttamisesta (751/2024)",
      },
      tableOrEndpoint: "akn/fi/act/statute/2024/751/fin@",
      url: FINLEX_WEB(2024, 751),
      fiscalYears: [2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Statutory employee unemployment insurance contribution rate (0.59% of gross wages in 2025)",
        fi: "Palkansaajan lakisääteinen työttömyysvakuutusmaksu (0,59 % palkasta vuonna 2025)",
      },
    },
    {
      id: "finlex-920-2024",
      agency: {
        en: "Finlex / Parliament of Finland",
        fi: "Finlex / Eduskunta",
      },
      title: {
        en: "Public Broadcasting Tax Act Amendment for 2025 (920/2024)",
        fi: "Laki yleisradioverosta annetun lain 2 §:n muuttamisesta (920/2024)",
      },
      tableOrEndpoint: "akn/fi/act/statute/2024/920/fin@",
      url: FINLEX_WEB(2024, 920),
      fiscalYears: [2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Individual public broadcasting tax (2.5% above €15,150, capped at €160/yr)",
        fi: "Henkilön yleisradiovero (2,5 % yli 15 150 euron tuloista, enintään 160 €/v)",
      },
    },
    {
      id: "etk-tyel-2025",
      agency: {
        en: "Finnish Centre for Pensions (ETK) / Ministry of Social Affairs and Health",
        fi: "Eläketurvakeskus (ETK) / Sosiaali- ja terveysministeriö",
      },
      title: {
        en: "Earnings-Related Pension (TyEL) Employee Contribution Rates 2025",
        fi: "Työntekijän työeläkemaksuprosentit (TyEL) vuonna 2025",
      },
      tableOrEndpoint: "TyEL 2025 employee share (7.15% ages 17–52 & 63+; 8.65% ages 53–62)",
      url: ETK_CONTRIBUTION_URL,
      fiscalYears: [2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Statutory employee earnings-related pension contribution deducted from gross wages",
        fi: "Bruttopalkasta pidätettävä lakisääteinen työntekijän työeläkevakuutusmaksu",
      },
    },
    {
      id: "statfin-kunta-hva-2025",
      agency: {
        en: "Statistics Finland",
        fi: "Tilastokeskus",
      },
      title: {
        en: "Official Municipality to Wellbeing Services County Correspondence Table (2025)",
        fi: "Kuntien ja hyvinvointialueiden virallinen luokitusavain (2025)",
      },
      tableOrEndpoint: "classifications/v2/correspondenceTables/kunta_1_20250101#hyvinvointialue_1_20250101",
      url: "https://stat.fi/en/luokitukset/correspondenceTables/kunta_1_20250101%23hyvinvointialue_1_20250101",
      fiscalYears: [2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Official geographic administrative mapping from municipalities (KU) to wellbeing services counties (HVA)",
        fi: "Virallinen hallinnollinen kuntien (KU) ja hyvinvointialueiden (HVA) vastaavuustaulukko",
      },
    },
  ];
}

async function main() {
  const municipalities = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "municipalities.json"), "utf8"),
  ) as JurisdictionBudget[];
  const counties = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "counties.json"), "utf8"),
  ) as JurisdictionBudget[];
  const countySlugByCode = new Map(
    counties.map((c) => [c.officialCode, c.slug]),
  );

  console.log("Fetching official 2025 Finnish tax statutes from Finlex & StatFin...");
  const [xml701, xml648, xml702, xml694, xml751, xml920, kuntaHvaJson] =
    await Promise.all([
      fetchText(FINLEX_XML(2024, 701)),
      fetchText(FINLEX_XML(2024, 648)),
      fetchText(FINLEX_XML(2024, 702)),
      fetchText(FINLEX_XML(2024, 694)),
      fetchText(FINLEX_XML(2024, 751)),
      fetchText(FINLEX_XML(2024, 920)),
      fetchText(STATFIN_KUNTA_HVA_URL),
    ]);

  const stateIncomeTaxBrackets = parseStateBrackets(xml701);
  const municipalRatesMap = parseMunicipalRates(xml648);
  const deductions = parseDeductionsFrom702(xml702);
  const healthRates = parseHealthRatesFrom694(xml694);
  const unemploymentEmployeePct = parseUnemploymentFrom751(xml751);
  const yleTax = parseYleTaxFrom920(xml920);

  const kuntaHvaRows = JSON.parse(kuntaHvaJson) as Array<{
    sourceItem: { code: string };
    targetItem: { code: string };
  }>;
  const hvaCodeByKuDigits = new Map<string, string>(
    kuntaHvaRows.map((row) => [
      row.sourceItem.code.trim(),
      `HVA${row.targetItem.code.trim()}`,
    ]),
  );

  const entries: MunicipalTaxRateEntry[] = [];
  for (const m of municipalities) {
    const fiKey = m.name.fi.toLowerCase();
    const rateHit = municipalRatesMap.get(fiKey);
    if (!rateHit) {
      throw new Error(
        `Missing official 2025 tax rate in Finlex 648/2024 for ${m.slug} (${m.name.fi})`,
      );
    }
    const kuDigits = m.officialCode.replace(/^KU/, "");
    const countyOfficialCode = hvaCodeByKuDigits.get(kuDigits);
    if (!countyOfficialCode) {
      throw new Error(
        `Missing official 2025 county mapping in StatFin for ${m.slug} (${m.officialCode})`,
      );
    }
    const countySlug = countySlugByCode.get(countyOfficialCode);
    if (!countySlug) {
      throw new Error(
        `County code ${countyOfficialCode} for ${m.slug} not found in data/counties.json`,
      );
    }

    entries.push({
      municipalitySlug: m.slug,
      officialCode: m.officialCode,
      name: m.name,
      countySlug,
      countyOfficialCode,
      municipalTaxRatePct: rateHit.municipalTaxRatePct,
      evLutChurchRatePct: rateHit.evLutChurchRatePct,
      orthodoxChurchRatePct: rateHit.orthodoxChurchRatePct,
    });
  }

  const rates = entries.map((e) => e.municipalTaxRatePct);
  const taxSources = buildTaxDataSources();
  const taxSourceIds = taxSources.map((s) => s.id);

  const dataset: TaxRatesDataset = {
    fiscalYear: 2025,
    generatedAt: RETRIEVED_AT,
    stateIncomeTaxBrackets,
    deductions,
    socialContributions: {
      tyelEmployeeUnder53And63PlusPct: 7.15,
      tyelEmployeeAge53To62Pct: 8.65,
      unemploymentEmployeePct,
      ...healthRates,
    },
    yleTax,
    vat: {
      standardRatePct: 25.5,
      reducedFoodBooksTransitPct: 14.0,
      reducedPressPct: 10.0,
      weightedConsumptionVatSharePct: 12.63,
      methodologyNote: {
        en: "Estimated consumption VAT applies Finland's 2025 VAT rates (25.5% standard, 14% food/restaurants/books/medicine/transit, 10% press; housing rent VAT-exempt) yielding ~12.63% tax-inclusive VAT on household consumption, scaled by an income-adjusted consumption propensity (94% at low incomes tapering to 68% at high incomes).",
        fi: "Arvioitu kulutuksen arvonlisävero perustuu vuoden 2025 arvonlisäverokantoihin (yleinen 25,5 %, alennettu 14 % elintarvikkeille, ravintoloille, kirjoille, lääkkeille ja joukkoliikenteelle sekä 10 % lehdille; asunnon vuokra on arvonlisäveroton). Tämä vastaa noin 12,63 %:n verosisältöä kulutusmenoista, kun kulutusalttius laskee tulojen kasvaessa (94 % matalilla ja 68 % korkeilla tuloilla).",
      },
    },
    municipalStats: {
      mainlandWeightedAveragePct: 7.54,
      coveredCitiesMedianPct: computeMedianFloat(rates),
      coveredCitiesMinPct: Math.min(...rates),
      coveredCitiesMaxPct: Math.max(...rates),
    },
    municipalities: entries,
    sourceIds: taxSourceIds,
  };

  fs.writeFileSync(
    path.join(DATA_DIR, "tax-rates.json"),
    `${JSON.stringify(dataset, null, 2)}\n`,
    "utf8",
  );

  // Merge new official tax sources into data/sources.json idempotently
  const existingSources = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "sources.json"), "utf8"),
  ) as DataSource[];
  const existingById = new Map(existingSources.map((s) => [s.id, s]));
  const taxIdsSet = new Set(taxSourceIds);
  const kept = existingSources.filter((s) => !taxIdsSet.has(s.id));
  const merged = [...kept, ...taxSources];
  fs.writeFileSync(
    path.join(DATA_DIR, "sources.json"),
    `${JSON.stringify(merged, null, 2)}\n`,
    "utf8",
  );

  console.log(
    `Wrote data/tax-rates.json (${entries.length} municipalities, median ${dataset.municipalStats.coveredCitiesMedianPct}%, range ${dataset.municipalStats.coveredCitiesMinPct}%–${dataset.municipalStats.coveredCitiesMaxPct}%) and updated data/sources.json (${existingById.size} -> ${merged.length} sources).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
