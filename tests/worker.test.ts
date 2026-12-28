import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_JURISDICTIONS, TIER_ORDER, getTierSummary } from "@/data";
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

  it("sets frame-ancestors * ONLY on /{en,fi}/embed/compare and 'none' everywhere else", async () => {
    for (const embedPath of ["/en/embed/compare", "/fi/embed/compare"]) {
      const res = await worker.fetch(
        new Request(`https://finlandspends.com${embedPath}?tier=county`),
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
      "/en/compare",
      "/en/methodology",
      "/en/budget/pirkanmaa",
      "/en/embed/unknown",
      "/does-not-exist",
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
    const expectedUrlCount = (3 + ALL_JURISDICTIONS.length) * 2;
    expect(sitemap.match(/<url>/g)?.length).toBe(expectedUrlCount);
    expect(sitemap).not.toContain("/embed/");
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
    expect(llms).toContain("2023 sote reform");
  });

  it("serves real 1200x630 image/png OG cards, immutable /assets/*, favicon.svg, and manifest", async () => {
    const ogCards = [
      "/og/en.png",
      "/og/fi.png",
      "/og/compare-en.png",
      "/og/compare-fi.png",
      "/og/counties-en.png",
      "/og/counties-fi.png",
      "/og/municipalities-en.png",
      "/og/municipalities-fi.png",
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
