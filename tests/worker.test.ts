import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_JURISDICTIONS, TIER_ORDER, getTierSummary } from "@/data";
import { ALL_OUTLIERS } from "@/data/outliers";
import worker, { type WorkerEnv } from "@/worker";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");

const FIXTURE_INDEX_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Default Stub Title</title>
    <meta name="description" content="Default stub description" />
    <link rel="canonical" href="https://finlandspends.com/en" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/assets/app-test123.js"></script>
  </body>
</html>`;

function createMockEnv(): WorkerEnv {
  return {
    ASSETS: {
      async fetch(input: Request | string): Promise<Response> {
        const reqUrl = new URL(
          typeof input === "string" ? input : input.url,
        );
        const pathname = reqUrl.pathname;

        if (pathname === "/index.html") {
          return new Response(FIXTURE_INDEX_HTML, {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          });
        }

        if (pathname === "/assets/app-test123.js") {
          return new Response("console.log('finlandspends');", {
            status: 200,
            headers: { "Content-Type": "application/javascript; charset=utf-8" },
          });
        }

        const rel = pathname.replace(/^\/+/, "");
        if (rel && !rel.includes("..")) {
          const fullPath = path.join(PUBLIC_DIR, rel);
          if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
            const bytes = fs.readFileSync(fullPath);
            const contentType = fullPath.endsWith(".png")
              ? "image/png"
              : fullPath.endsWith(".svg")
                ? "image/svg+xml"
                : fullPath.endsWith(".webmanifest")
                  ? "application/manifest+json"
                  : "application/octet-stream";
            return new Response(bytes, {
              status: 200,
              headers: { "Content-Type": contentType },
            });
          }
        }

        return new Response("Not Found", { status: 404 });
      },
    },
  };
}

function expectBaseSecurityHeaders(
  res: Response,
  expectedFrameAncestors: "'none'" | "*",
) {
  expect(res.headers.get("Strict-Transport-Security")).toBe(
    "max-age=31536000; includeSubDomains",
  );
  expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(res.headers.get("Referrer-Policy")).toBe(
    "strict-origin-when-cross-origin",
  );
  expect(res.headers.get("Permissions-Policy")).toBe(
    "camera=(), microphone=(), geolocation=(), payment=()",
  );
  const csp = res.headers.get("Content-Security-Policy") ?? "";
  expect(csp).toContain(`frame-ancestors ${expectedFrameAncestors}`);
  expect(csp).toContain("default-src 'self'");
}

describe("FinlandSpends Worker — redirects, host hygiene & locale negotiation", () => {
  const env = createMockEnv();

  it("301 redirects http:// and www.finlandspends.com to canonical https://finlandspends.com", async () => {
    const httpRes = await worker.fetch(
      new Request("http://finlandspends.com/en/compare?tier=county"),
      env,
    );
    expect(httpRes.status).toBe(301);
    expect(httpRes.headers.get("Location")).toBe(
      "https://finlandspends.com/en/compare?tier=county",
    );
    expectBaseSecurityHeaders(httpRes, "'none'");

    const wwwRes = await worker.fetch(
      new Request("https://www.finlandspends.com/fi/budget/pirkanmaa"),
      env,
    );
    expect(wwwRes.status).toBe(301);
    expect(wwwRes.headers.get("Location")).toBe(
      "https://finlandspends.com/fi/budget/pirkanmaa",
    );
    expect(wwwRes.headers.get("Cache-Control")).toBe("no-store");
    expectBaseSecurityHeaders(wwwRes, "'none'");

    const httpWwwRes = await worker.fetch(
      new Request("http://www.finlandspends.com/en"),
      env,
    );
    expect(httpWwwRes.status).toBe(301);
    expect(httpWwwRes.headers.get("Location")).toBe(
      "https://finlandspends.com/en",
    );
  });

  it("allows localhost and 127.0.0.1 over HTTP without production redirect", async () => {
    for (const localUrl of [
      "http://127.0.0.1:4310/en",
      "http://localhost:3002/fi",
    ]) {
      const res = await worker.fetch(new Request(localUrl), env);
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Security-Policy")).not.toContain(
        "upgrade-insecure-requests",
      );
    }
  });

  it("ignores spoofed X-Forwarded-Host and X-Forwarded-Proto headers on all responses", async () => {
    const spoofHeaders = {
      "X-Forwarded-Host": "evil.example",
      "X-Forwarded-Proto": "http",
      Forwarded: "proto=http;host=evil.example",
    };

    const pageRes = await worker.fetch(
      new Request("https://finlandspends.com/en", { headers: spoofHeaders }),
      env,
    );
    expect(pageRes.status).toBe(200);
    const html = await pageRes.text();
    expect(html).not.toContain("evil.example");
    expect(html).toContain(
      '<link rel="canonical" href="https://finlandspends.com/en" />',
    );
    expect(html).toContain(
      '<meta property="og:image" content="https://finlandspends.com/og/en.png" />',
    );

    const rootRes = await worker.fetch(
      new Request("https://finlandspends.com/", { headers: spoofHeaders }),
      env,
    );
    expect(rootRes.status).toBe(302);
    expect(rootRes.headers.get("Location")).toBe("/en");
    expect(rootRes.headers.get("Location")).not.toContain("evil.example");

    const apiRes = await worker.fetch(
      new Request("https://finlandspends.com/api/v1/overview", {
        headers: spoofHeaders,
      }),
      env,
    );
    expect(apiRes.status).toBe(200);
    const body = await apiRes.text();
    expect(body).not.toContain("evil.example");
    expect(body).toContain("https://finlandspends.com");
  });

  it("302 redirects / based on Accept-Language with Vary and private, no-store", async () => {
    const fiRes = await worker.fetch(
      new Request("https://finlandspends.com/", {
        headers: { "Accept-Language": "fi-FI,fi;q=0.9,en-US;q=0.8,en;q=0.7" },
      }),
      env,
    );
    expect(fiRes.status).toBe(302);
    expect(fiRes.headers.get("Location")).toBe("/fi");
    expect(fiRes.headers.get("Vary")).toBe("Accept-Language");
    expect(fiRes.headers.get("Cache-Control")).toBe("private, no-store");
    expectBaseSecurityHeaders(fiRes, "'none'");

    const enRes = await worker.fetch(
      new Request("https://finlandspends.com/", {
        headers: { "Accept-Language": "en-US,en;q=0.9,fi;q=0.8" },
      }),
      env,
    );
    expect(enRes.status).toBe(302);
    expect(enRes.headers.get("Location")).toBe("/en");

    const fiZeroRes = await worker.fetch(
      new Request("https://finlandspends.com/", {
        headers: { "Accept-Language": "fi;q=0,en;q=0.5" },
      }),
      env,
    );
    expect(fiZeroRes.status).toBe(302);
    expect(fiZeroRes.headers.get("Location")).toBe("/en");

    const defaultRes = await worker.fetch(
      new Request("https://finlandspends.com/"),
      env,
    );
    expect(defaultRes.status).toBe(302);
    expect(defaultRes.headers.get("Location")).toBe("/en");

    // Tie-breaking by order of appearance
    const fiTieRes = await worker.fetch(
      new Request("https://finlandspends.com/", {
        headers: { "Accept-Language": "fi;q=0.8,en;q=0.8" },
      }),
      env,
    );
    expect(fiTieRes.headers.get("Location")).toBe("/fi");

    const enTieRes = await worker.fetch(
      new Request("https://finlandspends.com/", {
        headers: { "Accept-Language": "en;q=0.8,fi;q=0.8" },
      }),
      env,
    );
    expect(enTieRes.headers.get("Location")).toBe("/en");
  });

  it("canonicalizes trailing slashes on valid routes without redirecting 404 paths", async () => {
    const validTrailing = await worker.fetch(
      new Request("https://finlandspends.com/en/"),
      env,
    );
    expect(validTrailing.status).toBe(301);
    expect(validTrailing.headers.get("Location")).toBe(
      "https://finlandspends.com/en",
    );

    const invalidTrailing = await worker.fetch(
      new Request("https://finlandspends.com/does-not-exist/"),
      env,
    );
    expect(invalidTrailing.status).toBe(404);
    expect(invalidTrailing.headers.get("Cache-Control")).toBe("no-store");
  });
});

describe("FinlandSpends Worker — Public JSON API (/api/v1/*)", () => {
  const env = createMockEnv();

  it("serves /api/v1/health with no-store and exact dataset counts", async () => {
    const res = await worker.fetch(
      new Request("https://finlandspends.com/api/v1/health"),
      env,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expectBaseSecurityHeaders(res, "'none'");

    const json = (await res.json()) as {
      ok: boolean;
      latestActualYear: number;
      tiers: number;
      jurisdictions: number;
      sources: number;
    };
    expect(json.ok).toBe(true);
    expect(json.latestActualYear).toBe(2025);
    expect(json.tiers).toBe(4);
    expect(json.jurisdictions).toBe(ALL_JURISDICTIONS.length);
    expect(json.sources).toBeGreaterThanOrEqual(10);
  });

  it("serves /api/v1/overview, /api/v1/tiers, and /api/v1/sources with CORS and 1h caching", async () => {
    for (const endpoint of [
      "/api/v1/overview",
      "/api/v1/tiers",
      "/api/v1/sources",
    ]) {
      const res = await worker.fetch(
        new Request(`https://finlandspends.com${endpoint}`),
        env,
      );
      expect(res.status, endpoint).toBe(200);
      expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600");
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
      expectBaseSecurityHeaders(res, "'none'");
    }

    const tiersJson = (await (
      await worker.fetch(
        new Request("https://finlandspends.com/api/v1/tiers"),
        env,
      )
    ).json()) as { tierOrder: string[]; tiers: Array<{ tier: string }> };
    expect(tiersJson.tierOrder).toEqual([...TIER_ORDER]);
    expect(tiersJson.tiers.map((t) => t.tier)).toEqual([...TIER_ORDER]);
  });

  it("serves /api/v1/jurisdictions with strict 4-tier separation and rejects invalid tier with 400", async () => {
    const allRes = await worker.fetch(
      new Request("https://finlandspends.com/api/v1/jurisdictions"),
      env,
    );
    expect(allRes.status).toBe(200);
    const allJson = (await allRes.json()) as {
      count: number;
      jurisdictions: Array<{
        slug: string;
        tier: string;
        peerRanks: { perCapitaEur: { total: number } };
      }>;
    };
    expect(allJson.count).toBe(ALL_JURISDICTIONS.length);
    const pirkanmaa = allJson.jurisdictions.find((j) => j.slug === "pirkanmaa")!;
    const helsinki = allJson.jurisdictions.find((j) => j.slug === "helsinki")!;
    expect(pirkanmaa.peerRanks.perCapitaEur.total).toBe(23);
    expect(helsinki.peerRanks.perCapitaEur.total).toBe(35);

    const countyRes = await worker.fetch(
      new Request("https://finlandspends.com/api/v1/jurisdictions?tier=county"),
      env,
    );
    expect(countyRes.status).toBe(200);
    expect(countyRes.headers.get("Cache-Control")).toBe("public, max-age=3600");
    const countyJson = (await countyRes.json()) as {
      tier: string;
      count: number;
      peerMedians: { perCapitaEur: number };
      jurisdictions: Array<{ tier: string }>;
    };
    expect(countyJson.tier).toBe("county");
    expect(countyJson.count).toBe(23);
    expect(countyJson.peerMedians.perCapitaEur).toBe(
      getTierSummary("county").medianPerCapitaEur,
    );
    expect(countyJson.jurisdictions.every((j) => j.tier === "county")).toBe(
      true,
    );

    const badTierRes = await worker.fetch(
      new Request(
        "https://finlandspends.com/api/v1/jurisdictions?tier=province",
      ),
      env,
    );
    expect(badTierRes.status).toBe(400);
    expect(badTierRes.headers.get("Cache-Control")).toBe("no-store");
  });

  it("serves /api/v1/jurisdictions/:slug with same-tier peer ranks and sources, or 404", async () => {
    const okRes = await worker.fetch(
      new Request("https://finlandspends.com/api/v1/jurisdictions/pirkanmaa"),
      env,
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("Cache-Control")).toBe("public, max-age=3600");
    const okJson = (await okRes.json()) as {
      jurisdiction: { slug: string; tier: string; spendingBreakdown: unknown[] };
      peerRanks: { perCapitaEur: { rank: number; total: number } };
      sources: unknown[];
    };
    expect(okJson.jurisdiction.slug).toBe("pirkanmaa");
    expect(okJson.jurisdiction.tier).toBe("county");
    expect(okJson.jurisdiction.spendingBreakdown.length).toBeGreaterThan(0);
    expect(okJson.peerRanks.perCapitaEur.total).toBe(23);
    expect(okJson.sources.length).toBeGreaterThan(0);

    const missingRes = await worker.fetch(
      new Request("https://finlandspends.com/api/v1/jurisdictions/atlantis"),
      env,
    );
    expect(missingRes.status).toBe(404);
    expect(missingRes.headers.get("Cache-Control")).toBe("no-store");
  });

  it("enforces strictly same-tier comparison on /api/v1/compare and rejects cross-tier slugs with 400", async () => {
    const okRes = await worker.fetch(
      new Request(
        "https://finlandspends.com/api/v1/compare?tier=county&ids=pirkanmaa,southwest-finland,north-ostrobothnia",
      ),
      env,
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("Cache-Control")).toBe("public, max-age=3600");
    const okJson = (await okRes.json()) as {
      tier: string;
      count: number;
      jurisdictions: Array<{ slug: string; tier: string }>;
    };
    expect(okJson.tier).toBe("county");
    expect(okJson.count).toBe(3);
    expect(okJson.jurisdictions.map((j) => j.slug)).toEqual([
      "pirkanmaa",
      "southwest-finland",
      "north-ostrobothnia",
    ]);

    // Cross-tier mixing MUST return 400
    const crossTierRes = await worker.fetch(
      new Request(
        "https://finlandspends.com/api/v1/compare?tier=county&ids=pirkanmaa,helsinki",
      ),
      env,
    );
    expect(crossTierRes.status).toBe(400);
    expect(crossTierRes.headers.get("Cache-Control")).toBe("no-store");
    const crossJson = (await crossTierRes.json()) as {
      error: string;
      requestedTier: string;
      actualTier: string;
    };
    expect(crossJson.requestedTier).toBe("county");
    expect(crossJson.actualTier).toBe("municipality");

    // Missing ids / invalid tier / unknown slug -> 400
    for (const badUrl of [
      "https://finlandspends.com/api/v1/compare?tier=county",
      "https://finlandspends.com/api/v1/compare?tier=bad&ids=pirkanmaa",
      "https://finlandspends.com/api/v1/compare?tier=municipality&ids=helsinki,unknown-city",
    ]) {
      const res = await worker.fetch(new Request(badUrl), env);
      expect(res.status, badUrl).toBe(400);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }
  });

  it("enforces read-only GET/HEAD methods (405) and JSON 404 for unknown API paths", async () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const res = await worker.fetch(
        new Request("https://finlandspends.com/api/v1/overview", { method }),
        env,
      );
      expect(res.status, method).toBe(405);
      expect(res.headers.get("Allow")).toBe("GET, HEAD");
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      expectBaseSecurityHeaders(res, "'none'");
    }

    const headRes = await worker.fetch(
      new Request("https://finlandspends.com/api/v1/tiers", { method: "HEAD" }),
      env,
    );
    expect(headRes.status).toBe(200);
    expect(await headRes.text()).toBe("");
    expect(headRes.headers.get("Content-Type")).toContain("application/json");

    const unknownApi = await worker.fetch(
      new Request("https://finlandspends.com/api/v1/does-not-exist"),
      env,
    );
    expect(unknownApi.status).toBe(404);
    expect(unknownApi.headers.get("Cache-Control")).toBe("no-store");
    expect(unknownApi.headers.get("Content-Type")).toContain(
      "application/json",
    );
  });
});

