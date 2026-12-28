import { describe, expect, it } from "vitest";
import {
  ALL_JURISDICTIONS,
  TIER_ORDER,
  computeMedian,
  countyJurisdictions,
  getJurisdictionBySlug,
  getJurisdictionsByTier,
  getSourceById,
  getTierSummary,
  municipalityJurisdictions,
  overview,
  type BilingualText,
  type TierId,
} from "@/data";
import {
  ALL_OUTLIERS,
  OUTLIER_KIND_LABELS,
  getHomeFindings,
  getOutlierById,
  getOutliersByTier,
  getTierPerCapitaDistribution,
} from "@/data/outliers";
import { SEARCH_INDEX_STATS, searchSpending } from "@/data/search";
import {
  MUNICIPAL_TO_COUNTY,
  TAX_RATES_2025,
  calculateTaxReceipt,
  getCountyForMunicipality,
  getMunicipalityTaxInfo,
} from "@/data/tax";

function expectBilingual(value: BilingualText, context: string) {
  expect(typeof value.en, `${context}.en type`).toBe("string");
  expect(typeof value.fi, `${context}.fi type`).toBe("string");
  expect(value.en.trim().length, `${context}.en non-empty`).toBeGreaterThan(0);
  expect(value.fi.trim().length, `${context}.fi non-empty`).toBeGreaterThan(0);
}

