import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALL_JURISDICTIONS,
  TIER_ORDER,
  getJurisdictionBySlug,
  overview,
} from "@/data";
import { ALL_OUTLIERS, getOutliersByTier } from "@/data/outliers";
import { calculateTaxReceipt } from "@/data/tax";
import { MESSAGES_EN, MESSAGES_FI, t, type MessageKey } from "@/i18n/messages";
import {
  buildAtlasCsv,
  buildBudgetDetailCsv,
  buildCsv,
  buildOutliersCsv,
  buildSankeyCsv,
  buildStateYearsCompareCsv,
  buildTaxReceiptCsv,
  escapeCsvCell,
} from "@/lib/csv";
import { COMPARE_PRESETS, DEFAULT_COMPARE_SLUGS } from "@/lib/presets";
import {
  DEFAULT_TAX_CITY_SLUG,
  DEFAULT_TAX_INCOME_EUR,
  MAX_COMPARE_PEERS,
  MAX_TAX_INCOME_EUR,
  buildAbsoluteCompareUrl,
  buildCompareWithPeersPath,
  buildEmbedBudgetPath,
  buildEmbedIframeCode,
  buildEmbedOutlierPath,
  buildIframeSnippet,
  buildLeadsPath,
  buildSearchPath,
  buildTaxPath,
  parseCompareSearch,
  parseLeadsSearch,
  parseRoute,
  parseSearchParams,
  parseTaxSearch,
  switchLocaleHref,
} from "@/lib/router";
import {
  computeDivergingBar,
  computeMaxAbs,
  computePositiveBarPct,
  layoutSankeyBank,
  sankeyCenterLinePath,
  sankeyRibbonPath,
} from "@/lib/scales";

describe("EN + FI i18n parity", () => {
  it("has 100% key parity and non-empty translations in both EN and FI", () => {
    const enKeys = Object.keys(MESSAGES_EN).sort();
    const fiKeys = Object.keys(MESSAGES_FI).sort();
    expect(fiKeys).toEqual(enKeys);

    for (const key of enKeys as MessageKey[]) {
      expect(MESSAGES_EN[key].trim().length, `EN missing: ${key}`).toBeGreaterThan(0);
      expect(MESSAGES_FI[key].trim().length, `FI missing: ${key}`).toBeGreaterThan(0);
      expect(t("en", key)).toBe(MESSAGES_EN[key]);
      expect(t("fi", key)).toBe(MESSAGES_FI[key]);
    }
  });

  it("uses accurate Finnish public-finance terminology across all v2 pages", () => {
    expect(t("fi", "tierState")).toBe("Valtio");
    expect(t("fi", "tierCounty")).toBe("Hyvinvointialueet");
    expect(t("fi", "tierMunicipality")).toBe("Kunnat");
    expect(t("fi", "tierSocialSecurity")).toBe("Sosiaaliturvarahastot");
    expect(t("fi", "colPerPerson")).toBe("€/asukas");
    expect(t("fi", "kpiDeficit")).toBe("Alijäämä");
    expect(t("fi", "kpiSurplus")).toBe("Ylijäämä");
    expect(t("fi", "kpiGrossDebt")).toContain("velka");
    expect(t("fi", "navOutliers")).toBe("Poikkeamat");
    expect(t("fi", "navCompare")).toBe("Vertaile");
    expect(t("fi", "navTax")).toBe("Verokuitti");
    expect(t("fi", "navSearch")).toBe("Haku");
    expect(t("fi", "navMethodology")).toBe("Menetelmät");
    expect(t("fi", "taxCountyStateFundedBadge")).toBe("Valtion rahoittama");
  });
});

