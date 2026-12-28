import { describe, expect, it } from "vitest";
import {
  ALL_JURISDICTIONS,
  TIER_ORDER,
  countyJurisdictions,
  formatEur,
  formatPerCapita,
  getJurisdictionById,
  getJurisdictionBySlug,
  getJurisdictionsByTier,
  getPeerRank,
  getSourceById,
  getTierSummary,
  municipalityJurisdictions,
  overview,
  socialSecurityJurisdictions,
  sources,
  stateJurisdictions,
  tiers,
  type BilingualText,
  type BreakdownItem,
  type BudgetSankey,
  type TierId,
} from "@/data";

const VALID_TIERS = new Set<TierId>([
  "state",
  "county",
  "municipality",
  "social_security",
]);

function expectBilingual(value: BilingualText, context: string) {
  expect(typeof value.en, `${context}.en type`).toBe("string");
  expect(typeof value.fi, `${context}.fi type`).toBe("string");
  expect(value.en.trim().length, `${context}.en non-empty`).toBeGreaterThan(0);
  expect(value.fi.trim().length, `${context}.fi non-empty`).toBeGreaterThan(0);
}

function expectFiniteNumber(value: unknown, context: string) {
  expect(typeof value, `${context} type`).toBe("number");
  expect(Number.isFinite(value), `${context} finite`).toBe(true);
}

function relativeDrift(actual: number, expected: number): number {
  if (expected === 0) return actual === 0 ? 0 : 1;
  return Math.abs(actual - expected) / Math.abs(expected);
}

function verifyBreakdown(
  items: BreakdownItem[],
  expectedTotalEur: number,
  population: number,
  context: string,
) {
  expect(items.length, `${context} non-empty`).toBeGreaterThan(0);
  let sumEur = 0;
  let sumPct = 0;
  for (const item of items) {
    expect(item.code.trim().length, `${context} item code`).toBeGreaterThan(0);
    expect(item.slug.trim().length, `${context} item slug`).toBeGreaterThan(0);
    expectBilingual(item.name, `${context}[${item.code}].name`);
    expectFiniteNumber(item.amountEur, `${context}[${item.code}].amountEur`);
    expect(
      item.amountEur,
      `${context}[${item.code}].amountEur strictly positive`,
    ).toBeGreaterThan(0);
    expectFiniteNumber(item.sharePct, `${context}[${item.code}].sharePct`);
    expectFiniteNumber(
      item.perCapitaEur,
      `${context}[${item.code}].perCapitaEur`,
    );
    expect(
      item.perCapitaEur,
      `${context}[${item.code}].perCapitaEur formula`,
    ).toBe(Math.round(item.amountEur / population) || 0);
    sumEur += item.amountEur;
    sumPct += item.sharePct;
  }
  expect(
    relativeDrift(sumEur, expectedTotalEur),
    `${context} sum (${sumEur}) reconciles with total (${expectedTotalEur})`,
  ).toBeLessThan(0.001);
  if (expectedTotalEur > 0) {
    expect(
      Math.abs(sumPct - 100),
      `${context} sharePct sum (${sumPct})`,
    ).toBeLessThan(0.5);
  }
}

function verifySankey(sankey: BudgetSankey, context: string) {
  expectFiniteNumber(sankey.totalRevenueEur, `${context}.totalRevenueEur`);
  expectFiniteNumber(sankey.totalSpendingEur, `${context}.totalSpendingEur`);
  expectFiniteNumber(sankey.fiscalBalanceEur, `${context}.fiscalBalanceEur`);
  expectFiniteNumber(sankey.scaleTotalEur, `${context}.scaleTotalEur`);
  expect(sankey.population).toBeGreaterThan(0);
  expect(sankey.fiscalBalanceEur).toBe(
    sankey.totalRevenueEur - sankey.totalSpendingEur,
  );
  expect(sankey.scaleTotalEur).toBe(
    Math.max(sankey.totalRevenueEur, sankey.totalSpendingEur),
  );

  const inflowSum = sankey.inflows.reduce((s, f) => s + f.amountEur, 0);
  const outflowSum = sankey.outflows.reduce((s, f) => s + f.amountEur, 0);
  expect(
    relativeDrift(inflowSum, sankey.scaleTotalEur),
    `${context} inflow sum`,
  ).toBeLessThan(0.0005);
  expect(
    relativeDrift(outflowSum, sankey.scaleTotalEur),
    `${context} outflow sum`,
  ).toBeLessThan(0.0005);

  for (const flow of [...sankey.inflows, ...sankey.outflows]) {
    expectBilingual(flow.name, `${context}.flow[${flow.id}].name`);
    expectFiniteNumber(flow.amountEur, `${context}.flow[${flow.id}].amountEur`);
    expect(flow.amountEur).toBeGreaterThanOrEqual(0);
    expect(flow.perCapitaEur).toBe(
      Math.round(flow.amountEur / sankey.population),
    );
  }
}

