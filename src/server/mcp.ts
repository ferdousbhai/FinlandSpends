import {
  ALL_JURISDICTIONS,
  TIER_ORDER,
  getJurisdictionsByTier,
  getSourceById,
  getSourcesForJurisdiction,
  getTierSummary,
  type JurisdictionBudget,
} from "@/data";
import { SEARCH_INDEX_STATS, searchSpending } from "@/data/search";
import {
  TAX_RATES_2025,
  calculateTaxReceipt,
  getMunicipalityTaxInfo,
} from "@/data/tax";
import {
  buildBriefingPayload,
  buildPeerRanks,
  buildTierMedians,
  getJurisdictionByUniqueSlug,
  queryFilteredOutliers,
  summarizeJurisdiction,
} from "./api";
import {
  CANONICAL_ORIGIN,
  MAX_TAX_INCOME_EUR,
  VALID_OUTLIER_KINDS,
  VALID_OUTLIER_SEVERITIES,
  VALID_SEARCH_KINDS,
  VALID_TAX_AGE_GROUPS_INPUT,
  applySecurityHeaders,
  isValidOutlierKind,
  isValidOutlierSeverity,
  isValidSearchKind,
  isValidTier,
  parseTaxAgeGroup,
} from "./constants";
import { buildOpenApiSpec } from "./openapi";
import { buildLlmsTxt } from "./seo";

export const MAX_MCP_BODY_BYTES = 64 * 1024; // 64 KiB
const MAX_BATCH_SIZE = 20;

export const SUPPORTED_PROTOCOL_VERSIONS = [
  "2025-03-26",
  "2024-11-05",
] as const;
export const DEFAULT_PROTOCOL_VERSION = "2025-03-26";

export const MCP_SERVER_INFO = {
  name: "finlandspends-mcp",
  version: "2.0.0",
} as const;

export const MCP_SERVER_INSTRUCTIONS =
  "Query official Finnish public-spending budgets across Finland's 4 strictly separated government tiers (State S1311, 23 Wellbeing Services Counties S13132, 35 Municipalities S13131, and 2 Social Security Fund sectors S1314), compare strictly same-tier peers, inspect 37 source-cited fiscal outliers, calculate 2025 Finlex statutory Finnish taxpayer receipts, and search bilingual EN/FI spending data. Never mix entities from different government tiers on one scale or comparison, and always cite the official primary source URLs returned in tool responses.";

export type JsonRpcId = string | number | null;

export interface JsonRpcErrorObject {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result?: unknown;
  error?: JsonRpcErrorObject;
}

export const JSON_RPC_ERROR = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
  RESOURCE_NOT_FOUND: -32002,
} as const;

export interface McpToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  };
}

