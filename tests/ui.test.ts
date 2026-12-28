import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALL_JURISDICTIONS,
  TIER_ORDER,
  getJurisdictionBySlug,
  overview,
} from "@/data";
import { MESSAGES_EN, MESSAGES_FI, t, type MessageKey } from "@/i18n/messages";
import { COMPARE_PRESETS, DEFAULT_COMPARE_SLUGS } from "@/lib/presets";
import {
  MAX_COMPARE_PEERS,
  buildAbsoluteCompareUrl,
  buildCompareWithPeersPath,
  buildEmbedIframeCode,
  parseCompareSearch,
  parseRoute,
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

  it("uses accurate Finnish public-finance terminology", () => {
    expect(t("fi", "tierState")).toBe("Valtio");
    expect(t("fi", "tierCounty")).toBe("Hyvinvointialueet");
    expect(t("fi", "tierMunicipality")).toBe("Kunnat");
    expect(t("fi", "tierSocialSecurity")).toBe("Sosiaaliturvarahastot");
    expect(t("fi", "colPerPerson")).toBe("€/asukas");
    expect(t("fi", "kpiDeficit")).toBe("Alijäämä");
    expect(t("fi", "kpiSurplus")).toBe("Ylijäämä");
    expect(t("fi", "kpiGrossDebt")).toContain("velka");
    expect(t("fi", "navCompare")).toBe("Vertaile");
    expect(t("fi", "navMethodology")).toBe("Menetelmät");
  });
});

describe("Route parsing and locale switching", () => {
  it("parses every valid route across EN and FI", () => {
    expect(parseRoute("/")).toEqual({ kind: "root-redirect" });
    expect(parseRoute("/en")).toEqual({ kind: "home", locale: "en" });
    expect(parseRoute("/fi/")).toEqual({ kind: "home", locale: "fi" });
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

    const fiNotFound = parseRoute("/fi/unknown-page");
    expect(fiNotFound.kind).toBe("not-found");
    if (fiNotFound.kind === "not-found") {
      expect(fiNotFound.locale).toBe("fi");
    }
  });

  it("preserves route and query string when switching locale", () => {
    expect(
      switchLocaleHref("/en/compare", "?tier=county&ids=pirkanmaa,lapland", "fi"),
    ).toBe("/fi/compare?tier=county&ids=pirkanmaa,lapland");
    expect(switchLocaleHref("/fi/budget/helsinki", "", "en")).toBe(
      "/en/budget/helsinki",
    );
    expect(switchLocaleHref("/en/methodology", "", "fi")).toBe(
      "/fi/methodology",
    );
    expect(switchLocaleHref("/en/unknown", "", "fi")).toBe("/fi");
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
    // Small values prove there is no arbitrary constant floor (e.g., 1000 or 1e9)
    const smallMax = computeMaxAbs([-12, 6, 0]);
    expect(smallMax).toBe(12);

    const neg = computeDivergingBar(-12, smallMax);
    expect(neg).toEqual({ direction: "negative", leftPct: 0, widthPct: 50 });

    const pos = computeDivergingBar(6, smallMax);
    expect(pos).toEqual({ direction: "positive", leftPct: 50, widthPct: 25 });

    const zero = computeDivergingBar(0, smallMax);
    expect(zero).toEqual({ direction: "zero", leftPct: 50, widthPct: 0 });

    // All-zero series degrades cleanly without NaN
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

      // Total ribbon thickness at center spine matches stackHeight within rounding tolerance
      const inThickness = inLayout.bands.reduce((s, b) => s + b.thickness, 0);
      const outThickness = outLayout.bands.reduce((s, b) => s + b.thickness, 0);
      expect(inThickness).toBeCloseTo(286, 1);
      expect(outThickness).toBeCloseTo(286, 1);

      // Adjacent label slots never overlap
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
