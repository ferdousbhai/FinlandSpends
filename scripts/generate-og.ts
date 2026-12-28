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
import { ALL_OUTLIERS, getOutlierById, getOutliersByTier } from "../src/data/outliers";
import { TAX_RATES_2025, calculateTaxReceipt } from "../src/data/tax";

const OUT_DIR = path.resolve(import.meta.dirname, "../public/og");
const SERIF_FAMILY = "Liberation Serif, Georgia, serif";
const SANS_FAMILY = "Noto Sans, Liberation Sans, sans-serif";
const MONO_FAMILY = "JetBrainsMono NF, Liberation Mono, monospace";

// Nordic editorial design tokens aligned with src/index.css
const COLORS = {
  paper: "#FBFBF8",
  paperSubtle: "#F7F6F2",
  linen: "#F2F3EE",
  track: "#ECEEF2",
  surface: "#FFFFFF",
  ink: "#0F172A",
  muted: "#475569",
  subtle: "#64748B",
  border: "#E2E6ED",
  borderStrong: "#CBD3DF",
  blue: "#003580",
  blueDeep: "#002760",
  blueMid: "#1D56A6",
  blueLight: "#EEF4FC",
  blueBorder: "#C7DDF6",
  surplus: "#0E7C5B",
  surplusSoft: "#ECFDF5",
  surplusBorder: "#A7F3D0",
  deficit: "#B42318",
  deficitSoft: "#FEF2F2",
  deficitBorder: "#FECACA",
  amber: "#9A5B13",
  amberSoft: "#FEF7EC",
  fjord: "#0F6A7B",
} as const;

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function truncateWords(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  const slice = value.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const clean = lastSpace > maxChars * 0.5 ? slice.slice(0, lastSpace) : slice;
  return `${clean.trimEnd()}…`;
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
  <!-- Alabaster Nordic paper ground -->
  <rect width="1200" height="630" fill="${COLORS.paper}" />

  <!-- Subtle architectural Finnish cross register lines -->
  <rect x="972" y="0" width="18" height="630" fill="${COLORS.blue}" fill-opacity="0.038" />
  <rect x="0" y="96" width="1200" height="18" fill="${COLORS.blue}" fill-opacity="0.028" />

  <!-- Crisp Finnish blue top editorial rule -->
  <rect x="0" y="0" width="1200" height="6" fill="${COLORS.blue}" />

  <!-- Masthead row -->
  <g transform="translate(64, 38)">
    <rect x="0" y="2" width="34" height="34" rx="2" fill="${COLORS.blue}" />
    <rect x="10" y="2" width="6" height="34" fill="${COLORS.paper}" />
    <rect x="0" y="16" width="34" height="6" fill="${COLORS.paper}" />
    <text x="46" y="27" font-family="${SERIF_FAMILY}" font-size="25" font-weight="700" fill="${COLORS.ink}" letter-spacing="-0.4">Finland Spends</text>
  </g>

  <!-- Right editorial stamp -->
  <g transform="translate(836, 40)">
    <rect x="0" y="0" width="300" height="34" rx="2" fill="${COLORS.blueLight}" stroke="${COLORS.blueBorder}" stroke-width="1" />
    <text x="150" y="22" text-anchor="middle" font-family="${SANS_FAMILY}" font-size="13.5" font-weight="700" fill="${COLORS.blue}" letter-spacing="0.4">${esc(opts.badge.toUpperCase())}</text>
  </g>

  <!-- Editorial hairline under masthead -->
  <line x1="64" y1="92" x2="1136" y2="92" stroke="${COLORS.ink}" stroke-width="1.5" />

  <!-- Editorial serif headline & subtitle -->
  <text x="64" y="150" font-family="${SERIF_FAMILY}" font-size="47" font-weight="700" fill="${COLORS.ink}" letter-spacing="-0.8">${esc(opts.title)}</text>
  <text x="64" y="186" font-family="${SANS_FAMILY}" font-size="20" font-weight="400" fill="${COLORS.muted}">${esc(opts.subtitle)}</text>

  <!-- Data visualization canvas -->
  ${opts.bodySvg}

  <!-- Editorial footer -->
  <line x1="64" y1="560" x2="1136" y2="560" stroke="${COLORS.borderStrong}" stroke-width="1.2" />
  <text x="64" y="594" font-family="${MONO_FAMILY}" font-size="15.5" font-weight="700" fill="${COLORS.blue}">finlandspends.com</text>
  <text x="272" y="594" font-family="${SANS_FAMILY}" font-size="15" font-weight="500" fill="${COLORS.subtle}">·  ${esc(yearLabel)}</text>
  <text x="1136" y="594" text-anchor="end" font-family="${SANS_FAMILY}" font-size="14.5" font-weight="500" fill="${COLORS.muted}">${esc(opts.footerRight)}</text>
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
        ? `${formatPerCapita(overview.generalGovPerCapitaEur, locale)} · ${formatPct(overview.generalGovBalancePctGdp, locale, { signed: true })} BKT:sta`
        : `${formatPerCapita(overview.generalGovPerCapitaEur, locale)} · ${formatPct(overview.generalGovBalancePctGdp, locale, { signed: true })} GDP`,
      accent: COLORS.blue,
    },
    {
      label: isFi ? "VALTION BUDJETTI (2025)" : "CENTRAL STATE (2025)",
      value: formatEur(overview.stateActuals2025.totalSpendingEur, locale),
      sub: isFi
        ? `Tulot ${formatEur(overview.stateActuals2025.totalRevenueExclBorrowingEur, locale)} · ${formatEur(overview.stateActuals2025.fiscalBalanceEur, locale, { signed: true })}`
        : `Revenue ${formatEur(overview.stateActuals2025.totalRevenueExclBorrowingEur, locale)} · ${formatEur(overview.stateActuals2025.fiscalBalanceEur, locale, { signed: true })}`,
      accent: COLORS.deficit,
    },
    {
      label: isFi ? "JULKINEN VELKA (EDP)" : "PUBLIC DEBT (EDP)",
      value: formatPct(overview.generalGovEdpDebtPctGdp, locale),
      sub: isFi
        ? `${formatEur(overview.generalGovEdpDebtEur, locale)} · väestö ${formatPopulation(overview.population, locale)}`
        : `${formatEur(overview.generalGovEdpDebtEur, locale)} · pop. ${formatPopulation(overview.population, locale)}`,
      accent: COLORS.ink,
    },
  ];

  const kpiCards = kpis
    .map((kpi, idx) => {
      const x = 64 + idx * 366;
      return `<g transform="translate(${x}, 218)">
        <rect x="0" y="0" width="340" height="164" rx="2" fill="${COLORS.surface}" stroke="${COLORS.border}" stroke-width="1.2" />
        <rect x="0" y="0" width="340" height="4" fill="${kpi.accent}" />
        <text x="22" y="38" font-family="${SANS_FAMILY}" font-size="13" font-weight="700" fill="${COLORS.subtle}" letter-spacing="0.9">${esc(kpi.label)}</text>
        <text x="22" y="102" font-family="${SERIF_FAMILY}" font-size="46" font-weight="700" fill="${COLORS.ink}" letter-spacing="-0.8">${esc(kpi.value)}</text>
        <text x="22" y="138" font-family="${SANS_FAMILY}" font-size="15" font-weight="500" fill="${COLORS.muted}">${esc(kpi.sub)}</text>
      </g>`;
    })
    .join("\n");

  const tierPills = [
    {
      code: "S1311",
      name: isFi ? "Valtio" : "Central State",
      metric: formatEur(stateTier.coveredSpendingEur, locale),
    },
    {
      code: isFi ? "S13132 · MEDIAANI" : "S13132 · MEDIAN",
      name: isFi ? "Hyvinvointialueet (23)" : "Counties (23)",
      metric: formatPerCapita(countyTier.medianPerCapitaEur, locale),
    },
    {
      code: isFi ? "S13131 · MEDIAANI" : "S13131 · MEDIAN",
      name: isFi ? "Kunnat (35)" : "Municipalities (35)",
      metric: formatPerCapita(muniTier.medianPerCapitaEur, locale),
    },
    {
      code: "S1314",
      name: isFi ? "Sosiaaliturva (2)" : "Social Security (2)",
      metric: formatEur(socialTier.esaTotalSpendingEur, locale),
    },
  ];

  const pillsSvg = tierPills
    .map((pill, idx) => {
      const x = 64 + idx * 274;
      return `<g transform="translate(${x}, 414)">
        <rect x="0" y="0" width="250" height="106" rx="2" fill="${COLORS.paperSubtle}" stroke="${COLORS.border}" stroke-width="1.2" />
        <text x="18" y="30" font-family="${MONO_FAMILY}" font-size="12" font-weight="700" fill="${COLORS.blue}">${esc(pill.code)}</text>
        <text x="18" y="56" font-family="${SANS_FAMILY}" font-size="15.5" font-weight="700" fill="${COLORS.ink}">${esc(pill.name)}</text>
        <text x="18" y="88" font-family="${MONO_FAMILY}" font-size="18.5" font-weight="700" fill="${COLORS.blueDeep}">${esc(pill.metric)}</text>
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
      ? "Tilastokeskus · Valtiokonttori · THL · Finlex"
      : "Statistics Finland · State Treasury · THL · Finlex",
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

  const headerRow = `<g transform="translate(64, 224)">
    <text x="0" y="0" font-family="${SANS_FAMILY}" font-size="13" font-weight="700" fill="${COLORS.subtle}" letter-spacing="0.9">${esc(isFi ? "SUURIMMAT KAUPUNGIT (KKTPA 2025)" : "BIG 4 CITIES (STANDALONE KKTPA 2025)")}</text>
    <text x="676" y="0" font-family="${SANS_FAMILY}" font-size="13" font-weight="700" fill="${COLORS.subtle}" letter-spacing="0.9">${esc(isFi ? "MENOT / AS." : "PER PERSON")}</text>
    <text x="1072" y="0" text-anchor="end" font-family="${SANS_FAMILY}" font-size="13" font-weight="700" fill="${COLORS.subtle}" letter-spacing="0.9">${esc(isFi ? "TILIKAUDEN TULOS" : "FISCAL BALANCE")}</text>
    <line x1="0" y1="12" x2="1072" y2="12" stroke="${COLORS.border}" stroke-width="1.2" />
  </g>`;

  const barTrackW = 472;
  const medianTickX = 176 + Math.round((muniTier.medianPerCapitaEur / maxPerCapita) * barTrackW);
  const barsSvg = big4
    .map((city, idx) => {
      const y = 252 + idx * 58;
      const barWidth = Math.round((city.perCapitaEur / maxPerCapita) * barTrackW);
      const isPos = city.fiscalBalanceEur >= 0;
      const balColor = isPos ? COLORS.surplus : COLORS.deficit;
      const balBg = isPos ? COLORS.surplusSoft : COLORS.deficitSoft;
      const balBorder = isPos ? COLORS.surplusBorder : COLORS.deficitBorder;
      return `<g transform="translate(64, ${y})">
        <text x="0" y="25" font-family="${SANS_FAMILY}" font-size="20" font-weight="700" fill="${COLORS.ink}">${esc(city.name[locale])}</text>
        <rect x="176" y="4" width="${barTrackW}" height="28" rx="2" fill="${COLORS.track}" />
        <rect x="176" y="4" width="${barWidth}" height="28" rx="2" fill="${idx === 0 ? COLORS.blue : COLORS.blueMid}" />
        <line x1="${medianTickX}" y1="0" x2="${medianTickX}" y2="36" stroke="${COLORS.surface}" stroke-width="3.5" />
        <line x1="${medianTickX}" y1="0" x2="${medianTickX}" y2="36" stroke="${COLORS.ink}" stroke-width="1.5" stroke-dasharray="3 2" />
        <text x="676" y="25" font-family="${MONO_FAMILY}" font-size="18" font-weight="700" fill="${COLORS.ink}">${esc(formatPerCapita(city.perCapitaEur, locale, { includeUnit: false }))}</text>
        <rect x="892" y="2" width="180" height="32" rx="2" fill="${balBg}" stroke="${balBorder}" stroke-width="1" />
        <text x="1058" y="24" text-anchor="end" font-family="${MONO_FAMILY}" font-size="16.5" font-weight="700" fill="${balColor}">${esc(formatEur(city.fiscalBalanceEur, locale, { signed: true }))}</text>
      </g>`;
    })
    .join("\n");

  const medianNote = `<g transform="translate(64, 496)">
    <rect x="0" y="0" width="1072" height="44" rx="2" fill="${COLORS.blueLight}" stroke="${COLORS.blueBorder}" stroke-width="1" />
    <text x="18" y="28" font-family="${SANS_FAMILY}" font-size="15" font-weight="600" fill="${COLORS.blue}">${esc(
      isFi
        ? `35 kunnan mediaani ${formatPerCapita(muniTier.medianPerCapitaEur, locale)} (katkoviiva) · Sote-menot erotettu hyvinvointialuetasolle – tasoja ei sekoiteta`
        : `35-municipality median ${formatPerCapita(muniTier.medianPerCapitaEur, locale)} (dashed line) · Strictly same-tier comparison – tiers are never mixed`,
    )}</text>
  </g>`;

  return renderCardFrame({
    locale,
    badge: isFi ? "Vertailu tasoittain" : "Tier-Locked Comparison",
    title: isFi ? "Vertaile julkisia budjetteja" : "Compare Finnish Public Budgets",
    subtitle: isFi
      ? "Vertaile rinnakkain hyvinvointialueita, kuntia ja sosiaaliturvarahastoja"
      : "Side-by-side peer metrics across counties, cities, and social security funds",
    bodySvg: `${headerRow}\n${barsSvg}\n${medianNote}`,
    footerRight: isFi ? "Jaettava ja upotettava vertailu" : "Shareable & Embeddable Comparison",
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

  const statsRow = `<g transform="translate(64, 214)">
    <rect x="0" y="0" width="340" height="92" rx="2" fill="${COLORS.surface}" stroke="${COLORS.border}" stroke-width="1.2" />
    <rect x="0" y="0" width="340" height="3" fill="${COLORS.blue}" />
    <text x="20" y="32" font-family="${SANS_FAMILY}" font-size="12.5" font-weight="700" fill="${COLORS.subtle}" letter-spacing="0.7">${esc(isFi ? "TOIMINTAKULUT (23 ALUETTA)" : "OPERATING SPEND (23 REGIONS)")}</text>
    <text x="20" y="72" font-family="${SERIF_FAMILY}" font-size="34" font-weight="700" fill="${COLORS.blue}">${esc(formatEur(countyTier.coveredSpendingEur, locale))}</text>

    <rect x="366" y="0" width="340" height="92" rx="2" fill="${COLORS.surface}" stroke="${COLORS.border}" stroke-width="1.2" />
    <rect x="366" y="0" width="340" height="3" fill="${COLORS.ink}" />
    <text x="386" y="32" font-family="${SANS_FAMILY}" font-size="12.5" font-weight="700" fill="${COLORS.subtle}" letter-spacing="0.7">${esc(isFi ? "MEDIAANI / ASUKAS" : "TIER MEDIAN / PERSON")}</text>
    <text x="386" y="72" font-family="${SERIF_FAMILY}" font-size="34" font-weight="700" fill="${COLORS.ink}">${esc(formatPerCapita(countyTier.medianPerCapitaEur, locale, { includeUnit: false }))}</text>

    <rect x="732" y="0" width="340" height="92" rx="2" fill="${COLORS.surface}" stroke="${COLORS.border}" stroke-width="1.2" />
    <rect x="732" y="0" width="340" height="3" fill="${COLORS.surplus}" />
    <text x="752" y="32" font-family="${SANS_FAMILY}" font-size="12.5" font-weight="700" fill="${COLORS.subtle}" letter-spacing="0.7">${esc(isFi ? "TILIKAUDEN TULOS 2025" : "AUDITED 2025 BALANCE")}</text>
    <text x="752" y="72" font-family="${SANS_FAMILY}" font-size="${isFi ? "19" : "24"}" font-weight="700" fill="${COLORS.ink}"><tspan fill="${COLORS.surplus}">${surplusCount} ${esc(isFi ? "ylijäämäistä" : "surplus")}</tspan> · <tspan fill="${COLORS.deficit}">${deficitCount} ${esc(isFi ? "alijäämäistä" : "deficit")}</tspan></text>
  </g>`;

  const centerX = 740;
  const maxHalfBar = 230;
  const rows = featured
    .map((c, idx) => {
      const y = 344 + idx * 48;
      const isPos = c.fiscalBalanceEur >= 0;
      const w = Math.max(8, Math.round((Math.abs(c.fiscalBalanceEur) / maxAbsBal) * maxHalfBar));
      const rectX = isPos ? centerX : centerX - w;
      const color = isPos ? COLORS.surplus : COLORS.deficit;
      const labelX = isPos ? centerX + w + 12 : centerX - w - 12;
      const anchor = isPos ? "start" : "end";
      return `<g>
        <text x="64" y="${y + 21}" font-family="${SANS_FAMILY}" font-size="18" font-weight="600" fill="${COLORS.ink}">${esc(c.shortName[locale])}</text>
        <rect x="${rectX}" y="${y + 3}" width="${w}" height="24" rx="2" fill="${color}" />
        <text x="${labelX}" y="${y + 21}" text-anchor="${anchor}" font-family="${MONO_FAMILY}" font-size="15.5" font-weight="700" fill="${color}">${esc(formatEur(c.fiscalBalanceEur, locale, { signed: true }))}</text>
      </g>`;
    })
    .join("\n");

  const zeroLine = `<line x1="${centerX}" y1="330" x2="${centerX}" y2="536" stroke="${COLORS.ink}" stroke-width="1.5" />
  <text x="${centerX}" y="324" text-anchor="middle" font-family="${MONO_FAMILY}" font-size="11.5" font-weight="700" fill="${COLORS.subtle}">${esc(isFi ? "0 €" : "€0")}</text>`;

  return renderCardFrame({
    locale,
    badge: isFi ? "Hyvinvointialueet · S13132" : "Wellbeing Counties · S13132",
    title: isFi ? "Hyvinvointialueiden talous 2025" : "Wellbeing Services Counties (2025)",
    subtitle: isFi
      ? "21 hyvinvointialuetta, Helsingin sotepe ja Ahvenanmaa – 100 % väestöstä"
      : "All 21 wellbeing counties, Helsinki sote, and Åland – 100% population coverage",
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

  const header = `<g transform="translate(64, 224)">
    <text x="0" y="0" font-family="${SANS_FAMILY}" font-size="13" font-weight="700" fill="${COLORS.subtle}" letter-spacing="0.8">${esc(
      isFi
        ? `35 SUURINTA KUNTAA · MEDIAANI ${formatPerCapita(muniTier.medianPerCapitaEur, locale)}`
        : `35 LARGEST MUNICIPALITIES · MEDIAN ${formatPerCapita(muniTier.medianPerCapitaEur, locale).toUpperCase()}`,
    )}</text>
    <text x="722" y="0" font-family="${SANS_FAMILY}" font-size="13" font-weight="700" fill="${COLORS.subtle}" letter-spacing="0.8">${esc(isFi ? "TOIMINTAKULUT" : "SPENDING")}</text>
    <text x="1072" y="0" text-anchor="end" font-family="${SANS_FAMILY}" font-size="13" font-weight="700" fill="${COLORS.subtle}" letter-spacing="0.8">${esc(isFi ? "MENOT / AS." : "PER PERSON")}</text>
    <line x1="0" y1="12" x2="1072" y2="12" stroke="${COLORS.border}" stroke-width="1.2" />
  </g>`;

  const rows = top5
    .map((m, idx) => {
      const y = 252 + idx * 54;
      const w = Math.round((m.totalSpendingEur / maxSpend) * 516);
      return `<g transform="translate(64, ${y})">
        <text x="0" y="25" font-family="${SANS_FAMILY}" font-size="19.5" font-weight="700" fill="${COLORS.ink}">${esc(m.name[locale])}</text>
        <rect x="180" y="4" width="516" height="26" rx="2" fill="${COLORS.track}" />
        <rect x="180" y="4" width="${w}" height="26" rx="2" fill="${idx === 0 ? COLORS.blue : COLORS.blueMid}" />
        <text x="722" y="24" font-family="${MONO_FAMILY}" font-size="18" font-weight="700" fill="${COLORS.ink}">${esc(formatEur(m.totalSpendingEur, locale))}</text>
        <text x="1072" y="24" text-anchor="end" font-family="${MONO_FAMILY}" font-size="17.5" font-weight="600" fill="${COLORS.muted}">${esc(formatPerCapita(m.perCapitaEur, locale, { includeUnit: false }))}</text>
      </g>`;
    })
    .join("\n");

  return renderCardFrame({
    locale,
    badge: isFi ? "Kunnat · S13131" : "Municipalities · S13131",
    title: isFi ? "Suomen kuntien talous 2025" : "Finnish Municipalities (2025)",
    subtitle: isFi
      ? "Peruskunnan tilintarkastetut menot (KKTPA / KKTPP) – 66 % Suomen väestöstä"
      : "Standalone audited municipal budgets (KKTPA / KKTPP) – 66% of Finland's population",
    bodySvg: `${header}\n${rows}`,
    footerRight: isFi ? "Valtiokonttori · Helsinki pl. sotepe" : "State Treasury · Excl. Helsinki Sote",
  });
}

function buildLeadsCard(locale: Locale): string {
  const isFi = locale === "fi";
  // One headline finding from each of Finland's 4 strictly separated tiers
  const featuredIds = [
    "state-structural-deficit-2025",
    "county-deficit-central-finland",
    "municipality-deficit-vantaa",
    "social-pensions-surplus-2025",
  ];
  const findings = featuredIds
    .map((id) => getOutlierById(id))
    .filter((o): o is NonNullable<typeof o> => o !== undefined);
  if (findings.length < 4) {
    for (const tier of ["state", "county", "municipality", "social_security"] as const) {
      if (findings.some((f) => f.tier === tier)) continue;
      const fallback = getOutliersByTier(tier)[0];
      if (fallback) findings.push(fallback);
    }
  }

  const tierLabels: Record<string, { en: string; fi: string }> = {
    state: { en: "STATE · S1311", fi: "VALTIO · S1311" },
    county: { en: "COUNTY · S13132", fi: "HYVINVOINTIALUE · S13132" },
    municipality: { en: "MUNICIPALITY · S13131", fi: "KUNTA · S13131" },
    social_security: { en: "SOCIAL SECURITY · S1314", fi: "SOSIAALITURVA · S1314" },
  };

  const cardsSvg = findings
    .slice(0, 4)
    .map((f, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 64 + col * 548;
      const y = 216 + row * 164;
      const accent =
        f.kind === "surplus_leader" ||
        (f.kind === "sector_divergence" && (f.metricValueEur ?? 0) > 0)
          ? COLORS.surplus
          : f.severity === "high"
            ? COLORS.deficit
            : COLORS.blue;
      const tierBadge = tierLabels[f.tier]?.[locale] ?? f.tier.toUpperCase();
      const rawTitle = f.title[locale];
      // Wrap cleanly onto up to 2 short lines so headlines never truncate mid-word
      let line1 = rawTitle;
      let line2 = "";
      if (rawTitle.length > 52) {
        const cut = rawTitle.lastIndexOf(" ", 52);
        const splitIdx = cut > 24 ? cut : 52;
        line1 = rawTitle.slice(0, splitIdx).trimEnd();
        line2 = truncateWords(rawTitle.slice(splitIdx).trimStart(), 52);
      }
      const metric = truncateWords(f.metricFormatted[locale], 34);

      return `<g transform="translate(${x}, ${y})">
        <rect x="0" y="0" width="524" height="146" rx="2" fill="${COLORS.surface}" stroke="${COLORS.border}" stroke-width="1.2" />
        <rect x="0" y="0" width="5" height="146" fill="${accent}" />
        <text x="22" y="28" font-family="${MONO_FAMILY}" font-size="11.5" font-weight="700" fill="${COLORS.blue}" letter-spacing="0.5">${esc(tierBadge)}</text>
        <text x="22" y="64" font-family="${MONO_FAMILY}" font-size="24" font-weight="700" fill="${accent}">${esc(metric)}</text>
        <text x="22" y="${line2 ? "92" : "100"}" font-family="${SANS_FAMILY}" font-size="14" font-weight="700" fill="${COLORS.ink}">${esc(line1)}</text>
        ${line2 ? `<text x="22" y="110" font-family="${SANS_FAMILY}" font-size="14" font-weight="700" fill="${COLORS.ink}">${esc(line2)}</text>` : ""}
        <text x="22" y="132" font-family="${SANS_FAMILY}" font-size="13" font-weight="500" fill="${COLORS.subtle}">${esc(f.metricLabel[locale])}</text>
      </g>`;
    })
    .join("\n");

  return renderCardFrame({
    locale,
    badge: isFi
      ? `${ALL_OUTLIERS.length} poikkeamaa tasoittain`
      : `${ALL_OUTLIERS.length} Same-Tier Outliers`,
    title: isFi ? "Julkisen talouden poikkeamat" : "Official Finnish Fiscal Outliers",
    subtitle: isFi
      ? "Alijäämät, velka- ja korkopaineet sekä asukaskohtaiset erot – 4 erillistä tasoa"
      : "Deficits, debt pressures, per-capita gaps, and service-mix outliers – 4 strict tiers",
    bodySvg: cardsSvg,
    footerRight: isFi
      ? "RSS 2.0 · JSON API · Upotettavat kortit"
      : "RSS 2.0 Feed · JSON API · Embeddable Cards",
  });
}

function buildTaxCard(locale: Locale): string {
  const isFi = locale === "fi";
  const sample = calculateTaxReceipt({
    grossIncomeEur: 50_000,
    municipalitySlug: "tampere",
    ageGroup: "under53",
    includeChurchTax: false,
    includeEstimatedVat: true,
  });

  const stats = [
    {
      label: isFi ? "ESIMERKKIPALKKA · TAMPERE" : "SAMPLE INCOME · TAMPERE",
      value: formatEur(sample.grossIncomeEur, locale, { compact: false }),
      sub: isFi
        ? `Kunnallisvero ${formatPct(sample.municipalTaxRatePct, "fi")} · Pirkanmaa`
        : `Municipal tax ${formatPct(sample.municipalTaxRatePct, "en")} · Pirkanmaa`,
      accent: COLORS.blue,
    },
    {
      label: isFi ? "VÄLITTÖMÄT VEROT JA MAKSUT" : "DIRECT TAX & CONTRIBUTIONS",
      value: formatPct(sample.effectiveDirectTaxRatePct, locale),
      sub: isFi
        ? `${formatEur(sample.summary.totalDirectTaxesAndContributionsEur, locale, { compact: false })} · marginaalivero ${formatPct(sample.marginalTaxRatePct, locale)}`
        : `${formatEur(sample.summary.totalDirectTaxesAndContributionsEur, locale, { compact: false })} · marginal ${formatPct(sample.marginalTaxRatePct, locale)}`,
      accent: COLORS.deficit,
    },
    {
      label: isFi ? "KÄTEEN JÄÄVÄ NETTOTULO" : "ANNUAL NET TAKE-HOME",
      value: formatEur(sample.netTakeHomeEur, locale, { compact: false }),
      sub: isFi
        ? `Arvioitu ALV ${formatEur(sample.summary.estimatedVatEur, locale, { compact: false })} (25,5 % / 14 %)`
        : `Est. VAT ${formatEur(sample.summary.estimatedVatEur, locale, { compact: false })} (25.5% / 14%)`,
      accent: COLORS.surplus,
    },
  ];

  const kpiCards = stats
    .map((kpi, idx) => {
      const x = 64 + idx * 366;
      return `<g transform="translate(${x}, 216)">
        <rect x="0" y="0" width="340" height="142" rx="2" fill="${COLORS.surface}" stroke="${COLORS.border}" stroke-width="1.2" />
        <rect x="0" y="0" width="340" height="4" fill="${kpi.accent}" />
        <text x="20" y="34" font-family="${SANS_FAMILY}" font-size="12.5" font-weight="700" fill="${COLORS.subtle}" letter-spacing="0.8">${esc(kpi.label)}</text>
        <text x="20" y="90" font-family="${SERIF_FAMILY}" font-size="40" font-weight="700" fill="${COLORS.ink}" letter-spacing="-0.6">${esc(kpi.value)}</text>
        <text x="20" y="122" font-family="${SANS_FAMILY}" font-size="14.5" font-weight="500" fill="${COLORS.muted}">${esc(kpi.sub)}</text>
      </g>`;
    })
    .join("\n");

  const barSegments = [
    {
      label: isFi ? "Valtio (tulovero + Yle)" : "State tax + Yle",
      amount: sample.summary.stateIncomeTaxEur + sample.summary.yleTaxEur,
      color: COLORS.blue,
    },
    {
      label: isFi ? "Kunnallisvero" : "Municipal tax",
      amount: sample.summary.municipalityTaxEur,
      color: COLORS.fjord,
    },
    {
      label: isFi ? "TyEL + Kela + Työllisyysrahasto" : "TyEL + Kela + Unemp.",
      amount: sample.summary.socialSecurityTotalEur,
      color: COLORS.amber,
    },
    {
      label: isFi ? "Arvioitu ALV" : "Est. VAT",
      amount: sample.summary.estimatedVatEur,
      color: COLORS.blueMid,
    },
  ];

  const totalBarEur = barSegments.reduce((s, x) => s + x.amount, 0) || 1;
  const barWidth = 1072;
  let cursorX = 0;
  const barRects = barSegments
    .map((seg, idx) => {
      const w =
        idx === barSegments.length - 1
          ? barWidth - cursorX
          : Math.round((seg.amount / totalBarEur) * barWidth);
      const rect = `<rect x="${cursorX}" y="0" width="${Math.max(2, w)}" height="32" fill="${seg.color}" />`;
      cursorX += w;
      return rect;
    })
    .join("\n");

  const legendItems = barSegments
    .map((seg, idx) => {
      const lx = idx * 270;
      return `<g transform="translate(${lx}, 54)">
        <rect x="0" y="-11" width="12" height="12" rx="1" fill="${seg.color}" />
        <text x="20" y="0" font-family="${SANS_FAMILY}" font-size="14" font-weight="600" fill="${COLORS.ink}">${esc(seg.label)}</text>
        <text x="20" y="22" font-family="${MONO_FAMILY}" font-size="14.5" font-weight="700" fill="${COLORS.muted}">${esc(formatEur(seg.amount, locale, { compact: false }))}</text>
      </g>`;
    })
    .join("\n");

  const barSection = `<g transform="translate(64, 386)">
    <text x="0" y="-8" font-family="${SANS_FAMILY}" font-size="12.5" font-weight="700" fill="${COLORS.subtle}" letter-spacing="0.8">${esc(
      isFi
        ? `VEROJEN JAKAUTUMINEN · 35 KUNNAN VEROPROSENTIT (${formatPct(TAX_RATES_2025.municipalStats.coveredCitiesMinPct, "fi")}–${formatPct(TAX_RATES_2025.municipalStats.coveredCitiesMaxPct, "fi")})`
        : `TAX BREAKDOWN · 35 MUNICIPAL TAX RATES (${formatPct(TAX_RATES_2025.municipalStats.coveredCitiesMinPct, "en")}–${formatPct(TAX_RATES_2025.municipalStats.coveredCitiesMaxPct, "en")})`,
    )}</text>
    ${barRects}
    ${legendItems}
  </g>`;

  const countyNote = `<g transform="translate(64, 496)">
    <rect x="0" y="0" width="1072" height="44" rx="2" fill="${COLORS.blueLight}" stroke="${COLORS.blueBorder}" stroke-width="1" />
    <text x="18" y="28" font-family="${SANS_FAMILY}" font-size="14.5" font-weight="600" fill="${COLORS.blue}">${esc(
      isFi
        ? `Hyvinvointialueet (esim. Pirkanmaa ${formatEur(sample.summary.countyStateFundedShareEur, "fi", { compact: false })}) rahoitetaan valtion budjetista – ei kaksinkertaista laskentaa`
        : `Wellbeing counties (e.g. Pirkanmaa ${formatEur(sample.summary.countyStateFundedShareEur, "en", { compact: false })}) are State-funded – shown transparently without double counting`,
    )}</text>
  </g>`;

  return renderCardFrame({
    locale,
    badge: isFi ? "Finlex 2025 · 35 kuntaa" : "Finlex 2025 · 35 Cities",
    title: isFi ? "Verokuitti 2025" : "2025 Finnish Taxpayer Receipt",
    subtitle: isFi
      ? "Katso, mihin veroeurosi menevät valtiossa, kunnassa, hyvinvointialueella ja sosiaaliturvassa"
      : "See where your euros go across State ministries, your city, county care, and social security",
    bodySvg: `${kpiCards}\n${barSection}\n${countyNote}`,
    footerRight: isFi
      ? "Finlex 701/2024 · 648/2024 · 702/2024 · 694/2024"
      : "Finlex 701/2024 · 648/2024 · 702/2024 · 694/2024",
  });
}

function renderSvgToPng(svg: string, outPath: string): void {
  const png = execFileSync(
    "rsvg-convert",
    ["-w", "1200", "-h", "630", "-f", "png"],
    {
      input: svg,
      maxBuffer: 10 * 1024 * 1024,
    },
  );

  // Verify PNG signature (89 50 4E 47 0D 0A 1A 0A) and exact 1200x630 IHDR dimensions
  const magic = png.subarray(0, 8);
  const expectedMagic = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  if (!magic.equals(expectedMagic)) {
    throw new Error(`Invalid PNG signature generated for ${outPath}`);
  }
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (width !== 1200 || height !== 630) {
    throw new Error(
      `Expected 1200x630 PNG for ${outPath}, got ${width}x${height}`,
    );
  }

  fs.writeFileSync(outPath, png);
  console.log(
    `Generated ${path.relative(process.cwd(), outPath)} (${width}x${height}, ${(png.length / 1024).toFixed(1)} KB)`,
  );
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
    { filename: "leads-en.png", svg: buildLeadsCard("en") },
    { filename: "leads-fi.png", svg: buildLeadsCard("fi") },
    { filename: "tax-en.png", svg: buildTaxCard("en") },
    { filename: "tax-fi.png", svg: buildTaxCard("fi") },
  ];

  for (const target of targets) {
    renderSvgToPng(target.svg, path.join(OUT_DIR, target.filename));
  }
}

main();
