/**
 * Official Finnish public-spending data pipeline for FinlandSpends.
 *
 * Fetches 100% real official public-finance statistics from:
 * 1. Statistics Finland StatFin PxWeb API (12a6 COFOG, 15ah National Accounts, 122g EDP Debt, 11ra Population)
 * 2. State Treasury (Valtiokonttori) Open Data (Budgetary actuals/budget CSVs, Central Government Debt & Interest)
 * 3. State Treasury Municipal & County Financial Register (prodkuntarest HTTPA, KKTPA, KKTPP)
 * 4. THL Sotkanet REST API (Valtiokonttori county healthcare/social-care splits, audited balances & loans)
 * 5. Suomi.fi Code Lists (PA-2025-1 municipal services classification)
 */

import fs from "node:fs";
import path from "node:path";
import type {
  BilingualText,
  BreakdownItem,
  BudgetSankey,
  DataSource,
  FiscalYearKind,
  HistoricalYearPoint,
  JurisdictionBudget,
  NationalOverview,
  SankeyFlowItem,
  StateBudgetSummary,
  TierId,
  TierSummary,
} from "../src/data/types";

const DATA_DIR = path.resolve(import.meta.dirname, "..", "data");
const RETRIEVED_AT = new Date().toISOString();

const STATFIN_EN = "https://pxdata.stat.fi/PxWeb/api/v1/en";
const STATFIN_FI = "https://pxdata.stat.fi/PxWeb/api/v1/fi";
const VALTIO_API = "https://api.tutkihallintoa.fi";
const KUNTAREST = "https://prodkuntarest.westeurope.cloudapp.azure.com/rest/v1";
const SOTKANET = "https://sotkanet.fi/rest/1.1";
const KOODISTOT =
  "https://koodistot.suomi.fi/codelist-api/api/v1/coderegistries";

// ============================================================================
// VERIFIED OFFICIAL REGISTRIES (StatFin + Suomi.fi PTV Y-tunnus)
// ============================================================================

interface CountyRegistryEntry {
  officialCode: string; // HVA01..HVA21, HVA90, HVA91
  slug: string;
  businessId?: string;
  sotkanetCode: string; // "01".."21", "90", "91"
  shortName: BilingualText;
}

const COUNTIES: readonly CountyRegistryEntry[] = [
  { officialCode: "HVA01", slug: "east-uusimaa", businessId: "3221339-3", sotkanetCode: "01", shortName: { en: "East Uusimaa", fi: "Itä-Uusimaa" } },
  { officialCode: "HVA02", slug: "central-uusimaa", businessId: "3221340-6", sotkanetCode: "02", shortName: { en: "Central Uusimaa", fi: "Keski-Uusimaa" } },
  { officialCode: "HVA03", slug: "west-uusimaa", businessId: "3221347-3", sotkanetCode: "03", shortName: { en: "West Uusimaa", fi: "Länsi-Uusimaa" } },
  { officialCode: "HVA04", slug: "vantaa-and-kerava", businessId: "3221356-1", sotkanetCode: "04", shortName: { en: "Vantaa & Kerava", fi: "Vantaa ja Kerava" } },
  { officialCode: "HVA05", slug: "southwest-finland", businessId: "3221065-1", sotkanetCode: "05", shortName: { en: "Southwest Finland", fi: "Varsinais-Suomi" } },
  { officialCode: "HVA06", slug: "satakunta", businessId: "3221304-3", sotkanetCode: "06", shortName: { en: "Satakunta", fi: "Satakunta" } },
  { officialCode: "HVA07", slug: "kanta-hame", businessId: "3221307-8", sotkanetCode: "07", shortName: { en: "Kanta-Häme", fi: "Kanta-Häme" } },
  { officialCode: "HVA08", slug: "pirkanmaa", businessId: "3221308-6", sotkanetCode: "08", shortName: { en: "Pirkanmaa", fi: "Pirkanmaa" } },
  { officialCode: "HVA09", slug: "paijat-hame", businessId: "3221309-4", sotkanetCode: "09", shortName: { en: "Päijät-Häme", fi: "Päijät-Häme" } },
  { officialCode: "HVA10", slug: "kymenlaakso", businessId: "3221311-5", sotkanetCode: "10", shortName: { en: "Kymenlaakso", fi: "Kymenlaakso" } },
  { officialCode: "HVA11", slug: "south-karelia", businessId: "3221313-1", sotkanetCode: "11", shortName: { en: "South Karelia", fi: "Etelä-Karjala" } },
  { officialCode: "HVA12", slug: "south-savo", businessId: "3221315-8", sotkanetCode: "12", shortName: { en: "South Savo", fi: "Etelä-Savo" } },
  { officialCode: "HVA13", slug: "north-savo", businessId: "3221316-6", sotkanetCode: "13", shortName: { en: "North Savo", fi: "Pohjois-Savo" } },
  { officialCode: "HVA14", slug: "north-karelia", businessId: "3221317-4", sotkanetCode: "14", shortName: { en: "North Karelia", fi: "Pohjois-Karjala" } },
  { officialCode: "HVA15", slug: "central-finland", businessId: "3221318-2", sotkanetCode: "15", shortName: { en: "Central Finland", fi: "Keski-Suomi" } },
  { officialCode: "HVA16", slug: "south-ostrobothnia", businessId: "3221323-8", sotkanetCode: "16", shortName: { en: "South Ostrobothnia", fi: "Etelä-Pohjanmaa" } },
  { officialCode: "HVA17", slug: "ostrobothnia", businessId: "3221324-6", sotkanetCode: "17", shortName: { en: "Ostrobothnia", fi: "Pohjanmaa" } },
  { officialCode: "HVA18", slug: "central-ostrobothnia", businessId: "3221325-4", sotkanetCode: "18", shortName: { en: "Central Ostrobothnia", fi: "Keski-Pohjanmaa" } },
  { officialCode: "HVA19", slug: "north-ostrobothnia", businessId: "3221326-2", sotkanetCode: "19", shortName: { en: "North Ostrobothnia", fi: "Pohjois-Pohjanmaa" } },
  { officialCode: "HVA20", slug: "kainuu", businessId: "3221331-8", sotkanetCode: "20", shortName: { en: "Kainuu", fi: "Kainuu" } },
  { officialCode: "HVA21", slug: "lapland", businessId: "3221332-6", sotkanetCode: "21", shortName: { en: "Lapland", fi: "Lappi" } },
  { officialCode: "HVA90", slug: "helsinki-sote", businessId: "0201256-6", sotkanetCode: "90", shortName: { en: "Helsinki (Health & Social)", fi: "Helsinki (sotepe)" } },
  { officialCode: "HVA91", slug: "aland", sotkanetCode: "91", shortName: { en: "Åland", fi: "Ahvenanmaa" } },
];

interface MunicipalityRegistryEntry {
  officialCode: string; // KU091 etc.
  slug: string;
  businessId: string;
}

const TOP_35_MUNICIPALITIES: readonly MunicipalityRegistryEntry[] = [
  { officialCode: "KU091", slug: "helsinki", businessId: "0201256-6" },
  { officialCode: "KU049", slug: "espoo", businessId: "0101263-6" },
  { officialCode: "KU837", slug: "tampere", businessId: "0211675-2" },
  { officialCode: "KU092", slug: "vantaa", businessId: "0124610-9" },
  { officialCode: "KU564", slug: "oulu", businessId: "0187690-1" },
  { officialCode: "KU853", slug: "turku", businessId: "0204819-8" },
  { officialCode: "KU179", slug: "jyvaskyla", businessId: "0174666-4" },
  { officialCode: "KU297", slug: "kuopio", businessId: "0171450-7" },
  { officialCode: "KU398", slug: "lahti", businessId: "0149669-3" },
  { officialCode: "KU609", slug: "pori", businessId: "0137323-9" },
  { officialCode: "KU167", slug: "joensuu", businessId: "0242746-2" },
  { officialCode: "KU286", slug: "kouvola", businessId: "0161075-9" },
  { officialCode: "KU405", slug: "lappeenranta", businessId: "0162193-3" },
  { officialCode: "KU905", slug: "vaasa", businessId: "0209602-6" },
  { officialCode: "KU109", slug: "hameenlinna", businessId: "0146921-4" },
  { officialCode: "KU743", slug: "seinajoki", businessId: "1928736-3" },
  { officialCode: "KU698", slug: "rovaniemi", businessId: "1978283-1" },
  { officialCode: "KU638", slug: "porvoo", businessId: "1061512-1" },
  { officialCode: "KU491", slug: "mikkeli", businessId: "0165116-3" },
  { officialCode: "KU734", slug: "salo", businessId: "0139533-1" },
  { officialCode: "KU285", slug: "kotka", businessId: "0160225-7" },
  { officialCode: "KU272", slug: "kokkola", businessId: "0179377-8" },
  { officialCode: "KU106", slug: "hyvinkaa", businessId: "0125866-0" },
  { officialCode: "KU186", slug: "jarvenpaa", businessId: "0126541-4" },
  { officialCode: "KU444", slug: "lohja", businessId: "1068322-0" },
  { officialCode: "KU543", slug: "nurmijarvi", businessId: "9014643-2" },
  { officialCode: "KU858", slug: "tuusula", businessId: "0131661-3" },
  { officialCode: "KU257", slug: "kirkkonummi", businessId: "0203107-0" },
  { officialCode: "KU684", slug: "rauma", businessId: "0138780-9" },
  { officialCode: "KU245", slug: "kerava", businessId: "0127485-5" },
  { officialCode: "KU202", slug: "kaarina", businessId: "0133226-9" },
  { officialCode: "KU536", slug: "nokia", businessId: "0205717-4" },
  { officialCode: "KU205", slug: "kajaani", businessId: "0214958-9" },
  { officialCode: "KU211", slug: "kangasala", businessId: "1923299-5" },
  { officialCode: "KU980", slug: "ylojarvi", businessId: "0158221-7" },
];

const MINISTRY_LABELS: Record<string, { slug: string; name: BilingualText }> = {
  "21.": { slug: "parliament", name: { en: "Parliament", fi: "Eduskunta" } },
  "22.": { slug: "president", name: { en: "Office of the President", fi: "Tasavallan presidentti" } },
  "23.": { slug: "prime-ministers-office", name: { en: "Prime Minister's Office", fi: "Valtioneuvoston kanslia" } },
  "24.": { slug: "foreign-affairs", name: { en: "Ministry for Foreign Affairs", fi: "Ulkoministeriö" } },
  "25.": { slug: "justice", name: { en: "Ministry of Justice", fi: "Oikeusministeriö" } },
  "26.": { slug: "interior", name: { en: "Ministry of the Interior", fi: "Sisäministeriö" } },
  "27.": { slug: "defence", name: { en: "Ministry of Defence", fi: "Puolustusministeriö" } },
  "28.": { slug: "finance", name: { en: "Ministry of Finance", fi: "Valtiovarainministeriö" } },
  "29.": { slug: "education-and-culture", name: { en: "Ministry of Education and Culture", fi: "Opetus- ja kulttuuriministeriö" } },
  "30.": { slug: "agriculture-and-forestry", name: { en: "Ministry of Agriculture and Forestry", fi: "Maa- ja metsätalousministeriö" } },
  "31.": { slug: "transport-and-communications", name: { en: "Ministry of Transport and Communications", fi: "Liikenne- ja viestintäministeriö" } },
  "32.": { slug: "economic-affairs-and-employment", name: { en: "Ministry of Economic Affairs and Employment", fi: "Työ- ja elinkeinoministeriö" } },
  "33.": { slug: "social-affairs-and-health", name: { en: "Ministry of Social Affairs and Health", fi: "Sosiaali- ja terveysministeriö" } },
  "35.": { slug: "environment", name: { en: "Ministry of the Environment", fi: "Ympäristöministeriö" } },
  "36.": { slug: "debt-interest", name: { en: "Interest on Central Government Debt", fi: "Valtionvelan korot" } },
};