export interface McpResourceDefinition {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

export const MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: "get_finland_overview",
    title: "Get Finland Fiscal Overview",
    description:
      "Return Finland's consolidated General Government (S13) actuals, FY 2025 Central State actuals, FY 2026 State effective budget, summaries and medians for all 4 strictly separated government tiers, headline findings, the 2023 sote reform discontinuity note, and verified official sources.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY_ANNOTATIONS },
  },
  {
    name: "list_jurisdictions",
    title: "List Finnish Public Jurisdictions",
    description:
      "List audited FY 2025 Finnish public budgets with total spending, revenue, fiscal balance, per-capita figures, debt, same-tier peer ranks, and EN/FI URLs. Optionally filter to one strictly comparable government tier ('state', 'county', 'municipality', or 'social_security').",
    inputSchema: {
      type: "object",
      properties: {
        tier: {
          type: "string",
          enum: [...TIER_ORDER],
          description:
            "Optional government tier filter ('state', 'county', 'municipality', or 'social_security').",
        },
      },
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY_ANNOTATIONS },
  },
  {
    name: "get_jurisdiction_budget",
    title: "Get Jurisdiction Budget Detail",
    description:
      "Fetch the full audited FY 2025 budget for one Finnish jurisdiction by unique slug (e.g. 'finland', 'pirkanmaa', 'helsinki-sote', 'helsinki', 'tampere', 'employment-pensions'), including spending/revenue breakdowns, same-tier peer ranks, official submetrics, notes, and primary source citations.",
    inputSchema: {
      type: "object",
      required: ["slug"],
      properties: {
        slug: {
          type: "string",
          description:
            "Unique jurisdiction slug (e.g. 'finland', 'pirkanmaa', 'helsinki', 'employment-pensions').",
        },
      },
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY_ANNOTATIONS },
  },
  {
    name: "compare_peers",
    title: "Compare Same-Tier Finnish Peers",
    description:
      "Compare multiple Finnish public jurisdictions strictly within one government tier ('state', 'county', 'municipality', or 'social_security'). Mixing slugs from different tiers returns an error because Finland's 4 tiers are never combined on one scale or median.",
    inputSchema: {
      type: "object",
      required: ["tier", "ids"],
      properties: {
        tier: {
          type: "string",
          enum: [...TIER_ORDER],
          description:
            "Government tier that every slug in 'ids' must belong to.",
        },
        ids: {
          type: "array",
          minItems: 1,
          items: { type: "string" },
          description:
            "Jurisdiction slugs within 'tier' (e.g. ['pirkanmaa', 'southwest-finland', 'north-ostrobothnia']).",
        },
      },
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY_ANNOTATIONS },
  },
  {
    name: "list_fiscal_outliers",
    title: "List Source-Cited Fiscal Outliers",
    description:
      "List deterministic fiscal outliers computed strictly within each of Finland's 4 government tiers (per-capita highs/lows, audited deficits, surplus leaders, debt pressures, municipal service-mix outliers, multi-year trends, and pension/Kela divergence), with primary source citations and deep links.",
    inputSchema: {
      type: "object",
      properties: {
        tier: {
          type: "string",
          enum: [...TIER_ORDER],
          description: "Optional government tier filter.",
        },
        severity: {
          type: "string",
          enum: [...VALID_OUTLIER_SEVERITIES],
          description: "Optional severity filter ('high', 'medium', 'low').",
        },
        kind: {
          type: "string",
          enum: [...VALID_OUTLIER_KINDS],
          description: "Optional outlier category filter.",
        },
      },
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY_ANNOTATIONS },
  },
  {
    name: "calculate_finnish_tax_receipt",
    title: "Calculate 2025 Finnish Taxpayer Receipt",
    description:
      "Calculate an official 2025 Finlex statutory Finnish taxpayer receipt for any annual gross income (EUR) and any of the 35 covered Finnish municipalities, breaking down State income tax, municipal tax (kunnallisvero), Yle tax, TyEL/Kela/unemployment contributions, estimated VAT, and where euros go across State ministries, municipal services, state-funded wellbeing county services (not double-counted), and social security.",
    inputSchema: {
      type: "object",
      required: ["grossIncomeEur", "municipalitySlug"],
      properties: {
        grossIncomeEur: {
          type: "number",
          minimum: 0,
          maximum: MAX_TAX_INCOME_EUR,
          description: `Annual gross wage income in EUR (0 to ${MAX_TAX_INCOME_EUR}).`,
        },
        municipalitySlug: {
          type: "string",
          description:
            "Covered Finnish municipality slug (e.g. 'helsinki', 'tampere', 'espoo', 'oulu', 'turku').",
        },
        ageGroup: {
          type: "string",
          enum: [...VALID_TAX_AGE_GROUPS_INPUT],
          description:
            "Statutory TyEL / social contribution age bracket ('under53', '53to62', '63plus', '53-62', '63-64', or '65+'). Defaults to 'under53'.",
        },
        includeChurchTax: {
          type: "boolean",
          description:
            "Include Evangelical Lutheran municipal church tax (default false).",
          default: false,
        },
        includeEstimatedVat: {
          type: "boolean",
          description:
            "Include estimated annual consumption VAT under 2025 Finnish VAT rates (default true).",
          default: true,
        },
      },
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY_ANNOTATIONS },
  },
  {
    name: "search_finland_spending",
    title: "Search Finnish Public Spending",
    description:
      "Search across all 61 Finnish jurisdictions, 15 Central State ministries, 10 COFOG functions, county/municipal service categories, and 37 fiscal outliers using bilingual English/Finnish diacritic-insensitive matching.",
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: {
          type: "string",
          description:
            "Search query in English or Finnish (e.g. 'Helsinki', 'Puolustusministeriö', 'Jyväskylä', 'alijäämä').",
        },
        tier: {
          type: "string",
          enum: [...TIER_ORDER],
          description: "Optional government tier filter.",
        },
        kind: {
          type: "string",
          enum: [...VALID_SEARCH_KINDS],
          description: "Optional result kind filter.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          default: 20,
          description: "Maximum number of results to return (1–100).",
        },
      },
      additionalProperties: false,
    },
    annotations: { ...READ_ONLY_ANNOTATIONS },
  },
];

