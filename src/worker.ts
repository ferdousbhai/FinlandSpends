import { handleApiRequest } from "./server/api";
import {
  CANONICAL_ORIGIN,
  applySecurityHeaders,
  getCanonicalRedirectUrl,
  isLocalHostname,
  negotiateLocale,
  withResponseHeaders,
} from "./server/constants";
import { handleOutliersFeedRequest } from "./server/feeds";
import { handleMcpHttpRequest } from "./server/mcp";
import {
  buildPageMeta,
  matchPageRoute,
  resolveTrailingSlashRedirect,
  rewriteHtmlDocument,
} from "./server/routes";
import { buildLlmsTxt, buildRobotsTxt, buildSitemapXml } from "./server/seo";

export interface AssetsBinding {
  fetch(request: Request | string): Promise<Response>;
}

export interface WorkerEnv {
  ASSETS: AssetsBinding;
}

const STATIC_EXACT_PATHS = new Set<string>([
  "/favicon.svg",
  "/manifest.webmanifest",
]);

function isStaticAssetPath(pathname: string): boolean {
  return (
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/og/") ||
    STATIC_EXACT_PATHS.has(pathname)
  );
}

function getStaticCacheControl(pathname: string): string {
  if (pathname.startsWith("/assets/")) {
    return "public, max-age=31536000, immutable";
  }
  if (pathname.startsWith("/og/")) {
    return "public, max-age=3600";
  }
  return "public, max-age=86400";
}

