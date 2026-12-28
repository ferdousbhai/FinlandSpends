import { TIER_ORDER } from "@/data";
import {
  CANONICAL_ORIGIN,
  MAX_TAX_INCOME_EUR,
  VALID_OUTLIER_KINDS,
  VALID_OUTLIER_SEVERITIES,
  VALID_SEARCH_KINDS,
  VALID_TAX_AGE_GROUPS_INPUT,
} from "./constants";

export function buildOpenApiSpec(
  baseUrl = CANONICAL_ORIGIN,
): Record<string, unknown> {
  const cleanBase = baseUrl.replace(/\/+$/, "");

  const errorResponseRef = {
    description: "Invalid query or path parameter.",
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ErrorResponse" },
      },
    },
  };

  return {
    openapi: "3.1.0",
    info: {
      title: "Finland Spends Public Data API",
      version: "2.0.0",
      summary:
        "Machine-readable Finnish public-spending budgets across 4 strictly separated government tiers, same-tier peer comparisons, fiscal outliers, 2025 taxpayer receipts, unified bilingual search, RSS feed, and Streamable HTTP MCP endpoint.",
      description:
        "Public read-only REST API, RSS 2.0 feed, and Model Context Protocol (MCP) server for Finland Spends. Finland's 4 government tiers (state, county, municipality, social_security) are strictly isolated in scales, peer medians, rankings, and comparisons.",
      contact: {
        name: "Finland Spends",
        url: cleanBase,
      },
      license: {
        name: "Official Finnish Open Data Attribution",
        url: `${cleanBase}/llms.txt`,
      },
    },
    externalDocs: {
      description: "AI-readable dataset and API directory (llms.txt)",
      url: `${cleanBase}/llms.txt`,
    },
    servers: [
      {
        url: cleanBase,
        description: "Finland Spends Production",
      },
    ],
    tags: [
      {
        name: "Overview",
        description:
          "Health check, consolidated General Government (S13) overview, executive fiscal briefing, tiers, and verified official sources.",
      },
      {
        name: "Jurisdictions",
        description:
          "Audited FY 2025 budgets across all 61 Finnish public jurisdictions (1 state, 23 wellbeing county areas, 35 cities, 2 social security sub-sectors).",
      },
      {
        name: "Comparison",
        description:
          "Strictly same-tier peer comparison with peer medians and ranks.",
      },
      {
        name: "Outliers",
        description:
          "37 deterministic same-tier fiscal outliers with official source citations and RSS 2.0 syndication.",
      },
      {
        name: "Search & Tax",
        description:
          "Unified EN/FI spending search and 2025 Finlex statutory Finnish taxpayer receipt calculator.",
      },
      {
        name: "MCP & Discovery",
        description:
          "Streamable HTTP Remote MCP server (/api/mcp) and OpenAPI 3.1.0 schema.",
      },
    ],
    paths: {
      "/api/v1/health": {
        get: {
          operationId: "getHealth",
          summary: "Service health and dataset counts",
          tags: ["Overview"],
          responses: {
            "200": {
              description: "Service health metadata (Cache-Control: no-store).",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: [
                      "ok",
                      "service",
                      "siteUrl",
                      "latestActualYear",
                      "latestBudgetYear",
                      "tiers",
                      "jurisdictions",
                      "outliers",
                      "sources",
                    ],
                    properties: {
                      ok: { type: "boolean" },
                      service: { type: "string" },
                      siteUrl: { type: "string", format: "uri" },
                      latestActualYear: { type: "integer" },
                      latestBudgetYear: { type: "integer" },
                      generatedAt: { type: "string", format: "date-time" },
                      tiers: { type: "integer" },
                      jurisdictions: { type: "integer" },
                      outliers: { type: "integer" },
                      searchItems: { type: "integer" },
                      municipalTaxRates: { type: "integer" },
                      sources: { type: "integer" },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/v1/overview": {
        get: {
          operationId: "getOverview",
          summary: "National consolidated overview and 4 tier summaries",
          tags: ["Overview"],
          responses: {
            "200": {
              description:
                "National General Government (S13) actuals, 2025/2026 State budget summaries, 2019–2025 history, and all 4 tier summaries.",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
          },
        },
      },
      "/api/v1/briefing": {
        get: {
          operationId: "getExecutiveBriefing",
          summary: "Executive Finnish fiscal snapshot across all 4 tiers",
          description:
            "Returns consolidated national figures, FY 2025 State actuals and FY 2026 effective budget, per-tier medians and top findings, the 2023 sote reform discontinuity note, and all verified official sources.",
          tags: ["Overview"],
          responses: {
            "200": {
              description: "Structured executive fiscal briefing.",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
          },
        },
      },
      "/api/v1/tiers": {
        get: {
          operationId: "listTiers",
          summary: "List Finland's 4 strictly separated government tiers",
          tags: ["Overview"],
          responses: {
            "200": {
              description: "All 4 tier summaries in canonical order.",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
          },
        },
      },
      "/api/v1/sources": {
        get: {
          operationId: "listSources",
          summary: "List all verified official Finnish data sources",
          tags: ["Overview"],
          responses: {
            "200": {
              description:
                "Statistics Finland, State Treasury, THL, and Finlex source citations.",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
          },
        },
      },
      "/api/v1/jurisdictions": {
        get: {
          operationId: "listJurisdictions",
          summary: "List public jurisdictions (optionally filtered by tier)",
          tags: ["Jurisdictions"],
          parameters: [
            {
              name: "tier",
              in: "query",
              description:
                "Optional government tier filter. Omit for all 61 entities with per-tier peer ranks.",
              schema: { type: "string", enum: [...TIER_ORDER] },
            },
          ],
          responses: {
            "200": {
              description: "Jurisdiction summaries with same-tier peer ranks.",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
            "400": errorResponseRef,
          },
        },
      },
      "/api/v1/jurisdictions/{slug}": {
        get: {
          operationId: "getJurisdictionBySlug",
          summary: "Get full budget detail for one Finnish jurisdiction",
          tags: ["Jurisdictions"],
          parameters: [
            {
              name: "slug",
              in: "path",
              required: true,
              description:
                "Unique jurisdiction slug (e.g. `finland`, `pirkanmaa`, `helsinki`, `employment-pensions`).",
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description:
                "Complete jurisdiction budget, spending/revenue breakdown, same-tier peer ranks, and sources.",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
            "404": {
              description: "Jurisdiction slug not found.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/v1/compare": {
        get: {
          operationId: "compareSameTierPeers",
          summary: "Compare multiple jurisdictions within one government tier",
          description:
            "Strictly same-tier comparison. Mixing slugs from different government tiers returns HTTP 400.",
          tags: ["Comparison"],
          parameters: [
            {
              name: "tier",
              in: "query",
              required: true,
              description: "Government tier that all requested slugs must belong to.",
              schema: { type: "string", enum: [...TIER_ORDER] },
            },
            {
              name: "ids",
              in: "query",
              required: true,
              description:
                "Comma-separated slugs belonging to `tier` (e.g. `pirkanmaa,southwest-finland,north-ostrobothnia`).",
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description: "Same-tier comparison payload with peer medians and ranks.",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
            "400": errorResponseRef,
          },
        },
      },
      "/api/v1/anomalies": {
        get: {
          operationId: "listFiscalAnomalies",
          summary: "List source-cited same-tier Finnish fiscal outliers",
          description:
            "Returns deterministic fiscal outliers computed strictly within each of Finland's 4 government tiers, filterable by tier, severity, and outlier kind.",
          tags: ["Outliers"],
          parameters: [
            {
              name: "tier",
              in: "query",
              description: "Filter by government tier.",
              schema: { type: "string", enum: [...TIER_ORDER] },
            },
            {
              name: "severity",
              in: "query",
              description: "Filter by outlier severity.",
              schema: { type: "string", enum: [...VALID_OUTLIER_SEVERITIES] },
            },
            {
              name: "kind",
              in: "query",
              description: "Filter by outlier category.",
              schema: { type: "string", enum: [...VALID_OUTLIER_KINDS] },
            },
          ],
          responses: {
            "200": {
              description: "Filtered same-tier fiscal outliers with per-tier distributions.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["count", "filters", "anomalies"],
                    properties: {
                      siteUrl: { type: "string", format: "uri" },
                      feedUrl: { type: "string", format: "uri" },
                      count: { type: "integer" },
                      filters: { type: "object" },
                      tierDistributions: { type: "object" },
                      anomalies: {
                        type: "array",
                        items: { $ref: "#/components/schemas/FiscalOutlier" },
                      },
                    },
                  },
                },
              },
            },
            "400": errorResponseRef,
          },
        },
      },
      "/api/v1/search": {
        get: {
          operationId: "searchSpending",
          summary: "Search Finnish budgets, ministries, COFOG functions, categories, and outliers",
          description:
            "Diacritic-insensitive bilingual (EN + FI) search across all 61 jurisdictions, 15 State ministries, 10 COFOG functions, service categories, and 37 fiscal outliers.",
          tags: ["Search & Tax"],
          parameters: [
            {
              name: "q",
              in: "query",
              description: "Search query in English or Finnish (optional; omit for top-ranked items).",
              schema: { type: "string" },
            },
            {
              name: "tier",
              in: "query",
              description: "Optional government tier filter.",
              schema: { type: "string", enum: [...TIER_ORDER] },
            },
            {
              name: "kind",
              in: "query",
              description: "Optional indexed entity kind filter.",
              schema: { type: "string", enum: [...VALID_SEARCH_KINDS] },
            },
            {
              name: "limit",
              in: "query",
              description: "Maximum number of results (clamped to 1..100, default 20).",
              schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
            },
          ],
          responses: {
            "200": {
              description: "Ranked search results with EN/FI deep links.",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
            "400": errorResponseRef,
          },
        },
      },
      "/api/v1/tax": {
        get: {
          operationId: "calculateFinnishTaxReceipt",
          summary: "Calculate a 2025 Finnish taxpayer receipt",
          description:
            "Computes 2025 Finnish State progressive tax, municipal tax (kunnallisvero across 35 cities), Yle tax, statutory TyEL/Kela/unemployment contributions, and estimated VAT, allocating euros across State ministries, municipal services, state-funded wellbeing county services (not double-counted), and social security.",
          tags: ["Search & Tax"],
          parameters: [
            {
              name: "income",
              in: "query",
              required: true,
              description: `Annual gross wage income in EUR (0 to ${MAX_TAX_INCOME_EUR}).`,
              schema: {
                type: "number",
                minimum: 0,
                maximum: MAX_TAX_INCOME_EUR,
              },
            },
            {
              name: "municipality",
              in: "query",
              required: true,
              description: "Covered Finnish municipality slug (e.g. `helsinki`, `tampere`, `oulu`).",
              schema: { type: "string" },
            },
            {
              name: "ageGroup",
              in: "query",
              description: "Statutory TyEL / social contribution age bracket.",
              schema: {
                type: "string",
                enum: [...VALID_TAX_AGE_GROUPS_INPUT],
                default: "under53",
              },
            },
            {
              name: "includeChurchTax",
              in: "query",
              description: "Include Evangelical Lutheran church tax for the selected municipality (default false).",
              schema: { type: "boolean", default: false },
            },
            {
              name: "includeEstimatedVat",
              in: "query",
              description: "Include estimated consumption VAT under 2025 Finnish rates (default true).",
              schema: { type: "boolean", default: true },
            },
          ],
          responses: {
            "200": {
              description: "Itemized 2025 Finnish taxpayer receipt.",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
            "400": errorResponseRef,
          },
        },
      },
      "/api/v1/openapi.json": {
        get: {
          operationId: "getOpenApiSpec",
          summary: "OpenAPI 3.1.0 specification document",
          tags: ["MCP & Discovery"],
          responses: {
            "200": {
              description: "OpenAPI 3.1.0 JSON schema.",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
          },
        },
      },
      "/feeds/outliers.xml": {
        get: {
          operationId: "getOutliersRssFeed",
          summary: "RSS 2.0 feed of all 37 Finnish fiscal outliers",
          tags: ["Outliers"],
          parameters: [
            {
              name: "lang",
              in: "query",
              description: "Feed language (`en` or `fi`, default `en`).",
              schema: { type: "string", enum: ["en", "fi"], default: "en" },
            },
            {
              name: "tier",
              in: "query",
              description: "Optional tier filter.",
              schema: { type: "string", enum: [...TIER_ORDER] },
            },
            {
              name: "severity",
              in: "query",
              description: "Optional severity filter.",
              schema: { type: "string", enum: [...VALID_OUTLIER_SEVERITIES] },
            },
          ],
          responses: {
            "200": {
              description: "Valid RSS 2.0 XML feed with atom:link self reference.",
              content: {
                "application/rss+xml": {
                  schema: { type: "string" },
                },
              },
            },
            "400": errorResponseRef,
          },
        },
      },
      "/api/mcp": {
        get: {
          operationId: "getMcpServerCard",
          summary: "Streamable HTTP MCP server card and capability manifest",
          tags: ["MCP & Discovery"],
          responses: {
            "200": {
              description: "MCP server metadata, protocol versions, and 7 read-only tools.",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
          },
        },
        post: {
          operationId: "callMcpJsonRpc",
          summary: "Model Context Protocol (JSON-RPC 2.0 Streamable HTTP) endpoint",
          description:
            "Supports `initialize`, `notifications/initialized`, `ping`, `tools/list`, `tools/call`, `resources/list`, and `resources/read`. Enforces a 64 KiB body cap and `Cache-Control: no-store`.",
          tags: ["MCP & Discovery"],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/JsonRpcRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "JSON-RPC 2.0 response payload.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/JsonRpcResponse" },
                },
              },
            },
            "202": {
              description: "Notification accepted (no JSON-RPC id).",
            },
            "400": {
              description: "Malformed JSON body (JSON-RPC parse error -32700).",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/JsonRpcResponse" },
                },
              },
            },
            "413": {
              description: "Request body exceeds 64 KiB cap.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/JsonRpcResponse" },
                },
              },
            },
          },
        },
        options: {
          operationId: "optionsMcp",
          summary: "CORS preflight for Streamable HTTP MCP clients",
          tags: ["MCP & Discovery"],
          responses: {
            "204": {
              description: "CORS preflight response.",
            },
          },
        },
      },
    },
    components: {
      schemas: {
        ErrorResponse: {
          type: "object",
          required: ["error"],
          properties: {
            error: { type: "string" },
          },
          additionalProperties: true,
        },
        BilingualText: {
          type: "object",
          required: ["en", "fi"],
          properties: {
            en: { type: "string" },
            fi: { type: "string" },
          },
        },
        FiscalOutlier: {
          type: "object",
          required: [
            "id",
            "tier",
            "kind",
            "severity",
            "score",
            "jurisdictionSlug",
            "title",
            "summary",
            "caveat",
            "metricLabel",
            "metricUnit",
            "metricFormatted",
            "fiscalYear",
            "sourceIds",
            "compareIds",
          ],
          properties: {
            id: { type: "string" },
            tier: { type: "string", enum: [...TIER_ORDER] },
            kind: { type: "string", enum: [...VALID_OUTLIER_KINDS] },
            severity: { type: "string", enum: [...VALID_OUTLIER_SEVERITIES] },
            score: { type: "number" },
            jurisdictionSlug: { type: "string" },
            title: { $ref: "#/components/schemas/BilingualText" },
            summary: { $ref: "#/components/schemas/BilingualText" },
            caveat: { $ref: "#/components/schemas/BilingualText" },
            metricLabel: { $ref: "#/components/schemas/BilingualText" },
            metricUnit: {
              type: "string",
              enum: ["eur_per_capita", "eur_total", "pct"],
            },
            metricFormatted: { $ref: "#/components/schemas/BilingualText" },
            metricValueEur: { type: "number" },
            metricValuePct: { type: "number" },
            peerMedianEur: { type: "number" },
            peerMedianPct: { type: "number" },
            deltaPct: { type: "number" },
            fiscalYear: { type: "integer" },
            sourceIds: { type: "array", items: { type: "string" } },
            compareIds: { type: "array", items: { type: "string" } },
          },
        },
        JsonRpcRequest: {
          type: "object",
          required: ["jsonrpc", "method"],
          properties: {
            jsonrpc: { type: "string", const: "2.0" },
            id: { type: ["string", "number", "null"] },
            method: { type: "string" },
            params: { type: "object" },
          },
        },
        JsonRpcResponse: {
          type: "object",
          required: ["jsonrpc", "id"],
          properties: {
            jsonrpc: { type: "string", const: "2.0" },
            id: { type: ["string", "number", "null"] },
            result: { type: "object" },
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: { type: "integer" },
                message: { type: "string" },
                data: {},
              },
            },
          },
        },
      },
    },
  };
}