describe("FinlandSpends official dataset contract & reconciliation", () => {
  it("keeps Finland's 4 government tiers strictly defined and separated", () => {
    expect(tiers.map((t) => t.tier)).toEqual([...TIER_ORDER]);
    expect(stateJurisdictions.length).toBe(1);
    expect(countyJurisdictions.length).toBe(23);
    expect(municipalityJurisdictions.length).toBeGreaterThanOrEqual(30);
    expect(socialSecurityJurisdictions.length).toBe(2);

    for (const j of stateJurisdictions) expect(j.tier).toBe("state");
    for (const j of countyJurisdictions) expect(j.tier).toBe("county");
    for (const j of municipalityJurisdictions) {
      expect(j.tier).toBe("municipality");
    }
    for (const j of socialSecurityJurisdictions) {
      expect(j.tier).toBe("social_security");
    }

    const seenIds = new Set<string>();
    const seenTierSlugs = new Set<string>();
    for (const j of ALL_JURISDICTIONS) {
      expect(VALID_TIERS.has(j.tier)).toBe(true);
      expect(seenIds.has(j.id), `duplicate id ${j.id}`).toBe(false);
      seenIds.add(j.id);
      const ts = `${j.tier}:${j.slug}`;
      expect(seenTierSlugs.has(ts), `duplicate tier:slug ${ts}`).toBe(false);
      seenTierSlugs.add(ts);
      expect(getJurisdictionById(j.id)?.id).toBe(j.id);
      expect(getJurisdictionBySlug(j.tier, j.slug)?.id).toBe(j.id);
    }
  });

  it("includes all required Finnish municipalities and covers 100% of population across county areas", () => {
    const requiredMunicipalities = [
      "helsinki",
      "espoo",
      "tampere",
      "vantaa",
      "oulu",
      "turku",
      "jyvaskyla",
      "kuopio",
      "lahti",
      "pori",
      "kouvola",
      "joensuu",
      "lappeenranta",
      "hameenlinna",
      "vaasa",
      "seinajoki",
      "rovaniemi",
      "mikkeli",
      "porvoo",
      "kotka",
      "salo",
      "kokkola",
      "hyvinkaa",
      "lohja",
      "jarvenpaa",
      "nurmijarvi",
      "kirkkonummi",
      "tuusula",
      "kerava",
      "rauma",
    ];
    const muniSlugs = new Set(municipalityJurisdictions.map((m) => m.slug));
    for (const slug of requiredMunicipalities) {
      expect(muniSlugs.has(slug), `missing municipality ${slug}`).toBe(true);
    }

    // 21 wellbeing services counties + City of Helsinki + Åland = exact whole country population
    const countyPopSum = countyJurisdictions.reduce(
      (sum, c) => sum + c.population,
      0,
    );
    expect(countyPopSum).toBe(overview.population);
  });

  it("validates every jurisdiction's numbers, per-capita math, breakdowns, bilingual labels, and source links", () => {
    for (const j of ALL_JURISDICTIONS) {
      expectBilingual(j.name, `${j.id}.name`);
      expectBilingual(j.shortName, `${j.id}.shortName`);
      expectBilingual(j.accountingBasis, `${j.id}.accountingBasis`);

      expectFiniteNumber(j.population, `${j.id}.population`);
      expect(j.population, `${j.id}.population > 0`).toBeGreaterThan(0);

      expectFiniteNumber(j.totalSpendingEur, `${j.id}.totalSpendingEur`);
      expect(j.totalSpendingEur, `${j.id}.totalSpendingEur > 0`).toBeGreaterThan(
        0,
      );
      expectFiniteNumber(j.totalRevenueEur, `${j.id}.totalRevenueEur`);
      expect(j.totalRevenueEur, `${j.id}.totalRevenueEur >= 0`).toBeGreaterThanOrEqual(
        0,
      );
      expectFiniteNumber(j.fiscalBalanceEur, `${j.id}.fiscalBalanceEur`);

      expect(j.perCapitaEur, `${j.id}.perCapitaEur`).toBe(
        Math.round(j.totalSpendingEur / j.population),
      );
      expect(j.revenuePerCapitaEur, `${j.id}.revenuePerCapitaEur`).toBe(
        Math.round(j.totalRevenueEur / j.population),
      );
      expect(j.balancePerCapitaEur, `${j.id}.balancePerCapitaEur`).toBe(
        Math.round(j.fiscalBalanceEur / j.population),
      );

      if (j.annualMarginEur !== undefined) {
        expectFiniteNumber(j.annualMarginEur, `${j.id}.annualMarginEur`);
      }
      if (j.grossDebtEur !== undefined) {
        expectFiniteNumber(j.grossDebtEur, `${j.id}.grossDebtEur`);
        expect(j.grossDebtEur).toBeGreaterThanOrEqual(0);
      }
      if (j.debtInterestEur !== undefined) {
        expectFiniteNumber(j.debtInterestEur, `${j.id}.debtInterestEur`);
        expect(j.debtInterestEur).toBeGreaterThanOrEqual(0);
      }

      verifyBreakdown(
        j.spendingBreakdown,
        j.totalSpendingEur,
        j.population,
        `${j.id}.spendingBreakdown`,
      );
      verifyBreakdown(
        j.revenueBreakdown,
        j.totalRevenueEur,
        j.population,
        `${j.id}.revenueBreakdown`,
      );

      if (j.cofogBreakdown && j.cofogTotalEur !== undefined) {
        verifyBreakdown(
          j.cofogBreakdown,
          j.cofogTotalEur,
          j.population,
          `${j.id}.cofogBreakdown`,
        );
      }

      if (j.notes) {
        for (let i = 0; i < j.notes.length; i++) {
          expectBilingual(j.notes[i], `${j.id}.notes[${i}]`);
        }
      }

      expect(j.sourceIds.length, `${j.id}.sourceIds`).toBeGreaterThan(0);
      for (const sid of j.sourceIds) {
        expect(getSourceById(sid), `${j.id} unknown source ${sid}`).toBeDefined();
      }
    }
  });

  it("reconciles national overview, multi-year history (2020-2025), and State budget Sankey flows", () => {
    expect(overview.latestActualYear).toBe(2025);
    expect(overview.latestBudgetYear).toBe(2026);
    expect(overview.population).toBeGreaterThan(5_500_000);
    expect(overview.generalGovPerCapitaEur).toBe(
      Math.round(overview.generalGovConsolidatedSpendingEur / overview.population),
    );
    expect(overview.generalGovBalanceEur).toBe(
      overview.generalGovConsolidatedRevenueEur -
        overview.generalGovConsolidatedSpendingEur,
    );

    verifyBreakdown(
      overview.generalGovCofog,
      overview.generalGovConsolidatedSpendingEur,
      overview.population,
      "overview.generalGovCofog",
    );

    for (const [label, budg] of [
      ["stateActuals2025", overview.stateActuals2025],
      ["stateActuals2024", overview.stateActuals2024],
      ["stateBudget2026", overview.stateBudget2026],
    ] as const) {
      expect(budg.fiscalBalanceEur).toBe(
        budg.totalRevenueExclBorrowingEur - budg.totalSpendingEur,
      );
      verifyBreakdown(
        budg.ministries,
        budg.totalSpendingEur,
        budg.sankey.population,
        `${label}.ministries`,
      );
      verifyBreakdown(
        budg.revenues,
        budg.totalRevenueExclBorrowingEur,
        budg.sankey.population,
        `${label}.revenues`,
      );
      verifySankey(budg.sankey, `${label}.sankey`);
    }

    // Historical series reflects the 2023 sote reform discontinuity accurately
    expect(overview.history.length).toBeGreaterThanOrEqual(6);
    const y2022 = overview.history.find((h) => h.year === 2022);
    const y2023 = overview.history.find((h) => h.year === 2023);
    const y2025 = overview.history.find((h) => h.year === 2025);
    expect(y2022?.countiesSpendingEur).toBe(0);
    expect(y2023?.countiesSpendingEur).toBeGreaterThan(25_000_000_000);
    expect(y2025?.countiesSpendingEur).toBeGreaterThan(28_000_000_000);
    expect(y2022!.municipalitiesSpendingEur).toBeGreaterThan(
      y2023!.municipalitiesSpendingEur * 1.4,
    );
  });

  it("validates tier summaries, 2023 sote reform notes, same-tier peer ranking, and provenance registry", () => {
    for (const tier of TIER_ORDER) {
      const summary = getTierSummary(tier);
      expectBilingual(summary.name, `tier[${tier}].name`);
      expectBilingual(summary.shortName, `tier[${tier}].shortName`);
      expectBilingual(summary.description, `tier[${tier}].description`);
      expectBilingual(summary.accountingNote, `tier[${tier}].accountingNote`);
      expect(summary.entityCount).toBe(getJurisdictionsByTier(tier).length);
      expect(summary.esaPerCapitaEur).toBe(
        Math.round(summary.esaTotalSpendingEur / overview.population),
      );
      verifyBreakdown(
        summary.esaCofogBreakdown,
        summary.esaTotalSpendingEur,
        overview.population,
        `tier[${tier}].esaCofogBreakdown`,
      );
    }

    expect(getTierSummary("county").discontinuityNote).toBeDefined();
    expectBilingual(
      getTierSummary("county").discontinuityNote!,
      "tier[county].discontinuityNote",
    );
    expect(getTierSummary("municipality").discontinuityNote).toBeDefined();
    expectBilingual(
      getTierSummary("municipality").discontinuityNote!,
      "tier[municipality].discontinuityNote",
    );

    const helsinki = getJurisdictionBySlug("municipality", "helsinki")!;
    const helRank = getPeerRank(helsinki, "totalSpendingEur");
    expect(helRank.rank).toBe(1);
    expect(helRank.total).toBe(municipalityJurisdictions.length);

    expect(sources.length).toBeGreaterThanOrEqual(6);
    for (const src of sources) {
      expectBilingual(src.agency, `source[${src.id}].agency`);
      expectBilingual(src.title, `source[${src.id}].title`);
      expectBilingual(src.accountingBasis, `source[${src.id}].accountingBasis`);
      expect(src.url.startsWith("https://")).toBe(true);
      expect(src.fiscalYears.length).toBeGreaterThan(0);
      expect(Number.isNaN(Date.parse(src.retrievedAt))).toBe(false);
    }

    // Helsinki's separated sote division does not carry independent debt (debt sits on City of Helsinki)
    const helsinkiSote = getJurisdictionBySlug("county", "helsinki-sote")!;
    expect(helsinkiSote.grossDebtEur).toBeUndefined();
    expect(helsinkiSote.debtPerCapitaEur).toBeUndefined();

    // Formatters sanity check in both EN and FI
    expect(formatEur(89_400_000_000, "en")).toBe("€89.4B");
    expect(formatEur(161_770_000_000, "en")).toBe("€161.8B");
    expect(formatEur(6_422_000_000, "en")).toBe("€6.42B");
    expect(formatEur(89_400_000_000, "fi")).toContain("mrd. €");
    expect(formatEur(5_200, "fi")).toContain("tuh. €");
    expect(formatPerCapita(5200, "en")).toBe("€5,200/person");
    expect(formatPerCapita(5200, "en", { includeUnit: false })).toBe("€5,200");
    expect(formatPerCapita(5200, "fi")).toContain("€/as.");
    expect(formatPerCapita(5200, "fi", { includeUnit: false })).not.toContain(
      "€/as.",
    );
  });
});