describe("Route parsing and locale switching", () => {
  it("parses every valid v2 route across EN and FI", () => {
    expect(parseRoute("/")).toEqual({ kind: "root-redirect" });
    expect(parseRoute("/en")).toEqual({ kind: "home", locale: "en" });
    expect(parseRoute("/fi/")).toEqual({ kind: "home", locale: "fi" });
    expect(parseRoute("/en/leads")).toEqual({ kind: "leads", locale: "en" });
    expect(parseRoute("/fi/leads/")).toEqual({ kind: "leads", locale: "fi" });
    expect(parseRoute("/en/tax")).toEqual({ kind: "tax", locale: "en" });
    expect(parseRoute("/fi/tax/")).toEqual({ kind: "tax", locale: "fi" });
    expect(parseRoute("/en/search")).toEqual({ kind: "search", locale: "en" });
    expect(parseRoute("/fi/search/")).toEqual({ kind: "search", locale: "fi" });
    expect(parseRoute("/en/compare")).toEqual({ kind: "compare", locale: "en" });
    expect(parseRoute("/fi/compare/")).toEqual({ kind: "compare", locale: "fi" });
    expect(parseRoute("/en/embed/compare")).toEqual({
      kind: "embed-compare",
      locale: "en",
    });
    expect(parseRoute("/fi/embed/compare")).toEqual({
      kind: "embed-compare",
      locale: "fi",
    });
    expect(parseRoute("/en/embed/outlier")).toEqual({
      kind: "embed-outlier",
      locale: "en",
    });
    expect(parseRoute("/fi/embed/outlier")).toEqual({
      kind: "embed-outlier",
      locale: "fi",
    });
    expect(parseRoute("/en/embed/budget")).toEqual({
      kind: "embed-budget",
      locale: "en",
    });
    expect(parseRoute("/fi/embed/budget")).toEqual({
      kind: "embed-budget",
      locale: "fi",
    });
    expect(parseRoute("/en/methodology")).toEqual({
      kind: "methodology",
      locale: "en",
    });
    expect(parseRoute("/fi/methodology")).toEqual({
      kind: "methodology",
      locale: "fi",
    });
  });

  it("resolves all 61 official jurisdictions under /{locale}/budget/:slug", () => {
    expect(ALL_JURISDICTIONS.length).toBe(61);
    for (const j of ALL_JURISDICTIONS) {
      for (const locale of ["en", "fi"] as const) {
        const parsed = parseRoute(`/${locale}/budget/${j.slug}`);
        expect(parsed.kind).toBe("budget");
        if (parsed.kind === "budget") {
          expect(parsed.locale).toBe(locale);
          expect(parsed.jurisdiction.id).toBe(j.id);
        }
      }
    }
  });

  it("routes unknown paths, invalid locales, and unknown slugs to not-found", () => {
    expect(parseRoute("/sv").kind).toBe("not-found");
    expect(parseRoute("/en/does-not-exist").kind).toBe("not-found");
    expect(parseRoute("/fi/budget/not-a-real-city").kind).toBe("not-found");
    expect(parseRoute("/en/budget/pirkanmaa/extra").kind).toBe("not-found");
    expect(parseRoute("/en/embed/other").kind).toBe("not-found");
    expect(parseRoute("/en/leads/extra").kind).toBe("not-found");
    expect(parseRoute("/en/tax/extra").kind).toBe("not-found");

    const fiNotFound = parseRoute("/fi/unknown-page");
    expect(fiNotFound.kind).toBe("not-found");
    if (fiNotFound.kind === "not-found") {
      expect(fiNotFound.locale).toBe("fi");
    }
  });

  it("preserves route, query string, and hash when switching locale", () => {
    expect(
      switchLocaleHref("/en/compare", "?tier=county&ids=pirkanmaa,lapland", "fi"),
    ).toBe("/fi/compare?tier=county&ids=pirkanmaa,lapland");
    expect(
      switchLocaleHref(
        "/en/leads",
        "?tier=county",
        "fi",
        "#county-deficit-central-finland",
      ),
    ).toBe("/fi/leads?tier=county#county-deficit-central-finland");
    expect(
      switchLocaleHref("/en/tax", "?income=50000&city=tampere", "fi"),
    ).toBe("/fi/tax?income=50000&city=tampere");
    expect(switchLocaleHref("/fi/search", "?q=helsinki&tier=municipality", "en")).toBe(
      "/en/search?q=helsinki&tier=municipality",
    );
    expect(
      switchLocaleHref(
        "/en/embed/outlier",
        "?id=county-deficit-central-finland",
        "fi",
      ),
    ).toBe("/fi/embed/outlier?id=county-deficit-central-finland");
    expect(switchLocaleHref("/en/embed/budget", "?slug=helsinki", "fi")).toBe(
      "/fi/embed/budget?slug=helsinki",
    );
    expect(switchLocaleHref("/fi/budget/helsinki", "", "en")).toBe(
      "/en/budget/helsinki",
    );
    expect(switchLocaleHref("/en/methodology", "", "fi")).toBe(
      "/fi/methodology",
    );
    expect(switchLocaleHref("/en/unknown", "", "fi")).toBe("/fi");
  });
});