export const MCP_RESOURCES: readonly McpResourceDefinition[] = [
  {
    uri: "finlandspends://overview",
    name: "Finland Spends Executive Fiscal Briefing",
    description:
      "Consolidated FY 2025 General Government actuals, State 2025/2026 budgets, 4-tier summaries, and 2023 sote reform note.",
    mimeType: "application/json",
  },
  {
    uri: "finlandspends://openapi",
    name: "Finland Spends OpenAPI 3.1.0 Specification",
    description:
      "Complete OpenAPI 3.1.0 schema covering all /api/v1/* endpoints, /feeds/outliers.xml, and /api/mcp.",
    mimeType: "application/json",
  },
  {
    uri: "finlandspends://llms",
    name: "Finland Spends llms.txt Directory",
    description:
      "AI-readable directory of Finnish public spending datasets, REST API endpoints, RSS feed, and MCP tools.",
    mimeType: "text/plain",
  },
];

const MCP_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version",
  "Access-Control-Expose-Headers": "MCP-Protocol-Version",
};

function makeResult(id: JsonRpcId, result: unknown): JsonRpcResponse {
  return {
    jsonrpc: "2.0",
    id,
    result,
  };
}

function makeError(
  id: JsonRpcId,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcResponse {
  return {
    jsonrpc: "2.0",
    id,
    error: {
      code,
      message,
      ...(data !== undefined ? { data } : {}),
    },
  };
}

function makeToolResult(
  payload: Record<string, unknown>,
  isError = false,
): {
  content: Array<{ type: "text"; text: string }>;
  structuredContent: Record<string, unknown>;
  isError: boolean;
} {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2),
      },
    ],
    structuredContent: payload,
    isError,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asOptionalString(
  args: Record<string, unknown>,
  key: string,
): { value?: string; error?: string } {
  const val = args[key];
  if (val === undefined || val === null) return {};
  if (typeof val !== "string") {
    return { error: `Argument "${key}" must be a string.` };
  }
  const trimmed = val.trim();
  return trimmed ? { value: trimmed } : {};
}

function asOptionalBoolean(
  args: Record<string, unknown>,
  key: string,
): { value?: boolean; error?: string } {
  const val = args[key];
  if (val === undefined || val === null) return {};
  if (typeof val !== "boolean") {
    return { error: `Argument "${key}" must be a boolean.` };
  }
  return { value: val };
}

function asOptionalNumber(
  args: Record<string, unknown>,
  key: string,
  options?: { min?: number; max?: number; integer?: boolean },
): { value?: number; error?: string } {
  const val = args[key];
  if (val === undefined || val === null) return {};
  if (typeof val !== "number" || !Number.isFinite(val)) {
    return { error: `Argument "${key}" must be a finite number.` };
  }
  if (options?.integer && !Number.isInteger(val)) {
    return { error: `Argument "${key}" must be an integer.` };
  }
  if (options?.min !== undefined && val < options.min) {
    return { error: `Argument "${key}" must be >= ${options.min}.` };
  }
  if (options?.max !== undefined && val > options.max) {
    return { error: `Argument "${key}" must be <= ${options.max}.` };
  }
  return { value: val };
}