describe("Same-tier fiscal outliers engine (src/data/outliers.ts)", () => {
  it("enforces strict 4-tier isolation, URL-safe IDs, valid sources, and EN/FI completeness on every outlier", () => {
    expect(ALL_OUTLIERS.length).toBeGreaterThanOrEqual(25);

    const seenIds = new Set<string>();
    for (const outlier of ALL_OUTLIERS) {
      expect(outlier.id, `URL-safe slug: ${outlier.id}`).toMatch(
        /^[a-z0-9-]+$/,
      );
      expect(seenIds.has(outlier.id), `duplicate id ${outlier.id}`).toBe(false);
      seenIds.add(outlier.id);

      expect(getOutlierById(outlier.id)?.id).toBe(outlier.id);
      expect(OUTLIER_KIND_LABELS[outlier.kind]).toBeDefined();
      expect(["high", "medium", "low"]).toContain(outlier.severity);
      expect(Number.isFinite(outlier.score)).toBe(true);

      // Jurisdiction MUST exist strictly inside outlier.tier
      const target = getJurisdictionBySlug(
        outlier.tier,
        outlier.jurisdictionSlug,
      );
      expect(
        target,
        `jurisdiction ${outlier.tier}:${outlier.jurisdictionSlug} missing`,
      ).toBeDefined();
      expect(target!.tier).toBe(outlier.tier);

      // Compare peers MUST stay strictly inside outlier.tier (ZERO cross-tier mixing!)
      expect(outlier.compareIds.length).toBeGreaterThan(0);
      expect(new Set(outlier.compareIds).size).toBe(outlier.compareIds.length);
      expect(outlier.compareIds).toContain(outlier.jurisdictionSlug);
      for (const peerSlug of outlier.compareIds) {
        const peer = getJurisdictionBySlug(outlier.tier, peerSlug);
        expect(
          peer,
          `outlier ${outlier.id} compare peer ${peerSlug} must belong to tier ${outlier.tier}`,
        ).toBeDefined();
        expect(peer!.tier).toBe(outlier.tier);
      }

      // Bilingual parity
      expectBilingual(outlier.title, `${outlier.id}.title`);
      expectBilingual(outlier.summary, `${outlier.id}.summary`);
      expectBilingual(outlier.caveat, `${outlier.id}.caveat`);
      expectBilingual(outlier.metricLabel, `${outlier.id}.metricLabel`);
      expectBilingual(outlier.metricFormatted, `${outlier.id}.metricFormatted`);

      // Valid official source citations
      expect(outlier.sourceIds.length).toBeGreaterThan(0);
      for (const sid of outlier.sourceIds) {
        expect(
          getSourceById(sid),
          `${outlier.id} references unknown source ${sid}`,
        ).toBeDefined();
      }
    }

    expect(getOutlierById("does-not-exist")).toBeUndefined();
    for (const tier of TIER_ORDER) {
      const tierList = getOutliersByTier(tier);
      expect(tierList.length, `tier ${tier} has outliers`).toBeGreaterThan(0);
      for (const o of tierList) {
        expect(o.tier).toBe(tier);
      }
    }
    expect(getOutliersByTier().length).toBe(ALL_OUTLIERS.length);
  });

  it("reconciles exact peer medians, IQR spreads, all 6 deficit counties, Helsinki HVA90 note, State history, and Social Security divergence", () => {
    // 1. Counties: exact €5,382 peer median across all 23 county areas
    const countyDist = getTierPerCapitaDistribution("county");
    expect(countyDist.count).toBe(23);
    expect(countyDist.median).toBe(5382);
    expect(countyDist.median).toBe(getTierSummary("county").medianPerCapitaEur);
    expect(countyDist.iqr).toBe(countyDist.q3 - countyDist.q1);

    const southSavo = getOutlierById("county-per-capita-high-south-savo");
    expect(southSavo).toBeDefined();
    expect(southSavo!.metricValueEur).toBe(7082);
    expect(southSavo!.peerMedianEur).toBe(5382);
    expect(southSavo!.deltaPct).toBeCloseTo(
      ((7082 - 5382) / 5382) * 100,
      1,
    );

    const westUusimaa = getOutlierById("county-per-capita-low-west-uusimaa");
    expect(westUusimaa).toBeDefined();
    expect(westUusimaa!.metricValueEur).toBe(3961);
    expect(westUusimaa!.peerMedianEur).toBe(5382);
    expect(westUusimaa!.deltaPct).toBeCloseTo(
      ((3961 - 5382) / 5382) * 100,
      1,
    );

    // All 6 real 2025 deficit counties are captured
    const realDeficitCounties = countyJurisdictions
      .filter((c) => c.fiscalBalanceEur < 0)
      .map((c) => c.slug)
      .sort();
    expect(realDeficitCounties.length).toBe(6);
    const deficitCountyOutliers = getOutliersByTier("county")
      .filter((o) => o.kind === "deficit_pressure")
      .map((o) => o.jurisdictionSlug)
      .sort();
    expect(deficitCountyOutliers).toEqual(realDeficitCounties);

    // Accumulated deficit from officialSubmetrics is surfaced
    const cfAcc = getOutlierById("county-accumulated-deficit-central-finland");
    expect(cfAcc).toBeDefined();
    expect(cfAcc!.metricValueEur).toBeLessThan(-1000);

    // 2. Municipalities: exact €3,600 peer median across all 35 cities
    const muniDist = getTierPerCapitaDistribution("municipality");
    expect(muniDist.count).toBe(35);
    expect(muniDist.median).toBe(3600);
    expect(muniDist.median).toBe(
      getTierSummary("municipality").medianPerCapitaEur,
    );

    const helsinkiHigh = getOutlierById("municipality-per-capita-high-helsinki");
    expect(helsinkiHigh).toBeDefined();
    expect(helsinkiHigh!.metricValueEur).toBe(4704);
    expect(helsinkiHigh!.peerMedianEur).toBe(3600);
    expect(helsinkiHigh!.deltaPct).toBeCloseTo(
      ((4704 - 3600) / 3600) * 100,
      1,
    );
    expect(helsinkiHigh!.summary.en).toContain("HVA90");
    expect(helsinkiHigh!.summary.fi).toContain("HVA90");

    const vantaaDef = getOutlierById("municipality-deficit-vantaa");
    expect(vantaaDef).toBeDefined();
    expect(vantaaDef!.metricValueEur).toBe(-326);

    // Functional share outliers stay strictly inside municipality tier
    const funcOutliers = getOutliersByTier("municipality").filter(
      (o) => o.kind === "function_share_outlier",
    );
    expect(funcOutliers.length).toBeGreaterThanOrEqual(2);

    // 3. State & History
    const debtSurge = getOutlierById("state-debt-gdp-surge-2020-2025");
    expect(debtSurge?.metricValuePct).toBe(overview.generalGovEdpDebtPctGdp);
    const interestJump = getOutlierById("state-debt-interest-jump-2020-2025");
    expect(interestJump?.metricValueEur).toBe(
      overview.stateActuals2025.debtInterestEur,
    );
    const stateDeficit = getOutlierById("state-structural-deficit-2025");
    expect(stateDeficit?.metricValueEur).toBe(
      overview.stateActuals2025.fiscalBalanceEur,
    );
    const soteShift = getOutlierById("state-sote-reform-shift-2023");
    expect(soteShift).toBeDefined();
    expect(soteShift!.summary.en).toContain("S13131");
    expect(soteShift!.summary.en).toContain("S13132");

    // 4. Social Security
    const pensionSurplus = getOutlierById("social-pensions-surplus-2025");
    const kelaDeficit = getOutlierById("social-kela-deficit-2025");
    expect(pensionSurplus?.metricValueEur).toBeGreaterThan(2_000_000_000);
    expect(kelaDeficit?.metricValueEur).toBeLessThan(-500_000_000);

    // 5. Home Findings spans all 4 tiers without duplicates
    const findings = getHomeFindings(5);
    expect(findings.length).toBe(5);
    expect(new Set(findings.map((f) => f.id)).size).toBe(5);
    const findingTiers = new Set<TierId>(findings.map((f) => f.tier));
    expect(findingTiers).toEqual(new Set<TierId>(TIER_ORDER));
    expect(getHomeFindings(0)).toEqual([]);
  });
});