describe("Tax, Leads, Search query parsing & Share/Embed URL builders", () => {
  it("parses and normalizes Tax receipt URL parameters safely", () => {
    expect(parseTaxSearch("")).toEqual({
      incomeEur: DEFAULT_TAX_INCOME_EUR,
      citySlug: DEFAULT_TAX_CITY_SLUG,
      ageGroup: "under53",
      includeChurchTax: false,
      includeEstimatedVat: true,
    });

    expect(
      parseTaxSearch("?income=50000&city=tampere&age=53-62&church=1&vat=0"),
    ).toEqual({
      incomeEur: 50_000,
      citySlug: "tampere",
      ageGroup: "53-62",
      includeChurchTax: true,
      includeEstimatedVat: false,
    });

    // Accepts API alias params & clamps extreme/invalid values
    expect(
      parseTaxSearch(
        "?income=999999999&municipality=mikkeli&ageGroup=63plus",
      ),
    ).toEqual({
      incomeEur: MAX_TAX_INCOME_EUR,
      citySlug: "mikkeli",
      ageGroup: "65+",
      includeChurchTax: false,
      includeEstimatedVat: true,
    });

    expect(
      parseTaxSearch("?income=-500&city=not-a-city&ageGroup=53to62"),
    ).toEqual({
      incomeEur: 0,
      citySlug: DEFAULT_TAX_CITY_SLUG,
      ageGroup: "53-62",
      includeChurchTax: false,
      includeEstimatedVat: true,
    });

    expect(
      buildTaxPath("fi", {
        incomeEur: 60_000,
        citySlug: "tampere",
        ageGroup: "53-62",
        includeChurchTax: true,
        includeEstimatedVat: false,
      }),
    ).toBe("/fi/tax?income=60000&city=tampere&age=53-62&church=1&vat=0");
  });

  it("parses Leads hash/query selection & Search filters accurately", () => {
    expect(
      parseLeadsSearch("?tier=county&severity=high&kind=deficit_pressure", "#county-deficit-central-finland"),
    ).toEqual({
      selectedId: "county-deficit-central-finland",
      tier: "county",
      severity: "high",
      kind: "deficit_pressure",
    });

    expect(parseLeadsSearch("?id=municipality-deficit-vantaa", "")).toEqual({
      selectedId: "municipality-deficit-vantaa",
      tier: "all",
      severity: "all",
      kind: "all",
    });

    expect(
      parseSearchParams("?q=puolustus&tier=state&kind=ministry"),
    ).toEqual({
      query: "puolustus",
      tier: "state",
      kind: "ministry",
    });

    expect(
      buildSearchPath("en", { query: "Helsinki", tier: "municipality", kind: "jurisdiction" }),
    ).toBe("/en/search?q=Helsinki&tier=municipality&kind=jurisdiction");
  });

  it("builds valid share paths and journalist iframe embeds for outliers and budgets", () => {
    expect(buildLeadsPath("en", "county-deficit-central-finland")).toBe(
      "/en/leads#county-deficit-central-finland",
    );

    const outlierEmbed = buildEmbedOutlierPath(
      "fi",
      "county-deficit-central-finland",
    );
    expect(outlierEmbed).toBe(
      "/fi/embed/outlier?id=county-deficit-central-finland",
    );

    const budgetEmbed = buildEmbedBudgetPath("en", "helsinki");
    expect(budgetEmbed).toBe("/en/embed/budget?slug=helsinki");

    const iframe = buildIframeSnippet(
      budgetEmbed,
      'Helsinki "2025" Budget',
      380,
    );
    expect(iframe).toContain(
      'src="https://finlandspends.com/en/embed/budget?slug=helsinki"',
    );
    expect(iframe).toContain('title="Helsinki &quot;2025&quot; Budget"');
    expect(iframe).toContain('height="380"');
    expect(iframe).toContain('loading="lazy"');
  });
});