function executeToolCall(
  name: string,
  rawArgs: Record<string, unknown>,
):
  | { ok: true; result: ReturnType<typeof makeToolResult> }
  | { ok: false; code: number; message: string } {
  switch (name) {
    case "get_finland_overview": {
      return {
        ok: true,
        result: makeToolResult(buildBriefingPayload()),
      };
    }

    case "list_jurisdictions": {
      const tierStr = asOptionalString(rawArgs, "tier");
      if (tierStr.error) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: tierStr.error,
        };
      }
      if (tierStr.value !== undefined) {
        if (!isValidTier(tierStr.value)) {
          return {
            ok: false,
            code: JSON_RPC_ERROR.INVALID_PARAMS,
            message: `Invalid tier "${tierStr.value}". Expected one of: ${TIER_ORDER.join(", ")}.`,
          };
        }
        const list = getJurisdictionsByTier(tierStr.value);
        return {
          ok: true,
          result: makeToolResult({
            siteUrl: CANONICAL_ORIGIN,
            tier: tierStr.value,
            tierSummary: getTierSummary(tierStr.value),
            peerMedians: buildTierMedians(tierStr.value),
            count: list.length,
            jurisdictions: list.map(summarizeJurisdiction),
          }),
        };
      }

      const tierCounts = Object.fromEntries(
        TIER_ORDER.map((t) => [t, getJurisdictionsByTier(t).length]),
      );
      return {
        ok: true,
        result: makeToolResult({
          siteUrl: CANONICAL_ORIGIN,
          tier: null,
          note: "Finland's 4 government tiers (state, county, municipality, social_security) are strictly separated in medians and peer ranks. Pass tier to scope to one comparable peer group.",
          count: ALL_JURISDICTIONS.length,
          tierCounts,
          jurisdictions: ALL_JURISDICTIONS.map(summarizeJurisdiction),
        }),
      };
    }

    case "get_jurisdiction_budget": {
      const slugStr = asOptionalString(rawArgs, "slug");
      if (slugStr.error || !slugStr.value) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: slugStr.error ?? 'Missing required string argument "slug".',
        };
      }

      const jurisdiction = getJurisdictionByUniqueSlug(
        slugStr.value.toLowerCase(),
      );
      if (!jurisdiction) {
        return {
          ok: true,
          result: makeToolResult(
            {
              siteUrl: CANONICAL_ORIGIN,
              error: `Jurisdiction "${slugStr.value}" not found.`,
              availableSlugs: ALL_JURISDICTIONS.map((j) => j.slug),
            },
            true,
          ),
        };
      }

      return {
        ok: true,
        result: makeToolResult({
          siteUrl: CANONICAL_ORIGIN,
          jurisdiction,
          tierSummary: getTierSummary(jurisdiction.tier),
          peerRanks: buildPeerRanks(jurisdiction),
          sources: getSourcesForJurisdiction(jurisdiction),
          urls: {
            en: `${CANONICAL_ORIGIN}/en/budget/${jurisdiction.slug}`,
            fi: `${CANONICAL_ORIGIN}/fi/budget/${jurisdiction.slug}`,
          },
        }),
      };
    }

    case "compare_peers": {
      const tierStr = asOptionalString(rawArgs, "tier");
      if (tierStr.error || !tierStr.value || !isValidTier(tierStr.value)) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message:
            tierStr.error ??
            `Invalid or missing "tier". Expected one of: ${TIER_ORDER.join(", ")}.`,
        };
      }
      const tier = tierStr.value;

      const rawIds = rawArgs.ids;
      if (
        !Array.isArray(rawIds) ||
        rawIds.length === 0 ||
        !rawIds.every((item) => typeof item === "string")
      ) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message:
            'Argument "ids" must be a non-empty array of jurisdiction slug strings.',
        };
      }

      const slugs = Array.from(
        new Set(rawIds.map((s) => s.trim().toLowerCase()).filter(Boolean)),
      );
      if (slugs.length === 0) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: 'Argument "ids" must contain at least one non-empty slug.',
        };
      }

      const matched: JurisdictionBudget[] = [];
      for (const slug of slugs) {
        const found = getJurisdictionByUniqueSlug(slug);
        if (!found) {
          return {
            ok: true,
            result: makeToolResult(
              {
                siteUrl: CANONICAL_ORIGIN,
                error: `Unknown jurisdiction slug "${slug}" for tier "${tier}".`,
                slug,
                tier,
                availableSlugsForTier: getJurisdictionsByTier(tier).map(
                  (j) => j.slug,
                ),
              },
              true,
            ),
          };
        }
        if (found.tier !== tier) {
          return {
            ok: true,
            result: makeToolResult(
              {
                siteUrl: CANONICAL_ORIGIN,
                error: `Cross-tier comparison is not allowed: "${slug}" belongs to tier "${found.tier}", not "${tier}". Keep Finland's 4 government tiers strictly separate.`,
                slug,
                requestedTier: tier,
                actualTier: found.tier,
              },
              true,
            ),
          };
        }
        matched.push(found);
      }

      const idsQuery = matched.map((j) => j.slug).join(",");
      return {
        ok: true,
        result: makeToolResult({
          siteUrl: CANONICAL_ORIGIN,
          tier,
          tierSummary: getTierSummary(tier),
          peerMedians: buildTierMedians(tier),
          count: matched.length,
          urls: {
            en: `${CANONICAL_ORIGIN}/en/compare?tier=${tier}&ids=${idsQuery}`,
            fi: `${CANONICAL_ORIGIN}/fi/compare?tier=${tier}&ids=${idsQuery}`,
          },
          jurisdictions: matched.map((j) => ({
            ...j,
            peerRanks: buildPeerRanks(j),
            sources: getSourcesForJurisdiction(j),
            urls: {
              en: `${CANONICAL_ORIGIN}/en/budget/${j.slug}`,
              fi: `${CANONICAL_ORIGIN}/fi/budget/${j.slug}`,
            },
          })),
        }),
      };
    }

    case "list_fiscal_outliers": {
      const tierStr = asOptionalString(rawArgs, "tier");
      if (tierStr.error) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: tierStr.error,
        };
      }
      if (tierStr.value !== undefined && !isValidTier(tierStr.value)) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: `Invalid tier "${tierStr.value}". Expected one of: ${TIER_ORDER.join(", ")}.`,
        };
      }

      const severityStr = asOptionalString(rawArgs, "severity");
      if (severityStr.error) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: severityStr.error,
        };
      }
      if (
        severityStr.value !== undefined &&
        !isValidOutlierSeverity(severityStr.value)
      ) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: `Invalid severity "${severityStr.value}". Expected one of: ${VALID_OUTLIER_SEVERITIES.join(", ")}.`,
        };
      }

      const kindStr = asOptionalString(rawArgs, "kind");
      if (kindStr.error) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: kindStr.error,
        };
      }
      if (kindStr.value !== undefined && !isValidOutlierKind(kindStr.value)) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: `Invalid kind "${kindStr.value}". Expected one of: ${VALID_OUTLIER_KINDS.join(", ")}.`,
        };
      }

      return {
        ok: true,
        result: makeToolResult(
          queryFilteredOutliers({
            tier: tierStr.value,
            severity: severityStr.value,
            kind: kindStr.value,
          }),
        ),
      };
    }

    case "calculate_finnish_tax_receipt": {
      const incomeNum = asOptionalNumber(rawArgs, "grossIncomeEur", {
        min: 0,
        max: MAX_TAX_INCOME_EUR,
      });
      if (incomeNum.error || incomeNum.value === undefined) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message:
            incomeNum.error ??
            `Missing required finite number argument "grossIncomeEur" (0..${MAX_TAX_INCOME_EUR}).`,
        };
      }

      const muniStr = asOptionalString(rawArgs, "municipalitySlug");
      if (muniStr.error || !muniStr.value) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message:
            muniStr.error ??
            'Missing required string argument "municipalitySlug".',
        };
      }

      const ageStr = asOptionalString(rawArgs, "ageGroup");
      if (ageStr.error) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: ageStr.error,
        };
      }
      const ageParsed = parseTaxAgeGroup(ageStr.value);
      if (ageParsed.error) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: ageParsed.error,
        };
      }

      const churchBool = asOptionalBoolean(rawArgs, "includeChurchTax");
      if (churchBool.error) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: churchBool.error,
        };
      }

      const vatBool = asOptionalBoolean(rawArgs, "includeEstimatedVat");
      if (vatBool.error) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: vatBool.error,
        };
      }

      const municipalitySlug = muniStr.value.toLowerCase();
      if (!getMunicipalityTaxInfo(municipalitySlug)) {
        return {
          ok: true,
          result: makeToolResult(
            {
              siteUrl: CANONICAL_ORIGIN,
              error: `Unknown municipalitySlug "${muniStr.value}".`,
              availableMunicipalities: TAX_RATES_2025.municipalities.map(
                (m) => m.municipalitySlug,
              ),
            },
            true,
          ),
        };
      }

      const receipt = calculateTaxReceipt({
        grossIncomeEur: incomeNum.value,
        municipalitySlug,
        ageGroup: ageParsed.value,
        includeChurchTax: churchBool.value ?? false,
        includeEstimatedVat: vatBool.value ?? true,
      });

      const resolvedSources = receipt.sourceIds
        .map((sid) => getSourceById(sid))
        .filter((s): s is NonNullable<typeof s> => s !== undefined);

      return {
        ok: true,
        result: makeToolResult({
          siteUrl: CANONICAL_ORIGIN,
          ...receipt,
          sources: resolvedSources,
          urls: {
            en: `${CANONICAL_ORIGIN}/en/tax?income=${receipt.grossIncomeEur}&city=${receipt.municipalitySlug}`,
            fi: `${CANONICAL_ORIGIN}/fi/tax?income=${receipt.grossIncomeEur}&city=${receipt.municipalitySlug}`,
          },
        }),
      };
    }

    case "search_finland_spending": {
      if (typeof rawArgs.query !== "string") {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: 'Missing required string argument "query".',
        };
      }
      const query = rawArgs.query.trim();

      const tierStr = asOptionalString(rawArgs, "tier");
      if (tierStr.error) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: tierStr.error,
        };
      }
      if (tierStr.value !== undefined && !isValidTier(tierStr.value)) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: `Invalid tier "${tierStr.value}". Expected one of: ${TIER_ORDER.join(", ")}.`,
        };
      }

      const kindStr = asOptionalString(rawArgs, "kind");
      if (kindStr.error) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: kindStr.error,
        };
      }
      if (kindStr.value !== undefined && !isValidSearchKind(kindStr.value)) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: `Invalid kind "${kindStr.value}". Expected one of: ${VALID_SEARCH_KINDS.join(", ")}.`,
        };
      }

      const limitNum = asOptionalNumber(rawArgs, "limit", {
        min: 1,
        max: 100,
        integer: true,
      });
      if (limitNum.error) {
        return {
          ok: false,
          code: JSON_RPC_ERROR.INVALID_PARAMS,
          message: limitNum.error,
        };
      }

      const limit = limitNum.value ?? 20;
      const results = searchSpending(query, {
        tier: tierStr.value,
        kind: kindStr.value,
        limit,
      }).map((r) => ({
        ...r,
        urls: {
          en: `${CANONICAL_ORIGIN}/en${r.path}`,
          fi: `${CANONICAL_ORIGIN}/fi${r.path}`,
        },
      }));

      return {
        ok: true,
        result: makeToolResult({
          siteUrl: CANONICAL_ORIGIN,
          query,
          filters: {
            tier: tierStr.value ?? null,
            kind: kindStr.value ?? null,
            limit,
          },
          indexStats: SEARCH_INDEX_STATS,
          count: results.length,
          results,
        }),
      };
    }

    default:
      return {
        ok: false,
        code: JSON_RPC_ERROR.INVALID_PARAMS,
        message: `Unknown tool "${name}". Available tools: ${MCP_TOOLS.map((t) => t.name).join(", ")}.`,
      };
  }
}