describe("Real 2025 Finnish taxpayer receipt engine (src/data/tax.ts)", () => {
  it("maps all 35/35 municipalities to official 2025 municipal tax rates and exact wellbeing services counties", () => {
    expect(municipalityJurisdictions.length).toBe(35);
    expect(TAX_RATES_2025.municipalities.length).toBe(35);
    expect(Object.keys(MUNICIPAL_TO_COUNTY).length).toBe(35);
    expect(TAX_RATES_2025.fiscalYear).toBe(2025);
    expect(TAX_RATES_2025.stateIncomeTaxBrackets.length).toBe(6);

    for (const m of municipalityJurisdictions) {
      const taxInfo = getMunicipalityTaxInfo(m.slug);
      expect(taxInfo, `missing 2025 tax rate for ${m.slug}`).toBeDefined();
      expect(taxInfo!.municipalTaxRatePct).toBeGreaterThanOrEqual(4.5);
      expect(taxInfo!.municipalTaxRatePct).toBeLessThanOrEqual(11.5);

      const countySlug = MUNICIPAL_TO_COUNTY[m.slug];
      expect(countySlug, `missing county map for ${m.slug}`).toBeDefined();
      const county = getCountyForMunicipality(m.slug);
      expect(county, `invalid county slug ${countySlug} for ${m.slug}`).toBeDefined();
      expect(county!.tier).toBe("county");
      expect(county!.slug).toBe(countySlug);
    }

    // Verify official 2025 Finlex 648/2024 rates & StatFin county correspondence
    expect(getMunicipalityTaxInfo("helsinki")?.municipalTaxRatePct).toBe(5.3);
    expect(MUNICIPAL_TO_COUNTY.helsinki).toBe("helsinki-sote");
    expect(getMunicipalityTaxInfo("espoo")?.municipalTaxRatePct).toBe(5.3);
    expect(MUNICIPAL_TO_COUNTY.espoo).toBe("west-uusimaa");
    expect(getMunicipalityTaxInfo("tampere")?.municipalTaxRatePct).toBe(7.6);
    expect(MUNICIPAL_TO_COUNTY.tampere).toBe("pirkanmaa");
    expect(getMunicipalityTaxInfo("vantaa")?.municipalTaxRatePct).toBe(6.4);
    expect(MUNICIPAL_TO_COUNTY.vantaa).toBe("vantaa-and-kerava");
    expect(getMunicipalityTaxInfo("oulu")?.municipalTaxRatePct).toBe(8.1);
    expect(MUNICIPAL_TO_COUNTY.oulu).toBe("north-ostrobothnia");
    expect(getMunicipalityTaxInfo("turku")?.municipalTaxRatePct).toBe(7.1);
    expect(MUNICIPAL_TO_COUNTY.turku).toBe("southwest-finland");
    expect(getMunicipalityTaxInfo("mikkeli")?.municipalTaxRatePct).toBe(9.4);
    expect(MUNICIPAL_TO_COUNTY.mikkeli).toBe("south-savo");

    // All tax source IDs exist in data/sources.json with https:// URLs
    expect(TAX_RATES_2025.sourceIds.length).toBeGreaterThanOrEqual(6);
    for (const sid of TAX_RATES_2025.sourceIds) {
      const src = getSourceById(sid);
      expect(src, `missing tax source ${sid}`).toBeDefined();
      expect(src!.url.startsWith("https://")).toBe(true);
    }
  });

  it("handles €0, €30k, €50k, €100k, and €200k boundary cases with exact reconciliation across all 4 tiers", () => {
    // €0 boundary: strictly zero without NaN
    const zero = calculateTaxReceipt({
      grossIncomeEur: 0,
      municipalitySlug: "helsinki",
    });
    expect(zero.grossIncomeEur).toBe(0);
    expect(zero.netTakeHomeEur).toBe(0);
    expect(zero.effectiveDirectTaxRatePct).toBe(0);
    expect(zero.effectiveTotalTaxRatePct).toBe(0);
    expect(zero.marginalTaxRatePct).toBe(0);
    expect(zero.summary.totalDirectTaxesAndContributionsEur).toBe(0);
    expect(zero.summary.totalWithVatEur).toBe(0);
    expect(zero.summary.countyStateFundedShareEur).toBe(0);
    expect(zero.stateMinistries.length).toBe(15);
    expect(zero.stateMinistries.every((m) => m.amountEur === 0)).toBe(true);

    const incomes = [30_000, 50_000, 100_000, 200_000];
    let prevTotalDirect = 0;
    let prevEffectivePct = 0;

    for (const income of incomes) {
      const r = calculateTaxReceipt({
        grossIncomeEur: income,
        municipalitySlug: "tampere",
      });

      expect(r.fiscalYear).toBe(2025);
      expect(r.municipalitySlug).toBe("tampere");
      expect(r.countySlug).toBe("pirkanmaa");
      expect(r.countyServices.stateFunded).toBe(true);
      expectBilingual(r.countyServices.fundingNote, `countyNote-${income}`);
      expectBilingual(r.vatMethodologyNote, `vatNote-${income}`);

      // Exact internal reconciliation
      expect(r.summary.socialSecurityTotalEur).toBe(
        r.summary.pensionContributionEur +
          r.summary.unemploymentContributionEur +
          r.summary.healthInsuranceMedicalEur +
          r.summary.healthInsuranceDailyEur,
      );
      expect(r.summary.totalDirectTaxesAndContributionsEur).toBe(
        r.summary.stateIncomeTaxEur +
          r.summary.yleTaxEur +
          r.summary.municipalityTaxEur +
          r.summary.churchTaxEur +
          r.summary.socialSecurityTotalEur,
      );
      expect(r.summary.stateTotalEur).toBe(
        r.summary.stateIncomeTaxEur +
          r.summary.yleTaxEur +
          r.summary.estimatedVatEur,
      );
      expect(r.summary.totalWithVatEur).toBe(
        r.summary.totalDirectTaxesAndContributionsEur +
          r.summary.estimatedVatEur,
      );
      expect(r.netTakeHomeEur).toBe(
        income - r.summary.totalDirectTaxesAndContributionsEur,
      );
      expect(r.summary.countyStateFundedShareEur).toBeLessThanOrEqual(
        r.summary.stateTotalEur,
      );

      // Exact euro sums on every tier allocation breakdown
      expect(r.stateMinistries.length).toBe(15);
      expect(
        r.stateMinistries.reduce((s, x) => s + x.amountEur, 0),
      ).toBe(r.summary.stateTotalEur);
      expect(
        r.municipalityFunctions.reduce((s, x) => s + x.amountEur, 0),
      ).toBe(r.summary.municipalityTaxEur);
      expect(
        r.countyServices.breakdown.reduce((s, x) => s + x.amountEur, 0),
      ).toBe(r.summary.countyStateFundedShareEur);
      expect(
        r.socialSecurityBreakdown.reduce((s, x) => s + x.amountEur, 0),
      ).toBe(r.summary.socialSecurityTotalEur);

      // Strict progressive monotonicity
      expect(r.summary.totalDirectTaxesAndContributionsEur).toBeGreaterThan(
        prevTotalDirect,
      );
      expect(r.effectiveDirectTaxRatePct).toBeGreaterThan(prevEffectivePct);
      prevTotalDirect = r.summary.totalDirectTaxesAndContributionsEur;
      prevEffectivePct = r.effectiveDirectTaxRatePct;
    }

    // Calibrated against Veronmaksajat 2025 statutory benchmarks (Tampere 7.6% + church)
    const bench30 = calculateTaxReceipt({
      grossIncomeEur: 30_000,
      municipalitySlug: "tampere",
      includeChurchTax: true,
    });
    expect(bench30.effectiveDirectTaxRatePct).toBeGreaterThanOrEqual(19.0);
    expect(bench30.effectiveDirectTaxRatePct).toBeLessThanOrEqual(21.0);

    const bench50 = calculateTaxReceipt({
      grossIncomeEur: 50_000,
      municipalitySlug: "tampere",
      includeChurchTax: true,
    });
    expect(bench50.effectiveDirectTaxRatePct).toBeGreaterThanOrEqual(29.0);
    expect(bench50.effectiveDirectTaxRatePct).toBeLessThanOrEqual(31.5);
    expect(bench50.marginalTaxRatePct).toBeGreaterThanOrEqual(47.5);
    expect(bench50.marginalTaxRatePct).toBeLessThanOrEqual(50.0);

    // Municipal tax rate sensitivity at €50k
    const hel50 = calculateTaxReceipt({
      grossIncomeEur: 50_000,
      municipalitySlug: "helsinki",
    });
    const tre50 = calculateTaxReceipt({
      grossIncomeEur: 50_000,
      municipalitySlug: "tampere",
    });
    const mik50 = calculateTaxReceipt({
      grossIncomeEur: 50_000,
      municipalitySlug: "mikkeli",
    });
    expect(hel50.summary.municipalityTaxEur).toBeLessThan(
      tre50.summary.municipalityTaxEur,
    );
    expect(tre50.summary.municipalityTaxEur).toBeLessThan(
      mik50.summary.municipalityTaxEur,
    );

    // Age group statutory TyEL (53-62 higher) & senior 65+ (0 unemployment, higher credit cap)
    const age55 = calculateTaxReceipt({
      grossIncomeEur: 50_000,
      municipalitySlug: "helsinki",
      ageGroup: "53-62",
    });
    expect(age55.summary.pensionContributionEur).toBeGreaterThan(
      hel50.summary.pensionContributionEur,
    );
    const age66 = calculateTaxReceipt({
      grossIncomeEur: 50_000,
      municipalitySlug: "helsinki",
      ageGroup: "65+",
    });
    expect(age66.summary.unemploymentContributionEur).toBe(0);
    expect(age66.deductions.earnedIncomeCreditEur).toBeGreaterThan(
      hel50.deductions.earnedIncomeCreditEur,
    );

    // Optional VAT toggle & invalid municipality error
    const noVat = calculateTaxReceipt({
      grossIncomeEur: 50_000,
      municipalitySlug: "helsinki",
      includeEstimatedVat: false,
    });
    expect(noVat.summary.estimatedVatEur).toBe(0);
    expect(noVat.summary.totalWithVatEur).toBe(
      noVat.summary.totalDirectTaxesAndContributionsEur,
    );
    expect(() =>
      calculateTaxReceipt({
        grossIncomeEur: 50_000,
        municipalitySlug: "not-a-real-city",
      }),
    ).toThrow(/Unknown municipality slug/);
  });
});

