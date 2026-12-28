import {
  TIER_ORDER,
  getSourceById,
  getTierSummary,
  overview,
  type Locale,
  type TierId,
} from "@/data";
import {
  ALL_OUTLIERS,
  OUTLIER_KIND_LABELS,
  type FiscalOutlier,
  type OutlierSeverity,
} from "@/data/outliers";
import {
  CANONICAL_ORIGIN,
  VALID_OUTLIER_SEVERITIES,
  applySecurityHeaders,
  escapeXml,
  isValidOutlierSeverity,
  isValidTier,
} from "./constants";

function normalizeFeedLang(raw: string | null): Locale {
  if (raw && raw.trim().toLowerCase() === "fi") return "fi";
  return "en";
}

function ogImageForTier(tier: TierId, locale: Locale): string {
  if (tier === "county") return `${CANONICAL_ORIGIN}/og/counties-${locale}.png`;
  if (tier === "municipality") {
    return `${CANONICAL_ORIGIN}/og/municipalities-${locale}.png`;
  }
  return `${CANONICAL_ORIGIN}/og/leads-${locale}.png`;
}

function formatBuildDate(): string {
  const parsed = new Date(overview.generatedAt);
  if (Number.isNaN(parsed.getTime())) {
    return new Date("2025-12-31T00:00:00Z").toUTCString();
  }
  return parsed.toUTCString();
}

export interface OutliersFeedOptions {
  lang: Locale;
  tier?: TierId;
  severity?: OutlierSeverity;
  includeLangInSelf?: boolean;
}

export function buildOutliersRssXml(options: OutliersFeedOptions): string {
  const { lang, tier, severity } = options;
  const isFi = lang === "fi";

  const items: FiscalOutlier[] = ALL_OUTLIERS.filter((o) => {
    if (tier && o.tier !== tier) return false;
    if (severity && o.severity !== severity) return false;
    return true;
  });

  const channelTitle = isFi
    ? "Finland Spends: Julkisen talouden poikkeamat"
    : "Finland Spends: Official Fiscal Outliers";
  const channelDesc = isFi
    ? "Hallintotasoittain lasketut julkisen talouden poikkeamat, alijäämät, velkapaineet ja tehtävärakenne-erot: valtio, 23 hyvinvointialuetta, 35 kuntaa ja sosiaaliturvarahastot."
    : "Strictly same-tier fiscal outliers, deficits, debt pressures, and service-mix gaps across Finland's central state, 23 wellbeing counties, 35 municipalities, and social security funds.";
  const channelLink = `${CANONICAL_ORIGIN}/${lang}/leads`;

  const selfParams = new URLSearchParams();
  if (options.includeLangInSelf || lang === "fi") {
    selfParams.set("lang", lang);
  }
  if (tier) selfParams.set("tier", tier);
  if (severity) selfParams.set("severity", severity);
  const selfQuery = selfParams.toString();
  const selfUrl = `${CANONICAL_ORIGIN}/feeds/outliers.xml${selfQuery ? `?${selfQuery}` : ""}`;

  const buildDate = formatBuildDate();

  const itemsXml = items
    .map((o) => {
      const link = `${CANONICAL_ORIGIN}/${lang}/leads#${o.id}`;
      const tierSummary = getTierSummary(o.tier);
      const kindLabel = OUTLIER_KIND_LABELS[o.kind][lang];
      const sourceLines = o.sourceIds
        .map((sid) => getSourceById(sid))
        .filter((s): s is NonNullable<typeof s> => s !== undefined)
        .map((s) => `${s.agency[lang]}: ${s.title[lang]} (${s.url})`);

      const description = [
        `${o.metricLabel[lang]}: ${o.metricFormatted[lang]}`,
        o.summary[lang],
        o.caveat[lang],
        sourceLines.length > 0
          ? `${isFi ? "Lähteet" : "Sources"}: ${sourceLines.join(" | ")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      const enclosureUrl = ogImageForTier(o.tier, lang);

      return [
        "    <item>",
        `      <title>${escapeXml(o.title[lang])}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${escapeXml(buildDate)}</pubDate>`,
        `      <category>${escapeXml(o.tier)}</category>`,
        `      <category>${escapeXml(tierSummary.shortName[lang])}</category>`,
        `      <category>${escapeXml(kindLabel)}</category>`,
        `      <category>${escapeXml(o.severity)}</category>`,
        `      <description>${escapeXml(description)}</description>`,
        `      <enclosure url="${escapeXml(enclosureUrl)}" type="image/png" length="0" />`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(channelTitle)}</title>`,
    `    <link>${escapeXml(channelLink)}</link>`,
    `    <atom:link href="${escapeXml(selfUrl)}" rel="self" type="application/rss+xml" />`,
    `    <description>${escapeXml(channelDesc)}</description>`,
    `    <language>${isFi ? "fi-fi" : "en-us"}</language>`,
    `    <lastBuildDate>${escapeXml(buildDate)}</lastBuildDate>`,
    itemsXml,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

export function handleOutliersFeedRequest(
  url: URL,
  upgradeInsecure: boolean,
  isHead: boolean,
): Response {
  const sp = url.searchParams;
  const rawLang = sp.get("lang");
  const lang = normalizeFeedLang(rawLang);

  const tierParam = sp.get("tier");
  let tier: TierId | undefined;
  if (tierParam !== null && tierParam !== "") {
    if (!isValidTier(tierParam)) {
      const headers = new Headers({
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
      });
      applySecurityHeaders(headers, {
        allowFrameEmbed: false,
        upgradeInsecure,
      });
      return new Response(
        isHead
          ? null
          : JSON.stringify({
              error: "Invalid tier parameter",
              tier: tierParam,
              validTiers: TIER_ORDER,
            }),
        { status: 400, headers },
      );
    }
    tier = tierParam;
  }

  const severityParam = sp.get("severity");
  let severity: OutlierSeverity | undefined;
  if (severityParam !== null && severityParam !== "") {
    if (!isValidOutlierSeverity(severityParam)) {
      const headers = new Headers({
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
      });
      applySecurityHeaders(headers, {
        allowFrameEmbed: false,
        upgradeInsecure,
      });
      return new Response(
        isHead
          ? null
          : JSON.stringify({
              error: "Invalid severity parameter",
              severity: severityParam,
              validSeverities: VALID_OUTLIER_SEVERITIES,
            }),
        { status: 400, headers },
      );
    }
    severity = severityParam;
  }

  const xml = buildOutliersRssXml({
    lang,
    tier,
    severity,
    includeLangInSelf: rawLang !== null && rawLang !== "",
  });

  const headers = new Headers({
    "Content-Type": "application/rss+xml; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=3600",
  });
  applySecurityHeaders(headers, {
    allowFrameEmbed: false,
    upgradeInsecure,
  });

  return new Response(isHead ? null : xml, { status: 200, headers });
}