function readMcpResource(uri: string):
  | {
      ok: true;
      contents: Array<{ uri: string; mimeType: string; text: string }>;
    }
  | {
      ok: false;
      code: number;
      message: string;
    } {
  switch (uri) {
    case "finlandspends://overview":
      return {
        ok: true,
        contents: [
          {
            uri,
            mimeType: "application/json",
            text: JSON.stringify(buildBriefingPayload(), null, 2),
          },
        ],
      };
    case "finlandspends://openapi":
      return {
        ok: true,
        contents: [
          {
            uri,
            mimeType: "application/json",
            text: JSON.stringify(buildOpenApiSpec(CANONICAL_ORIGIN), null, 2),
          },
        ],
      };
    case "finlandspends://llms":
      return {
        ok: true,
        contents: [
          {
            uri,
            mimeType: "text/plain",
            text: buildLlmsTxt(),
          },
        ],
      };
    default:
      return {
        ok: false,
        code: JSON_RPC_ERROR.RESOURCE_NOT_FOUND,
        message: `Resource not found: "${uri}". Available resources: ${MCP_RESOURCES.map((r) => r.uri).join(", ")}.`,
      };
  }
}

export function handleMcpRequest(rawRequest: unknown): JsonRpcResponse | null {
  if (!isPlainObject(rawRequest)) {
    return makeError(
      null,
      JSON_RPC_ERROR.INVALID_REQUEST,
      "Invalid JSON-RPC 2.0 request: expected a JSON object.",
    );
  }

  const hasId = Object.prototype.hasOwnProperty.call(rawRequest, "id");
  const rawId = rawRequest.id;
  const id: JsonRpcId =
    typeof rawId === "string" || typeof rawId === "number" || rawId === null
      ? rawId
      : null;

  if (rawRequest.jsonrpc !== "2.0" || typeof rawRequest.method !== "string") {
    return makeError(
      id,
      JSON_RPC_ERROR.INVALID_REQUEST,
      'Invalid JSON-RPC 2.0 request: expected jsonrpc="2.0" and string "method".',
    );
  }

  const method = rawRequest.method;
  const params = rawRequest.params;

  if (params !== undefined && !isPlainObject(params)) {
    return makeError(
      id,
      JSON_RPC_ERROR.INVALID_PARAMS,
      'Invalid JSON-RPC "params": expected an object when provided.',
    );
  }

  if (
    method === "notifications/initialized" ||
    method.startsWith("notifications/")
  ) {
    if (!hasId) {
      return null;
    }
    return makeResult(id, {});
  }

  switch (method) {
    case "initialize": {
      const requestedVersion =
        typeof params?.protocolVersion === "string"
          ? params.protocolVersion
          : undefined;
      const protocolVersion =
        requestedVersion &&
        (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(
          requestedVersion,
        )
          ? requestedVersion
          : DEFAULT_PROTOCOL_VERSION;

      return makeResult(id, {
        protocolVersion,
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false },
        },
        serverInfo: MCP_SERVER_INFO,
        instructions: MCP_SERVER_INSTRUCTIONS,
      });
    }

    case "ping":
      return makeResult(id, {});

    case "tools/list":
      return makeResult(id, {
        tools: MCP_TOOLS,
      });

    case "tools/call": {
      const toolName = params?.name;
      if (typeof toolName !== "string" || !toolName.trim()) {
        return makeError(
          id,
          JSON_RPC_ERROR.INVALID_PARAMS,
          'Missing required string parameter "name" for tools/call.',
        );
      }
      const rawArgs = params?.arguments;
      if (rawArgs !== undefined && !isPlainObject(rawArgs)) {
        return makeError(
          id,
          JSON_RPC_ERROR.INVALID_PARAMS,
          'Parameter "arguments" for tools/call must be an object.',
        );
      }

      const outcome = executeToolCall(toolName.trim(), rawArgs ?? {});
      if (!outcome.ok) {
        return makeError(id, outcome.code, outcome.message);
      }
      return makeResult(id, outcome.result);
    }

    case "resources/list":
      return makeResult(id, {
        resources: MCP_RESOURCES,
      });

    case "resources/read": {
      const uri = params?.uri;
      if (typeof uri !== "string" || !uri.trim()) {
        return makeError(
          id,
          JSON_RPC_ERROR.INVALID_PARAMS,
          'Missing required string parameter "uri" for resources/read.',
        );
      }
      const outcome = readMcpResource(uri.trim());
      if (!outcome.ok) {
        return makeError(id, outcome.code, outcome.message);
      }
      return makeResult(id, {
        contents: outcome.contents,
      });
    }

    default:
      return makeError(
        id,
        JSON_RPC_ERROR.METHOD_NOT_FOUND,
        `Method not found: "${method}".`,
      );
  }
}

