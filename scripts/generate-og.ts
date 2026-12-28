import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  countyJurisdictions,
  formatEur,
  formatPct,
  formatPerCapita,
  formatPopulation,
  getTierSummary,
  municipalityJurisdictions,
  overview,
  type Locale,
} from "../src/data";

const OUT_DIR = path.resolve(import.meta.dirname, "../public/og");
const FONT_FAMILY = "Noto Sans, Liberation Sans, sans-serif";
const MONO_FAMILY = "Liberation Mono, monospace";

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

interface CardFrameOptions {
  locale: Locale;
  badge: string;
  title: string;
  subtitle: string;
  bodySvg: string;
  footerRight: string;
}

function renderCardFrame(opts: CardFrameOptions): string {
  const yearLabel =
    opts.locale === "fi"
      ? `Tilinpäätös ${overview.latestActualYear}`
      : `FY ${overview.latestActualYear} Official Actuals`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="topAccent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#003580" />
      <stop offset="70%" stop-color="#0b4ea2" />
      <stop offset="100%" stop-color="#1d6fd1" />
    </linearGradient>
  </defs>

  <!-- Crisp Nordic paper canvas -->
  <rect width="1200" height="630" fill="#faf8f4" />

  <!-- Subtle architectural Finnish cross grid hint in top-right -->
  <rect x="978" y="0" width="22" height="630" fill="#003580" fill-opacity="0.045" />
  <rect x="0" y="96" width="1200" height="22" fill="#003580" fill-opacity="0.035" />

  <!-- Top accent bar -->
  <rect x="0" y="0" width="1200" height="10" fill="url(#topAccent)" />

  <!-- Brand row -->
  <g transform="translate(64, 46)">
    <rect x="0" y="0" width="38" height="38" rx="8" fill="#003580" />
    <rect x="11" y="0" width="7" height="38" fill="#faf8f4" />
    <rect x="0" y="15.5" width="38" height="7" fill="#faf8f4" />
    <text x="52" y="27" font-family="${FONT_FAMILY}" font-size="23" font-weight="700" fill="#0f172a" letter-spacing="-0.3">Finland Spends</text>
  </g>

  <!-- Right badge pill -->
  <g transform="translate(860, 44)">
    <rect x="0" y="0" width="276" height="40" rx="20" fill="#e8eff9" stroke="#c3d5f0" stroke-width="1.2" />
    <text x="138" y="26" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="15.5" font-weight="600" fill="#003580">${esc(opts.badge)}</text>
  </g>

  <!-- Main Title & Subtitle -->
  <text x="64" y="156" font-family="${FONT_FAMILY}" font-size="48" font-weight="700" fill="#0f172a" letter-spacing="-1.1">${esc(opts.title)}</text>
  <text x="64" y="196" font-family="${FONT_FAMILY}" font-size="22" font-weight="400" fill="#475569">${esc(opts.subtitle)}</text>

  <!-- Body visualization -->
  ${opts.bodySvg}

  <!-- Footer separator and metadata -->
  <line x1="64" y1="556" x2="1136" y2="556" stroke="#d9d5cc" stroke-width="1.5" />
  <text x="64" y="592" font-family="${MONO_FAMILY}" font-size="16" font-weight="600" fill="#003580">finlandspends.com</text>
  <text x="275" y="592" font-family="${FONT_FAMILY}" font-size="16" font-weight="500" fill="#64748b">·  ${esc(yearLabel)}</text>
  <text x="1136" y="592" text-anchor="end" font-family="${FONT_FAMILY}" font-size="15.5" font-weight="500" fill="#475569">${esc(opts.footerRight)}</text>
</svg>`;
}

function buildHomeCard(locale: Locale): string {
  const isFi = locale === "fi";
  const stateTier = getTierSummary("state");
  const countyTier = getTierSummary("county");
  const muniTier = getTierSummary("municipality");
  const socialTier = getTierSummary("social_security");

  const kpis = [
    {
      label: isFi ? "JULKINEN TALOUS (S13)" : "GENERAL GOV (S13)",
      value: formatEur(overview.generalGovConsolidatedSpendingEur, locale),
      sub: isFi
        ? `${formatPerCapita(overview.generalGovPerCapitaEur, locale)} · alijäämä ${formatPct(overview.generalGovBalancePctGdp, locale, { signed: true })} BKT`
        : `${formatPerCapita(overview.generalGovPerCapitaEur, locale)}/person · ${formatPct(overview.generalGovBalancePctGdp, locale, { signed: true })} GDP`,
      accent: "#003580",
    },
    {
      label: isFi ? "VALTION BUDJETTI (2025)" : "CENTRAL STATE (2025)",
      value: formatEur(overview.stateActuals2025.totalSpendingEur, locale),
      sub: isFi
        ? `Tulot ${formatEur(overview.stateActuals2025.totalRevenueExclBorrowingEur, locale)} · tulos ${formatEur(overview.stateActuals2025.fiscalBalanceEur, locale, { signed: true })}`
        : `Revenue ${formatEur(overview.stateActuals2025.totalRevenueExclBorrowingEur, locale)} · ${formatEur(overview.stateActuals2025.fiscalBalanceEur, locale, { signed: true })}`,
      accent: "#b42318",
    },
    {
      label: isFi ? "JULKINEN VELKA (EDP)" : "PUBLIC DEBT (EDP)",
      value: formatPct(overview.generalGovEdpDebtPctGdp, locale),
      sub: isFi
        ? `${formatEur(overview.generalGovEdpDebtEur, locale)} · väestö ${formatPopulation(overview.population, locale)}`
        : `${formatEur(overview.generalGovEdpDebtEur, locale)} · pop. ${formatPopulation(overview.population, locale)}`,
      accent: "#334155",
    },
  ];

  const kpiCards = kpis
    .map((kpi, idx) => {
      const x = 64 + idx * 366;
      return `<g transform="translate(${x}, 228)">
        <rect x="0" y="0" width="340" height="156" rx="14" fill="#ffffff" stroke="#e2ddd3" stroke-width="1.5" />
        <rect x="0" y="0" width="340" height="6" rx="3" fill="${kpi.accent}" />
        <text x="24" y="42" font-family="${FONT_FAMILY}" font-size="14" font-weight="700" fill="#64748b" letter-spacing="0.8">${esc(kpi.label)}</text>
        <text x="24" y="100" font-family="${FONT_FAMILY}" font-size="44" font-weight="700" fill="#0f172a" letter-spacing="-1">${esc(kpi.value)}</text>
        <text x="24" y="134" font-family="${FONT_FAMILY}" font-size="15.5" font-weight="500" fill="#475569">${esc(kpi.sub)}</text>
      </g>`;
    })
    .join("\n");

  const tierPills = [
    {
      name: isFi ? "Valtio (S1311)" : "State (S1311)",
      metric: formatEur(stateTier.coveredSpendingEur, locale),
    },
    {
      name: isFi ? "Hyvinvointialueet (23)" : "Counties (23)",
      metric: `${formatPerCapita(countyTier.medianPerCapitaEur, locale)} ${isFi ? "md." : "med."}`,
    },
    {
      name: isFi ? "Kunnat (35)" : "Municipalities (35)",
      metric: `${formatPerCapita(muniTier.medianPerCapitaEur, locale)} ${isFi ? "md." : "med."}`,
    },
    {
      name: isFi ? "Sosiaaliturva (2)" : "Social Security (2)",
      metric: formatEur(socialTier.esaTotalSpendingEur, locale),
    },
  ];

  const pillsSvg = tierPills
    .map((pill, idx) => {
      const x = 64 + idx * 274;
      return `<g transform="translate(${x}, 422)">
        <rect x="0" y="0" width="250" height="92" rx="12" fill="#f1f5fb" stroke="#d5e2f5" stroke-width="1.2" />
        <text x="18" y="36" font-family="${FONT_FAMILY}" font-size="16" font-weight="700" fill="#003580">${esc(pill.name)}</text>
        <text x="18" y="68" font-family="${MONO_FAMILY}" font-size="18" font-weight="700" fill="#1e293b">${esc(pill.metric)}</text>
      </g>`;
    })
    .join("\n");

  return renderCardFrame({
    locale,
    badge: isFi ? "4 erillistä hallintotasoa" : "4 Separate Public Tiers",
    title: isFi ? "Suomen julkisen talouden menot" : "Official Finnish Public Spending",
    subtitle: isFi
      ? "Valtio, 23 hyvinvointialuetta, 35 kuntaa ja sosiaaliturvarahastot"
      : "Central state, 23 wellbeing counties, 35 cities, and social security funds",
    bodySvg: `${kpiCards}\n${pillsSvg}`,
    footerRight: isFi
      ? "Tilastokeskus · Valtiokonttori · THL"
      : "Statistics Finland · State Treasury · THL",
  });
}

function buildCompareCard(locale: Locale): string {
  const isFi = locale === "fi";
  const big4Slugs = ["helsinki", "espoo", "tampere", "vantaa"];
  const big4 = big4Slugs
    .map((slug) => municipalityJurisdictions.find((m) => m.slug === slug))
    .filter((m): m is NonNullable<typeof m> => m !== undefined);
  const maxPerCapita = Math.max(...big4.map((m) => m.perCapitaEur));
  const muniTier = getTierSummary("municipality");

  const barsSvg = big4
    .map((city, idx) => {
      const y = 242 + idx * 58;
      const barWidth = Math.round((city.perCapitaEur / maxPerCapita) * 520);
      const balColor = city.fiscalBalanceEur >= 0 ? "#0e7c5b" : "#b42318";
      return `<g transform="translate(64, ${y})">
        <text x="0" y="26" font-family="${FONT_FAMILY}" font-size="21" font-weight="700" fill="#0f172a">${esc(city.name[locale])}</text>
        <rect x="176" y="4" width="520" height="30" rx="7" fill="#ece8df" />
        <rect x="176" y="4" width="${barWidth}" height="30" rx="7" fill="${idx === 0 ? "#003580" : "#1d6fd1"}" />
        <text x="720" y="26" font-family="${MONO_FAMILY}" font-size="19.5" font-weight="700" fill="#0f172a">${esc(formatPerCapita(city.perCapitaEur, locale))}</text>
        <text x="1072" y="26" text-anchor="end" font-family="${MONO_FAMILY}" font-size="18.5" font-weight="700" fill="${balColor}">${esc(formatEur(city.fiscalBalanceEur, locale, { signed: true }))}</text>
      </g>`;
    })
    .join("\n");

  const headerRow = `<g transform="translate(64, 224)">
    <text x="0" y="0" font-family="${FONT_FAMILY}" font-size="14" font-weight="700" fill="#64748b" letter-spacing="0.8">${esc(isFi ? "SUURIMMAT KAUPUNGIT (KKTPA 2025)" : "BIG 4 CITIES (STANDALONE KKTPA 2025)")}</text>
    <text x="720" y="0" font-family="${FONT_FAMILY}" font-size="14" font-weight="700" fill="#64748b" letter-spacing="0.8">${esc(isFi ? "MENOT / AS." : "PER PERSON")}</text>
    <text x="1072" y="0" text-anchor="end" font-family="${FONT_FAMILY}" font-size="14" font-weight="700" fill="#64748b" letter-spacing="0.8">${esc(isFi ? "TILIKAUDEN TULOS" : "FISCAL BALANCE")}</text>
  </g>`;

  const medianNote = `<g transform="translate(64, 514)">
    <rect x="0" y="-26" width="1072" height="44" rx="10" fill="#eef4fc" stroke="#cde0f7" stroke-width="1.2" />
    <text x="20" y="2" font-family="${FONT_FAMILY}" font-size="15.5" font-weight="600" fill="#003580">${esc(
      isFi
        ? `35 kunnan mediaani ${formatPerCapita(muniTier.medianPerCapitaEur, locale)} · Sote-menot erotettu hyvinvointialuetasolle — tasoja ei sekoiteta`
        : `35-municipality median ${formatPerCapita(muniTier.medianPerCapitaEur, locale)}/person · Strictly same-tier comparison — tiers are never mixed`,
    )}</text>
  </g>`;

  return renderCardFrame({
    locale,
    badge: isFi ? "Samantasoinen vertailu" : "Tier-Locked Comparison",
    title: isFi ? "Vertaile julkisia budjetteja" : "Compare Finnish Public Budgets",
    subtitle: isFi
      ? "Vertaile rinnakkain hyvinvointialueita, kuntia ja sosiaaliturvarahastoja"
      : "Side-by-side peer metrics across counties, cities, and social security funds",
    bodySvg: `${headerRow}\n${barsSvg}\n${medianNote}`,
    footerRight: isFi ? "Jaettava & upotettava vertailu" : "Shareable & Embeddable Comparison",
  });
}

function buildCountiesCard(locale: Locale): string {
  const isFi = locale === "fi";
  const countyTier = getTierSummary("county");
  const surplusCount = countyJurisdictions.filter((c) => c.fiscalBalanceEur > 0).length;
  const deficitCount = countyJurisdictions.filter((c) => c.fiscalBalanceEur < 0).length;

  const sortedByBal = [...countyJurisdictions].sort(
    (a, b) => b.fiscalBalanceEur - a.fiscalBalanceEur,
  );
  const featured = [
    sortedByBal[0],
    sortedByBal[1],
    sortedByBal[sortedByBal.length - 2],
    sortedByBal[sortedByBal.length - 1],
  ].filter((c): c is NonNullable<typeof c> => c !== undefined);

  const maxAbsBal = Math.max(...featured.map((c) => Math.abs(c.fiscalBalanceEur)), 1);

  const statsRow = `<g transform="translate(64, 224)">
    <rect x="0" y="0" width="340" height="92" rx="12" fill="#ffffff" stroke="#e2ddd3" stroke-width="1.5" />
    <text x="20" y="34" font-family="${FONT_FAMILY}" font-size="13.5" font-weight="700" fill="#64748b">${esc(isFi ? "TOIMINTAKULUT (23 ALUETTA)" : "OPERATING SPEND (23 REGIONS)")}</text>
    <text x="20" y="72" font-family="${FONT_FAMILY}" font-size="32" font-weight="700" fill="#003580">${esc(formatEur(countyTier.coveredSpendingEur, locale))}</text>

    <rect x="366" y="0" width="340" height="92" rx="12" fill="#ffffff" stroke="#e2ddd3" stroke-width="1.5" />
    <text x="386" y="34" font-family="${FONT_FAMILY}" font-size="13.5" font-weight="700" fill="#64748b">${esc(isFi ? "MEDIAANI / ASUKAS" : "TIER MEDIAN / PERSON")}</text>
    <text x="386" y="72" font-family="${FONT_FAMILY}" font-size="32" font-weight="700" fill="#0f172a">${esc(formatPerCapita(countyTier.medianPerCapitaEur, locale))}</text>

    <rect x="732" y="0" width="340" height="92" rx="12" fill="#ffffff" stroke="#e2ddd3" stroke-width="1.5" />
    <text x="752" y="34" font-family="${FONT_FAMILY}" font-size="13.5" font-weight="700" fill="#64748b">${esc(isFi ? "TILIKAUDEN TULOS 2025" : "AUDITED 2025 BALANCE")}</text>
    <text x="752" y="72" font-family="${FONT_FAMILY}" font-size="${isFi ? "23" : "26"}" font-weight="700" fill="#0f172a"><tspan fill="#0e7c5b">${surplusCount} ${esc(isFi ? "ylijäämä" : "surplus")}</tspan> · <tspan fill="#b42318">${deficitCount} ${esc(isFi ? "alijäämä" : "deficit")}</tspan></text>
  </g>`;

  // Diverging center-zero bars for top surplus vs largest deficit counties
  const centerX = 760;
  const maxHalfBar = 230;
  const rows = featured
    .map((c, idx) => {
      const y = 344 + idx * 48;
      const isPos = c.fiscalBalanceEur >= 0;
      const w = Math.max(8, Math.round((Math.abs(c.fiscalBalanceEur) / maxAbsBal) * maxHalfBar));
      const rectX = isPos ? centerX : centerX - w;
      const color = isPos ? "#0e7c5b" : "#b42318";
      const labelX = isPos ? centerX + w + 12 : centerX - w - 12;
      const anchor = isPos ? "start" : "end";
      return `<g>
        <text x="64" y="${y + 22}" font-family="${FONT_FAMILY}" font-size="18.5" font-weight="600" fill="#1e293b">${esc(c.shortName[locale])}</text>
        <rect x="${rectX}" y="${y + 3}" width="${w}" height="24" rx="5" fill="${color}" />
        <text x="${labelX}" y="${y + 21}" text-anchor="${anchor}" font-family="${MONO_FAMILY}" font-size="16" font-weight="700" fill="${color}">${esc(formatEur(c.fiscalBalanceEur, locale, { signed: true }))}</text>
      </g>`;
    })
    .join("\n");

  const zeroLine = `<line x1="${centerX}" y1="336" x2="${centerX}" y2="536" stroke="#94a3b8" stroke-width="2" />`;

  return renderCardFrame({
    locale,
    badge: isFi ? "Hyvinvointialueet · S13132" : "Wellbeing Counties · S13132",
    title: isFi ? "Hyvinvointialueiden talous 2025" : "Wellbeing Services Counties (2025)",
    subtitle: isFi
      ? "21 hyvinvointialuetta, Helsingin sotepe ja Ahvenanmaa — 100 % väestöstä"
      : "All 21 wellbeing counties, Helsinki sote, and Åland — 100% population coverage",
    bodySvg: `${statsRow}\n${zeroLine}\n${rows}`,
    footerRight: isFi ? "Valtiokonttori HTTPA · Sote-uudistus 2023" : "State Treasury HTTPA · 2023 Sote Reform",
  });
}

function buildMunicipalitiesCard(locale: Locale): string {
  const isFi = locale === "fi";
  const muniTier = getTierSummary("municipality");
  const top5 = [...municipalityJurisdictions]
    .sort((a, b) => b.totalSpendingEur - a.totalSpendingEur)
    .slice(0, 5);
  const maxSpend = Math.max(...top5.map((m) => m.totalSpendingEur));

  const rows = top5
    .map((m, idx) => {
      const y = 248 + idx * 54;
      const w = Math.round((m.totalSpendingEur / maxSpend) * 520);
      return `<g transform="translate(64, ${y})">
        <text x="0" y="25" font-family="${FONT_FAMILY}" font-size="20" font-weight="700" fill="#0f172a">${esc(m.name[locale])}</text>
        <rect x="180" y="4" width="520" height="28" rx="6" fill="#ece8df" />
        <rect x="180" y="4" width="${w}" height="28" rx="6" fill="#003580" />
        <text x="722" y="25" font-family="${MONO_FAMILY}" font-size="18.5" font-weight="700" fill="#0f172a">${esc(formatEur(m.totalSpendingEur, locale))}</text>
        <text x="1072" y="25" text-anchor="end" font-family="${MONO_FAMILY}" font-size="18" font-weight="600" fill="#475569">${esc(formatPerCapita(m.perCapitaEur, locale))}</text>
      </g>`;
    })
    .join("\n");

  const header = `<g transform="translate(64, 224)">
    <text x="0" y="0" font-family="${FONT_FAMILY}" font-size="14" font-weight="700" fill="#64748b" letter-spacing="0.8">${esc(
      isFi
        ? `35 SUURINTA KUNTAA · MEDIAANI ${formatPerCapita(muniTier.medianPerCapitaEur, locale)}`
        : `35 LARGEST MUNICIPALITIES · MEDIAN ${formatPerCapita(muniTier.medianPerCapitaEur, locale)}/PERSON`,
    )}</text>
    <text x="722" y="0" font-family="${FONT_FAMILY}" font-size="14" font-weight="700" fill="#64748b" letter-spacing="0.8">${esc(isFi ? "TOIMINTAKULUT" : "SPENDING")}</text>
    <text x="1072" y="0" text-anchor="end" font-family="${FONT_FAMILY}" font-size="14" font-weight="700" fill="#64748b" letter-spacing="0.8">${esc(isFi ? "MENOT / AS." : "PER PERSON")}</text>
  </g>`;

  return renderCardFrame({
    locale,
    badge: isFi ? "Kunnat · S13131" : "Municipalities · S13131",
    title: isFi ? "Suomen kuntien talous 2025" : "Finnish Municipalities (2025)",
    subtitle: isFi
      ? "Peruskunnan tilintarkastetut menot (KKTPA / KKTPP) — 66 % Suomen väestöstä"
      : "Standalone audited municipal budgets (KKTPA / KKTPP) — 66% of Finland's population",
    bodySvg: `${header}\n${rows}`,
    footerRight: isFi ? "Valtiokonttori · Helsinki pl. sotepe" : "State Treasury · Excl. Helsinki Sote",
  });
}

function renderSvgToPng(svg: string, outPath: string): void {
  const png = execFileSync("rsvg-convert", ["-w", "1200", "-h", "630", "-f", "png"], {
    input: svg,
    maxBuffer: 10 * 1024 * 1024,
  });

  // Verify PNG signature (89 50 4E 47 0D 0A 1A 0A) and exact 1200x630 IHDR dimensions
  const magic = png.subarray(0, 8);
  const expectedMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!magic.equals(expectedMagic)) {
    throw new Error(`Invalid PNG signature generated for ${outPath}`);
  }
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (width !== 1200 || height !== 630) {
    throw new Error(`Expected 1200x630 PNG for ${outPath}, got ${width}x${height}`);
  }

  fs.writeFileSync(outPath, png);
  console.log(`Generated ${path.relative(process.cwd(), outPath)} (${width}x${height}, ${(png.length / 1024).toFixed(1)} KB)`);
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const targets: Array<{ filename: string; svg: string }> = [
    { filename: "en.png", svg: buildHomeCard("en") },
    { filename: "fi.png", svg: buildHomeCard("fi") },
    { filename: "compare-en.png", svg: buildCompareCard("en") },
    { filename: "compare-fi.png", svg: buildCompareCard("fi") },
    { filename: "counties-en.png", svg: buildCountiesCard("en") },
    { filename: "counties-fi.png", svg: buildCountiesCard("fi") },
    { filename: "municipalities-en.png", svg: buildMunicipalitiesCard("en") },
    { filename: "municipalities-fi.png", svg: buildMunicipalitiesCard("fi") },
  ];

  for (const target of targets) {
    renderSvgToPng(target.svg, path.join(OUT_DIR, target.filename));
  }
}

main();