describe("Unified bilingual search index (src/data/search.ts)", () => {
  it("indexes all 61 jurisdictions, 15 ministries, 10 COFOG functions, service categories, and all outliers", () => {
    expect(SEARCH_INDEX_STATS.jurisdictions).toBe(ALL_JURISDICTIONS.length);
    expect(SEARCH_INDEX_STATS.ministries).toBe(15);
    expect(SEARCH_INDEX_STATS.cofog).toBe(10);
    expect(SEARCH_INDEX_STATS.categories).toBeGreaterThanOrEqual(8);
    expect(SEARCH_INDEX_STATS.outliers).toBe(ALL_OUTLIERS.length);
    expect(SEARCH_INDEX_STATS.total).toBe(
      SEARCH_INDEX_STATS.jurisdictions +
        SEARCH_INDEX_STATS.ministries +
        SEARCH_INDEX_STATS.cofog +
        SEARCH_INDEX_STATS.categories +
        SEARCH_INDEX_STATS.outliers,
    );
  });

  it("matches EN and FI queries (including Finnish diacritics) and honors tier, kind, and limit filters", () => {
    // English jurisdiction & ministry queries
    const helRes = searchSpending("Helsinki");
    expect(helRes.length).toBeGreaterThan(0);
    expect(helRes[0].slug).toBe("helsinki");

    const defRes = searchSpending("Defence", { kind: "ministry" });
    expect(defRes.length).toBeGreaterThan(0);
    expect(defRes[0].slug).toBe("defence");
    expect(defRes[0].code).toBe("27");

    // Finnish queries with and without diacritics
    const puolustus = searchSpending("Puolustusministeriö", {
      kind: "ministry",
    });
    expect(puolustus[0]?.slug).toBe("defence");

    const jyvWithDia = searchSpending("Jyväskylä", { kind: "jurisdiction" });
    const jyvNoDia = searchSpending("jyvaskyla", { kind: "jurisdiction" });
    expect(jyvWithDia[0]?.slug).toBe("jyvaskyla");
    expect(jyvNoDia[0]?.slug).toBe("jyvaskyla");

    const paijat = searchSpending("paijat hame", { tier: "county" });
    expect(paijat.some((r) => r.slug === "paijat-hame")).toBe(true);

    // Bilingual outlier & social-security queries
    const alijaama = searchSpending("alijäämä", { kind: "outlier" });
    expect(alijaama.length).toBeGreaterThan(0);
    expect(alijaama.every((r) => r.kind === "outlier")).toBe(true);

    const kela = searchSpending("Kela", { tier: "social_security" });
    expect(kela.some((r) => r.slug === "kela-and-other-funds")).toBe(true);

    // Tier isolation & limit
    const countyOnly = searchSpending("sote", { tier: "county", limit: 5 });
    expect(countyOnly.length).toBeGreaterThan(0);
    expect(countyOnly.length).toBeLessThanOrEqual(5);
    expect(countyOnly.every((r) => r.tier === "county")).toBe(true);

    // Empty query returns ranked suggestions; nonsense returns empty array
    const defaults = searchSpending("", { limit: 6 });
    expect(defaults.length).toBe(6);
    expect(searchSpending("zzzz-nonexistent-query-12345")).toEqual([]);

    // Sanity check tier peer medians align with getJurisdictionsByTier
    for (const tier of ["county", "municipality"] as const) {
      const peers = getJurisdictionsByTier(tier);
      expect(computeMedian(peers.map((p) => p.perCapitaEur))).toBe(
        getTierPerCapitaDistribution(tier).median,
      );
    }
  });
});