export function handleMcpPayload(
  payload: unknown,
): JsonRpcResponse | JsonRpcResponse[] | null {
  if (Array.isArray(payload)) {
    if (payload.length === 0) {
      return makeError(
        null,
        JSON_RPC_ERROR.INVALID_REQUEST,
        "Invalid JSON-RPC batch: batch array must not be empty.",
      );
    }
    if (payload.length > MAX_BATCH_SIZE) {
      return makeError(
        null,
        JSON_RPC_ERROR.INVALID_REQUEST,
        `Invalid JSON-RPC batch: maximum batch size is ${MAX_BATCH_SIZE}.`,
      );
    }
    const responses: JsonRpcResponse[] = [];
    for (const item of payload) {
      const res = handleMcpRequest(item);
      if (res !== null) {
        responses.push(res);
      }
    }
    return responses.length > 0 ? responses : null;
  }

  return handleMcpRequest(payload);
}

export function getMcpDiscoveryMetadata(
  baseUrl = CANONICAL_ORIGIN,
): Record<string, unknown> {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return {
    service: "finlandspends",
    siteUrl: cleanBase,
    serverInfo: MCP_SERVER_INFO,
    protocolVersions: [...SUPPORTED_PROTOCOL_VERSIONS],
    defaultProtocolVersion: DEFAULT_PROTOCOL_VERSION,
    transport: {
      type: "streamable-http",
      endpoint: `${cleanBase}/api/mcp`,
    },
    capabilities: {
      tools: { listChanged: false },
      resources: { subscribe: false, listChanged: false },
    },
    tools: MCP_TOOLS.map((t) => ({
      name: t.name,
      title: t.title,
      description: t.description,
    })),
    resources: MCP_RESOURCES,
    openapiUrl: `${cleanBase}/api/v1/openapi.json`,
    feedUrl: `${cleanBase}/feeds/outliers.xml`,
    llmsTxtUrl: `${cleanBase}/llms.txt`,
  };
}