describe("FinlandSpends Worker — SSR metadata, embed CSP, true 404, SEO & OG PNGs", () => {
  const env = createMockEnv();

  it("rewrites per-page metadata, canonical, hreflang, OG image & JSON-LD for EN/FI routes", async () => {
    const enRes = await worker.fetch(
      new Request("https://finlandspends.com/en"),
      env,
    );
    expect(enRes.status).toBe(200);
    expect(enRes.headers.get("Cache-Control")).toBe(
      "public, max-age=0, must-revalidate",
    );
    expect(enRes.headers.get("Cloudflare-CDN-Cache-Control")).toBe(
      "public, max-age=3600, stale-while-revalidate=86400",
    );
    expectBaseSecurityHeaders(enRes, "'none'");
    const enHtml = await enRes.text();
    expect(enHtml).toContain('<html lang="en">');
    expect(enHtml).toContain(
      '<link rel="canonical" href="https://finlandspends.com/en" />',
    );
    expect(enHtml).toContain(
      '<link rel="alternate" hreflang="fi" href="https://finlandspends.com/fi" />',
    );
    expect(enHtml).toContain(
      '<link rel="alternate" hreflang="x-default" href="https://finlandspends.com/en" />',
    );
    expect(enHtml).toContain(
      '<meta property="og:image" content="https://finlandspends.com/og/en.png" />',
    );
    expect(enHtml).toContain('<script type="application/ld+json">');
    // No duplicated title tag from fixture
    expect(enHtml.match(/<title>/g)?.length).toBe(1);

    const fiBudgetRes = await worker.fetch(
      new Request("https://finlandspends.com/fi/budget/pirkanmaa"),
      env,
    );
    expect(fiBudgetRes.status).toBe(200);
    expectBaseSecurityHeaders(fiBudgetRes, "'none'");
    const fiBudgetHtml = await fiBudgetRes.text();
    expect(fiBudgetHtml).toContain('<html lang="fi">');
    expect(fiBudgetHtml).toContain("Pirkanmaan hyvinvointialue");
    expect(fiBudgetHtml).toContain(
      '<link rel="canonical" href="https://finlandspends.com/fi/budget/pirkanmaa" />',
    );
    expect(fiBudgetHtml).toContain(
      '<meta property="og:image" content="https://finlandspends.com/og/counties-fi.png" />',
    );

    const muniRes = await worker.fetch(
      new Request("https://finlandspends.com/en/budget/helsinki"),
      env,
    );
    expect(muniRes.status).toBe(200);
    const muniHtml = await muniRes.text();
    expect(muniHtml).toContain(
      '<meta property="og:image" content="https://finlandspends.com/og/municipalities-en.png" />',
    );

    const compareRes = await worker.fetch(
      new Request("https://finlandspends.com/en/compare"),
      env,
    );
    expect(compareRes.status).toBe(200);
    expect(await compareRes.text()).toContain(
      '<meta property="og:image" content="https://finlandspends.com/og/compare-en.png" />',
    );

    const methodRes = await worker.fetch(
      new Request("https://finlandspends.com/fi/methodology"),
      env,
    );
    expect(methodRes.status).toBe(200);
    expect(await methodRes.text()).toContain("Menetelmät ja viralliset lähteet");
  });

  it("sets frame-ancestors * ONLY on /{en,fi}/embed/{compare,outlier,budget} and 'none' everywhere else", async () => {
    for (const embedPath of [
      "/en/embed/compare?tier=county",
      "/fi/embed/compare?tier=county",
      "/en/embed/outlier?id=county-deficit-central-finland",
      "/fi/embed/outlier?id=county-deficit-central-finland",
      "/en/embed/budget?slug=helsinki",
      "/fi/embed/budget?slug=helsinki",
    ]) {
      const res = await worker.fetch(
        new Request(`https://finlandspends.com${embedPath}`),
        env,
      );
      expect(res.status, embedPath).toBe(200);
      expectBaseSecurityHeaders(res, "*");
      const html = await res.text();
      expect(html).toContain('<meta name="robots" content="noindex, follow" />');
    }

    for (const nonEmbedPath of [
      "/en",
      "/fi",
      "/en/leads",
      "/fi/leads",
      "/en/tax",
      "/fi/tax",
      "/en/search",
      "/fi/search",
      "/en/compare",
      "/en/methodology",
      "/en/budget/pirkanmaa",
      "/en/embed/unknown",
      "/does-not-exist",
      "/feeds/outliers.xml",
      "/api/mcp",
    ]) {
      const res = await worker.fetch(
        new Request(`https://finlandspends.com${nonEmbedPath}`),
        env,
      );
      expectBaseSecurityHeaders(res, "'none'");
    }
  });

  it("returns true HTTP 404 with no-store and noindex for unknown routes and invalid slugs", async () => {
    for (const badPath of [
      "/does-not-exist",
      "/en/does-not-exist",
      "/en//compare",
      "/en/budget/invalid-slug-xyz",
      "/fi/budget/not-a-county",
      "/index.html",
      "/sv",
    ]) {
      const res = await worker.fetch(
        new Request(`https://finlandspends.com${badPath}`),
        env,
      );
      expect(res.status, badPath).toBe(404);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      expectBaseSecurityHeaders(res, "'none'");
      const html = await res.text();
      expect(html).toContain('<meta name="robots" content="noindex, follow" />');
      expect(html).not.toContain('rel="canonical"');
      if (badPath.startsWith("/fi/")) {
        expect(html).toContain('<html lang="fi">');
        expect(html).toContain("Sivua ei löytynyt");
      } else {
        expect(html).toContain('<html lang="en">');
        expect(html).toContain("Page Not Found");
      }
    }
  });

  it("serves valid /robots.txt, /sitemap.xml (all 61 jurisdictions EN+FI), and /llms.txt", async () => {
    const robotsRes = await worker.fetch(
      new Request("https://finlandspends.com/robots.txt"),
      env,
    );
    expect(robotsRes.status).toBe(200);
    expect(robotsRes.headers.get("Content-Type")).toContain("text/plain");
    expect(robotsRes.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expectBaseSecurityHeaders(robotsRes, "'none'");
    const robots = await robotsRes.text();
    expect(robots).toContain("Sitemap: https://finlandspends.com/sitemap.xml");
    expect(robots).toContain("Disallow: /en/embed/");
    expect(robots).toContain("Disallow: /fi/embed/");

    const sitemapRes = await worker.fetch(
      new Request("https://finlandspends.com/sitemap.xml"),
      env,
    );
    expect(sitemapRes.status).toBe(200);
    expect(sitemapRes.headers.get("Content-Type")).toContain("application/xml");
    expect(sitemapRes.headers.get("Cache-Control")).toBe(
      "public, max-age=3600",
    );
    expectBaseSecurityHeaders(sitemapRes, "'none'");
    const sitemap = await sitemapRes.text();
    const expectedUrlCount = (6 + ALL_JURISDICTIONS.length) * 2;
    expect(expectedUrlCount).toBe(134);
    expect(sitemap.match(/<url>/g)?.length).toBe(expectedUrlCount);
    expect(sitemap).not.toContain("/embed/");
    for (const baseSuffix of ["", "/leads", "/compare", "/tax", "/search", "/methodology"]) {
      expect(sitemap).toContain(
        `<loc>https://finlandspends.com/en${baseSuffix}</loc>`,
      );
      expect(sitemap).toContain(
        `<loc>https://finlandspends.com/fi${baseSuffix}</loc>`,
      );
    }
    for (const j of ALL_JURISDICTIONS) {
      expect(sitemap).toContain(
        `<loc>https://finlandspends.com/en/budget/${j.slug}</loc>`,
      );
      expect(sitemap).toContain(
        `<loc>https://finlandspends.com/fi/budget/${j.slug}</loc>`,
      );
    }

    const llmsRes = await worker.fetch(
      new Request("https://finlandspends.com/llms.txt"),
      env,
    );
    expect(llmsRes.status).toBe(200);
    expect(llmsRes.headers.get("Content-Type")).toContain("text/plain");
    expectBaseSecurityHeaders(llmsRes, "'none'");
    const llms = await llmsRes.text();
    expect(llms).toContain("# Finland Spends");
    expect(llms).toContain("/api/v1/compare?tier=county");
    expect(llms).toContain("/api/v1/anomalies");
    expect(llms).toContain("/api/v1/briefing");
    expect(llms).toContain("/api/v1/search");
    expect(llms).toContain("/api/v1/tax");
    expect(llms).toContain("/api/v1/openapi.json");
    expect(llms).toContain("/feeds/outliers.xml");
    expect(llms).toContain("/api/mcp");
    expect(llms).toContain("calculate_finnish_tax_receipt");
    expect(llms).toContain("2023 sote reform");
  });

  it("serves real 1200x630 image/png OG cards (all 12), immutable /assets/*, favicon.svg, and manifest", async () => {
    const ogCards = [
      "/og/en.png",
      "/og/fi.png",
      "/og/compare-en.png",
      "/og/compare-fi.png",
      "/og/counties-en.png",
      "/og/counties-fi.png",
      "/og/municipalities-en.png",
      "/og/municipalities-fi.png",
      "/og/leads-en.png",
      "/og/leads-fi.png",
      "/og/tax-en.png",
      "/og/tax-fi.png",
    ];
    const pngMagic = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);

    for (const ogPath of ogCards) {
      const res = await worker.fetch(
        new Request(`https://finlandspends.com${ogPath}`),
        env,
      );
      expect(res.status, ogPath).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("image/png");
      expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600");
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
      expectBaseSecurityHeaders(res, "'none'");

      const buf = Buffer.from(await res.arrayBuffer());
      expect(buf.subarray(0, 8).equals(pngMagic), `${ogPath} PNG magic`).toBe(
        true,
      );
      expect(buf.readUInt32BE(16), `${ogPath} width`).toBe(1200);
      expect(buf.readUInt32BE(20), `${ogPath} height`).toBe(630);
    }

    const missingOg = await worker.fetch(
      new Request("https://finlandspends.com/og/missing.png"),
      env,
    );
    expect(missingOg.status).toBe(404);
    expect(missingOg.headers.get("Cache-Control")).toBe("no-store");

    const assetRes = await worker.fetch(
      new Request("https://finlandspends.com/assets/app-test123.js"),
      env,
    );
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expectBaseSecurityHeaders(assetRes, "'none'");

    const faviconRes = await worker.fetch(
      new Request("https://finlandspends.com/favicon.svg"),
      env,
    );
    expect(faviconRes.status).toBe(200);
    expect(faviconRes.headers.get("Content-Type")).toContain("image/svg+xml");

    const manifestRes = await worker.fetch(
      new Request("https://finlandspends.com/manifest.webmanifest"),
      env,
    );
    expect(manifestRes.status).toBe(200);
    expect(manifestRes.headers.get("Content-Type")).toContain(
      "application/manifest+json",
    );
    const manifest = (await manifestRes.json()) as {
      name: string;
      theme_color: string;
    };
    expect(manifest.name).toBe("Finland Spends");
    expect(manifest.theme_color).toBe("#003580");
  });

  it("handles HEAD and non-GET/HEAD web requests cleanly and exercises native HTMLRewriter path", async () => {
    const headPage = await worker.fetch(
      new Request("https://finlandspends.com/en/budget/pirkanmaa", {
        method: "HEAD",
      }),
      env,
    );
    expect(headPage.status).toBe(200);
    expect(await headPage.text()).toBe("");
    expect(headPage.headers.get("Cache-Control")).toBe(
      "public, max-age=0, must-revalidate",
    );
    expectBaseSecurityHeaders(headPage, "'none'");

    const head404 = await worker.fetch(
      new Request("https://finlandspends.com/en/budget/nope", {
        method: "HEAD",
      }),
      env,
    );
    expect(head404.status).toBe(404);
    expect(await head404.text()).toBe("");
    expect(head404.headers.get("Cache-Control")).toBe("no-store");
    expect(head404.headers.get("Cloudflare-CDN-Cache-Control")).toBeNull();

    const postPage = await worker.fetch(
      new Request("https://finlandspends.com/en", { method: "POST" }),
      env,
    );
    expect(postPage.status).toBe(405);
    expect(postPage.headers.get("Allow")).toBe("GET, HEAD");
    expect(postPage.headers.get("Cache-Control")).toBe("no-store");
    expectBaseSecurityHeaders(postPage, "'none'");

    const headOg = await worker.fetch(
      new Request("https://finlandspends.com/og/en.png", { method: "HEAD" }),
      env,
    );
    expect(headOg.status).toBe(200);
    expect(headOg.headers.get("Content-Type")).toBe("image/png");
    expect((await headOg.arrayBuffer()).byteLength).toBe(0);

    // Exercise the native HTMLRewriter path when available on globalThis
    const registeredSelectors: string[] = [];
    class MockHTMLRewriter {
      on(selector: string) {
        registeredSelectors.push(selector);
        return this;
      }
      transform(response: Response) {
        return response;
      }
    }
    const g = globalThis as { HTMLRewriter?: unknown };
    const prev = g.HTMLRewriter;
    g.HTMLRewriter = MockHTMLRewriter;
    try {
      const res = await worker.fetch(
        new Request("https://finlandspends.com/en"),
        env,
      );
      expect(res.status).toBe(200);
      expect(registeredSelectors).toEqual([
        "html",
        "title",
        "meta",
        "link",
        "script",
        "head",
      ]);
    } finally {
      if (prev === undefined) {
        delete g.HTMLRewriter;
      } else {
        g.HTMLRewriter = prev;
      }
    }
  });
});