function textResponse(
  body: string,
  contentType: string,
  cacheControl: string,
  upgradeInsecure: boolean,
  isHead: boolean,
  status = 200,
): Response {
  const headers = new Headers({
    "Content-Type": contentType,
    "Cache-Control": cacheControl,
  });
  applySecurityHeaders(headers, {
    allowFrameEmbed: false,
    upgradeInsecure,
  });
  return new Response(isHead ? null : body, { status, headers });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const upgradeInsecure = url.protocol === "https:";
    const method = request.method.toUpperCase();

    // 1. Canonical domain & HTTPS 301 redirects (strictly from request.url, never X-Forwarded-*)
    const canonicalRedirect = getCanonicalRedirectUrl(url);
    if (canonicalRedirect) {
      const headers = new Headers({
        Location: canonicalRedirect,
        // Workers Cache ignores the host, so storing this would loop the apex.
        "Cache-Control": "no-store",
      });
      applySecurityHeaders(headers, {
        allowFrameEmbed: false,
        upgradeInsecure: true,
      });
      return new Response(null, { status: 301, headers });
    }

    // 2. Streamable HTTP Remote MCP Server (/api/mcp) — supports POST, GET, HEAD, OPTIONS
    if (url.pathname === "/api/mcp" || url.pathname === "/api/mcp/") {
      return handleMcpHttpRequest(request, upgradeInsecure);
    }

    // 3. Public read-only JSON API (/api/*)
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      return handleApiRequest(request, url, upgradeInsecure);
    }

    // 4. Enforce read-only methods on all public web and feed endpoints
    if (method !== "GET" && method !== "HEAD") {
      const headers = new Headers({
        Allow: "GET, HEAD",
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      applySecurityHeaders(headers, {
        allowFrameEmbed: false,
        upgradeInsecure,
      });
      return new Response("Method Not Allowed", { status: 405, headers });
    }

    const isHead = method === "HEAD";

    // 5. Root "/" -> 302 locale redirect (fi if Accept-Language prefers fi, else en)
    if (url.pathname === "/") {
      const locale = negotiateLocale(request.headers.get("Accept-Language"));
      const location = `/${locale}${url.search}`;
      const headers = new Headers({
        Location: location,
        Vary: "Accept-Language",
        "Cache-Control": "private, no-store",
      });
      applySecurityHeaders(headers, {
        allowFrameEmbed: false,
        upgradeInsecure,
      });
      return new Response(null, { status: 302, headers });
    }

    // 6. RSS 2.0 Outliers Feed (/feeds/outliers.xml)
    if (url.pathname === "/feeds/outliers.xml") {
      return handleOutliersFeedRequest(url, upgradeInsecure, isHead);
    }

    // 7. SEO & machine-readable endpoints
    if (url.pathname === "/robots.txt") {
      return textResponse(
        buildRobotsTxt(),
        "text/plain; charset=utf-8",
        "public, max-age=3600",
        upgradeInsecure,
        isHead,
      );
    }

    if (url.pathname === "/sitemap.xml") {
      return textResponse(
        buildSitemapXml(),
        "application/xml; charset=utf-8",
        "public, max-age=3600",
        upgradeInsecure,
        isHead,
      );
    }

    if (url.pathname === "/llms.txt") {
      return textResponse(
        buildLlmsTxt(),
        "text/plain; charset=utf-8",
        "public, max-age=3600",
        upgradeInsecure,
        isHead,
      );
    }

    // 8. Static assets (/assets/*, /og/*.png, /favicon.svg, /manifest.webmanifest)
    if (isStaticAssetPath(url.pathname)) {
      const assetReq = new Request(url.toString(), { method: "GET" });
      const assetResponse = await env.ASSETS.fetch(assetReq);
      if (assetResponse.status === 200) {
        const extraHeaders: Record<string, string> = {
          "Cache-Control": getStaticCacheControl(url.pathname),
        };
        if (url.pathname.startsWith("/og/") && url.pathname.endsWith(".png")) {
          extraHeaders["Content-Type"] = "image/png";
          extraHeaders["Access-Control-Allow-Origin"] = "*";
        } else if (url.pathname === "/favicon.svg") {
          extraHeaders["Content-Type"] = "image/svg+xml; charset=utf-8";
        } else if (url.pathname === "/manifest.webmanifest") {
          extraHeaders["Content-Type"] =
            "application/manifest+json; charset=utf-8";
        }
        return withResponseHeaders(
          assetResponse,
          extraHeaders,
          { allowFrameEmbed: false, upgradeInsecure },
          isHead,
        );
      }

      const headers = new Headers({
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      applySecurityHeaders(headers, {
        allowFrameEmbed: false,
        upgradeInsecure,
      });
      return new Response(isHead ? null : "Not Found", {
        status: 404,
        headers,
      });
    }

    // 9. Canonicalize trailing slash on valid HTML routes (e.g. /en/ -> /en)
    const strippedPath = resolveTrailingSlashRedirect(url.pathname);
    if (strippedPath) {
      const location = isLocalHostname(url.hostname)
        ? `${strippedPath}${url.search}`
        : `${CANONICAL_ORIGIN}${strippedPath}${url.search}`;
      const headers = new Headers({
        Location: location,
        "Cache-Control": "public, max-age=3600",
      });
      applySecurityHeaders(headers, {
        allowFrameEmbed: false,
        upgradeInsecure,
      });
      return new Response(null, { status: 301, headers });
    }

    // 10. Per-page SSR metadata rewrite (200 for valid routes, true 404 for unknown routes/slugs)
    const routeMatch = matchPageRoute(url.pathname);
    const meta = buildPageMeta(routeMatch, url.searchParams);

    const htmlHeaders = new Headers({
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control":
        meta.status === 200
          ? "public, max-age=0, must-revalidate"
          : "no-store",
    });
    if (meta.status === 200) {
      htmlHeaders.set(
        "Cloudflare-CDN-Cache-Control",
        "public, max-age=3600, stale-while-revalidate=86400",
      );
    }
    applySecurityHeaders(htmlHeaders, {
      allowFrameEmbed: meta.isEmbed,
      upgradeInsecure,
    });

    if (isHead) {
      return new Response(null, { status: meta.status, headers: htmlHeaders });
    }

    const indexUrl = new URL("/index.html", url.origin);
    const indexResponse = await env.ASSETS.fetch(
      new Request(indexUrl.toString(), { method: "GET" }),
    );

    if (!indexResponse.ok) {
      return new Response("Application shell unavailable", {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      });
    }

    return rewriteHtmlDocument(indexResponse, meta, htmlHeaders);
  },
};