describe("CSV formula-injection neutralization and data serializers", () => {
  it("neutralizes OWASP CSV formula triggers while preserving numeric cells and RFC 4180 quoting", () => {
    // Dangerous formula strings get prefixed with a single quote
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(escapeCsvCell("-2+3+cmd|' /C calc'!A0")).toBe(
      "'-2+3+cmd|' /C calc'!A0",
    );
    expect(escapeCsvCell("@SUM(1+1)")).toBe("'@SUM(1+1)");
    expect(escapeCsvCell("\t=1+1")).toBe("'\t=1+1");
    expect(escapeCsvCell("\r=1+1")).toBe("\"'\r=1+1\"");

    // Raw finite numbers stay unquoted numeric values
    expect(escapeCsvCell(-52_814_130)).toBe("-52814130");
    expect(escapeCsvCell(0)).toBe("0");
    expect(escapeCsvCell(88.4)).toBe("88.4");
    expect(escapeCsvCell(Number.NaN)).toBe("");

    // RFC 4180 quoting for commas, quotes, and newlines
    expect(escapeCsvCell("Helsinki, Finland")).toBe('"Helsinki, Finland"');
    expect(escapeCsvCell('Say "hei"')).toBe('"Say ""hei"""');
    expect(escapeCsvCell("Line 1\nLine 2")).toBe('"Line 1\nLine 2"');
    expect(escapeCsvCell(null)).toBe("");
    expect(escapeCsvCell(undefined)).toBe("");

    const sample = buildCsv(["Name", "Formula", "Amount"], [
      ["Helsinki", "=1+1", -100],
    ]);
    expect(sample).toBe("Name,Formula,Amount\nHelsinki,'=1+1,-100\n");
  });

  it("serializes Sankey, Atlas, Budget Detail, Outliers, and Tax Receipt CSVs cleanly", () => {
    const sankeyCsv = buildSankeyCsv(overview.stateActuals2025, "en");
    expect(sankeyCsv.split("\n")[0]).toContain("Fiscal Year");
    expect(sankeyCsv).toContain("Ministry of Finance");

    const helsinki = getJurisdictionBySlug("municipality", "helsinki")!;
    const atlasCsv = buildAtlasCsv("municipality", [helsinki], "fi");
    expect(atlasCsv).toContain("Helsinki");
    expect(atlasCsv).toContain("S13131");

    const detailCsv = buildBudgetDetailCsv(helsinki, "en");
    expect(detailCsv).toContain("spending");
    expect(detailCsv).toContain("revenue");

    const outliersCsv = buildOutliersCsv(getOutliersByTier("county"), "en");
    expect(outliersCsv.trim().split("\n").length).toBe(
      getOutliersByTier("county").length + 1,
    );
    expect(ALL_OUTLIERS.length).toBe(37);

    const receipt = calculateTaxReceipt({
      grossIncomeEur: 50_000,
      municipalitySlug: "tampere",
    });
    const taxCsv = buildTaxReceiptCsv(receipt, "en");
    expect(taxCsv).toContain("state_ministry");
    expect(taxCsv).toContain("county_state_funded");
    expect(taxCsv).toContain("municipality");
    expect(taxCsv).toContain("social_security");
    expect(taxCsv).toContain("included");

    const taxCsvFi = buildTaxReceiptCsv(receipt, "fi");
    expect(taxCsvFi).toContain("sisältyy");
    expect(taxCsvFi).toContain("7,60 %");
    expect(taxCsvFi).not.toContain("included");

    const stateYearsCsv = buildStateYearsCompareCsv(
      [
        overview.stateActuals2024,
        overview.stateActuals2025,
        overview.stateBudget2026,
      ],
      "en",
    );
    expect(stateYearsCsv).toContain("2024,actual,summary,SPENDING");
    expect(stateYearsCsv).toContain("2025,actual,summary,SPENDING");
    expect(stateYearsCsv).toContain("2026,budget,summary,SPENDING");
  });
});

