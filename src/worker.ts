import { ALL_JURISDICTIONS, overview, sources, tiers } from "./data";

interface AssetsBinding {
  fetch(request: Request | string): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsBinding;
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": "frame-ancestors 'self'",
};

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/v1/health") {
      return withSecurityHeaders(
        Response.json(
          {
            ok: true,
            latestActualYear: overview.latestActualYear,
            tiers: tiers.length,
            jurisdictions: ALL_JURISDICTIONS.length,
            sources: sources.length,
          },
          {
            headers: {
              "Cache-Control": "public, max-age=300",
            },
          },
        ),
      );
    }

    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status !== 404) {
      return withSecurityHeaders(assetResponse);
    }

    const indexUrl = new URL("/index.html", url.origin);
    const indexResponse = await env.ASSETS.fetch(new Request(indexUrl, request));
    return withSecurityHeaders(indexResponse);
  },
};