const STATE_REVENUE_LABELS: Record<string, { slug: string; name: BilingualText }> = {
  "11.01.01": { slug: "income-capital-tax", name: { en: "Earned & capital income taxes", fi: "Ansio- ja pääomatuloverot" } },
  "11.04.01": { slug: "vat", name: { en: "Value added tax (VAT)", fi: "Arvonlisävero" } },
  "11.01.02": { slug: "corporate-tax", name: { en: "Corporate income tax", fi: "Yhteisövero" } },
  "11.08": { slug: "excise-duties", name: { en: "Excise duties (energy, alcohol, tobacco)", fi: "Valmisteverot (energia, alkoholi, tupakka)" } },
  "11.10": { slug: "vehicle-transfer-other-taxes", name: { en: "Vehicle, transfer & car taxes", fi: "Ajoneuvo-, varainsiirto- ja autoverot" } },
  "11.other": { slug: "other-direct-turnover-taxes", name: { en: "Inheritance, insurance & other taxes", fi: "Perintö-, vakuutusmaksu- ja muut verot" } },
  "12": { slug: "misc-eu-revenue", name: { en: "EU transfers & miscellaneous revenue", fi: "EU-tulot ja sekalaiset tulot" } },
  "13": { slug: "dividends-interest-sales", name: { en: "Dividends, share sales & interest income", fi: "Osinko-, myynti- ja korkotulot" } },
  "15.01": { slug: "loan-repayments", name: { en: "Loan repayments to the state", fi: "Valtiolle takaisin maksettavat lainat" } },
};

const COFOG_SLUGS: Record<string, string> = {
  G01: "general-public-services",
  G02: "defence",
  G03: "public-order-and-safety",
  G04: "economic-affairs",
  G05: "environmental-protection",
  G06: "housing-and-community",
  G07: "health",
  G08: "recreation-culture-religion",
  G09: "education",
  G10: "social-protection",
};

const MUNI_FUNCTION_META: Record<
  string,
  { code: string; slug: string; name: BilingualText }
> = {
  education: {
    code: "M-EDU",
    slug: "education-early-childhood",
    name: {
      en: "Education & early childhood",
      fi: "Varhaiskasvatus ja opetus",
    },
  },
  culture_sports: {
    code: "M-CUL",
    slug: "culture-libraries-sports-youth",
    name: {
      en: "Culture, libraries, sports & youth",
      fi: "Kulttuuri, kirjastot, liikunta ja nuoriso",
    },
  },
  urban_env: {
    code: "M-URB",
    slug: "urban-environment-transit-utilities",
    name: {
      en: "Urban environment, transit & utilities",
      fi: "Kaupunkiympäristö, liikenne ja yhdyskuntatekniikka",
    },
  },
  employment_economy: {
    code: "M-EMP",
    slug: "employment-integration-economy",
    name: {
      en: "Employment, integration & economy",
      fi: "Työllisyys-, kotoutumis- ja elinkeinopalvelut",
    },
  },
  administration: {
    code: "M-ADM",
    slug: "administration-facilities-support",
    name: {
      en: "Administration, facilities & support",
      fi: "Yleishallinto, tila- ja tukipalvelut",
    },
  },
  social_health_rescue: {
    code: "M-SOTE",
    slug: "social-health-rescue",
    name: {
      en: "Social, health & rescue services",
      fi: "Sosiaali-, terveys- ja pelastustoimi",
    },
  },
  other: {
    code: "M-OTH",
    slug: "other-adjustments",
    name: {
      en: "Other services & adjustments",
      fi: "Muut palvelut ja erittelyerot",
    },
  },
};

// ============================================================================
// HTTP & UTILITY HELPERS
// ============================================================================

async function fetchJson<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 30000,
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      return (await res.json()) as T;
    } catch (err) {
      lastErr = err;
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }
  }
  throw lastErr;
}

async function fetchText(
  url: string,
  timeoutMs = 120000,
): Promise<{ status: number; text: string }> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      const text = await res.text();
      return { status: res.status, text };
    } catch (err) {
      lastErr = err;
      if (attempt < 3) {
        console.warn(`  Retry ${attempt}/3 for ${url}: ${(err as Error).message}`);
        await new Promise((r) => setTimeout(r, 1500 * attempt));
      }
    }
  }
  throw new Error(`Failed to fetch ${url}: ${(lastErr as Error)?.message ?? String(lastErr)}`);
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function cleanSpaces(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function stripLeadingCode(s: string): string {
  return cleanSpaces(s.replace(/^(?:G\d{2}|HVA\d{2}|KU\d{3}|S\d+)\s+/i, ""));
}

function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function buildBreakdown(
  rawItems: Array<{
    code: string;
    slug: string;
    name: BilingualText;
    amountEur: number;
  }>,
  totalEur: number,
  population: number,
): BreakdownItem[] {
  const positiveItems = rawItems
    .map((item) => ({
      ...item,
      amountEur: Math.round(item.amountEur),
    }))
    .filter((item) => item.amountEur !== 0)
    .sort((a, b) => b.amountEur - a.amountEur);

  return positiveItems.map((item) => ({
    code: item.code,
    slug: item.slug,
    name: item.name,
    amountEur: item.amountEur,
    sharePct:
      totalEur > 0
        ? Number(((item.amountEur / totalEur) * 100).toFixed(2))
        : 0,
    perCapitaEur: Math.round(item.amountEur / population) || 0,
  }));
}

function buildSankey(
  fiscalYear: number,
  kind: FiscalYearKind,
  population: number,
  revenues: BreakdownItem[],
  spendings: BreakdownItem[],
  totalRevenueEur: number,
  totalSpendingEur: number,
): BudgetSankey {
  const fiscalBalanceEur = totalRevenueEur - totalSpendingEur;
  const scaleTotalEur = Math.max(totalRevenueEur, totalSpendingEur);

  const inflows: SankeyFlowItem[] = revenues.map((r) => ({
    id: `in-${r.slug}`,
    code: r.code,
    kind: "revenue",
    name: r.name,
    amountEur: r.amountEur,
    sharePct: Number(((r.amountEur / scaleTotalEur) * 100).toFixed(2)),
    perCapitaEur: Math.round(r.amountEur / population),
  }));

  const outflows: SankeyFlowItem[] = spendings.map((s) => ({
    id: `out-${s.slug}`,
    code: s.code,
    kind: "spending",
    name: s.name,
    amountEur: s.amountEur,
    sharePct: Number(((s.amountEur / scaleTotalEur) * 100).toFixed(2)),
    perCapitaEur: Math.round(s.amountEur / population),
  }));

  if (fiscalBalanceEur < 0) {
    const deficit = Math.abs(fiscalBalanceEur);
    inflows.push({
      id: "in-deficit",
      code: "DEFICIT",
      kind: "deficit",
      name: {
        en: "Deficit (net borrowing)",
        fi: "Alijäämä (nettolainanotto)",
      },
      amountEur: deficit,
      sharePct: Number(((deficit / scaleTotalEur) * 100).toFixed(2)),
      perCapitaEur: Math.round(deficit / population),
    });
  } else if (fiscalBalanceEur > 0) {
    outflows.push({
      id: "out-surplus",
      code: "SURPLUS",
      kind: "surplus",
      name: {
        en: "Budget surplus",
        fi: "Ylijäämä",
      },
      amountEur: fiscalBalanceEur,
      sharePct: Number(((fiscalBalanceEur / scaleTotalEur) * 100).toFixed(2)),
      perCapitaEur: Math.round(fiscalBalanceEur / population),
    });
  }

  return {
    fiscalYear,
    kind,
    population,
    totalRevenueEur,
    totalSpendingEur,
    fiscalBalanceEur,
    scaleTotalEur,
    inflows,
    outflows,
  };
}

async function runPool<T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = Array.from<R>({ length: items.length });
  let nextIdx = 0;
  async function worker() {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker()),
  );
  return results;
}

// ============================================================================
// 1. STATFIN PXWEB FETCHERS
// ============================================================================

interface JsonStat2 {
  id: string[];
  size: number[];
  value: Array<number | null>;
  dimension: Record<
    string,
    {
      category: {
        index: Record<string, number>;
        label: Record<string, string>;
      };
    }
  >;
}