describe("Tier-locked compare query sanitization and presets", () => {
  it("strips cross-tier slugs and keeps strictly same-tier selections", () => {
    const res = parseCompareSearch("?tier=county&ids=pirkanmaa,helsinki,lapland");
    expect(res.tier).toBe("county");
    expect(res.slugs).toEqual(["pirkanmaa", "lapland"]);
    expect(res.rejectedSlugs).toEqual(["helsinki"]);
    expect(res.wasSanitized).toBe(true);
  });

  it("falls back to safe tier defaults when all requested slugs belong to another tier", () => {
    const res = parseCompareSearch("?tier=county&ids=helsinki,espoo");
    expect(res.tier).toBe("county");
    expect(res.slugs).toEqual([...DEFAULT_COMPARE_SLUGS.county]);
    expect(res.rejectedSlugs).toEqual(["helsinki", "espoo"]);
    expect(res.wasSanitized).toBe(true);
  });

  it("locks inferred tier when tier param is omitted and rejects mixed peers", () => {
    const res = parseCompareSearch("?ids=pirkanmaa,helsinki,southwest-finland");
    expect(res.tier).toBe("county");
    expect(res.slugs).toEqual(["pirkanmaa", "southwest-finland"]);
    expect(res.rejectedSlugs).toEqual(["helsinki"]);
  });

  it("handles invalid tier, duplicates, and max peer cap safely", () => {
    const invalidTier = parseCompareSearch("?tier=invalid&ids=helsinki,espoo");
    expect(invalidTier.tier).toBe("municipality");
    expect(invalidTier.slugs).toEqual(["helsinki", "espoo"]);

    const capped = parseCompareSearch(
      "?tier=municipality&ids=helsinki,helsinki,espoo,tampere,vantaa,turku,oulu,jyvaskyla",
    );
    expect(capped.slugs.length).toBe(MAX_COMPARE_PEERS);
    expect(new Set(capped.slugs).size).toBe(MAX_COMPARE_PEERS);
    expect(capped.wasSanitized).toBe(true);
  });

  it("validates all presets, tier defaults, peer links, and journalist embed HTML", () => {
    for (const tier of TIER_ORDER) {
      expect(DEFAULT_COMPARE_SLUGS[tier].length).toBeGreaterThan(0);
      for (const slug of DEFAULT_COMPARE_SLUGS[tier]) {
        expect(getJurisdictionBySlug(tier, slug)).toBeDefined();
      }
    }

    for (const preset of COMPARE_PRESETS) {
      expect(preset.slugs.length).toBeGreaterThan(0);
      for (const slug of preset.slugs) {
        expect(
          getJurisdictionBySlug(preset.tier, slug),
          `preset ${preset.id} invalid slug ${slug}`,
        ).toBeDefined();
      }
    }

    for (const j of ALL_JURISDICTIONS) {
      const pathStr = buildCompareWithPeersPath("en", j);
      const query = pathStr.split("?")[1] ?? "";
      const parsed = parseCompareSearch(`?${query}`);
      expect(parsed.tier).toBe(j.tier);
      expect(parsed.rejectedSlugs).toEqual([]);
      expect(parsed.slugs).toContain(j.slug);
    }

    const absUrl = buildAbsoluteCompareUrl("fi", "county", [
      "pirkanmaa",
      "southwest-finland",
    ]);
    expect(absUrl).toBe(
      "https://finlandspends.com/fi/compare?tier=county&ids=pirkanmaa,southwest-finland",
    );

    const iframe = buildEmbedIframeCode("en", "municipality", [
      "helsinki",
      "espoo",
    ]);
    expect(iframe).toContain("https://finlandspends.com/en/embed/compare?");
    expect(iframe).toContain("tier=municipality");
    expect(iframe).toContain("<iframe ");
  });
});