describe("FinlandSpends Worker v2 — Anomalies, Briefing, Search, Tax, OpenAPI, RSS & MCP", () => {
  const env = createMockEnv();

  it("serves /api/v1/anomalies with strict same-tier filtering and 400 validation", async () => {
    const allRes = await worker.fetch(
      new Request("https://finlandspends.com/api/v1/anomalies"),
      env,
    );
    expect(allRes.status).toBe(200);
    expect(allRes.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect(allRes.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expectBaseSecurityHeaders(allRes, "'none'");

    const allJson = (await allRes.json()) as {
      count: number;
      filters: { tier: string | null; severity: string | null; kind: string | null };
      anomalies: Array<{ id: string; tier: string; urls: { en: string; fi: string } }>;
    };
    expect(allJson.count).toBe(ALL_OUTLIERS.length);
    expect(allJson.count).toBe(37);
    expect(allJson.filters).toEqual({ tier: null, severity: null, kind: null });
    expect(allJson.anomalies[0].urls.en).toContain("https://finlandspends.com/en/leads#");

    const countyDefRes = await worker.fetch(
      new Request(
        "https://finlandspends.com/api/v1/anomalies?tier=county&kind=deficit_pressure&severity=high",
      ),
      env,
    );
    expect(countyDefRes.status).toBe(200);
    const countyDefJson = (await countyDefRes.json()) as {
      count: number;
      filters: { tier: string; severity: string; kind: string };
      anomalies: Array<{ tier: string; kind: string; severity: string }>;
    };
    expect(countyDefJson.count).toBeGreaterThan(0);
    expect(countyDefJson.filters).toEqual({
      tier: "county",
      severity: "high",
      kind: "deficit_pressure",
    });
    expect(
      countyDefJson.anomalies.every(
        (a) => a.tier === "county" && a.kind === "deficit_pressure" && a.severity === "high",
      ),
    ).toBe(true);

    for (const badUrl of [
      "https://finlandspends.com/api/v1/anomalies?tier=federal",
      "https://finlandspends.com/api/v1/anomalies?severity=critical",
      "https://finlandspends.com/api/v1/anomalies?kind=made_up",
    ]) {
      const res = await worker.fetch(new Request(badUrl), env);
      expect(res.status, badUrl).toBe(400);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }

    const postRes = await worker.fetch(
      new Request("https://finlandspends.com/api/v1/anomalies", { method: "POST" }),
      env,
    );
    expect(postRes.status).toBe(405);
    expect(postRes.headers.get("Allow")).toBe("GET, HEAD");
  });

  it("serves /api/v1/briefing with national overview, 2025/2026 State budgets, 4 separate tiers, sote note, and sources", async () => {
    const res = await worker.fetch(
      new Request("https://finlandspends.com/api/v1/briefing"),
      env,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expectBaseSecurityHeaders(res, "'none'");

    const json = (await res.json()) as {
      latestActualYear: number;
      latestBudgetYear: number;
      nationalOverview: { generalGovConsolidatedSpendingEur: number };
      state2025Actual: { fiscalYear: number; totalSpendingEur: number };
      state2026Budget: { fiscalYear: number; totalSpendingEur: number };
      tiers: Array<{ tier: string; topFindings: unknown[]; peerMedians: { perCapitaEur: number } }>;
      soteReform2023Note: { effectiveDate: string; summary: { en: string; fi: string } };
      officialSources: unknown[];
    };
    expect(json.latestActualYear).toBe(2025);
    expect(json.latestBudgetYear).toBe(2026);
    expect(json.nationalOverview.generalGovConsolidatedSpendingEur).toBeGreaterThan(150e9);
    expect(json.state2025Actual.fiscalYear).toBe(2025);
    expect(json.state2026Budget.fiscalYear).toBe(2026);
    expect(json.tiers.map((t) => t.tier)).toEqual([...TIER_ORDER]);
    expect(json.tiers.every((t) => t.topFindings.length > 0)).toBe(true);
    expect(json.soteReform2023Note.effectiveDate).toBe("2023-01-01");
    expect(json.officialSources.length).toBeGreaterThanOrEqual(18);
  });

  it("serves /api/v1/search with bilingual matching, limit clamping (1..100), and 400 validation", async () => {
    const res = await worker.fetch(
      new Request("https://finlandspends.com/api/v1/search?q=jyvaskyla&kind=jurisdiction&limit=5"),
      env,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expectBaseSecurityHeaders(res, "'none'");

    const json = (await res.json()) as {
      count: number;
      filters: { limit: number; kind: string };
      results: Array<{ slug: string; urls: { en: string; fi: string } }>;
    };
    expect(json.filters.limit).toBe(5);
    expect(json.results[0]?.slug).toBe("jyvaskyla");
    expect(json.results[0]?.urls.en).toBe("https://finlandspends.com/en/budget/jyvaskyla");

    // Limit clamping: 500 -> 100, 0 -> 1
    const highLimit = (await (
      await worker.fetch(
        new Request("https://finlandspends.com/api/v1/search?q=&limit=500"),
        env,
      )
    ).json()) as { filters: { limit: number }; count: number };
    expect(highLimit.filters.limit).toBe(100);
    expect(highLimit.count).toBeLessThanOrEqual(100);

    const lowLimit = (await (
      await worker.fetch(
        new Request("https://finlandspends.com/api/v1/search?q=&limit=0"),
        env,
      )
    ).json()) as { filters: { limit: number }; count: number };
    expect(lowLimit.filters.limit).toBe(1);
    expect(lowLimit.count).toBe(1);

    for (const badUrl of [
      "https://finlandspends.com/api/v1/search?tier=invalid",
      "https://finlandspends.com/api/v1/search?kind=invalid",
      "https://finlandspends.com/api/v1/search?limit=abc",
    ]) {
      const badRes = await worker.fetch(new Request(badUrl), env);
      expect(badRes.status, badUrl).toBe(400);
      expect(badRes.headers.get("Cache-Control")).toBe("no-store");
    }
  });

  it("serves /api/v1/tax with real 2025 Finlex tax receipts, ageGroup aliases, and strict 400 validation", async () => {
    const res = await worker.fetch(
      new Request(
        "https://finlandspends.com/api/v1/tax?income=50000&municipality=tampere&ageGroup=53to62",
      ),
      env,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expectBaseSecurityHeaders(res, "'none'");

    const json = (await res.json()) as {
      fiscalYear: number;
      grossIncomeEur: number;
      municipalitySlug: string;
      countySlug: string;
      ageGroup: string;
      effectiveDirectTaxRatePct: number;
      countyServices: { stateFunded: boolean };
      stateMinistries: unknown[];
      sources: unknown[];
    };
    expect(json.fiscalYear).toBe(2025);
    expect(json.grossIncomeEur).toBe(50000);
    expect(json.municipalitySlug).toBe("tampere");
    expect(json.countySlug).toBe("pirkanmaa");
    expect(json.ageGroup).toBe("53-62");
    expect(json.effectiveDirectTaxRatePct).toBeGreaterThan(25);
    expect(json.countyServices.stateFunded).toBe(true);
    expect(json.stateMinistries.length).toBe(15);
    expect(json.sources.length).toBeGreaterThan(0);

    // 63plus alias & zero income
    const plus63 = await worker.fetch(
      new Request(
        "https://finlandspends.com/api/v1/tax?income=0&municipality=helsinki&ageGroup=63plus",
      ),
      env,
    );
    expect(plus63.status).toBe(200);
    const plus63Json = (await plus63.json()) as { ageGroup: string; netTakeHomeEur: number };
    expect(plus63Json.ageGroup).toBe("63-64");
    expect(plus63Json.netTakeHomeEur).toBe(0);

    for (const badUrl of [
      "https://finlandspends.com/api/v1/tax?municipality=helsinki",
      "https://finlandspends.com/api/v1/tax?income=-100&municipality=helsinki",
      "https://finlandspends.com/api/v1/tax?income=NaN&municipality=helsinki",
      "https://finlandspends.com/api/v1/tax?income=999999999&municipality=helsinki",
      "https://finlandspends.com/api/v1/tax?income=50000&municipality=atlantis",
      "https://finlandspends.com/api/v1/tax?income=50000&municipality=helsinki&ageGroup=teen",
    ]) {
      const badRes = await worker.fetch(new Request(badUrl), env);
      expect(badRes.status, badUrl).toBe(400);
      expect(badRes.headers.get("Cache-Control")).toBe("no-store");
    }
  });

  it("serves valid OpenAPI 3.1.0 schema at /api/v1/openapi.json documenting all API, RSS, and MCP paths", async () => {
    const res = await worker.fetch(
      new Request("https://finlandspends.com/api/v1/openapi.json"),
      env,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expectBaseSecurityHeaders(res, "'none'");

    const spec = (await res.json()) as {
      openapi: string;
      info: { title: string; version: string };
      paths: Record<string, unknown>;
    };
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.info.title).toContain("Finland Spends");
    for (const expectedPath of [
      "/api/v1/health",
      "/api/v1/overview",
      "/api/v1/briefing",
      "/api/v1/tiers",
      "/api/v1/sources",
      "/api/v1/jurisdictions",
      "/api/v1/jurisdictions/{slug}",
      "/api/v1/compare",
      "/api/v1/anomalies",
      "/api/v1/search",
      "/api/v1/tax",
      "/api/v1/openapi.json",
      "/feeds/outliers.xml",
      "/api/mcp",
    ]) {
      expect(spec.paths[expectedPath], `missing OpenAPI path ${expectedPath}`).toBeDefined();
    }
  });

  it("serves valid RSS 2.0 feed at /feeds/outliers.xml (EN & FI) with all 37 outliers, atom:link self, and host hygiene", async () => {
    const enRes = await worker.fetch(
      new Request("https://finlandspends.com/feeds/outliers.xml", {
        headers: { "X-Forwarded-Host": "evil.example" },
      }),
      env,
    );
    expect(enRes.status).toBe(200);
    expect(enRes.headers.get("Content-Type")).toBe("application/rss+xml; charset=utf-8");
    expect(enRes.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect(enRes.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expectBaseSecurityHeaders(enRes, "'none'");

    const enXml = await enRes.text();
    expect(enXml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(enXml).toContain('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">');
    expect(enXml).toContain(
      '<atom:link href="https://finlandspends.com/feeds/outliers.xml" rel="self" type="application/rss+xml" />',
    );
    expect(enXml).not.toContain("evil.example");
    expect(enXml.match(/<item>/g)?.length).toBe(37);
    expect(enXml).toContain("<guid isPermaLink=\"true\">https://finlandspends.com/en/leads#");
    expect(enXml).toContain("<category>county</category>");
    expect(enXml).toContain("<category>municipality</category>");

    const fiRes = await worker.fetch(
      new Request("https://finlandspends.com/feeds/outliers.xml?lang=fi"),
      env,
    );
    expect(fiRes.status).toBe(200);
    const fiXml = await fiRes.text();
    expect(fiXml).toContain("<language>fi-fi</language>");
    expect(fiXml).toContain(
      '<atom:link href="https://finlandspends.com/feeds/outliers.xml?lang=fi" rel="self" type="application/rss+xml" />',
    );
    expect(fiXml.match(/<item>/g)?.length).toBe(37);
    expect(fiXml).toContain("https://finlandspends.com/fi/leads#");

    const badTierFeed = await worker.fetch(
      new Request("https://finlandspends.com/feeds/outliers.xml?tier=bad"),
      env,
    );
    expect(badTierFeed.status).toBe(400);

    const postFeed = await worker.fetch(
      new Request("https://finlandspends.com/feeds/outliers.xml", { method: "POST" }),
      env,
    );
    expect(postFeed.status).toBe(405);
  });

  it("serves Streamable HTTP Remote MCP server at /api/mcp (GET, OPTIONS, POST JSON-RPC 2.0, 7 tools, 64 KiB cap)", async () => {
    // 1. OPTIONS CORS preflight
    const optRes = await worker.fetch(
      new Request("https://finlandspends.com/api/mcp", { method: "OPTIONS" }),
      env,
    );
    expect(optRes.status).toBe(204);
    expect(optRes.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(optRes.headers.get("Access-Control-Allow-Methods")).toContain("POST");
    expect(optRes.headers.get("Cache-Control")).toBe("no-store");
    expectBaseSecurityHeaders(optRes, "'none'");

    // 2. GET discovery server card
    const cardRes = await worker.fetch(
      new Request("https://finlandspends.com/api/mcp"),
      env,
    );
    expect(cardRes.status).toBe(200);
    expect(cardRes.headers.get("Cache-Control")).toBe("no-store");
    expect(cardRes.headers.get("MCP-Protocol-Version")).toBe("2025-03-26");
    const card = (await cardRes.json()) as {
      serverInfo: { name: string };
      tools: Array<{ name: string }>;
    };
    expect(card.serverInfo.name).toBe("finlandspends-mcp");
    expect(card.tools.map((t) => t.name)).toEqual([
      "get_finland_overview",
      "list_jurisdictions",
      "get_jurisdiction_budget",
      "compare_peers",
      "list_fiscal_outliers",
      "calculate_finnish_tax_receipt",
      "search_finland_spending",
    ]);

    const mcpPost = async (body: unknown) =>
      worker.fetch(
        new Request("https://finlandspends.com/api/mcp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: typeof body === "string" ? body : JSON.stringify(body),
        }),
        env,
      );

    // 3. initialize, notifications/initialized, ping, tools/list
    const initRes = await mcpPost({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-03-26" },
    });
    expect(initRes.status).toBe(200);
    expect(initRes.headers.get("Cache-Control")).toBe("no-store");
    const initJson = (await initRes.json()) as {
      id: number;
      result: { protocolVersion: string; serverInfo: { name: string } };
    };
    expect(initJson.id).toBe(1);
    expect(initJson.result.protocolVersion).toBe("2025-03-26");
    expect(initJson.result.serverInfo.name).toBe("finlandspends-mcp");

    const notifRes = await mcpPost({
      jsonrpc: "2.0",
      method: "notifications/initialized",
    });
    expect(notifRes.status).toBe(202);
    expect(await notifRes.text()).toBe("");

    const pingJson = (await (
      await mcpPost({ jsonrpc: "2.0", id: 2, method: "ping" })
    ).json()) as { result: Record<string, never> };
    expect(pingJson.result).toEqual({});

    const listJson = (await (
      await mcpPost({ jsonrpc: "2.0", id: 3, method: "tools/list" })
    ).json()) as {
      result: { tools: Array<{ name: string; annotations: { readOnlyHint: boolean } }> };
    };
    expect(listJson.result.tools.length).toBe(7);
    expect(listJson.result.tools.every((t) => t.annotations.readOnlyHint)).toBe(true);

    // 4. tools/call: compare_peers (same-tier passes; mixed-tier returns error!)
    const compareOk = (await (
      await mcpPost({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: {
          name: "compare_peers",
          arguments: { tier: "county", ids: ["pirkanmaa", "southwest-finland"] },
        },
      })
    ).json()) as {
      result: { isError: boolean; structuredContent: { count: number; tier: string } };
    };
    expect(compareOk.result.isError).toBe(false);
    expect(compareOk.result.structuredContent.count).toBe(2);
    expect(compareOk.result.structuredContent.tier).toBe("county");

    const compareMixed = (await (
      await mcpPost({
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: {
          name: "compare_peers",
          arguments: { tier: "county", ids: ["pirkanmaa", "helsinki"] },
        },
      })
    ).json()) as {
      result: { isError: boolean; structuredContent: { error: string; actualTier: string } };
    };
    expect(compareMixed.result.isError).toBe(true);
    expect(compareMixed.result.structuredContent.actualTier).toBe("municipality");

    // 5. tools/call: calculate_finnish_tax_receipt
    const taxCall = (await (
      await mcpPost({
        jsonrpc: "2.0",
        id: 6,
        method: "tools/call",
        params: {
          name: "calculate_finnish_tax_receipt",
          arguments: {
            grossIncomeEur: 50000,
            municipalitySlug: "tampere",
            ageGroup: "63plus",
          },
        },
      })
    ).json()) as {
      result: {
        isError: boolean;
        structuredContent: {
          municipalitySlug: string;
          countySlug: string;
          countyServices: { stateFunded: boolean };
        };
      };
    };
    expect(taxCall.result.isError).toBe(false);
    expect(taxCall.result.structuredContent.municipalitySlug).toBe("tampere");
    expect(taxCall.result.structuredContent.countySlug).toBe("pirkanmaa");
    expect(taxCall.result.structuredContent.countyServices.stateFunded).toBe(true);

    // 6. tools/call: remaining 5 tools
    const overviewCall = (await (
      await mcpPost({
        jsonrpc: "2.0",
        id: 7,
        method: "tools/call",
        params: { name: "get_finland_overview", arguments: {} },
      })
    ).json()) as { result: { isError: boolean; structuredContent: { latestActualYear: number } } };
    expect(overviewCall.result.isError).toBe(false);
    expect(overviewCall.result.structuredContent.latestActualYear).toBe(2025);

    const listJurisCall = (await (
      await mcpPost({
        jsonrpc: "2.0",
        id: 8,
        method: "tools/call",
        params: { name: "list_jurisdictions", arguments: { tier: "municipality" } },
      })
    ).json()) as { result: { isError: boolean; structuredContent: { count: number } } };
    expect(listJurisCall.result.isError).toBe(false);
    expect(listJurisCall.result.structuredContent.count).toBe(35);

    const budgetCall = (await (
      await mcpPost({
        jsonrpc: "2.0",
        id: 9,
        method: "tools/call",
        params: { name: "get_jurisdiction_budget", arguments: { slug: "pirkanmaa" } },
      })
    ).json()) as { result: { isError: boolean; structuredContent: { jurisdiction: { slug: string } } } };
    expect(budgetCall.result.isError).toBe(false);
    expect(budgetCall.result.structuredContent.jurisdiction.slug).toBe("pirkanmaa");

    const outliersCall = (await (
      await mcpPost({
        jsonrpc: "2.0",
        id: 10,
        method: "tools/call",
        params: {
          name: "list_fiscal_outliers",
          arguments: { tier: "county", kind: "deficit_pressure" },
        },
      })
    ).json()) as { result: { isError: boolean; structuredContent: { count: number } } };
    expect(outliersCall.result.isError).toBe(false);
    expect(outliersCall.result.structuredContent.count).toBe(6);

    const searchCall = (await (
      await mcpPost({
        jsonrpc: "2.0",
        id: 11,
        method: "tools/call",
        params: {
          name: "search_finland_spending",
          arguments: { query: "Puolustusministeriö", kind: "ministry", limit: 5 },
        },
      })
    ).json()) as {
      result: { isError: boolean; structuredContent: { results: Array<{ slug: string }> } };
    };
    expect(searchCall.result.isError).toBe(false);
    expect(searchCall.result.structuredContent.results[0]?.slug).toBe("defence");

    // 7. Strict error handling: invalid JSON (-32700), unknown method (-32601), oversized >64 KiB (413), bad HTTP method (405)
    const parseErrRes = await mcpPost("{broken json");
    expect(parseErrRes.status).toBe(400);
    const parseErrJson = (await parseErrRes.json()) as { error: { code: number } };
    expect(parseErrJson.error.code).toBe(-32700);

    const methodErrJson = (await (
      await mcpPost({ jsonrpc: "2.0", id: 12, method: "nope/method" })
    ).json()) as { error: { code: number } };
    expect(methodErrJson.error.code).toBe(-32601);

    const hugeBody = JSON.stringify({
      jsonrpc: "2.0",
      id: 13,
      method: "ping",
      params: { pad: "x".repeat(70_000) },
    });
    const tooLargeRes = await mcpPost(hugeBody);
    expect(tooLargeRes.status).toBe(413);
    const tooLargeJson = (await tooLargeRes.json()) as { error: { code: number } };
    expect(tooLargeJson.error.code).toBe(-32600);

    const delRes = await worker.fetch(
      new Request("https://finlandspends.com/api/mcp", { method: "DELETE" }),
      env,
    );
    expect(delRes.status).toBe(405);
  });

  it("serves unique SSR metadata, canonicals, hreflang, and OG images on /leads, /tax, /search, and new embeds", async () => {
    const cases = [
      {
        path: "/en/leads",
        lang: "en",
        titlePart: "Finnish Fiscal Outliers",
        canonical: "https://finlandspends.com/en/leads",
        ogImage: "https://finlandspends.com/og/leads-en.png",
        rss: "https://finlandspends.com/feeds/outliers.xml?lang=en",
      },
      {
        path: "/fi/leads",
        lang: "fi",
        titlePart: "Julkisen talouden poikkeamat",
        canonical: "https://finlandspends.com/fi/leads",
        ogImage: "https://finlandspends.com/og/leads-fi.png",
        rss: "https://finlandspends.com/feeds/outliers.xml?lang=fi",
      },
      {
        path: "/en/tax",
        lang: "en",
        titlePart: "Finnish Taxpayer Receipt",
        canonical: "https://finlandspends.com/en/tax",
        ogImage: "https://finlandspends.com/og/tax-en.png",
      },
      {
        path: "/fi/tax",
        lang: "fi",
        titlePart: "Verokuitti 2025",
        canonical: "https://finlandspends.com/fi/tax",
        ogImage: "https://finlandspends.com/og/tax-fi.png",
      },
      {
        path: "/en/search",
        lang: "en",
        titlePart: "Search Finnish Public Spending",
        canonical: "https://finlandspends.com/en/search",
        ogImage: "https://finlandspends.com/og/en.png",
      },
      {
        path: "/fi/search",
        lang: "fi",
        titlePart: "Hae julkisia menoja",
        canonical: "https://finlandspends.com/fi/search",
        ogImage: "https://finlandspends.com/og/fi.png",
      },
    ];

    for (const c of cases) {
      const res = await worker.fetch(
        new Request(`https://finlandspends.com${c.path}`),
        env,
      );
      expect(res.status, c.path).toBe(200);
      expectBaseSecurityHeaders(res, "'none'");
      const html = await res.text();
      expect(html).toContain(`<html lang="${c.lang}">`);
      expect(html).toContain(c.titlePart);
      expect(html).toContain(`<link rel="canonical" href="${c.canonical}" />`);
      expect(html).toContain(`<meta property="og:image" content="${c.ogImage}" />`);
      if (c.rss) {
        expect(html).toContain(`type="application/rss+xml"`);
        expect(html).toContain(c.rss);
      }
    }

    // Query-aware metadata on new embed routes
    const embedOutlierRes = await worker.fetch(
      new Request(
        "https://finlandspends.com/en/embed/outlier?id=county-deficit-central-finland",
      ),
      env,
    );
    expect(embedOutlierRes.status).toBe(200);
    expectBaseSecurityHeaders(embedOutlierRes, "*");
    const embedOutlierHtml = await embedOutlierRes.text();
    expect(embedOutlierHtml).toContain("Central Finland");
    expect(embedOutlierHtml).toContain('<meta name="robots" content="noindex, follow" />');

    const embedBudgetRes = await worker.fetch(
      new Request("https://finlandspends.com/fi/embed/budget?slug=helsinki"),
      env,
    );
    expect(embedBudgetRes.status).toBe(200);
    expectBaseSecurityHeaders(embedBudgetRes, "*");
    const embedBudgetHtml = await embedBudgetRes.text();
    expect(embedBudgetHtml).toContain("Helsinki");
    expect(embedBudgetHtml).toContain(
      '<meta property="og:image" content="https://finlandspends.com/og/municipalities-fi.png" />',
    );
  });
});