async function queryStatFin(
  lang: "en" | "fi",
  tablePath: string,
  query: Array<{ code: string; selection: { filter: "item"; values: string[] } }>,
): Promise<JsonStat2> {
  const base = lang === "en" ? STATFIN_EN : STATFIN_FI;
  return fetchJson<JsonStat2>(
    `${base}/${tablePath}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, response: { format: "json-stat2" } }),
    },
    30000,
  );
}

function getStatFinValue(
  ds: JsonStat2,
  coords: Record<string, string>,
): number | null {
  let flatIndex = 0;
  let stride = 1;
  for (let d = ds.id.length - 1; d >= 0; d--) {
    const dimId = ds.id[d];
    const key = coords[dimId];
    const pos = ds.dimension[dimId]?.category.index[key];
    if (pos === undefined) {
      throw new Error(`StatFin dimension ${dimId} missing key ${key}`);
    }
    flatIndex += pos * stride;
    stride *= ds.size[d];
  }
  return ds.value[flatIndex] ?? null;
}

async function fetchPopulations() {
  console.log("Fetching StatFin 11ra populations (EN & FI, 2020-2025)...");
  const [metaEn, metaFi] = await Promise.all([
    fetchJson<{ variables: Array<{ code: string; values: string[]; valueTexts: string[] }> }>(
      `${STATFIN_EN}/StatFin/vaerak/11ra.px`,
    ),
    fetchJson<{ variables: Array<{ code: string; values: string[]; valueTexts: string[] }> }>(
      `${STATFIN_FI}/StatFin/vaerak/11ra.px`,
    ),
  ]);
  const areaVarEn = metaEn.variables.find((v) => v.code.startsWith("alue"))!;
  const areaVarFi = metaFi.variables.find((v) => v.code.startsWith("alue"))!;

  const enNames = new Map<string, string>(
    areaVarEn.values.map((v, i) => [v, stripLeadingCode(areaVarEn.valueTexts[i])]),
  );
  const fiNames = new Map<string, string>(
    areaVarFi.values.map((v, i) => [v, stripLeadingCode(areaVarFi.valueTexts[i])]),
  );

  const areaCodes = [
    "SSS",
    ...COUNTIES.map((c) => c.officialCode),
    ...TOP_35_MUNICIPALITIES.map((m) => m.officialCode),
  ];
  const years = ["2020", "2021", "2022", "2023", "2024", "2025"];

  const ds = await queryStatFin("en", "StatFin/vaerak/11ra.px", [
    { code: areaVarEn.code, selection: { filter: "item", values: areaCodes } },
    { code: "contentscode", selection: { filter: "item", values: ["vaerak-vaesto"] } },
    { code: "timeperiod_y", selection: { filter: "item", values: years } },
  ]);

  const popByCodeYear = (code: string, year: number): number => {
    const v = getStatFinValue(ds, {
      [areaVarEn.code]: code,
      contentscode: "vaerak-vaesto",
      timeperiod_y: String(year),
    });
    if (v === null) throw new Error(`Missing population for ${code} ${year}`);
    return Math.round(v);
  };

  return { enNames, fiNames, popByCodeYear };
}

async function fetchStatFinPublicFinance() {
  console.log("Fetching StatFin 12a6 (COFOG), 15ah (National Accounts), 122g (EDP Debt)...");
  const years = ["2020", "2021", "2022", "2023", "2024", "2025"];
  const cofogCodes = ["SSS", "G01", "G02", "G03", "G04", "G05", "G06", "G07", "G08", "G09", "G10"];

  const [cofogMetaEn, cofogMetaFi, ds12a6, ds15ah, ds122g] = await Promise.all([
    fetchJson<{ variables: Array<{ code: string; values: string[]; valueTexts: string[] }> }>(
      `${STATFIN_EN}/StatFin/jmete/12a6.px`,
    ),
    fetchJson<{ variables: Array<{ code: string; values: string[]; valueTexts: string[] }> }>(
      `${STATFIN_FI}/StatFin/jmete/12a6.px`,
    ),
    queryStatFin("en", "StatFin/jmete/12a6.px", [
      {
        code: "sektoriluokitus_7_20230101",
        selection: {
          filter: "item",
          values: ["S13", "S1311", "S13131", "S13132", "S1314", "S13141", "S13149"],
        },
      },
      { code: "taloustoimi_1_20180101", selection: { filter: "item", values: ["OTEU", "OTES"] } },
      { code: "julkisyht_teht_3_20010101", selection: { filter: "item", values: cofogCodes } },
      { code: "timeperiod_y", selection: { filter: "item", values: ["2024", "2025"] } },
      { code: "contentscode", selection: { filter: "item", values: ["jmete-cp"] } },
    ]),
    queryStatFin("en", "StatFin/ntp/15ah.px", [
      {
        code: "sektoriluokitus_7_20230101",
        selection: {
          filter: "item",
          values: ["S13", "S1311", "S1313", "S13131", "S13132", "S13141", "S13149"],
        },
      },
      {
        code: "taloustoimi_1_20180101",
        selection: {
          filter: "item",
          values: [
            "OTRU",
            "OTRS",
            "OTEU",
            "OTES",
            "B9",
            "D411K",
            "D2R",
            "D5R",
            "D61R",
            "D7RU",
            "D73RS13",
            "D4RU",
            "P1R",
            "D9RU",
          ],
        },
      },
      { code: "timeperiod_y", selection: { filter: "item", values: years } },
      { code: "contentscode", selection: { filter: "item", values: ["ntp-cp"] } },
    ]),
    queryStatFin("en", "StatFin/jali/122g.px", [
      { code: "timeperiod_y", selection: { filter: "item", values: years } },
      {
        code: "sektoriluokitus_7_20230101",
        selection: { filter: "item", values: ["S13", "S1311", "S1313", "S1314"] },
      },
      {
        code: "contentscode",
        selection: { filter: "item", values: ["jali-B", "jali-D", "Ratio_B", "Ratio_D"] },
      },
    ]),
  ]);

  const fnEn = cofogMetaEn.variables.find((v) => v.code.startsWith("julkisyht_teht"))!;
  const fnFi = cofogMetaFi.variables.find((v) => v.code.startsWith("julkisyht_teht"))!;
  const cofogLabels = new Map<string, BilingualText>();
  for (const code of cofogCodes) {
    if (code === "SSS") continue;
    const ie = fnEn.values.indexOf(code);
    const ifi = fnFi.values.indexOf(code);
    cofogLabels.set(code, {
      en: stripLeadingCode(fnEn.valueTexts[ie]),
      fi: stripLeadingCode(fnFi.valueTexts[ifi]),
    });
  }

  const get12a6Eur = (
    sector: string,
    tx: "OTEU" | "OTES",
    fn: string,
    year: number,
  ): number => {
    const v = getStatFinValue(ds12a6, {
      sektoriluokitus_7_20230101: sector,
      taloustoimi_1_20180101: tx,
      julkisyht_teht_3_20010101: fn,
      timeperiod_y: String(year),
      contentscode: "jmete-cp",
    });
    return Math.round((v ?? 0) * 1_000_000);
  };

  const get15ahEur = (sector: string, tx: string, year: number): number => {
    const v = getStatFinValue(ds15ah, {
      sektoriluokitus_7_20230101: sector,
      taloustoimi_1_20180101: tx,
      timeperiod_y: String(year),
      contentscode: "ntp-cp",
    });
    return Math.round((v ?? 0) * 1_000_000);
  };

  const get122g = (
    sector: string,
    metric: "jali-B" | "jali-D" | "Ratio_B" | "Ratio_D",
    year: number,
  ): number => {
    const v = getStatFinValue(ds122g, {
      timeperiod_y: String(year),
      sektoriluokitus_7_20230101: sector,
      contentscode: metric,
    });
    if (metric === "jali-B" || metric === "jali-D") {
      return Math.round((v ?? 0) * 1_000_000);
    }
    return v ?? 0;
  };

  const buildCofog = (
    sector: string,
    tx: "OTEU" | "OTES",
    year: number,
    population: number,
  ): { totalEur: number; items: BreakdownItem[] } => {
    const totalEur = get12a6Eur(sector, tx, "SSS", year);
    const raw = cofogCodes
      .filter((c) => c !== "SSS")
      .map((code) => ({
        code,
        slug: COFOG_SLUGS[code],
        name: cofogLabels.get(code)!,
        amountEur: get12a6Eur(sector, tx, code, year),
      }));
    return { totalEur, items: buildBreakdown(raw, totalEur, population) };
  };

  return { get12a6Eur, get15ahEur, get122g, buildCofog };
}

// ============================================================================
// 2. VALTIOKONTTORI STATE BUDGET & DEBT FETCHERS
// ============================================================================

async function fetchStateDebtAndInterest() {
  console.log("Fetching Valtiokonttori central government debt & interest...");
  const [debtRows, interestRows] = await Promise.all([
    fetchJson<
      Array<{
        year: number;
        totalEur: number;
        percentOfGdp: number;
        debtPerCapita: number;
      }>
    >(`${VALTIO_API}/central-government-debt/v1/debt-and-gdp?lang=en`),
    fetchJson<Array<{ year: number; interestExpenses: number }>>(
      `${VALTIO_API}/central-government-debt/v1/interest-expenses?lang=en`,
    ),
  ]);
  const debtByYear = new Map(debtRows.map((r) => [r.year, r]));
  const interestByYear = new Map(
    interestRows.map((r) => [r.year, Math.round(r.interestExpenses)]),
  );
  return { debtByYear, interestByYear };
}

async function fetchStateBudgetYear(
  year: number,
  kind: FiscalYearKind,
  population: number,
  allFileUrls: string[],
): Promise<StateBudgetSummary> {
  const yearFiles = allFileUrls
    .filter((u) => u.includes(`/budjettitalous/${year}/`))
    .sort((a, b) => {
      const ma = Number(a.match(/_(\d+)\.csv$/)?.[1] ?? 0);
      const mb = Number(b.match(/_(\d+)\.csv$/)?.[1] ?? 0);
      return ma - mb;
    });

  console.log(
    `Fetching Valtiokonttori State budget CSVs for ${year} (${kind}, ${yearFiles.length} months)...`,
  );

  const ministryTotals = new Map<string, number>();
  const revenueTotals = new Map<string, number>();
  let netBorrowingEur = 0;

  const valueColumn =
    kind === "budget" ? "Voimassaoleva_talousarvio" : "Nettokertymä";

  await runPool(yearFiles, 5, async (url) => {
    const { status, text } = await fetchText(url, 120000);
    if (status !== 200) throw new Error(`HTTP ${status} on ${url}`);
    const lines = text.split(/\r?\n/);
    const hdr = parseCsvLine(lines[0]);
    const iPaal = hdr.indexOf("PaaluokkaOsasto_TunnusP");
    const iLuku = hdr.indexOf("Luku_TunnusP");
    const iMom = hdr.indexOf("Momentti_TunnusP");
    const iVal = hdr.indexOf(valueColumn);

    for (let i = 1; i < lines.length; i++) {
      if (!lines[i]) continue;
      const cols = parseCsvLine(lines[i]);
      const paal = cols[iPaal];
      if (!/^\d+\.$/.test(paal)) continue;
      const val = Number(cols[iVal]) || 0;
      if (val === 0) continue;

      const paalNum = Number(paal);
      if (paalNum >= 21 && paalNum <= 36) {
        // Expenses are positive in Valtiokonttori double-entry ledger
        ministryTotals.set(paal, (ministryTotals.get(paal) ?? 0) + val);
      } else if (paalNum >= 11 && paalNum <= 15) {
        // Revenues are negative credits in Valtiokonttori ledger -> invert sign to positive EUR
        const revEur = -val;
        const luku = cols[iLuku];
        const mom = cols[iMom];

        if (luku === "15.03.") {
          netBorrowingEur += revEur;
        } else if (mom === "11.01.01.") {
          revenueTotals.set("11.01.01", (revenueTotals.get("11.01.01") ?? 0) + revEur);
        } else if (mom === "11.01.02.") {
          revenueTotals.set("11.01.02", (revenueTotals.get("11.01.02") ?? 0) + revEur);
        } else if (mom === "11.04.01.") {
          revenueTotals.set("11.04.01", (revenueTotals.get("11.04.01") ?? 0) + revEur);
        } else if (luku === "11.08.") {
          revenueTotals.set("11.08", (revenueTotals.get("11.08") ?? 0) + revEur);
        } else if (luku === "11.10.") {
          revenueTotals.set("11.10", (revenueTotals.get("11.10") ?? 0) + revEur);
        } else if (paal === "11.") {
          revenueTotals.set("11.other", (revenueTotals.get("11.other") ?? 0) + revEur);
        } else if (paal === "12.") {
          revenueTotals.set("12", (revenueTotals.get("12") ?? 0) + revEur);
        } else if (paal === "13.") {
          revenueTotals.set("13", (revenueTotals.get("13") ?? 0) + revEur);
        } else if (paal === "15.") {
          revenueTotals.set("15.01", (revenueTotals.get("15.01") ?? 0) + revEur);
        }
      }
    }
  });

  const rawMinistries = [...ministryTotals.entries()].map(([code, amount]) => {
    const meta = MINISTRY_LABELS[code];
    if (!meta) throw new Error(`Unknown Finnish ministry code: ${code}`);
    return {
      code: code.replace(/\.$/, ""),
      slug: meta.slug,
      name: meta.name,
      amountEur: Math.round(amount),
    };
  });
  const totalSpendingEur = rawMinistries.reduce((s, x) => s + x.amountEur, 0);

  const rawRevenues = [...revenueTotals.entries()].map(([code, amount]) => {
    const meta = STATE_REVENUE_LABELS[code];
    if (!meta) throw new Error(`Unknown state revenue code: ${code}`);
    return {
      code,
      slug: meta.slug,
      name: meta.name,
      amountEur: Math.round(amount),
    };
  });
  const totalRevenueExclBorrowingEur = rawRevenues.reduce(
    (s, x) => s + x.amountEur,
    0,
  );

  const ministries = buildBreakdown(rawMinistries, totalSpendingEur, population);
  const revenues = buildBreakdown(
    rawRevenues,
    totalRevenueExclBorrowingEur,
    population,
  );
  const debtInterestEur = Math.round(ministryTotals.get("36.") ?? 0);
  const fiscalBalanceEur = totalRevenueExclBorrowingEur - totalSpendingEur;
  const sankey = buildSankey(
    year,
    kind,
    population,
    revenues,
    ministries,
    totalRevenueExclBorrowingEur,
    totalSpendingEur,
  );

  return {
    fiscalYear: year,
    kind,
    totalRevenueExclBorrowingEur,
    totalSpendingEur,
    fiscalBalanceEur,
    netBorrowingEur: Math.round(netBorrowingEur),
    debtInterestEur,
    ministries,
    revenues,
    sankey,
  };
}

// ============================================================================
// 3. WELLBEING SERVICES COUNTIES (TIER 2: HTTPA + THL SOTKANET)
// ============================================================================

async function fetchSotkanetCountyIndicators() {
  console.log("Fetching THL Sotkanet (Valtiokonttori 2025 county indicators)...");
  const regions = await fetchJson<
    Array<{
      id: number;
      code: string;
      category: string;
      title: { en: string; fi: string };
    }>
  >(`${SOTKANET}/regions`);
  const hvaRegions = regions.filter((r) => r.category === "HYVINVOINTIALUE");
  const regionIdByCode = new Map(hvaRegions.map((r) => [r.code, r.id]));

  const indicatorIds = [5954, 5955, 6083, 6086, 6089, 6100, 6102] as const;
  const byIndicator = new Map<number, Map<number, number>>();
  await Promise.all(
    indicatorIds.map(async (id) => {
      const rows = await fetchJson<
        Array<{ region: number; year: number; value: number }>
      >(`${SOTKANET}/json?indicator=${id}&years=2025&genders=total`);
      const m = new Map<number, number>();
      for (const r of rows) {
        if (r.year === 2025 && Number.isFinite(r.value)) {
          // All selected Sotkanet indicators are in 1,000 EUR -> convert to exact EUR
          m.set(r.region, Math.round(r.value * 1000));
        }
      }
      byIndicator.set(id, m);
    }),
  );

  const getEur = (sotkanetCode: string, indicatorId: number): number | undefined => {
    const regId = regionIdByCode.get(sotkanetCode);
    if (regId === undefined) return undefined;
    return byIndicator.get(indicatorId)?.get(regId);
  };

  return { getEur };
}

async function fetchCounties(
  enNames: Map<string, string>,
  fiNames: Map<string, string>,
  popByCodeYear: (code: string, year: number) => number,
): Promise<JurisdictionBudget[]> {
  const sotka = await fetchSotkanetCountyIndicators();
  console.log("Fetching Valtiokonttori 2025 HTTPA financial statements for all 22 mainland county authorities...");

  const results = await runPool(COUNTIES, 5, async (entry): Promise<JurisdictionBudget> => {
    const population = popByCodeYear(entry.officialCode, 2025);
    const officialEn = enNames.get(entry.officialCode) ?? entry.shortName.en;
    const officialFi = fiNames.get(entry.officialCode) ?? entry.shortName.fi;

    const soteTotal = sotka.getEur(entry.sotkanetCode, 5954);
    const soteIncome = sotka.getEur(entry.sotkanetCode, 5955);
    const socialOpex = sotka.getEur(entry.sotkanetCode, 6083);
    const healthOpex = sotka.getEur(entry.sotkanetCode, 6086);
    const auditedSurplus = sotka.getEur(entry.sotkanetCode, 6089);
    const loans = sotka.getEur(entry.sotkanetCode, 6100);
    const accumSurplus = sotka.getEur(entry.sotkanetCode, 6102);

    // Special case: Åland (autonomous province outside mainland wellbeing services county Act)
    if (!entry.businessId) {
      const totalSpendingEur = soteTotal ?? 0;
      const opIncomeEur = soteIncome ?? 0;
      const provincialFundingEur = Math.max(0, totalSpendingEur - opIncomeEur);
      const totalRevenueEur = opIncomeEur + provincialFundingEur;

      return {
        id: `county-${entry.slug}`,
        slug: entry.slug,
        tier: "county",
        officialCode: entry.officialCode,
        name: {
          en: "Åland (Healthcare & Social Services)",
          fi: "Ahvenanmaa (sosiaali- ja terveydenhuolto)",
        },
        shortName: entry.shortName,
        fiscalYear: 2025,
        dataKind: "actual",
        accountingBasis: {
          en: "State Treasury / THL Sotkanet operating expenditure (autonomous province outside mainland county framework)",
          fi: "Valtiokonttorin ja THL Sotkanetin käyttökustannukset (itsehallinnollinen maakunta Manner-Suomen hyvinvointialuelain ulkopuolella)",
        },
        population,
        totalSpendingEur,
        totalRevenueEur,
        fiscalBalanceEur: 0,
        perCapitaEur: Math.round(totalSpendingEur / population),
        revenuePerCapitaEur: Math.round(totalRevenueEur / population),
        balancePerCapitaEur: 0,
        spendingBreakdown: buildBreakdown(
          [
            {
              code: "SOTE",
              slug: "healthcare-and-social-welfare",
              name: {
                en: "Healthcare & social welfare services",
                fi: "Sosiaali- ja terveydenhuoltopalvelut",
              },
              amountEur: totalSpendingEur,
            },
          ],
          totalSpendingEur,
          population,
        ),
        revenueBreakdown: buildBreakdown(
          [
            {
              code: "PROV-FUND",
              slug: "provincial-net-funding",
              name: {
                en: "Provincial & municipal net funding (implied)",
                fi: "Maakunnan ja kuntien nettorahoitus (laskennallinen)",
              },
              amountEur: provincialFundingEur,
            },
            {
              code: "OP-INC",
              slug: "operating-income",
              name: {
                en: "Client fees & operating income",
                fi: "Asiakasmaksut ja toimintatuotot",
              },
              amountEur: opIncomeEur,
            },
          ],
          totalRevenueEur,
          population,
        ),
        officialSubmetrics: {
          soteTotalOperatingEur: soteTotal,
          operatingIncomeEur: opIncomeEur,
        },
        notes: [
          {
            en: "Åland is an autonomous province whose healthcare (ÅHS) and social services are organized outside the 2023 mainland wellbeing services county reform. Standalone county surplus/deficit and county loan metrics are not applicable.",
            fi: "Ahvenanmaa on itsehallinnollinen maakunta, jonka terveydenhuolto (ÅHS) ja sosiaalipalvelut järjestetään vuoden 2023 hyvinvointialueuudistuksen ulkopuolella. Hyvinvointialueen yli-/alijäämää ja lainakantaa ei raportoida.",
          },
        ],
        sourceIds: [
          "thl-sotkanet-valtiokonttori",
          "statfin-vaerak-11ra",
          "statfin-jmete-12a6",
        ],
      };
    }

    // Fetch HTTPA from prodkuntarest (try jalkikorjattu -> lopullinen)
    let rows: Array<{ tunnusluku: string; arvo: string }> = [];
    for (const phase of ["jalkikorjattu", "lopullinen"]) {
      const url = `${KUNTAREST}/json/dokumentti/${phase}/HTTPA/${entry.businessId}/2025`;
      const { status, text } = await fetchText(url, 30000);
      if (status === 200 && text.length > 500) {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed) && parsed.length > 20) {
          rows = parsed;
          break;
        }
      }
    }
    if (rows.length === 0) {
      throw new Error(`No 2025 HTTPA data found for ${entry.officialCode} (${entry.businessId})`);
    }
    const m = new Map<string, number>(
      rows.map((r) => [r.tunnusluku, Number(r.arvo) || 0]),
    );

    const totalSpendingEur = Math.round(m.get("632") ?? 0);
    let soteEur = Math.round(m.get("5757303") ?? 0);
    const rescueEur = Math.round(m.get("5757336") ?? 0);
    const adminEur = Math.round(m.get("5757369") ?? 0);
    const optionalEur = Math.round(m.get("7248217") ?? 0);
    const unallocEur = Math.round(m.get("7730530") ?? 0);
    let otherEur = totalSpendingEur - soteEur - rescueEur - adminEur;

    // Verify exact HTTPA reconciliation (< 0.1%)
    const rawDiff = Math.abs(otherEur - (optionalEur + unallocEur));
    if (totalSpendingEur > 0 && rawDiff / totalSpendingEur > 0.001) {
      throw new Error(
        `HTTPA breakdown mismatch for ${entry.officialCode}: other=${otherEur}, opt+unalloc=${optionalEur + unallocEur}`,
      );
    }

    // Absorb tiny cent-rounding dust (±10 EUR) into primary sote bucket
    if (Math.abs(otherEur) <= 10) {
      soteEur += otherEur;
      otherEur = 0;
    }

    const stateFundingEur = Math.round(m.get("5757417") ?? 0);
    const operatingIncomeEur = Math.round(m.get("16") ?? 0);
    const totalRevenueEur = stateFundingEur + operatingIncomeEur;
    const annualMarginEur = Math.round(m.get("1093") ?? 0);
    const depreciationsEur = Math.round(m.get("1538") ?? 0);
    const fiscalBalanceEur = auditedSurplus ?? Math.round(m.get("1098") ?? 0);

    const breakdownRaw = [
      {
        code: "H-SOTE",
        slug: "healthcare-and-social-welfare",
        name: {
          en: "Healthcare & social welfare",
          fi: "Sosiaali- ja terveydenhuolto",
        },
        amountEur: soteEur,
      },
      {
        code: "H-ADM",
        slug: "administration-and-support",
        name: {
          en: "Administration & support services",
          fi: "Hallinto- ja tukipalvelut",
        },
        amountEur: adminEur,
      },
      {
        code: "H-RES",
        slug: "rescue-services",
        name: {
          en: "Rescue services",
          fi: "Pelastustoimi",
        },
        amountEur: rescueEur,
      },
      ...(Math.abs(otherEur) > 0
        ? [
            {
              code: "H-OTH",
              slug: "other-county-services",
              name: {
                en: "Other & unallocated items",
                fi: "Muu toiminta ja kohdistamattomat erät",
              },
              amountEur: otherEur,
            },
          ]
        : []),
    ];

    const revenueRaw = [
      {
        code: "STATE-FUND",
        slug: "central-government-funding",
        name: {
          en: "Central government funding",
          fi: "Valtion rahoitus",
        },
        amountEur: stateFundingEur,
      },
      {
        code: "OP-INC",
        slug: "operating-income",
        name: {
          en: "Client fees, sales & operating income",
          fi: "Asiakasmaksut, myynti ja toimintatuotot",
        },
        amountEur: operatingIncomeEur,
      },
    ];

    const notes: BilingualText[] = [];
    if (entry.officialCode === "HVA90") {
      notes.push({
        en: "Under the 2023 sote reform, the City of Helsinki organizes healthcare, social welfare, and rescue services as a legally separated division rather than a separate county. Figures here cover Helsinki's sote & rescue division only.",
        fi: "Vuoden 2023 sote-uudistuksessa Helsingin kaupunki järjestää sosiaali-, terveys- ja pelastuspalvelut erillisenä toimialana ilman erillistä hyvinvointialuetta. Luvut koskevat vain Helsingin sotepe-toimialaa.",
      });
    }

    return {
      id: `county-${entry.slug}`,
      slug: entry.slug,
      tier: "county",
      officialCode: entry.officialCode,
      businessId: entry.businessId,
      name:
        entry.officialCode === "HVA90"
          ? {
              en: "City of Helsinki (Social, Health & Rescue Division)",
              fi: "Helsingin kaupunki (sosiaali-, terveys- ja pelastustoimi)",
            }
          : { en: officialEn, fi: officialFi },
      shortName: entry.shortName,
      fiscalYear: 2025,
      dataKind: "actual",
      accountingBasis: {
        en: "State Treasury HTTPA sector financial statement + Sotkanet audited county surplus & loans (operating expenditure basis)",
        fi: "Valtiokonttorin toimialakohtainen tilinpäätös (HTTPA) sekä THL Sotkanetin tilikauden tulos ja lainakanta (toimintakulut)",
      },
      population,
      totalSpendingEur,
      totalRevenueEur,
      fiscalBalanceEur,
      perCapitaEur: Math.round(totalSpendingEur / population),
      revenuePerCapitaEur: Math.round(totalRevenueEur / population),
      balancePerCapitaEur: Math.round(fiscalBalanceEur / population),
      annualMarginEur,
      grossDebtEur: entry.officialCode === "HVA90" ? undefined : loans,
      debtPerCapitaEur:
        entry.officialCode !== "HVA90" && loans !== undefined
          ? Math.round(loans / population)
          : undefined,
      spendingBreakdown: buildBreakdown(breakdownRaw, totalSpendingEur, population),
      revenueBreakdown: buildBreakdown(revenueRaw, totalRevenueEur, population),
      officialSubmetrics: {
        healthcareOperatingEur: healthOpex,
        socialCareOperatingEur: socialOpex,
        soteTotalOperatingEur: soteTotal,
        auditedSurplusDeficitEur: auditedSurplus,
        accumulatedSurplusDeficitEur: accumSurplus,
        operatingIncomeEur,
        depreciationsEur,
      },
      ...(notes.length > 0 ? { notes } : {}),
      sourceIds: [
        "valtiokonttori-kuntatalous-httpa",
        "thl-sotkanet-valtiokonttori",
        "statfin-vaerak-11ra",
      ],
    };
  });

  return results.sort((a, b) => b.totalSpendingEur - a.totalSpendingEur);
}

// ============================================================================
// 4. MUNICIPALITIES (TIER 3: TOP 35 VIA KKTPA XBRL + KKTPP XBRL)
// ============================================================================

function parseXbrlContexts(xml: string) {
  const ctx = new Map<
    string,
    { pal?: string; mcy?: string; cps?: string; aep?: string }
  >();
  const ctxRe = /<xbrli:context id="([^"]+)">([\s\S]*?)<\/xbrli:context>/g;
  let m: RegExpExecArray | null;
  while ((m = ctxRe.exec(xml))) {
    const body = m[2];
    const pal = body.match(/dimension="fi_dim:PAL">fi_PA:x?([^<]+)</)?.[1];
    const mcy = body.match(/dimension="fi_dim:MCY">fi_MC:([^<]+)</)?.[1];
    const cps = body.match(/dimension="fi_dim:CPS">([^<]+)</)?.[1];
    const aep = body.match(/dimension="fi_dim:AEP">([^<]+)</)?.[1];
    ctx.set(m[1], { pal, mcy, cps, aep });
  }
  return ctx;
}

function classifyMunicipalServiceCode(palCode: string): keyof typeof MUNI_FUNCTION_META {
  const num = Number(palCode);
  if (!Number.isFinite(num)) return "other";
  if ((num >= 3000 && num <= 3499) || (num >= 7600 && num <= 7699)) {
    return "education";
  }
  if (num >= 3500 && num <= 3999) {
    return "culture_sports";
  }
  if (
    (num >= 4000 && num <= 4999) ||
    (num >= 6000 && num <= 6999) ||
    (num >= 2700 && num <= 2799)
  ) {
    return "urban_env";
  }
  if (num >= 5550 && num <= 5699) {
    return "employment_economy";
  }
  if (
    (num >= 2000 && num <= 2699) ||
    num === 7220 ||
    (num >= 2800 && num <= 2999)
  ) {
    return "social_health_rescue";
  }
  if (
    (num >= 1000 && num <= 1999) ||
    (num >= 5000 && num <= 5549) ||
    (num >= 5700 && num <= 5999) ||
    (num >= 7000 && num <= 7599)
  ) {
    return "administration";
  }
  return "other";
}

async function fetchPaLeafSet(): Promise<Set<string>> {
  const pa = await fetchJson<{
    results: Array<{
      codeValue: string;
      prefLabel?: { fi?: string; en?: string };
      description?: { fi?: string };
    }>;
  }>(`${KOODISTOT}/sbr-fi-code-lists/codeschemes/PA-2025-1/codes/?format=json`);

  const aggregateCodes = new Set(["0", "7701", "7702", "7703", "1100", "5350"]);
  // Brand-new 2025 TE Employment & Integration reform leaf codes (lack description.fi in PA-2025-1)
  const extra2025LeafCodes = new Set([
    "5572",
    "5574",
    "5576",
    "5578",
    "5580",
    "5612",
    "5614",
    "5616",
  ]);
  const leafCodes = new Set<string>(extra2025LeafCodes);
  for (const item of pa.results) {
    const label = `${item.prefLabel?.fi ?? ""} ${item.prefLabel?.en ?? ""}`;
    const isAgg =
      aggregateCodes.has(item.codeValue) ||
      /yhteensä|total/i.test(label) ||
      !item.description?.fi;
    if (!isAgg) {
      leafCodes.add(item.codeValue);
    }
  }
  return leafCodes;
}

async function fetchXbrlDocument(
  report: "KKTPA" | "KKTPP",
  businessId: string,
  year: number,
  timeoutMs: number,
): Promise<string | null> {
  for (const phase of ["jalkikorjattu", "lopullinen"]) {
    const url = `${KUNTAREST}/xbrl/dokumentti/${phase}/${report}/${businessId}/${year}`;
    try {
      const { status, text } = await fetchText(url, timeoutMs);
      if (status === 200 && text.includes("<xbrli:xbrl")) {
        return text;
      }
    } catch {
      // Try next phase or return null cleanly
    }
  }
  return null;
}

async function fetchMunicipalities(
  enNames: Map<string, string>,
  fiNames: Map<string, string>,
  popByCodeYear: (code: string, year: number) => number,
): Promise<JurisdictionBudget[]> {
  console.log("Fetching PA-2025-1 service classification & 2025 KKTPA/KKTPP audited statements for top 35 municipalities...");
  const paLeafCodes = await fetchPaLeafSet();
  console.log(`Loaded ${paLeafCodes.size} PA-2025-1 leaf service codes.`);

  const results = await runPool(
    TOP_35_MUNICIPALITIES,
    4,
    async (entry, idx): Promise<JurisdictionBudget> => {
      const population = popByCodeYear(entry.officialCode, 2025);
      const nameEn = enNames.get(entry.officialCode) ?? entry.slug;
      const nameFi = fiNames.get(entry.officialCode) ?? nameEn;

      const kktpaXml = await fetchXbrlDocument(
        "KKTPA",
        entry.businessId,
        2025,
        60000,
      );
      if (!kktpaXml) {
        throw new Error(`Missing 2025 KKTPA XBRL for ${nameEn} (${entry.businessId})`);
      }

      const tpaCtx = parseXbrlContexts(kktpaXml);
      const mcyVal = new Map<string, number>();
      const factRe =
        /<fi_met:([A-Za-z0-9_]+)[^>]*contextRef="([^"]+)"[^>]*>([^<]+)<\/fi_met:\1>/g;
      let m: RegExpExecArray | null;
      while ((m = factRe.exec(kktpaXml))) {
        const c = tpaCtx.get(m[2]);
        if (!c || c.cps || c.aep !== "fi_AE:x1" || !c.mcy) continue;
        const val = Number(m[3]);
        if (Number.isFinite(val)) {
          mcyVal.set(c.mcy, val);
        }
      }

      const totalSpendingEur = Math.round(mcyVal.get("x64") ?? 0);
      const operatingIncomeEur = Math.round(mcyVal.get("x58") ?? 0);
      const taxRevenueEur = Math.round(mcyVal.get("x68") ?? 0);
      const stateTransfersEur = Math.round(mcyVal.get("x72") ?? 0);
      const totalRevenueEur = taxRevenueEur + stateTransfersEur + operatingIncomeEur;
      const annualMarginEur = Math.round(mcyVal.get("x73") ?? 0);
      const depreciationsEur = Math.round(mcyVal.get("x448") ?? 0);
      const fiscalBalanceEur = Math.round(mcyVal.get("x77") ?? 0);
      const debtInterestEur = Math.round(mcyVal.get("x1110") ?? 0);
      const grossDebtEur = Math.round(
        (mcyVal.get("x1799") ?? 0) + (mcyVal.get("x1812") ?? 0),
      );

      // Fetch KKTPP XBRL for exact functional spending breakdown by PA-2025-1 service class
      const kktppXml = await fetchXbrlDocument(
        "KKTPP",
        entry.businessId,
        2025,
        150000,
      );

      let spendingBreakdown: BreakdownItem[] = [];
      let usedFunctionalBreakdown = false;

      if (kktppXml) {
        const tppCtx = parseXbrlContexts(kktppXml);
        const bucketTotals = new Map<keyof typeof MUNI_FUNCTION_META, number>();
        let kktppTotal = 0;

        factRe.lastIndex = 0;
        while ((m = factRe.exec(kktppXml))) {
          const c = tppCtx.get(m[2]);
          if (!c || c.mcy !== "x64" || c.cps) continue;
          const val = Number(m[3]);
          if (!Number.isFinite(val) || val === 0) continue;
          if (!c.pal) {
            kktppTotal = val;
          } else if (paLeafCodes.has(c.pal)) {
            const bucket = classifyMunicipalServiceCode(c.pal);
            bucketTotals.set(bucket, (bucketTotals.get(bucket) ?? 0) + val);
          }
        }

        const leafSum = [...bucketTotals.values()].reduce((s, v) => s + v, 0);
        // Check if KKTPP leaf sum closely matches KKTPA totalSpendingEur
        if (leafSum > 0 && Math.abs(leafSum - totalSpendingEur) / totalSpendingEur < 0.08) {
          usedFunctionalBreakdown = true;
          const roundedBuckets = [...bucketTotals.entries()].map(([k, v]) => ({
            key: k,
            amountEur: Math.round(v),
          }));
          const roundedSum = roundedBuckets.reduce((s, b) => s + b.amountEur, 0);
          const residual = totalSpendingEur - roundedSum;
          if (residual !== 0) {
            const existingOther = roundedBuckets.find((b) => b.key === "other");
            if (existingOther) {
              existingOther.amountEur += residual;
            } else {
              roundedBuckets.push({ key: "other", amountEur: residual });
            }
          }
          const rawItems = roundedBuckets
            .filter((b) => b.amountEur > 0)
            .map((b) => ({
              ...MUNI_FUNCTION_META[b.key],
              amountEur: b.amountEur,
            }));
          // Absorb any tiny negative residual from rounding into largest bucket if residual was negative and no other bucket
          const posSum = rawItems.reduce((s, i) => s + i.amountEur, 0);
          if (posSum !== totalSpendingEur && rawItems.length > 0) {
            rawItems.sort((a, b) => b.amountEur - a.amountEur);
            rawItems[0].amountEur += totalSpendingEur - posSum;
          }
          spendingBreakdown = buildBreakdown(rawItems, totalSpendingEur, population);
          console.log(
            `  [${idx + 1}/${TOP_35_MUNICIPALITIES.length}] ${nameEn}: €${(totalSpendingEur / 1e6).toFixed(1)}M (KKTPP functional match ${(leafSum / totalSpendingEur * 100).toFixed(1)}%, kktppTotal=${(kktppTotal / 1e6).toFixed(1)}M)`,
          );
        } else {
          console.log(
            `  [${idx + 1}/${TOP_35_MUNICIPALITIES.length}] ${nameEn}: KKTPP leafSum=${(leafSum / 1e6).toFixed(1)}M vs KKTPA=${(totalSpendingEur / 1e6).toFixed(1)}M -> using KKTPA economic breakdown`,
          );
        }
      }

      if (!usedFunctionalBreakdown) {
        const staffEur = Math.round(mcyVal.get("x5") ?? 0);
        const servicesEur = Math.round(mcyVal.get("x10") ?? 0);
        const materialsEur = Math.round(mcyVal.get("x11") ?? 0);
        const grantsEur = Math.round(mcyVal.get("x65") ?? 0);
        const otherOpEur =
          totalSpendingEur - staffEur - servicesEur - materialsEur - grantsEur;
        spendingBreakdown = buildBreakdown(
          [
            { code: "MC-x5", slug: "personnel", name: { en: "Personnel expenses", fi: "Henkilöstökulut" }, amountEur: staffEur },
            { code: "MC-x10", slug: "services-purchased", name: { en: "Services purchased", fi: "Palvelujen ostot" }, amountEur: servicesEur },
            { code: "MC-x65", slug: "allowances-and-grants", name: { en: "Allowances & grants", fi: "Avustukset" }, amountEur: grantsEur },
            { code: "MC-x11", slug: "materials-and-supplies", name: { en: "Materials & supplies", fi: "Aineet, tarvikkeet ja tavarat" }, amountEur: materialsEur },
            { code: "MC-x66", slug: "other-operating-expenses", name: { en: "Other operating expenses", fi: "Muut toimintakulut" }, amountEur: otherOpEur },
          ],
          totalSpendingEur,
          population,
        );
        console.log(
          `  [${idx + 1}/${TOP_35_MUNICIPALITIES.length}] ${nameEn}: €${(totalSpendingEur / 1e6).toFixed(1)}M (KKTPA economic fallback)`,
        );
      }

      const revenueBreakdown = buildBreakdown(
        [
          { code: "MC-x68", slug: "tax-revenue", name: { en: "Municipal tax revenue", fi: "Verotulot" }, amountEur: taxRevenueEur },
          { code: "MC-x58", slug: "operating-income", name: { en: "Sales, fees & operating income", fi: "Toimintatuotot" }, amountEur: operatingIncomeEur },
          { code: "MC-x72", slug: "central-government-transfers", name: { en: "Central government transfers", fi: "Valtionosuudet" }, amountEur: stateTransfersEur },
        ],
        totalRevenueEur,
        population,
      );

      const notes: BilingualText[] = [];
      if (entry.officialCode === "KU091") {
        notes.push({
          en: "Helsinki's standalone municipal report (KKTPA) covers municipal services excluding its separately reported social, health, and rescue division (HVA90, €3.07B in Tier 2), keeping per-capita municipal spending directly comparable with other Finnish cities.",
          fi: "Helsingin kaupungin peruskunnan tilinpäätös (KKTPA) kattaa kuntapalvelut ilman erikseen raportoitua sosiaali-, terveys- ja pelastustoimialaa (HVA90, 3,07 mrd. € hyvinvointialuetasolla), joten asukaskohtaiset kuntamenot ovat vertailukelpoisia muiden kaupunkien kanssa.",
        });
      }

      return {
        id: `municipality-${entry.slug}`,
        slug: entry.slug,
        tier: "municipality",
        officialCode: entry.officialCode,
        businessId: entry.businessId,
        name: { en: nameEn, fi: nameFi },
        shortName: { en: nameEn, fi: nameFi },
        fiscalYear: 2025,
        dataKind: "actual",
        accountingBasis: usedFunctionalBreakdown
          ? {
              en: "State Treasury audited standalone parent municipality (KKTPA) + service-category breakdown (KKTPP)",
              fi: "Valtiokonttorin tilintarkastettu peruskunnan tilinpäätös (KKTPA) ja palveluluokkakohtaiset käyttötaloustiedot (KKTPP)",
            }
          : {
              en: "State Treasury audited standalone parent municipality financial statement (KKTPA)",
              fi: "Valtiokonttorin tilintarkastettu peruskunnan tilinpäätös (KKTPA)",
            },
        population,
        totalSpendingEur,
        totalRevenueEur,
        fiscalBalanceEur,
        perCapitaEur: Math.round(totalSpendingEur / population),
        revenuePerCapitaEur: Math.round(totalRevenueEur / population),
        balancePerCapitaEur: Math.round(fiscalBalanceEur / population),
        annualMarginEur,
        grossDebtEur,
        debtPerCapitaEur: Math.round(grossDebtEur / population),
        debtInterestEur,
        debtInterestShareOfRevenuePct:
          totalRevenueEur > 0
            ? Number(((debtInterestEur / totalRevenueEur) * 100).toFixed(2))
            : 0,
        spendingBreakdown,
        revenueBreakdown,
        officialSubmetrics: {
          taxRevenueEur,
          centralGovernmentTransfersEur: stateTransfersEur,
          operatingIncomeEur,
          depreciationsEur,
        },
        ...(notes.length > 0 ? { notes } : {}),
        sourceIds: [
          "valtiokonttori-kuntatalous-kktpa",
          "suomifi-sbr-pa",
          "statfin-vaerak-11ra",
        ],
      };
    },
  );

  return results.sort((a, b) => b.totalSpendingEur - a.totalSpendingEur);
}

// ============================================================================
// MAIN PIPELINE
// ============================================================================

async function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const [{ enNames, fiNames, popByCodeYear }, statfin, debtData, budgetFiles] =
    await Promise.all([
      fetchPopulations(),
      fetchStatFinPublicFinance(),
      fetchStateDebtAndInterest(),
      fetchJson<string[]>(`${VALTIO_API}/valtiontalous/v1/budjettitalousvuosikuukausi`),
    ]);

  const pop2025 = popByCodeYear("SSS", 2025);
  const pop2024 = popByCodeYear("SSS", 2024);

  // 1. State on-budget actuals (2025, 2024) and official budget (2026) sequentially to keep Azure blob transfers fast & reliable
  const stateActuals2025 = await fetchStateBudgetYear(
    2025,
    "actual",
    pop2025,
    budgetFiles,
  );
  const stateActuals2024 = await fetchStateBudgetYear(
    2024,
    "actual",
    pop2024,
    budgetFiles,
  );
  const stateBudget2026 = await fetchStateBudgetYear(
    2026,
    "budget",
    pop2025,
    budgetFiles,
  );

  // 2. Tier 1: State JurisdictionBudget (2025 actuals + StatFin COFOG)
  const stateCofog2025 = statfin.buildCofog("S1311", "OTEU", 2025, pop2025);
  const stateDebt2025 = debtData.debtByYear.get(2025);
  const stateInterest2025 =
    debtData.interestByYear.get(2025) ?? stateActuals2025.debtInterestEur;

  const stateJurisdiction: JurisdictionBudget = {
    id: "state-finland",
    slug: "finland",
    tier: "state",
    officialCode: "S1311",
    name: {
      en: "Central Government of Finland (State)",
      fi: "Suomen valtio (valtionhallinto)",
    },
    shortName: { en: "State (Valtio)", fi: "Valtio" },
    fiscalYear: 2025,
    dataKind: "actual",
    accountingBasis: {
      en: "State Treasury on-budget actuals (Valtion talousarviotalous) with StatFin ESA 2010 S1311 COFOG cross-reference",
      fi: "Valtiokonttorin budjettitalouden toteuma sekä Tilastokeskuksen EKT 2010 S1311 COFOG-tehtäväluokitus",
    },
    population: pop2025,
    totalSpendingEur: stateActuals2025.totalSpendingEur,
    totalRevenueEur: stateActuals2025.totalRevenueExclBorrowingEur,
    fiscalBalanceEur: stateActuals2025.fiscalBalanceEur,
    perCapitaEur: Math.round(stateActuals2025.totalSpendingEur / pop2025),
    revenuePerCapitaEur: Math.round(
      stateActuals2025.totalRevenueExclBorrowingEur / pop2025,
    ),
    balancePerCapitaEur: Math.round(stateActuals2025.fiscalBalanceEur / pop2025),
    grossDebtEur: stateDebt2025 ? Math.round(stateDebt2025.totalEur) : undefined,
    debtPerCapitaEur: stateDebt2025
      ? Math.round(stateDebt2025.totalEur / pop2025)
      : undefined,
    debtToGdpPct: stateDebt2025?.percentOfGdp,
    debtInterestEur: stateInterest2025,
    debtInterestShareOfRevenuePct: Number(
      (
        (stateInterest2025 / stateActuals2025.totalRevenueExclBorrowingEur) *
        100
      ).toFixed(2),
    ),
    spendingBreakdown: stateActuals2025.ministries,
    cofogBreakdown: stateCofog2025.items,
    cofogTotalEur: stateCofog2025.totalEur,
    revenueBreakdown: stateActuals2025.revenues,
    notes: [
      {
        en: "Ministry of Finance expenditure (€40.3B) includes €26B+ in statutory transfers to Finland's 21 wellbeing services counties and Helsinki's sote division, municipal transfers, and Finland's EU membership contribution.",
        fi: "Valtiovarainministeriön hallinnonalan menot (40,3 mrd. €) sisältävät yli 26 mrd. euron lakisääteisen rahoituksen hyvinvointialueille ja Helsingin sote- ja pelastustoimialalle, kuntien valtionosuudet sekä Suomen EU-jäsenmaksun.",
      },
      {
        en: "State on-budget actuals (€89.4B) exclude off-budget state funds (such as the Housing Fund ARA and State Pension Fund VER) that are included in Statistics Finland's ESA 2010 Central Government COFOG total (€95.8B).",
        fi: "Valtion budjettitalouden toteuma (89,4 mrd. €) ei sisällä talousarvion ulkopuolisia rahastoja (kuten Valtion eläkerahasto ja Valtion asuntorahasto), jotka sisältyvät Tilastokeskuksen EKT 2010 S1311 -kokonaismenoihin (95,8 mrd. €).",
      },
    ],
    sourceIds: [
      "valtiokonttori-budjettitalous",
      "valtiokonttori-debt",
      "statfin-jmete-12a6",
      "statfin-ntp-15ah",
      "statfin-jali-122g",
      "statfin-vaerak-11ra",
    ],
  };

  // 3. Tier 2: Wellbeing Services Counties (all 23 areas)
  const counties = await fetchCounties(enNames, fiNames, popByCodeYear);

  // 4. Tier 3: Top 35 Municipalities
  const municipalities = await fetchMunicipalities(
    enNames,
    fiNames,
    popByCodeYear,
  );

  // 5. Tier 4: Social Security Funds (S13141 Employment Pensions + S13149 Other / Kela)
  const buildSocialFund = (
    sectorCode: "S13141" | "S13149",
    slug: string,
    name: BilingualText,
    shortName: BilingualText,
    note: BilingualText,
  ): JurisdictionBudget => {
    const totalSpendingEur = statfin.get15ahEur(sectorCode, "OTEU", 2025);
    const totalRevenueEur = statfin.get15ahEur(sectorCode, "OTRU", 2025);
    const fiscalBalanceEur = statfin.get15ahEur(sectorCode, "B9", 2025);
    const debtInterestEur = statfin.get15ahEur(sectorCode, "D411K", 2025);
    const cofog = statfin.buildCofog(sectorCode, "OTEU", 2025, pop2025);

    const contributionsEur = statfin.get15ahEur(sectorCode, "D61R", 2025);
    const propertyIncEur = statfin.get15ahEur(sectorCode, "D4RU", 2025);
    const govTransfersEur = statfin.get15ahEur(sectorCode, "D73RS13", 2025);
    const otherRevEur =
      totalRevenueEur - contributionsEur - propertyIncEur - govTransfersEur;

    const revRaw = [
      {
        code: "D61R",
        slug: "social-security-contributions",
        name: {
          en: "Social security & pension contributions",
          fi: "Sosiaaliturva- ja eläkemaksut",
        },
        amountEur: contributionsEur,
      },
      {
        code: "D73RS13",
        slug: "central-government-transfers",
        name: {
          en: "Transfers from central government",
          fi: "Siirrot valtionhallinnolta",
        },
        amountEur: govTransfersEur,
      },
      {
        code: "D4RU",
        slug: "investment-property-income",
        name: {
          en: "Investment & property income",
          fi: "Omaisuus- ja sijoitustulot",
        },
        amountEur: propertyIncEur,
      },
      ...(otherRevEur > 0
        ? [
            {
              code: "OTHER-REV",
              slug: "other-operating-revenue",
              name: {
                en: "Output & other transfers",
                fi: "Tuotos ja muut tulonsiirrot",
              },
              amountEur: otherRevEur,
            },
          ]
        : []),
    ];

    return {
      id: `social-${slug}`,
      slug,
      tier: "social_security",
      officialCode: sectorCode,
      name,
      shortName,
      fiscalYear: 2025,
      dataKind: "actual",
      accountingBasis: {
        en: "Statistics Finland ESA 2010 National Accounts (non-consolidated sub-sector actuals)",
        fi: "Tilastokeskuksen kansantalouden tilinpito EKT 2010 (alasektorin sulauttamattomat toteumat)",
      },
      population: pop2025,
      totalSpendingEur,
      totalRevenueEur,
      fiscalBalanceEur,
      perCapitaEur: Math.round(totalSpendingEur / pop2025),
      revenuePerCapitaEur: Math.round(totalRevenueEur / pop2025),
      balancePerCapitaEur: Math.round(fiscalBalanceEur / pop2025),
      debtInterestEur,
      debtInterestShareOfRevenuePct:
        totalRevenueEur > 0
          ? Number(((debtInterestEur / totalRevenueEur) * 100).toFixed(2))
          : 0,
      spendingBreakdown: cofog.items,
      revenueBreakdown: buildBreakdown(revRaw, totalRevenueEur, pop2025),
      notes: [note],
      sourceIds: [
        "statfin-jmete-12a6",
        "statfin-ntp-15ah",
        "statfin-jali-122g",
        "statfin-vaerak-11ra",
      ],
    };
  };

  const socialSecurity: JurisdictionBudget[] = [
    buildSocialFund(
      "S13141",
      "employment-pensions",
      {
        en: "Employment Pension Schemes",
        fi: "Työeläkelaitokset",
      },
      {
        en: "Employment Pensions",
        fi: "Työeläkelaitokset",
      },
      {
        en: "Mandatory earnings-related pension institutions (Keva, Ilmarinen, Varma, Elo, Veritas, etc.) classified inside general government under ESA 2010. Pension fund surpluses (+€2.4B in 2025) partially offset central government deficits in Finland's consolidated EU fiscal balance.",
        fi: "Lakisääteiset työeläkelaitokset (Keva, Ilmarinen, Varma, Elo, Veritas ym.) luokitellaan EKT 2010 -tilinpidossa julkisyhteisöihin. Työeläkerahastojen ylijäämä (2,4 mrd. € vuonna 2025) tasapainottaa osittain valtion alijäämää julkisen talouden kokonaisjäämässä.",
      },
    ),
    buildSocialFund(
      "S13149",
      "kela-and-other-funds",
      {
        en: "Other Social Security Funds (Kela & Employment Fund)",
        fi: "Muut sosiaaliturvarahastot (Kela ja Työllisyysrahasto)",
      },
      {
        en: "Kela & Other Funds",
        fi: "Kela ja muut rahastot",
      },
      {
        en: "Includes the Social Insurance Institution of Finland (Kela — national pensions, sickness insurance, student aid, housing allowance, basic social assistance) and the Employment Fund (earnings-related unemployment insurance).",
        fi: "Sisältää Kansaneläkelaitoksen (Kela: kansaneläkkeet, sairausvakuutus, opintotuki, asumistuki, perustoimeentulotuki) sekä Työllisyysrahaston (ansiosidonnainen työttömyysturva).",
      },
    ),
  ];

  // 6. Historical Time Series (2020-2025)
  const historyYears = [2020, 2021, 2022, 2023, 2024, 2025];
  const history: HistoricalYearPoint[] = historyYears.map((yr) => {
    const pop = popByCodeYear("SSS", yr);
    const ggSpend = statfin.get15ahEur("S13", "OTES", yr);
    const ggRev = statfin.get15ahEur("S13", "OTRS", yr);
    const sDebt = debtData.debtByYear.get(yr);
    return {
      year: yr,
      population: pop,
      generalGovConsolidatedSpendingEur: ggSpend,
      generalGovConsolidatedRevenueEur: ggRev,
      generalGovBalanceEur: ggRev - ggSpend,
      generalGovEdpDebtEur: statfin.get122g("S13", "jali-D", yr),
      generalGovEdpDebtPctGdp: statfin.get122g("S13", "Ratio_D", yr),
      generalGovBalancePctGdp: statfin.get122g("S13", "Ratio_B", yr),
      stateSpendingEur: statfin.get15ahEur("S1311", "OTEU", yr),
      stateBalanceEur: statfin.get15ahEur("S1311", "B9", yr),
      stateEdpDebtEur: statfin.get122g("S1311", "jali-D", yr),
      stateBudgetaryDebtEur: sDebt ? Math.round(sDebt.totalEur) : 0,
      stateDebtInterestEur: debtData.interestByYear.get(yr) ?? 0,
      countiesSpendingEur: statfin.get15ahEur("S13132", "OTEU", yr),
      municipalitiesSpendingEur: statfin.get15ahEur("S13131", "OTEU", yr),
      socialSecuritySpendingEur:
        statfin.get15ahEur("S13141", "OTEU", yr) +
        statfin.get15ahEur("S13149", "OTEU", yr),
    };
  });

  // 7. National Overview
  const ggSpending2025 = statfin.get15ahEur("S13", "OTES", 2025);
  const ggRevenue2025 = statfin.get15ahEur("S13", "OTRS", 2025);
  const ggCofog2025 = statfin.buildCofog("S13", "OTES", 2025, pop2025);

  const overview: NationalOverview = {
    generatedAt: RETRIEVED_AT,
    latestActualYear: 2025,
    latestBudgetYear: 2026,
    population: pop2025,
    generalGovConsolidatedSpendingEur: ggSpending2025,
    generalGovConsolidatedRevenueEur: ggRevenue2025,
    generalGovBalanceEur: ggRevenue2025 - ggSpending2025,
    generalGovPerCapitaEur: Math.round(ggSpending2025 / pop2025),
    generalGovEdpDebtEur: statfin.get122g("S13", "jali-D", 2025),
    generalGovEdpDebtPctGdp: statfin.get122g("S13", "Ratio_D", 2025),
    generalGovBalancePctGdp: statfin.get122g("S13", "Ratio_B", 2025),
    generalGovCofog: ggCofog2025.items,
    stateActuals2025,
    stateActuals2024,
    stateBudget2026,
    history,
  };

  // 8. Strictly Separated 4 Tier Summaries
  const buildTierSummary = (
    tier: TierId,
    esaSectorCode: string,
    name: BilingualText,
    shortName: BilingualText,
    description: BilingualText,
    accountingNote: BilingualText,
    items: JurisdictionBudget[],
    discontinuityNote?: BilingualText,
  ): TierSummary => {
    const esaSpend =
      esaSectorCode === "S1314"
        ? statfin.get15ahEur("S13141", "OTEU", 2025) +
          statfin.get15ahEur("S13149", "OTEU", 2025)
        : statfin.get15ahEur(esaSectorCode, "OTEU", 2025);
    const esaRev =
      esaSectorCode === "S1314"
        ? statfin.get15ahEur("S13141", "OTRU", 2025) +
          statfin.get15ahEur("S13149", "OTRU", 2025)
        : statfin.get15ahEur(esaSectorCode, "OTRU", 2025);
    const esaBal = esaRev - esaSpend;
    const esaCofog = statfin.buildCofog(esaSectorCode, "OTEU", 2025, pop2025);

    const perCapitas = items.map((i) => i.perCapitaEur);
    return {
      tier,
      esaSectorCode,
      name,
      shortName,
      description,
      accountingNote,
      ...(discontinuityNote ? { discontinuityNote } : {}),
      fiscalYear: 2025,
      entityCount: items.length,
      esaTotalSpendingEur: esaSpend,
      esaTotalRevenueEur: esaRev,
      esaFiscalBalanceEur: esaBal,
      esaPerCapitaEur: Math.round(esaSpend / pop2025),
      esaCofogBreakdown: esaCofog.items,
      coveredSpendingEur: items.reduce((s, i) => s + i.totalSpendingEur, 0),
      coveredPopulation:
        tier === "state" || tier === "social_security"
          ? pop2025
          : items.reduce((s, i) => s + i.population, 0),
      medianPerCapitaEur: computeMedian(perCapitas),
      minPerCapitaEur: Math.min(...perCapitas),
      maxPerCapitaEur: Math.max(...perCapitas),
    };
  };

  const muniCoveragePct = Math.round(
    (municipalities.reduce((s, m) => s + m.population, 0) / pop2025) * 100,
  );

  const tiers: TierSummary[] = [
    buildTierSummary(
      "state",
      "S1311",
      { en: "State (Central Government)", fi: "Valtio (valtionhallinto)" },
      { en: "State", fi: "Valtio" },
      {
        en: "National ministries, defence, police, courts, higher education, state roads, debt service, and statutory transfers to counties, municipalities, and Kela.",
        fi: "Ministeriöt, puolustus, poliisi, oikeuslaitos, korkeakoulut, väylät, valtionvelan korot sekä valtion rahoitus hyvinvointialueille, kunnille ja Kelalle.",
      },
      {
        en: "On-budget actuals (€89.4B) reflect State Treasury budgetary accounts; ESA 2010 S1311 (€95.8B) also includes off-budget state funds and universities.",
        fi: "Budjettitalouden toteuma (89,4 mrd. €) perustuu Valtiokonttorin tilinpäätökseen; EKT 2010 S1311 (95,8 mrd. €) sisältää myös talousarvion ulkopuoliset rahastot ja yliopistot.",
      },
      [stateJurisdiction],
    ),
    buildTierSummary(
      "county",
      "S13132",
      { en: "Wellbeing Services Counties", fi: "Hyvinvointialueet" },
      { en: "Counties", fi: "Hyvinvointialueet" },
      {
        en: "All 21 mainland wellbeing services counties, plus Helsinki's social, health, and rescue division and autonomous Åland, delivering primary care, hospitals, social services, and fire/rescue.",
        fi: "Kaikki 21 hyvinvointialuetta sekä Helsingin sote- ja pelastustoimiala ja Ahvenanmaa, jotka vastaavat terveydenhuollosta, sosiaalipalveluista ja pelastustoimesta.",
      },
      {
        en: "County rows show State Treasury HTTPA operating expenditure and audited annual surplus/deficit; counties have no independent taxation power and rely on central government formula funding.",
        fi: "Aluerivit kuvaavat Valtiokonttorin HTTPA-toimintakuluja ja tilikauden yli-/alijäämää; hyvinvointialueilla ei ole verotusoikeutta, vaan ne rahoitetaan valtion budjetista.",
      },
      counties,
      {
        en: "2023 Sote Reform Discontinuity: Wellbeing services counties began operations on 1 January 2023, taking over ~€25B+/yr of healthcare, social care, and rescue services previously run by municipalities and hospital districts. Pre-2023 county totals are zero.",
        fi: "Vuoden 2023 sote-uudistuksen aikasarjakatkos: Hyvinvointialueet aloittivat 1.1.2023 ja ottivat kunnilta sekä sairaanhoitopiireiltä vastuun yli 25 mrd. euron vuotuisista sosiaali-, terveys- ja pelastusmenoista. Ennen vuotta 2023 hyvinvointialuetasoa ei ollut.",
      },
    ),
    buildTierSummary(
      "municipality",
      "S13131",
      { en: "Municipalities", fi: "Kunnat" },
      { en: "Municipalities", fi: "Kunnat" },
      {
        en: `Finland's 35 largest municipalities (covering ${muniCoveragePct}% of residents), responsible for early childhood education, comprehensive and upper secondary schools, libraries, urban planning, streets, transit, and local employment services.`,
        fi: `Suomen 35 väkirikkainta kuntaa (${muniCoveragePct} % väestöstä), jotka vastaavat varhaiskasvatuksesta, perus- ja lukiokoulutuksesta, kirjastoista, kaavoituksesta, kaduista, joukkoliikenteestä ja työllisyyspalveluista.`,
      },
      {
        en: "Standalone parent municipality audited operating expenditure (KKTPA) and service-category breakdown (KKTPP). Municipal corporations (energy, ports, housing companies) are excluded so cities compare apples-to-apples.",
        fi: "Peruskunnan tilintarkastetut toimintakulut (KKTPA) ja palveluluokkakohtainen jakauma (KKTPP). Kuntakonsernin yhtiöt (esim. energiayhtiöt) on rajattu pois vertailukelpoisuuden säilyttämiseksi.",
      },
      municipalities,
      {
        en: "2023 Sote & 2025 TE Reform Discontinuities: Municipal budgets roughly halved on 1 January 2023 when healthcare, social care, and rescue moved to wellbeing services counties (outside Helsinki), and expanded slightly on 1 January 2025 when public employment (TE) services transferred from the State to municipalities.",
        fi: "Vuoden 2023 sote-uudistuksen ja vuoden 2025 TE-uudistuksen aikasarjakatkokset: Kuntien menot puolittuivat 1.1.2023 sote- ja pelastuspalvelujen siirryttyä hyvinvointialueille (pl. Helsinki), ja julkiset työvoimapalvelut siirtyivät valtiolta kunnille 1.1.2025.",
      },
    ),
    buildTierSummary(
      "social_security",
      "S1314",
      { en: "Social Security Funds", fi: "Sosiaaliturvarahastot" },
      { en: "Social Security", fi: "Sosiaaliturva" },
      {
        en: "Mandatory earnings-related pension institutions (S13141) and Kela plus the Employment Fund (S13149), administering pensions, sickness insurance, unemployment benefits, student aid, and housing allowances.",
        fi: "Työeläkelaitokset (S13141) sekä Kela ja Työllisyysrahasto (S13149), jotka hoitavat työ- ja kansaneläkkeet, sairausvakuutuksen, työttömyysturvan, opintotuen ja asumistuet.",
      },
      {
        en: "Statistics Finland ESA 2010 National Accounts sub-sectors S13141 and S13149. Combined S1314 spending (€57.2B) is shown in tier summary while the two distinct funds appear as separate peers without double counting.",
        fi: "Tilastokeskuksen EKT 2010 -alasektorit S13141 ja S13149. Yhdistetty S1314-taso (57,2 mrd. €) esitetään tasoyhteenvedossa ja kaksi rahastokokonaisuutta erillisinä riveinä ilman kaksinkertaista laskentaa.",
      },
      socialSecurity,
    ),
  ];

  // 9. Sources Provenance Registry
  const sources: DataSource[] = [
    {
      id: "statfin-jmete-12a6",
      agency: { en: "Statistics Finland", fi: "Tilastokeskus" },
      title: {
        en: "General government expenditure by function (COFOG), annually",
        fi: "Julkisyhteisöjen menot tehtävittäin (COFOG), vuosittain",
      },
      tableOrEndpoint: "StatFin/jmete/12a6.px",
      url: "https://pxdata.stat.fi/PxWeb/pxweb/en/StatFin/StatFin__jmete/statfin_jmete_pxt_12a6.px/",
      fiscalYears: [2024, 2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "ESA 2010 National Accounts (millions of EUR, current prices)",
        fi: "EKT 2010 kansantalouden tilinpito (milj. €, käyvin hinnoin)",
      },
    },
    {
      id: "statfin-ntp-15ah",
      agency: { en: "Statistics Finland", fi: "Tilastokeskus" },
      title: {
        en: "ANA General government revenue and expenditure, annually",
        fi: "Julkisyhteisöjen tulot ja menot vuosittain",
      },
      tableOrEndpoint: "StatFin/ntp/15ah.px",
      url: "https://pxdata.stat.fi/PxWeb/pxweb/en/StatFin/StatFin__ntp/statfin_ntp_pxt_15ah.px/",
      fiscalYears: [2020, 2021, 2022, 2023, 2024, 2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "ESA 2010 National Accounts (consolidated S13 and non-consolidated sub-sectors)",
        fi: "EKT 2010 kansantalouden tilinpito (sulautettu S13 ja sulauttamattomat alasektorit)",
      },
    },
    {
      id: "statfin-jali-122g",
      agency: { en: "Statistics Finland", fi: "Tilastokeskus" },
      title: {
        en: "General government EDP deficit and debt, annually",
        fi: "Julkisyhteisöjen EDP-alijäämä ja -velka vuosittain",
      },
      tableOrEndpoint: "StatFin/jali/122g.px",
      url: "https://pxdata.stat.fi/PxWeb/pxweb/en/StatFin/StatFin__jali/statfin_jali_pxt_122g.px/",
      fiscalYears: [2020, 2021, 2022, 2023, 2024, 2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "EU Excessive Deficit Procedure (EDP) nominal consolidated gross debt & balance",
        fi: "EU:n EDP-kriteerien mukainen nimellinen sulautettu bruttovelka ja rahoitusjäämä",
      },
    },
    {
      id: "statfin-vaerak-11ra",
      agency: { en: "Statistics Finland", fi: "Tilastokeskus" },
      title: {
        en: "Key figures on population by municipality and wellbeing services county",
        fi: "Väestön tunnusluvut kunnittain ja hyvinvointialueittain",
      },
      tableOrEndpoint: "StatFin/vaerak/11ra.px",
      url: "https://pxdata.stat.fi/PxWeb/pxweb/en/StatFin/StatFin__vaerak/statfin_vaerak_pxt_11ra.px/",
      fiscalYears: [2020, 2021, 2022, 2023, 2024, 2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Official resident population on 31 December",
        fi: "Virallinen vakituinen väestö 31.12.",
      },
    },
    {
      id: "valtiokonttori-budjettitalous",
      agency: { en: "State Treasury (Valtiokonttori)", fi: "Valtiokonttori" },
      title: {
        en: "Central government budgetary economy actuals and effective budgets",
        fi: "Valtion budjettitalouden toteumat ja voimassa olevat talousarviot",
      },
      tableOrEndpoint: "GET /valtiontalous/v1/budjettitalousvuosikuukausi",
      url: "https://api.tutkihallintoa.fi/valtiontalous/v1/budjettitalousvuosikuukausi",
      fiscalYears: [2024, 2025, 2026],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Finnish State on-budget ledger (Nettokertymä actuals 2024–2025; Voimassa oleva talousarvio 2026)",
        fi: "Valtion talousarviokirjanpito (Nettokertymä 2024–2025; Voimassa oleva talousarvio 2026)",
      },
    },
    {
      id: "valtiokonttori-debt",
      agency: { en: "State Treasury (Valtiokonttori)", fi: "Valtiokonttori" },
      title: {
        en: "Central government debt, GDP ratio, and budgetary debt interest expenses",
        fi: "Valtionvelka, BKT-suhde ja budjettivelan korkomenot",
      },
      tableOrEndpoint:
        "GET /central-government-debt/v1/debt-and-gdp & /interest-expenses",
      url: "https://api.tutkihallintoa.fi/central-government-debt/v1/debt-and-gdp?lang=en",
      fiscalYears: [2020, 2021, 2022, 2023, 2024, 2025, 2026],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Central government budgetary debt (nominal EUR) and realized interest expenses",
        fi: "Valtion budjettitalouden nimellinen velka (€) ja toteutuneet korkomenot",
      },
    },
    {
      id: "valtiokonttori-kuntatalous-httpa",
      agency: { en: "State Treasury (Valtiokonttori)", fi: "Valtiokonttori" },
      title: {
        en: "Wellbeing services county sector-specific financial statements (HTTPA)",
        fi: "Hyvinvointialueiden toimialakohtaiset tilinpäätöstiedot (HTTPA)",
      },
      tableOrEndpoint: "GET /rest/v1/json/dokumentti/{phase}/HTTPA/{ytunnus}/2025",
      url: "https://prodkuntarest.westeurope.cloudapp.azure.com/",
      fiscalYears: [2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Official county external operating expenditure, state funding, and annual result (AURA taxonomy)",
        fi: "Hyvinvointialueiden ulkoiset toimintakulut, valtion rahoitus ja tilikauden tulos (AURA-taksonomia)",
      },
    },
    {
      id: "valtiokonttori-kuntatalous-kktpa",
      agency: { en: "State Treasury (Valtiokonttori)", fi: "Valtiokonttori" },
      title: {
        en: "Audited standalone municipal financial statements (KKTPA) and service-category operating economy (KKTPP)",
        fi: "Kuntien tilintarkastetut tilinpäätöstiedot (KKTPA) ja palveluluokkakohtaiset käyttötaloustiedot (KKTPP)",
      },
      tableOrEndpoint:
        "GET /rest/v1/xbrl/dokumentti/{phase}/{KKTPA|KKTPP}/{ytunnus}/2025",
      url: "https://prodkuntarest.westeurope.cloudapp.azure.com/",
      fiscalYears: [2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Audited parent municipality standalone income statement, loan stock, and PA-2025-1 service classes",
        fi: "Peruskunnan tilintarkastettu tuloslaskelma, lainakanta ja PA-2025-1-palveluluokat",
      },
    },
    {
      id: "thl-sotkanet-valtiokonttori",
      agency: {
        en: "THL Sotkanet (source: State Treasury)",
        fi: "THL Sotkanet (lähde: Valtiokonttori)",
      },
      title: {
        en: "County healthcare, social care, audited surplus/deficit, and loan portfolio indicators (5954, 5955, 6083, 6086, 6089, 6100, 6102)",
        fi: "Hyvinvointialueiden terveydenhuollon, sosiaalihuollon, tilikauden tuloksen ja lainakannan indikaattorit (5954, 5955, 6083, 6086, 6089, 6100, 6102)",
      },
      tableOrEndpoint: "GET /rest/1.1/json?indicator=...&years=2025",
      url: "https://sotkanet.fi/sotkanet/en/index",
      fiscalYears: [2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "State Treasury verified county financial statement indicators (EUR)",
        fi: "Valtiokonttorin vahvistamat hyvinvointialueiden tilinpäätösindikaattorit (€)",
      },
    },
    {
      id: "suomifi-sbr-pa",
      agency: {
        en: "Digital and Population Data Services Agency / State Treasury",
        fi: "Digi- ja väestötietovirasto / Valtiokonttori",
      },
      title: {
        en: "Municipal services and tasks classification (PA-2025-1) & Accounting code set (MC-2025-1)",
        fi: "Kuntien palvelut ja tehtävät (PA-2025-1) ja kirjanpidon koodisto (MC-2025-1)",
      },
      tableOrEndpoint: "sbr-fi-code-lists / PA-2025-1 & MC-2025-1",
      url: "https://koodistot.suomi.fi/codescheme;registryCode=sbr-fi-code-lists;schemeCode=PA-2025-1",
      fiscalYears: [2025],
      retrievedAt: RETRIEVED_AT,
      accountingBasis: {
        en: "Official Finnish SBR/XBRL financial reporting taxonomy (Kunta-AURA)",
        fi: "Virallinen suomalainen SBR/XBRL-talousraportointitaksonomia (Kunta-AURA)",
      },
    },
  ];

  // Write all output JSON files cleanly
  const outputs: Array<[string, unknown]> = [
    ["overview.json", overview],
    ["tiers.json", tiers],
    ["state.json", [stateJurisdiction]],
    ["counties.json", counties],
    ["municipalities.json", municipalities],
    ["social-security.json", socialSecurity],
    ["sources.json", sources],
  ];

  for (const [filename, payload] of outputs) {
    const outPath = path.join(DATA_DIR, filename);
    fs.writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
    console.log(`Wrote ${outPath}`);
  }

  console.log("\n=== SUMMARY ===");
  console.log(
    `General Gov 2025 (S13 consolidated): Spending €${(overview.generalGovConsolidatedSpendingEur / 1e9).toFixed(2)}B, Revenue €${(overview.generalGovConsolidatedRevenueEur / 1e9).toFixed(2)}B, Balance €${(overview.generalGovBalanceEur / 1e9).toFixed(2)}B, EDP Debt €${(overview.generalGovEdpDebtEur / 1e9).toFixed(2)}B (${overview.generalGovEdpDebtPctGdp}% GDP)`,
  );
  console.log(
    `State 2025 actuals: Spending €${(stateActuals2025.totalSpendingEur / 1e9).toFixed(2)}B, Revenue €${(stateActuals2025.totalRevenueExclBorrowingEur / 1e9).toFixed(2)}B, Balance €${(stateActuals2025.fiscalBalanceEur / 1e9).toFixed(2)}B`,
  );
  console.log(
    `State 2026 budget:  Spending €${(stateBudget2026.totalSpendingEur / 1e9).toFixed(2)}B, Revenue €${(stateBudget2026.totalRevenueExclBorrowingEur / 1e9).toFixed(2)}B, Balance €${(stateBudget2026.fiscalBalanceEur / 1e9).toFixed(2)}B`,
  );
  console.log(`Counties: ${counties.length} entities (pop ${counties.reduce((s, c) => s + c.population, 0)})`);
  console.log(`Municipalities: ${municipalities.length} entities (pop ${municipalities.reduce((s, m) => s + m.population, 0)})`);
  console.log(`Social security funds: ${socialSecurity.length} entities`);
  console.log(`Sources: ${sources.length} official endpoints`);
}

main().catch((err) => {
  console.error("Data fetch failed:", err);
  process.exit(1);
});