describe("Diverging center-zero & zero-anchored bar scale math", () => {
  it("centers zero at 50% and never floors maxAbs at an arbitrary constant", () => {
    const smallMax = computeMaxAbs([-12, 6, 0]);
    expect(smallMax).toBe(12);

    const neg = computeDivergingBar(-12, smallMax);
    expect(neg).toEqual({ direction: "negative", leftPct: 0, widthPct: 50 });

    const pos = computeDivergingBar(6, smallMax);
    expect(pos).toEqual({ direction: "positive", leftPct: 50, widthPct: 25 });

    const zero = computeDivergingBar(0, smallMax);
    expect(zero).toEqual({ direction: "zero", leftPct: 50, widthPct: 0 });

    expect(computeMaxAbs([0, 0])).toBe(0);
    expect(computeDivergingBar(0, 0)).toEqual({
      direction: "zero",
      leftPct: 50,
      widthPct: 0,
    });
  });

  it("scales real county fiscal balances accurately around center zero", () => {
    const maxAbs = computeMaxAbs([-52_814_130, 168_802_610]);
    expect(maxAbs).toBe(168_802_610);

    const surplusBar = computeDivergingBar(168_802_610, maxAbs);
    expect(surplusBar.direction).toBe("positive");
    expect(surplusBar.leftPct).toBe(50);
    expect(surplusBar.widthPct).toBeCloseTo(50, 5);

    const deficitBar = computeDivergingBar(-52_814_130, maxAbs);
    expect(deficitBar.direction).toBe("negative");
    expect(deficitBar.widthPct).toBeCloseTo((52_814_130 / 168_802_610) * 50, 5);
    expect(deficitBar.leftPct + deficitBar.widthPct).toBeCloseTo(50, 5);
  });

  it("anchors positive bars strictly at zero", () => {
    expect(computePositiveBarPct(0, 5000)).toBe(0);
    expect(computePositiveBarPct(-100, 5000)).toBe(0);
    expect(computePositiveBarPct(2500, 5000)).toBe(50);
    expect(computePositiveBarPct(5000, 5000)).toBe(100);
    expect(computePositiveBarPct(10, 0)).toBe(0);
  });

  it("computes balanced non-overlapping Sankey geometry for all State years", () => {
    for (const summary of [
      overview.stateActuals2025,
      overview.stateActuals2024,
      overview.stateBudget2026,
    ]) {
      const { sankey } = summary;
      const inLayout = layoutSankeyBank(
        sankey.inflows.map((f) => f.amountEur),
        {
          total: sankey.scaleTotalEur,
          stackHeight: 286,
          minSlot: 27,
          minHeight: 468,
        },
      );
      const outLayout = layoutSankeyBank(
        sankey.outflows.map((f) => f.amountEur),
        {
          total: sankey.scaleTotalEur,
          stackHeight: 286,
          minSlot: 27,
          minHeight: 468,
        },
      );

      expect(inLayout.bands.length).toBe(sankey.inflows.length);
      expect(outLayout.bands.length).toBe(sankey.outflows.length);

      const inThickness = inLayout.bands.reduce((s, b) => s + b.thickness, 0);
      const outThickness = outLayout.bands.reduce((s, b) => s + b.thickness, 0);
      expect(inThickness).toBeCloseTo(286, 1);
      expect(outThickness).toBeCloseTo(286, 1);

      for (const layout of [inLayout, outLayout]) {
        for (let i = 1; i < layout.bands.length; i++) {
          const prevBottom =
            layout.bands[i - 1].slotTop + layout.bands[i - 1].slotHeight;
          expect(layout.bands[i].slotTop).toBeGreaterThanOrEqual(prevBottom);
        }
        for (const band of layout.bands) {
          expect(sankeyRibbonPath(band)).toMatch(/^M0 /);
          expect(sankeyCenterLinePath(band)).toMatch(/^M0 /);
        }
      }
    }
  });
});

describe("index.html head structure for Worker HTMLRewriter", () => {
  it("contains explicit title, description, canonical, hreflang, and OG markers", () => {
    const html = readFileSync(
      path.resolve(import.meta.dirname, "../index.html"),
      "utf8",
    );
    expect(html).toContain("<title>");
    expect(html).toContain('name="description"');
    expect(html).toContain('rel="canonical"');
    expect(html).toContain('hreflang="en"');
    expect(html).toContain('hreflang="fi"');
    expect(html).toContain('hreflang="x-default"');
    expect(html).toContain('property="og:image"');
    expect(html).toContain("<!--OG_META-->");
  });
});