function mcpJsonResponse(
  payload: unknown,
  status: number,
  upgradeInsecure: boolean,
  isHead = false,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "MCP-Protocol-Version": DEFAULT_PROTOCOL_VERSION,
    ...MCP_CORS_HEADERS,
    ...extraHeaders,
  });
  applySecurityHeaders(headers, {
    allowFrameEmbed: false,
    upgradeInsecure,
  });
  return new Response(isHead ? null : JSON.stringify(payload), {
    status,
    headers,
  });
}

async function readBoundedBodyText(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; text: string } | { ok: false; tooLarge: true }> {
  const contentLengthHeader = request.headers.get("Content-Length");
  if (contentLengthHeader !== null) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, tooLarge: true };
    }
  }

  if (request.body && typeof request.body.getReader === "function") {
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          return { ok: false, tooLarge: true };
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { ok: true, text: new TextDecoder("utf-8").decode(merged) };
  }

  const buf = await request.arrayBuffer();
  if (buf.byteLength > maxBytes) {
    return { ok: false, tooLarge: true };
  }
  return { ok: true, text: new TextDecoder("utf-8").decode(buf) };
}

export async function handleMcpHttpRequest(
  request: Request,
  upgradeInsecure: boolean,
): Promise<Response> {
  const method = request.method.toUpperCase();

  if (method === "OPTIONS") {
    const headers = new Headers({
      "Cache-Control": "no-store",
      ...MCP_CORS_HEADERS,
    });
    applySecurityHeaders(headers, {
      allowFrameEmbed: false,
      upgradeInsecure,
    });
    return new Response(null, { status: 204, headers });
  }

  if (method === "GET" || method === "HEAD") {
    return mcpJsonResponse(
      getMcpDiscoveryMetadata(CANONICAL_ORIGIN),
      200,
      upgradeInsecure,
      method === "HEAD",
    );
  }

  if (method !== "POST") {
    return mcpJsonResponse(
      {
        error: "Method not allowed",
        allowed: ["GET", "HEAD", "POST", "OPTIONS"],
      },
      405,
      upgradeInsecure,
      false,
      { Allow: "GET, HEAD, POST, OPTIONS" },
    );
  }

  const bodyRead = await readBoundedBodyText(request, MAX_MCP_BODY_BYTES);
  if (!bodyRead.ok) {
    return mcpJsonResponse(
      makeError(
        null,
        JSON_RPC_ERROR.INVALID_REQUEST,
        `Request body exceeds the ${MAX_MCP_BODY_BYTES} byte (64 KiB) limit.`,
      ),
      413,
      upgradeInsecure,
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(bodyRead.text);
  } catch {
    return mcpJsonResponse(
      makeError(
        null,
        JSON_RPC_ERROR.PARSE_ERROR,
        "Parse error: request body is not valid JSON.",
      ),
      400,
      upgradeInsecure,
    );
  }

  const result = handleMcpPayload(payload);
  if (result === null) {
    const headers = new Headers({
      "Cache-Control": "no-store",
      "MCP-Protocol-Version": DEFAULT_PROTOCOL_VERSION,
      ...MCP_CORS_HEADERS,
    });
    applySecurityHeaders(headers, {
      allowFrameEmbed: false,
      upgradeInsecure,
    });
    return new Response(null, { status: 202, headers });
  }

  return mcpJsonResponse(result, 200, upgradeInsecure);
}
