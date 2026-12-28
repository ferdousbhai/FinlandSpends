import {
  computeMedian,
  countyJurisdictions,
  formatEur,
  formatPct,
  formatPerCapita,
  getJurisdictionsByTier,
  getStateJurisdiction,
  municipalityJurisdictions,
  overview,
  socialSecurityJurisdictions,
} from "./index";
import type { BilingualText, JurisdictionBudget, TierId } from "./types";

export type OutlierKind =
  | "per_capita_high"
  | "per_capita_low"
  | "deficit_pressure"
  | "surplus_leader"
  | "debt_pressure"
  | "function_share_outlier"
  | "historical_trend"
  | "sector_divergence";

export type OutlierSeverity = "high" | "medium" | "low";

export type OutlierMetricUnit = "eur_per_capita" | "eur_total" | "pct";

export interface FiscalOutlier {
  id: string;
  tier: TierId;
  kind: OutlierKind;
  severity: OutlierSeverity;
  score: number;
  jurisdictionSlug: string;
  title: BilingualText;
  summary: BilingualText;
  caveat: BilingualText;
  metricLabel: BilingualText;
  metricUnit: OutlierMetricUnit;
  metricFormatted: BilingualText;
  metricValueEur?: number;
  metricValuePct?: number;
  peerMedianEur?: number;
  peerMedianPct?: number;
  deltaPct?: number;
  fiscalYear: number;
  sourceIds: string[];
  /** Strictly same-tier peer slugs for one-click Compare links. */
  compareIds: string[];
}

export interface TierPeerDistribution {
  tier: TierId;
  count: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  iqr: number;
}

export const OUTLIER_KIND_LABELS: Record<OutlierKind, BilingualText> = {
  per_capita_high: {
    en: "High spending per person",
    fi: "Korkeat menot asukasta kohden",
  },
  per_capita_low: {
    en: "Low spending per person",
    fi: "Matalat menot asukasta kohden",
  },
  deficit_pressure: {
    en: "Deficit pressure",
    fi: "Alijäämäpaine",
  },
  surplus_leader: {
    en: "Surplus leader",
    fi: "Ylijäämäkärki",
  },
  debt_pressure: {
    en: "Debt & cumulative deficit",
    fi: "Velka- ja alijäämäkuorma",
  },
  function_share_outlier: {
    en: "Service mix outlier",
    fi: "Tehtävärakenteen poikkeama",
  },
  historical_trend: {
    en: "Multi-year fiscal shift",
    fi: "Monivuotinen rakennemuutos",
  },
  sector_divergence: {
    en: "Fund balance divergence",
    fi: "Rahastojen tasapainoero",
  },
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function pctDelta(value: number, baseline: number): number {
  if (baseline === 0) return 0;
  return round1(((value - baseline) / Math.abs(baseline)) * 100);
}

export function computeQuartile(
  sortedAsc: readonly number[],
  q: number,
): number {
  if (sortedAsc.length === 0) return 0;
  if (sortedAsc.length === 1) return sortedAsc[0];
  const pos = (sortedAsc.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const frac = pos - lo;
  return Math.round(sortedAsc[lo] + (sortedAsc[hi] - sortedAsc[lo]) * frac);
}

/**
 * Compute strictly same-tier per-capita spending distribution (quartiles, median, IQR).
 * Never mixes Finland's 4 government tiers.
 */
export function getTierPerCapitaDistribution(
  tier: TierId,
): TierPeerDistribution {
  const peers = getJurisdictionsByTier(tier);
  const sorted = peers.map((p) => p.perCapitaEur).sort((a, b) => a - b);
  const q1 = computeQuartile(sorted, 0.25);
  const median = computeMedian(sorted);
  const q3 = computeQuartile(sorted, 0.75);
  return {
    tier,
    count: sorted.length,
    min: sorted[0] ?? 0,
    q1,
    median,
    q3,
    max: sorted[sorted.length - 1] ?? 0,
    iqr: q3 - q1,
  };
}

function computeFloatMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const raw =
    sorted.length % 2 === 1
      ? sorted[mid]
      : (sorted[mid - 1] + sorted[mid]) / 2;
  return round1(raw);
}

function uniqueSlugs(slugs: readonly string[]): string[] {
  return Array.from(new Set(slugs));
}

function buildStateOutliers(): FiscalOutlier[] {
  const state = getStateJurisdiction();
  const history = overview.history;
  const y2020 = history.find((h) => h.year === 2020);
  const y2022 = history.find((h) => h.year === 2022);
  const y2023 = history.find((h) => h.year === 2023);
  const y2025 = history.find((h) => h.year === 2025);
  const budget2026 = overview.stateBudget2026;
  const actuals2025 = overview.stateActuals2025;

  const outliers: FiscalOutlier[] = [];

  if (y2020 && y2025) {
    const debtDeltaPct = pctDelta(
      y2025.generalGovEdpDebtEur,
      y2020.generalGovEdpDebtEur,
    );
    const debtGdpPp = round1(
      y2025.generalGovEdpDebtPctGdp - y2020.generalGovEdpDebtPctGdp,
    );
    outliers.push({
      id: "state-debt-gdp-surge-2020-2025",
      tier: "state",
      kind: "historical_trend",
      severity: "high",
      score: 97,
      jurisdictionSlug: state.slug,
      title: {
        en: `Public debt climbed to ${formatPct(y2025.generalGovEdpDebtPctGdp, "en")} of GDP in 2025 (+${debtGdpPp.toFixed(1)} pp since 2020)`,
        fi: `Julkinen velka nousi ${formatPct(y2025.generalGovEdpDebtPctGdp, "fi")}:iin BKT:sta vuonna 2025 (+${formatPct(debtGdpPp, "fi").replace(" %", " %-yks.")} vuodesta 2020)`,
      },
      summary: {
        en: `General government EDP debt rose ${formatPct(debtDeltaPct, "en", { signed: true })} from ${formatEur(y2020.generalGovEdpDebtEur, "en")} (${formatPct(y2020.generalGovEdpDebtPctGdp, "en")} of GDP) in 2020 to ${formatEur(y2025.generalGovEdpDebtEur, "en")} (${formatPct(y2025.generalGovEdpDebtPctGdp, "en")} of GDP) in 2025. Central State budgetary debt reached ${formatEur(state.grossDebtEur ?? 0, "en")} (${formatPct(state.debtToGdpPct ?? 0, "en")} of GDP).`,
        fi: `Julkisyhteisöjen EDP-velka kasvoi ${formatPct(debtDeltaPct, "fi", { signed: true })} vuoden 2020 tasosta ${formatEur(y2020.generalGovEdpDebtEur, "fi")} (${formatPct(y2020.generalGovEdpDebtPctGdp, "fi")} BKT:sta) vuoden 2025 tasoon ${formatEur(y2025.generalGovEdpDebtEur, "fi")} (${formatPct(y2025.generalGovEdpDebtPctGdp, "fi")} BKT:sta). Valtion budjettivelka nousi tasolle ${formatEur(state.grossDebtEur ?? 0, "fi")} (${formatPct(state.debtToGdpPct ?? 0, "fi")} BKT:sta).`,
      },
      caveat: {
        en: "General government EDP debt consolidates State, municipal, county, and social security sectors; it exceeds central government on-budget debt because it includes off-budget funds and municipal borrowing.",
        fi: "Julkisyhteisöjen EDP-velka yhdistää valtion, kuntien, hyvinvointialueiden ja sosiaaliturvarahastojen velan; se ylittää valtion budjettivelan, koska se sisältää myös rahastot ja kuntien lainat.",
      },
      metricLabel: {
        en: "General government EDP debt (% of GDP)",
        fi: "Julkisyhteisöjen EDP-velka (% BKT:sta)",
      },
      metricUnit: "pct",
      metricFormatted: {
        en: `${formatPct(y2025.generalGovEdpDebtPctGdp, "en")} of GDP`,
        fi: `${formatPct(y2025.generalGovEdpDebtPctGdp, "fi")} BKT:sta`,
      },
      metricValueEur: y2025.generalGovEdpDebtEur,
      metricValuePct: y2025.generalGovEdpDebtPctGdp,
      peerMedianEur: y2020.generalGovEdpDebtEur,
      peerMedianPct: y2020.generalGovEdpDebtPctGdp,
      deltaPct: debtDeltaPct,
      fiscalYear: 2025,
      sourceIds: ["statfin-jali-122g", "valtiokonttori-debt"],
      compareIds: [state.slug],
    });

    const interestDeltaPct = pctDelta(
      y2025.stateDebtInterestEur,
      y2020.stateDebtInterestEur,
    );
    outliers.push({
      id: "state-debt-interest-jump-2020-2025",
      tier: "state",
      kind: "debt_pressure",
      severity: "high",
      score: 95,
      jurisdictionSlug: state.slug,
      title: {
        en: `State debt interest jumped ${formatPct(interestDeltaPct, "en", { signed: true })} since 2020 to ${formatEur(actuals2025.debtInterestEur, "en")}`,
        fi: `Valtionvelan korkomenot nousivat ${formatPct(interestDeltaPct, "fi", { signed: true })} vuodesta 2020 tasolle ${formatEur(actuals2025.debtInterestEur, "fi")}`,
      },
      summary: {
        en: `Central government debt interest tripled from ${formatEur(y2020.stateDebtInterestEur, "en")} in 2020 to ${formatEur(actuals2025.debtInterestEur, "en")} in 2025 (${formatPct(state.debtInterestShareOfRevenuePct ?? 0, "en")} of on-budget revenue), and the 2026 effective budget allocates ${formatEur(budget2026.debtInterestEur, "en")}.`,
        fi: `Valtionvelan korkomenot yli kolminkertaistuivat vuoden 2020 tasosta ${formatEur(y2020.stateDebtInterestEur, "fi")} vuoden 2025 tasoon ${formatEur(actuals2025.debtInterestEur, "fi")} (${formatPct(state.debtInterestShareOfRevenuePct ?? 0, "fi")} budjettituloista), ja vuoden 2026 talousarviossa varataan ${formatEur(budget2026.debtInterestEur, "fi")}.`,
      },
      caveat: {
        en: "Reflects both higher euro-area refinancing rates after 2022 and a larger central government debt stock.",
        fi: "Kasvu johtuu sekä euroalueen korkotason noususta vuoden 2022 jälkeen että valtionvelan määrän kasvusta.",
      },
      metricLabel: {
        en: "Central government debt interest",
        fi: "Valtionvelan korkomenot",
      },
      metricUnit: "eur_total",
      metricFormatted: {
        en: formatEur(actuals2025.debtInterestEur, "en"),
        fi: formatEur(actuals2025.debtInterestEur, "fi"),
      },
      metricValueEur: actuals2025.debtInterestEur,
      metricValuePct: state.debtInterestShareOfRevenuePct,
      peerMedianEur: y2020.stateDebtInterestEur,
      deltaPct: interestDeltaPct,
      fiscalYear: 2025,
      sourceIds: ["valtiokonttori-debt", "valtiokonttori-budjettitalous"],
      compareIds: [state.slug],
    });
  }

  const deficitShareOfRevPct = round1(
    (actuals2025.fiscalBalanceEur / actuals2025.totalRevenueExclBorrowingEur) *
      100,
  );
  outliers.push({
    id: "state-structural-deficit-2025",
    tier: "state",
    kind: "deficit_pressure",
    severity: "high",
    score: 96,
    jurisdictionSlug: state.slug,
    title: {
      en: `Central State ran a ${formatEur(actuals2025.fiscalBalanceEur, "en", { signed: true })} on-budget deficit in 2025`,
      fi: `Valtion budjettitalous oli ${formatEur(actuals2025.fiscalBalanceEur, "fi", { signed: true })} alijäämäinen vuonna 2025`,
    },
    summary: {
      en: `On-budget State spending (${formatEur(actuals2025.totalSpendingEur, "en")}) exceeded revenue excluding borrowing (${formatEur(actuals2025.totalRevenueExclBorrowingEur, "en")}) by ${formatEur(Math.abs(actuals2025.fiscalBalanceEur), "en")} (${formatPerCapita(state.balancePerCapitaEur, "en", { signed: true })}/person). The 2026 effective budget still projects a ${formatEur(budget2026.fiscalBalanceEur, "en", { signed: true })} gap.`,
      fi: `Valtion budjettitalouden menot (${formatEur(actuals2025.totalSpendingEur, "fi")}) ylittivät tulot ilman lainanottoa (${formatEur(actuals2025.totalRevenueExclBorrowingEur, "fi")}) erotuksella ${formatEur(Math.abs(actuals2025.fiscalBalanceEur), "fi")} (${formatPerCapita(state.balancePerCapitaEur, "fi", { signed: true })}). Vuoden 2026 talousarvio on edelleen ${formatEur(budget2026.fiscalBalanceEur, "fi", { signed: true })} alijäämäinen.`,
    },
    caveat: {
      en: "State on-budget deficit excludes employment pension fund surpluses (+€2.43B) that reduce Finland's consolidated EU EDP balance to −3.8% of GDP.",
      fi: "Valtion budjettitalouden alijäämä ei sisällä työeläkerahastojen ylijäämää (+2,43 mrd. €), joka pienentää koko julkisen talouden EDP-alijäämän −3,8 %:iin BKT:sta.",
    },
    metricLabel: {
      en: "State on-budget balance",
      fi: "Valtion budjettitalouden tasapaino",
    },
    metricUnit: "eur_total",
    metricFormatted: {
      en: formatEur(actuals2025.fiscalBalanceEur, "en", { signed: true }),
      fi: formatEur(actuals2025.fiscalBalanceEur, "fi", { signed: true }),
    },
    metricValueEur: actuals2025.fiscalBalanceEur,
    metricValuePct: deficitShareOfRevPct,
    deltaPct: deficitShareOfRevPct,
    fiscalYear: 2025,
    sourceIds: ["valtiokonttori-budjettitalous", "statfin-jali-122g"],
    compareIds: [state.slug],
  });

  if (y2022 && y2023 && y2025) {
    const muniDropPct = pctDelta(
      y2023.municipalitiesSpendingEur,
      y2022.municipalitiesSpendingEur,
    );
    const stateJumpPct = pctDelta(
      y2023.stateSpendingEur,
      y2022.stateSpendingEur,
    );
    outliers.push({
      id: "state-sote-reform-shift-2023",
      tier: "state",
      kind: "historical_trend",
      severity: "high",
      score: 91,
      jurisdictionSlug: state.slug,
      title: {
        en: `2023 sote reform shifted ${formatEur(y2023.countiesSpendingEur, "en")} from municipalities to counties`,
        fi: `Vuoden 2023 sote-uudistus siirsi ${formatEur(y2023.countiesSpendingEur, "fi")} kunnilta hyvinvointialueille`,
      },
      summary: {
        en: `On 1 January 2023, municipal ESA 2010 spending (S13131) fell ${formatPct(muniDropPct, "en", { signed: true })} (${formatEur(y2022.municipalitiesSpendingEur, "en")} to ${formatEur(y2023.municipalitiesSpendingEur, "en")}) as healthcare, social care, and rescue moved to new wellbeing services counties (S13132: €0 to ${formatEur(y2023.countiesSpendingEur, "en")}, reaching ${formatEur(y2025.countiesSpendingEur, "en")} in 2025). Central State spending (S1311) jumped ${formatPct(stateJumpPct, "en", { signed: true })} to fund county transfers.`,
        fi: `Kuntasektorin EKT 2010 -menot (S13131) laskivat 1.1.2023 ${formatPct(muniDropPct, "fi", { signed: true })} (${formatEur(y2022.municipalitiesSpendingEur, "fi")} → ${formatEur(y2023.municipalitiesSpendingEur, "fi")}), kun sote- ja pelastuspalvelut siirtyivät hyvinvointialueille (S13132: 0 € → ${formatEur(y2023.countiesSpendingEur, "fi")}, vuonna 2025 ${formatEur(y2025.countiesSpendingEur, "fi")}). Valtion menot (S1311) kasvoivat ${formatPct(stateJumpPct, "fi", { signed: true })} rahoitusvastuun siirtyessä valtiolle.`,
      },
      caveat: {
        en: "Structural accounting break: never compare pre-2023 and post-2023 municipal or central government spending series without flagging the S13131 → S13132 reclassification.",
        fi: "Rakenteellinen aikasarjakatkos: ennen ja jälkeen vuoden 2023 olevia kuntien tai valtion menolukuja ei pidä verrata huomioimatta S13131 → S13132 -siirtoa.",
      },
      metricLabel: {
        en: "County tier created (S13132, 2025)",
        fi: "Hyvinvointialuetaso (S13132, 2025)",
      },
      metricUnit: "eur_total",
      metricFormatted: {
        en: formatEur(y2025.countiesSpendingEur, "en"),
        fi: formatEur(y2025.countiesSpendingEur, "fi"),
      },
      metricValueEur: y2025.countiesSpendingEur,
      peerMedianEur: y2022.municipalitiesSpendingEur,
      deltaPct: muniDropPct,
      fiscalYear: 2023,
      sourceIds: ["statfin-ntp-15ah", "statfin-jmete-12a6"],
      compareIds: [state.slug],
    });
  }

  return outliers;
}

function buildCountyOutliers(): FiscalOutlier[] {
  const peers = countyJurisdictions;
  const dist = getTierPerCapitaDistribution("county");
  const medianPc = dist.median; // 5382
  const byPcDesc = [...peers].sort((a, b) => b.perCapitaEur - a.perCapitaEur);
  const byPcAsc = [...peers].sort((a, b) => a.perCapitaEur - b.perCapitaEur);
  const medianCounty =
    peers.find((c) => c.perCapitaEur === medianPc) ?? byPcDesc[11];
  const lowestMainland =
    byPcAsc.find((c) => c.slug !== "aland") ?? byPcAsc[0];
  const highestCounty = byPcDesc[0];

  const outliers: FiscalOutlier[] = [];

  // 1. High per-capita spending counties (>= +20% vs county median €5,382)
  for (const c of byPcDesc) {
    const delta = pctDelta(c.perCapitaEur, medianPc);
    if (delta < 20) break;
    const rank = byPcDesc.findIndex((p) => p.slug === c.slug) + 1;
    const diffEur = c.perCapitaEur - medianPc;
    outliers.push({
      id: `county-per-capita-high-${c.slug}`,
      tier: "county",
      kind: "per_capita_high",
      severity: delta >= 25 ? "high" : "medium",
      score: round1(78 + Math.min(16, delta * 0.5)),
      jurisdictionSlug: c.slug,
      title: {
        en: `${c.shortName.en} spends ${formatPerCapita(c.perCapitaEur, "en")}/person (${formatPct(delta, "en", { signed: true })} vs county median)`,
        fi: `${c.shortName.fi} käyttää ${formatPerCapita(c.perCapitaEur, "fi")} (${formatPct(delta, "fi", { signed: true })} yli aluemediaanin)`,
      },
      summary: {
        en: `Ranked #${rank} of ${peers.length} county areas at ${formatPerCapita(c.perCapitaEur, "en")}/person (+${formatPerCapita(diffEur, "en")} above the ${formatPerCapita(medianPc, "en")} county median), with ${formatEur(c.totalSpendingEur, "en")} in total 2025 operating expenditure.`,
        fi: `Sijalla ${rank}/${peers.length} hyvinvointialueista tasolla ${formatPerCapita(c.perCapitaEur, "fi")} (+${formatPerCapita(diffEur, "fi")} yli ${formatPerCapita(medianPc, "fi")} aluemediaanin), kokonaistoimintakulut ${formatEur(c.totalSpendingEur, "fi")} vuonna 2025.`,
      },
      caveat: {
        en: "Older age structures, higher morbidity, and sparse geography raise per-capita healthcare and social care unit costs in eastern and northern counties.",
        fi: "Ikääntyneempi väestörakenne, suurempi sairastavuus ja pitkät etäisyydet nostavat asukaskohtaisia sote-kustannuksia Itä- ja Pohjois-Suomessa.",
      },
      metricLabel: {
        en: "Operating spending per person",
        fi: "Toimintakulut asukasta kohden",
      },
      metricUnit: "eur_per_capita",
      metricFormatted: {
        en: formatPerCapita(c.perCapitaEur, "en"),
        fi: formatPerCapita(c.perCapitaEur, "fi"),
      },
      metricValueEur: c.perCapitaEur,
      peerMedianEur: medianPc,
      deltaPct: delta,
      fiscalYear: c.fiscalYear,
      sourceIds: c.sourceIds,
      compareIds: uniqueSlugs([
        c.slug,
        medianCounty.slug,
        lowestMainland.slug,
      ]),
    });
  }

  // 2. Low per-capita spending counties (<= -20% vs county median €5,382)
  for (const c of byPcAsc) {
    const delta = pctDelta(c.perCapitaEur, medianPc);
    if (delta > -20) break;
    const rank = byPcDesc.findIndex((p) => p.slug === c.slug) + 1;
    const diffEur = c.perCapitaEur - medianPc;
    const isAland = c.slug === "aland";
    outliers.push({
      id: `county-per-capita-low-${c.slug}`,
      tier: "county",
      kind: "per_capita_low",
      severity: isAland ? "medium" : delta <= -25 ? "high" : "medium",
      score: isAland ? 76 : round1(74 + Math.min(14, Math.abs(delta) * 0.45)),
      jurisdictionSlug: c.slug,
      title: {
        en: `${c.shortName.en} spends ${formatPerCapita(c.perCapitaEur, "en")}/person (${formatPct(delta, "en", { signed: true })} vs county median)`,
        fi: `${c.shortName.fi} käyttää ${formatPerCapita(c.perCapitaEur, "fi")} (${formatPct(delta, "fi", { signed: true })} aluemediaanista)`,
      },
      summary: {
        en: isAland
          ? `Ranked #${rank} of ${peers.length} county areas at ${formatPerCapita(c.perCapitaEur, "en")}/person (${formatPerCapita(diffEur, "en", { signed: true })} vs the ${formatPerCapita(medianPc, "en")} median), reflecting autonomous Åland's separate provincial health and social services administration.`
          : `Ranked #${rank} of ${peers.length} county areas at ${formatPerCapita(c.perCapitaEur, "en")}/person (${formatPerCapita(diffEur, "en", { signed: true })} vs the ${formatPerCapita(medianPc, "en")} county median), driven by a younger, denser urban population in the capital region.`,
        fi: isAland
          ? `Sijalla ${rank}/${peers.length} tasolla ${formatPerCapita(c.perCapitaEur, "fi")} (${formatPerCapita(diffEur, "fi", { signed: true })} aluemediaanista ${formatPerCapita(medianPc, "fi")}), mikä heijastaa itsehallinnollisen Ahvenanmaan erillistä sote-hallintoa.`
          : `Sijalla ${rank}/${peers.length} tasolla ${formatPerCapita(c.perCapitaEur, "fi")} (${formatPerCapita(diffEur, "fi", { signed: true })} aluemediaanista ${formatPerCapita(medianPc, "fi")}), taustalla pääkaupunkiseudun nuorempi ja tiheämpi väestörakenne.`,
      },
      caveat: {
        en: isAland
          ? "Åland operates under provincial autonomy outside mainland Finland's 2023 wellbeing services county Act, so service scope and accounting differ from mainland counties."
          : "Lower per-capita operating cost reflects younger demographics and dense urban delivery rather than necessarily lower service demand per age cohort.",
        fi: isAland
          ? "Ahvenanmaa toimii maakunnan itsehallinnon alla Manner-Suomen hyvinvointialuelain ulkopuolella, joten tehtäväkenttä ja kirjanpito eroavat Manner-Suomen alueista."
          : "Matalampi asukaskohtainen kustannus liittyy nuorempaan ikärakenteeseen ja tiheään palveluverkkoon, ei pelkästään ikävakioidun palvelutarpeen eroon.",
      },
      metricLabel: {
        en: "Operating spending per person",
        fi: "Toimintakulut asukasta kohden",
      },
      metricUnit: "eur_per_capita",
      metricFormatted: {
        en: formatPerCapita(c.perCapitaEur, "en"),
        fi: formatPerCapita(c.perCapitaEur, "fi"),
      },
      metricValueEur: c.perCapitaEur,
      peerMedianEur: medianPc,
      deltaPct: delta,
      fiscalYear: c.fiscalYear,
      sourceIds: c.sourceIds,
      compareIds: uniqueSlugs([c.slug, medianCounty.slug, highestCounty.slug]),
    });
  }

  // 3. All deficit wellbeing services counties in 2025 (6 deficit counties)
  const deficitCounties = peers
    .filter((c) => c.fiscalBalanceEur < 0)
    .sort((a, b) => a.balancePerCapitaEur - b.balancePerCapitaEur);
  const countyBalanceMedianPc = computeMedian(
    peers.map((c) => c.balancePerCapitaEur),
  );
  const topSurplusCounty = [...peers].sort(
    (a, b) => b.balancePerCapitaEur - a.balancePerCapitaEur,
  )[0];

  deficitCounties.forEach((c, idx) => {
    const balSharePct = round1((c.fiscalBalanceEur / c.totalRevenueEur) * 100);
    const accDeficit = c.officialSubmetrics?.accumulatedSurplusDeficitEur;
    const accNoteEn =
      accDeficit !== undefined && accDeficit < 0
        ? ` Cumulative deficit reached ${formatEur(accDeficit, "en", { signed: true })} (${formatPerCapita(Math.round(accDeficit / c.population), "en", { signed: true })}/person).`
        : "";
    const accNoteFi =
      accDeficit !== undefined && accDeficit < 0
        ? ` Kertynyt alijäämä nousi tasolle ${formatEur(accDeficit, "fi", { signed: true })} (${formatPerCapita(Math.round(accDeficit / c.population), "fi", { signed: true })}).`
        : "";

    outliers.push({
      id: `county-deficit-${c.slug}`,
      tier: "county",
      kind: "deficit_pressure",
      severity:
        c.balancePerCapitaEur <= -100 || Math.abs(c.fiscalBalanceEur) >= 20e6
          ? "high"
          : "medium",
      score: round1(
        82 +
          Math.min(12, Math.abs(c.balancePerCapitaEur) * 0.05) +
          (idx === 0 ? 2 : 0),
      ),
      jurisdictionSlug: c.slug,
      title: {
        en: `${c.shortName.en} posted a ${formatEur(c.fiscalBalanceEur, "en", { signed: true })} deficit (${formatPerCapita(c.balancePerCapitaEur, "en", { signed: true })}/person)`,
        fi: `${c.shortName.fi} teki ${formatEur(c.fiscalBalanceEur, "fi", { signed: true })} alijäämän (${formatPerCapita(c.balancePerCapitaEur, "fi", { signed: true })})`,
      },
      summary: {
        en: `One of ${deficitCounties.length} wellbeing services counties in deficit in 2025 (#${idx + 1} deepest per-capita deficit vs the ${formatPerCapita(countyBalanceMedianPc, "en", { signed: true })} county median balance).${accNoteEn}`,
        fi: `Yksi vuoden 2025 ${deficitCounties.length} alijäämäisestä hyvinvointialueesta (#${idx + 1} syvin asukaskohtainen alijäämä; aluemediaani ${formatPerCapita(countyBalanceMedianPc, "fi", { signed: true })}).${accNoteFi}`,
      },
      caveat: {
        en: "Wellbeing services counties have no taxing power and rely on central government formula transfers; statutory deficit-coverage rules require balancing accumulated shortfalls.",
        fi: "Hyvinvointialueilla ei ole verotusoikeutta ja ne rahoitetaan valtion laskennallisella rahoituksella; hyvinvointialuelaki edellyttää kertyneiden alijäämien kattamista.",
      },
      metricLabel: {
        en: "Audited annual balance per person",
        fi: "Tilikauden tulos asukasta kohden",
      },
      metricUnit: "eur_per_capita",
      metricFormatted: {
        en: `${formatPerCapita(c.balancePerCapitaEur, "en", { signed: true })} (${formatEur(c.fiscalBalanceEur, "en", { signed: true })})`,
        fi: `${formatPerCapita(c.balancePerCapitaEur, "fi", { signed: true })} (${formatEur(c.fiscalBalanceEur, "fi", { signed: true })})`,
      },
      metricValueEur: c.balancePerCapitaEur,
      metricValuePct: balSharePct,
      peerMedianEur: countyBalanceMedianPc,
      deltaPct: balSharePct,
      fiscalYear: c.fiscalYear,
      sourceIds: c.sourceIds,
      compareIds: uniqueSlugs([
        c.slug,
        deficitCounties[0].slug,
        topSurplusCounty.slug,
      ]),
    });
  });

  // 4. Strongest surplus counties (per-capita leader + total-euro leader)
  const bySurplusPc = [...peers].sort(
    (a, b) => b.balancePerCapitaEur - a.balancePerCapitaEur,
  );
  const bySurplusTotal = [...peers].sort(
    (a, b) => b.fiscalBalanceEur - a.fiscalBalanceEur,
  );
  const surplusPicks: JurisdictionBudget[] = [];
  if (bySurplusPc[0]) surplusPicks.push(bySurplusPc[0]);
  if (bySurplusTotal[0] && bySurplusTotal[0].slug !== bySurplusPc[0]?.slug) {
    surplusPicks.push(bySurplusTotal[0]);
  }
  for (const c of surplusPicks) {
    const isPcLeader = c.slug === bySurplusPc[0]?.slug;
    const balSharePct = round1((c.fiscalBalanceEur / c.totalRevenueEur) * 100);
    outliers.push({
      id: `county-surplus-${c.slug}`,
      tier: "county",
      kind: "surplus_leader",
      severity: "medium",
      score: isPcLeader ? 83 : 81,
      jurisdictionSlug: c.slug,
      title: {
        en: isPcLeader
          ? `${c.shortName.en} led counties with a ${formatPerCapita(c.balancePerCapitaEur, "en", { signed: true })}/person surplus`
          : `${c.shortName.en} recorded the largest county surplus at ${formatEur(c.fiscalBalanceEur, "en", { signed: true })}`,
        fi: isPcLeader
          ? `${c.shortName.fi} johti alueita ${formatPerCapita(c.balancePerCapitaEur, "fi", { signed: true })} ylijäämällä`
          : `${c.shortName.fi} kirjasi suurimman alueylijäämän (${formatEur(c.fiscalBalanceEur, "fi", { signed: true })})`,
      },
      summary: {
        en: `Recorded a ${formatEur(c.fiscalBalanceEur, "en", { signed: true })} audited 2025 surplus (${formatPerCapita(c.balancePerCapitaEur, "en", { signed: true })}/person, ${formatPct(balSharePct, "en", { signed: true })} of revenue) versus the ${formatPerCapita(countyBalanceMedianPc, "en", { signed: true })} county median balance.`,
        fi: `Tilikauden 2025 tulos oli ${formatEur(c.fiscalBalanceEur, "fi", { signed: true })} ylijäämäinen (${formatPerCapita(c.balancePerCapitaEur, "fi", { signed: true })}, ${formatPct(balSharePct, "fi", { signed: true })} tuloista), kun aluemediaani oli ${formatPerCapita(countyBalanceMedianPc, "fi", { signed: true })}.`,
      },
      caveat: {
        en: "Many counties targeted positive 2025 operating surpluses specifically to cover accumulated 2023–2024 start-up deficits.",
        fi: "Monet hyvinvointialueet tavoittelivat vuoden 2025 ylijäämää kattaakseen vuosien 2023–2024 kertyneitä käynnistysalijäämiä.",
      },
      metricLabel: {
        en: "Audited annual surplus per person",
        fi: "Tilikauden ylijäämä asukasta kohden",
      },
      metricUnit: "eur_per_capita",
      metricFormatted: {
        en: `${formatPerCapita(c.balancePerCapitaEur, "en", { signed: true })} (${formatEur(c.fiscalBalanceEur, "en", { signed: true })})`,
        fi: `${formatPerCapita(c.balancePerCapitaEur, "fi", { signed: true })} (${formatEur(c.fiscalBalanceEur, "fi", { signed: true })})`,
      },
      metricValueEur: c.balancePerCapitaEur,
      metricValuePct: balSharePct,
      peerMedianEur: countyBalanceMedianPc,
      deltaPct: balSharePct,
      fiscalYear: c.fiscalYear,
      sourceIds: c.sourceIds,
      compareIds: uniqueSlugs([
        c.slug,
        deficitCounties[0]?.slug ?? medianCounty.slug,
        medianCounty.slug,
      ]),
    });
  }

  // 5. County loan burden & accumulated deficit leaders (from officialSubmetrics + grossDebtEur)
  const debtPeers = peers.filter(
    (c): c is JurisdictionBudget & { debtPerCapitaEur: number; grossDebtEur: number } =>
      c.debtPerCapitaEur !== undefined &&
      c.grossDebtEur !== undefined &&
      c.debtPerCapitaEur > 0,
  );
  if (debtPeers.length > 0) {
    const medianCountyDebtPc = computeMedian(
      debtPeers.map((c) => c.debtPerCapitaEur),
    );
    const topDebt = [...debtPeers].sort(
      (a, b) => b.debtPerCapitaEur - a.debtPerCapitaEur,
    )[0];
    const debtDelta = pctDelta(topDebt.debtPerCapitaEur, medianCountyDebtPc);
    outliers.push({
      id: `county-debt-pressure-${topDebt.slug}`,
      tier: "county",
      kind: "debt_pressure",
      severity: "high",
      score: 86,
      jurisdictionSlug: topDebt.slug,
      title: {
        en: `${topDebt.shortName.en} carries ${formatPerCapita(topDebt.debtPerCapitaEur, "en")}/person in county loans (${formatPct(debtDelta, "en", { signed: true })} vs peers)`,
        fi: `${topDebt.shortName.fi}: lainakanta ${formatPerCapita(topDebt.debtPerCapitaEur, "fi")} (${formatPct(debtDelta, "fi", { signed: true })} yli aluemediaanin)`,
      },
      summary: {
        en: `Highest loan portfolio per resident among mainland wellbeing services counties at ${formatEur(topDebt.grossDebtEur, "en")} (${formatPerCapita(topDebt.debtPerCapitaEur, "en")}/person vs ${formatPerCapita(medianCountyDebtPc, "en")} county peer median).`,
        fi: `Manner-Suomen hyvinvointialueiden korkein asukaskohtainen lainakanta: ${formatEur(topDebt.grossDebtEur, "fi")} (${formatPerCapita(topDebt.debtPerCapitaEur, "fi")} vs. ${formatPerCapita(medianCountyDebtPc, "fi")} aluemediaani).`,
      },
      caveat: {
        en: "County loan portfolios reflect inherited hospital-district construction loans and state-authorized borrowing powers for new hospital campuses.",
        fi: "Hyvinvointialueiden lainakanta heijastaa sairaanhoitopiireiltä siirtyneitä ja uusia sairaala-investointilainoja valtion lainanottovaltuuksien puitteissa.",
      },
      metricLabel: {
        en: "County loan portfolio per person",
        fi: "Hyvinvointialueen lainakanta asukasta kohden",
      },
      metricUnit: "eur_per_capita",
      metricFormatted: {
        en: formatPerCapita(topDebt.debtPerCapitaEur, "en"),
        fi: formatPerCapita(topDebt.debtPerCapitaEur, "fi"),
      },
      metricValueEur: topDebt.debtPerCapitaEur,
      peerMedianEur: medianCountyDebtPc,
      deltaPct: debtDelta,
      fiscalYear: topDebt.fiscalYear,
      sourceIds: topDebt.sourceIds,
      compareIds: uniqueSlugs([
        topDebt.slug,
        "north-ostrobothnia",
        "central-finland",
        lowestMainland.slug,
      ]),
    });
  }

  const accPeers = peers
    .filter(
      (c) => c.officialSubmetrics?.accumulatedSurplusDeficitEur !== undefined,
    )
    .map((c) => ({
      county: c,
      accEur: c.officialSubmetrics!.accumulatedSurplusDeficitEur!,
      accPc: Math.round(
        c.officialSubmetrics!.accumulatedSurplusDeficitEur! / c.population,
      ),
    }))
    .sort((a, b) => a.accPc - b.accPc);

  if (accPeers.length > 0) {
    const worstAcc = accPeers[0];
    const medianAccPc = computeMedian(accPeers.map((x) => x.accPc));
    outliers.push({
      id: `county-accumulated-deficit-${worstAcc.county.slug}`,
      tier: "county",
      kind: "debt_pressure",
      severity: "high",
      score: 90,
      jurisdictionSlug: worstAcc.county.slug,
      title: {
        en: `${worstAcc.county.shortName.en} faces ${formatEur(worstAcc.accEur, "en", { signed: true })} in accumulated deficits (${formatPerCapita(worstAcc.accPc, "en", { signed: true })}/person)`,
        fi: `${worstAcc.county.shortName.fi} kantaa ${formatEur(worstAcc.accEur, "fi", { signed: true })} kertynyttä alijäämää (${formatPerCapita(worstAcc.accPc, "fi", { signed: true })})`,
      },
      summary: {
        en: `Deepest cumulative balance-sheet deficit across all 23 county areas at ${formatEur(worstAcc.accEur, "en", { signed: true })} (${formatPerCapita(worstAcc.accPc, "en", { signed: true })}/person vs ${formatPerCapita(medianAccPc, "en", { signed: true })} county median).`,
        fi: `Kaikkien 23 hyvinvointialueen syvin taseeseen kertynyt alijäämä: ${formatEur(worstAcc.accEur, "fi", { signed: true })} (${formatPerCapita(worstAcc.accPc, "fi", { signed: true })} vs. aluemediaani ${formatPerCapita(medianAccPc, "fi", { signed: true })}).`,
      },
      caveat: {
        en: "Measured from State Treasury / THL Sotkanet audited accumulated surplus/deficit indicator on the balance sheet at year-end 2025.",
        fi: "Perustuu Valtiokonttorin / THL Sotkanetin tilinpäätöksen taseeseen kertyneeseen yli-/alijäämään vuoden 2025 lopussa.",
      },
      metricLabel: {
        en: "Accumulated balance per person",
        fi: "Kertynyt yli-/alijäämä asukasta kohden",
      },
      metricUnit: "eur_per_capita",
      metricFormatted: {
        en: `${formatPerCapita(worstAcc.accPc, "en", { signed: true })} (${formatEur(worstAcc.accEur, "en", { signed: true })})`,
        fi: `${formatPerCapita(worstAcc.accPc, "fi", { signed: true })} (${formatEur(worstAcc.accEur, "fi", { signed: true })})`,
      },
      metricValueEur: worstAcc.accPc,
      peerMedianEur: medianAccPc,
      deltaPct: pctDelta(worstAcc.accPc, medianAccPc),
      fiscalYear: worstAcc.county.fiscalYear,
      sourceIds: worstAcc.county.sourceIds,
      compareIds: uniqueSlugs([
        worstAcc.county.slug,
        accPeers[1]?.county.slug ?? "lapland",
        "east-uusimaa",
        topSurplusCounty.slug,
      ]),
    });
  }

  return outliers;
}

function buildMunicipalityOutliers(): FiscalOutlier[] {
  const peers = municipalityJurisdictions;
  const dist = getTierPerCapitaDistribution("municipality");
  const medianPc = dist.median; // 3600
  const byPcDesc = [...peers].sort((a, b) => b.perCapitaEur - a.perCapitaEur);
  const byPcAsc = [...peers].sort((a, b) => a.perCapitaEur - b.perCapitaEur);
  const medianCity =
    peers.find((m) => m.perCapitaEur === medianPc) ?? byPcDesc[17];
  const lowestCity = byPcAsc[0];
  const highestCity = byPcDesc[0];

  const outliers: FiscalOutlier[] = [];

  // 1. High per-capita spending cities (>= +20% above €3,600 municipal median)
  for (const m of byPcDesc) {
    const delta = pctDelta(m.perCapitaEur, medianPc);
    if (delta < 20) break;
    const rank = byPcDesc.findIndex((p) => p.slug === m.slug) + 1;
    const diffEur = m.perCapitaEur - medianPc;
    const isHelsinki = m.slug === "helsinki";
    outliers.push({
      id: `municipality-per-capita-high-${m.slug}`,
      tier: "municipality",
      kind: "per_capita_high",
      severity: delta >= 25 ? "high" : "medium",
      score: round1(77 + Math.min(15, delta * 0.45)),
      jurisdictionSlug: m.slug,
      title: {
        en: `${m.name.en} spends ${formatPerCapita(m.perCapitaEur, "en")}/person (${formatPct(delta, "en", { signed: true })} vs city median)`,
        fi: `${m.name.fi} käyttää ${formatPerCapita(m.perCapitaEur, "fi")} (${formatPct(delta, "fi", { signed: true })} yli kuntamediaanin)`,
      },
      summary: {
        en: isHelsinki
          ? `Highest standalone municipal spending per person (#${rank} of ${peers.length}) at ${formatPerCapita(m.perCapitaEur, "en")} (+${formatPerCapita(diffEur, "en")} vs the ${formatPerCapita(medianPc, "en")} median), even after separating out Helsinki's HVA90 social, health, and rescue division.`
          : `Ranked #${rank} of ${peers.length} cities at ${formatPerCapita(m.perCapitaEur, "en")}/person (+${formatPerCapita(diffEur, "en")} above the ${formatPerCapita(medianPc, "en")} municipal peer median), totalling ${formatEur(m.totalSpendingEur, "en")} in 2025.`,
        fi: isHelsinki
          ? `Suomen 35 suurimman kunnan korkeimmat peruskunnan menot asukasta kohden (#${rank}/${peers.length}): ${formatPerCapita(m.perCapitaEur, "fi")} (+${formatPerCapita(diffEur, "fi")} yli ${formatPerCapita(medianPc, "fi")} kuntamediaanin) myös ilman HVA90 sotepe-toimialaa.`
          : `Sijalla ${rank}/${peers.length} kunnista tasolla ${formatPerCapita(m.perCapitaEur, "fi")} (+${formatPerCapita(diffEur, "fi")} yli ${formatPerCapita(medianPc, "fi")} kuntamediaanin), kokonaistoimintakulut ${formatEur(m.totalSpendingEur, "fi")} vuonna 2025.`,
      },
      caveat: {
        en: isHelsinki
          ? "Helsinki's municipal record excludes HVA90 healthcare, social care, and rescue (tracked separately under the county tier) for apples-to-apples municipal comparison."
          : "Standalone parent municipality audited KKTPA operating expenditure; municipal group companies (energy, ports, housing) are excluded.",
        fi: isHelsinki
          ? "Helsingin kuntariviltä on erotettu HVA90 sote- ja pelastusmenot (seurataan hyvinvointialuetasolla) vertailukelpoisuuden säilyttämiseksi."
          : "Peruskunnan tilintarkastetut KKTPA-toimintakulut ilman kuntakonsernin yhtiöitä (esim. energia- ja vuokra-asuntoyhtiöt).",
      },
      metricLabel: {
        en: "Municipal operating spending per person",
        fi: "Kunnan toimintakulut asukasta kohden",
      },
      metricUnit: "eur_per_capita",
      metricFormatted: {
        en: formatPerCapita(m.perCapitaEur, "en"),
        fi: formatPerCapita(m.perCapitaEur, "fi"),
      },
      metricValueEur: m.perCapitaEur,
      peerMedianEur: medianPc,
      deltaPct: delta,
      fiscalYear: m.fiscalYear,
      sourceIds: m.sourceIds,
      compareIds: uniqueSlugs([m.slug, medianCity.slug, lowestCity.slug]),
    });
  }

  // 2. Lowest per-capita spending cities (<= -14.5% below €3,600 municipal median)
  for (const m of byPcAsc) {
    const delta = pctDelta(m.perCapitaEur, medianPc);
    if (delta > -14.5) break;
    const rank = byPcDesc.findIndex((p) => p.slug === m.slug) + 1;
    const diffEur = m.perCapitaEur - medianPc;
    outliers.push({
      id: `municipality-per-capita-low-${m.slug}`,
      tier: "municipality",
      kind: "per_capita_low",
      severity: "medium",
      score: round1(73 + Math.min(10, Math.abs(delta) * 0.45)),
      jurisdictionSlug: m.slug,
      title: {
        en: `${m.name.en} spends ${formatPerCapita(m.perCapitaEur, "en")}/person (${formatPct(delta, "en", { signed: true })} vs city median)`,
        fi: `${m.name.fi} käyttää ${formatPerCapita(m.perCapitaEur, "fi")} (${formatPct(delta, "fi", { signed: true })} kuntamediaanista)`,
      },
      summary: {
        en: `Ranked #${rank} of ${peers.length} cities at ${formatPerCapita(m.perCapitaEur, "en")}/person (${formatPerCapita(diffEur, "en", { signed: true })} vs the ${formatPerCapita(medianPc, "en")} municipal peer median), totalling ${formatEur(m.totalSpendingEur, "en")}.`,
        fi: `Sijalla ${rank}/${peers.length} kunnista tasolla ${formatPerCapita(m.perCapitaEur, "fi")} (${formatPerCapita(diffEur, "fi", { signed: true })} kuntamediaanista ${formatPerCapita(medianPc, "fi")}), kokonaismenot ${formatEur(m.totalSpendingEur, "fi")}.`,
      },
      caveat: {
        en: "Lower parent-municipality operating expenditure can reflect tighter cost structure or greater use of separate municipal enterprises and joint authorities.",
        fi: "Matalammat peruskunnan toimintakulut voivat heijastaa sekä tiukempaa kulurakennetta että palvelujen organisointia yhtiöiden tai kuntayhtymien kautta.",
      },
      metricLabel: {
        en: "Municipal operating spending per person",
        fi: "Kunnan toimintakulut asukasta kohden",
      },
      metricUnit: "eur_per_capita",
      metricFormatted: {
        en: formatPerCapita(m.perCapitaEur, "en"),
        fi: formatPerCapita(m.perCapitaEur, "fi"),
      },
      metricValueEur: m.perCapitaEur,
      peerMedianEur: medianPc,
      deltaPct: delta,
      fiscalYear: m.fiscalYear,
      sourceIds: m.sourceIds,
      compareIds: uniqueSlugs([m.slug, medianCity.slug, highestCity.slug]),
    });
  }

  // 3. Deepest municipal deficits (per-capita leader Vantaa, #2 per-capita Ylöjärvi, major-city Tampere)
  const muniBalanceMedianPc = computeMedian(
    peers.map((m) => m.balancePerCapitaEur),
  );
  const byBalAsc = [...peers]
    .filter((m) => m.fiscalBalanceEur < 0)
    .sort((a, b) => a.balancePerCapitaEur - b.balancePerCapitaEur);
  const byBalTotalAsc = [...peers]
    .filter((m) => m.fiscalBalanceEur < 0)
    .sort((a, b) => a.fiscalBalanceEur - b.fiscalBalanceEur);
  const topSurplusCity = [...peers].sort(
    (a, b) => b.balancePerCapitaEur - a.balancePerCapitaEur,
  )[0];

  const deficitPicks: JurisdictionBudget[] = [];
  for (const candidate of [byBalAsc[0], byBalAsc[1], byBalTotalAsc[1]]) {
    if (
      candidate &&
      !deficitPicks.some((existing) => existing.slug === candidate.slug)
    ) {
      deficitPicks.push(candidate);
    }
  }

  for (const m of deficitPicks) {
    const isWorstOverall = m.slug === byBalAsc[0]?.slug;
    const balSharePct = round1((m.fiscalBalanceEur / m.totalRevenueEur) * 100);
    outliers.push({
      id: `municipality-deficit-${m.slug}`,
      tier: "municipality",
      kind: "deficit_pressure",
      severity: isWorstOverall || Math.abs(m.fiscalBalanceEur) >= 30e6 ? "high" : "medium",
      score: isWorstOverall ? 92 : Math.abs(m.fiscalBalanceEur) >= 30e6 ? 85 : 79,
      jurisdictionSlug: m.slug,
      title: {
        en: `${m.name.en} ran a ${formatEur(m.fiscalBalanceEur, "en", { signed: true })} deficit (${formatPerCapita(m.balancePerCapitaEur, "en", { signed: true })}/person)`,
        fi: `${m.name.fi} teki ${formatEur(m.fiscalBalanceEur, "fi", { signed: true })} alijäämän (${formatPerCapita(m.balancePerCapitaEur, "fi", { signed: true })})`,
      },
      summary: {
        en: isWorstOverall
          ? `Deepest deficit among all ${peers.length} Finnish cities both in total euros (${formatEur(m.fiscalBalanceEur, "en", { signed: true })}) and per resident (${formatPerCapita(m.balancePerCapitaEur, "en", { signed: true })} vs ${formatPerCapita(muniBalanceMedianPc, "en", { signed: true })} city median).`
          : `Posted an audited 2025 municipal deficit of ${formatEur(m.fiscalBalanceEur, "en", { signed: true })} (${formatPerCapita(m.balancePerCapitaEur, "en", { signed: true })}/person, ${formatPct(balSharePct, "en", { signed: true })} of revenue) vs the ${formatPerCapita(muniBalanceMedianPc, "en", { signed: true })} city median balance.`,
        fi: isWorstOverall
          ? `Kaikkien ${peers.length} suomalaiskunnan syvin alijäämä sekä euroina (${formatEur(m.fiscalBalanceEur, "fi", { signed: true })}) että asukasta kohden (${formatPerCapita(m.balancePerCapitaEur, "fi", { signed: true })}, kuntamediaani ${formatPerCapita(muniBalanceMedianPc, "fi", { signed: true })}).`
          : `Tilikauden 2025 tulos oli ${formatEur(m.fiscalBalanceEur, "fi", { signed: true })} alijäämäinen (${formatPerCapita(m.balancePerCapitaEur, "fi", { signed: true })}, ${formatPct(balSharePct, "fi", { signed: true })} tuloista), kun kuntamediaani oli ${formatPerCapita(muniBalanceMedianPc, "fi", { signed: true })}.`,
      },
      caveat: {
        en: "Standalone parent municipality audited result (KKTPA). One-off land sales, dividends, or investment write-downs can swing single-year municipal balances.",
        fi: "Peruskunnan tilintarkastettu tulos (KKTPA). Kertaluonteiset maanmyyntivoitot, osingot tai alaskirjaukset voivat heilauttaa yksittäisen vuoden tulosta.",
      },
      metricLabel: {
        en: "Audited balance per person",
        fi: "Tilikauden tulos asukasta kohden",
      },
      metricUnit: "eur_per_capita",
      metricFormatted: {
        en: `${formatPerCapita(m.balancePerCapitaEur, "en", { signed: true })} (${formatEur(m.fiscalBalanceEur, "en", { signed: true })})`,
        fi: `${formatPerCapita(m.balancePerCapitaEur, "fi", { signed: true })} (${formatEur(m.fiscalBalanceEur, "fi", { signed: true })})`,
      },
      metricValueEur: m.balancePerCapitaEur,
      metricValuePct: balSharePct,
      peerMedianEur: muniBalanceMedianPc,
      deltaPct: balSharePct,
      fiscalYear: m.fiscalYear,
      sourceIds: m.sourceIds,
      compareIds: uniqueSlugs([
        m.slug,
        byBalAsc[0].slug,
        topSurplusCity.slug,
        "helsinki",
      ]),
    });
  }

  // 4. Strongest municipal surpluses (per-capita leader Kangasala + major-city leader Espoo)
  const byBalDesc = [...peers].sort(
    (a, b) => b.balancePerCapitaEur - a.balancePerCapitaEur,
  );
  const surplusCities: JurisdictionBudget[] = [];
  if (byBalDesc[0]) surplusCities.push(byBalDesc[0]);
  const espoo = peers.find((m) => m.slug === "espoo");
  if (espoo && espoo.slug !== byBalDesc[0]?.slug) surplusCities.push(espoo);

  for (const m of surplusCities) {
    const isPcLeader = m.slug === byBalDesc[0]?.slug;
    const balSharePct = round1((m.fiscalBalanceEur / m.totalRevenueEur) * 100);
    outliers.push({
      id: `municipality-surplus-${m.slug}`,
      tier: "municipality",
      kind: "surplus_leader",
      severity: isPcLeader ? "high" : "medium",
      score: isPcLeader ? 84 : 80,
      jurisdictionSlug: m.slug,
      title: {
        en: isPcLeader
          ? `${m.name.en} topped cities with a ${formatPerCapita(m.balancePerCapitaEur, "en", { signed: true })}/person surplus`
          : `${m.name.en} delivered a ${formatEur(m.fiscalBalanceEur, "en", { signed: true })} surplus (${formatPerCapita(m.balancePerCapitaEur, "en", { signed: true })}/person)`,
        fi: isPcLeader
          ? `${m.name.fi} johti kuntia ${formatPerCapita(m.balancePerCapitaEur, "fi", { signed: true })} ylijäämällä`
          : `${m.name.fi} teki ${formatEur(m.fiscalBalanceEur, "fi", { signed: true })} ylijäämän (${formatPerCapita(m.balancePerCapitaEur, "fi", { signed: true })})`,
      },
      summary: {
        en: `Recorded an audited 2025 surplus of ${formatEur(m.fiscalBalanceEur, "en", { signed: true })} (${formatPerCapita(m.balancePerCapitaEur, "en", { signed: true })}/person, ${formatPct(balSharePct, "en", { signed: true })} of revenue) versus the ${formatPerCapita(muniBalanceMedianPc, "en", { signed: true })} city median balance.`,
        fi: `Tilikauden 2025 ylijäämä oli ${formatEur(m.fiscalBalanceEur, "fi", { signed: true })} (${formatPerCapita(m.balancePerCapitaEur, "fi", { signed: true })}, ${formatPct(balSharePct, "fi", { signed: true })} tuloista), kun kuntamediaani oli ${formatPerCapita(muniBalanceMedianPc, "fi", { signed: true })}.`,
      },
      caveat: {
        en: "Large single-year municipal surpluses can include capital gains, energy-utility dividends, or land-sale proceeds alongside recurring tax surplus.",
        fi: "Suuri yksittäisen vuoden kuntaylijäämä voi sisältää kertaluonteisia myyntivoittoja, energiayhtiöosinkoja tai tonttituloja jatkuvien verotulojen ohella.",
      },
      metricLabel: {
        en: "Audited surplus per person",
        fi: "Tilikauden ylijäämä asukasta kohden",
      },
      metricUnit: "eur_per_capita",
      metricFormatted: {
        en: `${formatPerCapita(m.balancePerCapitaEur, "en", { signed: true })} (${formatEur(m.fiscalBalanceEur, "en", { signed: true })})`,
        fi: `${formatPerCapita(m.balancePerCapitaEur, "fi", { signed: true })} (${formatEur(m.fiscalBalanceEur, "fi", { signed: true })})`,
      },
      metricValueEur: m.balancePerCapitaEur,
      metricValuePct: balSharePct,
      peerMedianEur: muniBalanceMedianPc,
      deltaPct: balSharePct,
      fiscalYear: m.fiscalYear,
      sourceIds: m.sourceIds,
      compareIds: uniqueSlugs([
        m.slug,
        byBalAsc[0]?.slug ?? "vantaa",
        "helsinki",
      ]),
    });
  }

  // 5. Highest per-capita municipal loan stock
  const debtCities = peers.filter(
    (m): m is JurisdictionBudget & { debtPerCapitaEur: number; grossDebtEur: number } =>
      m.debtPerCapitaEur !== undefined &&
      m.grossDebtEur !== undefined &&
      m.debtPerCapitaEur > 0,
  );
  if (debtCities.length > 0) {
    const medianCityDebtPc = computeMedian(
      debtCities.map((m) => m.debtPerCapitaEur),
    );
    const topDebtCity = [...debtCities].sort(
      (a, b) => b.debtPerCapitaEur - a.debtPerCapitaEur,
    )[0];
    const debtDelta = pctDelta(topDebtCity.debtPerCapitaEur, medianCityDebtPc);
    outliers.push({
      id: `municipality-debt-pressure-${topDebtCity.slug}`,
      tier: "municipality",
      kind: "debt_pressure",
      severity: "high",
      score: 84,
      jurisdictionSlug: topDebtCity.slug,
      title: {
        en: `${topDebtCity.name.en} holds ${formatPerCapita(topDebtCity.debtPerCapitaEur, "en")}/person in municipal loans (${formatPct(debtDelta, "en", { signed: true })} vs peers)`,
        fi: `${topDebtCity.name.fi} kantaa ${formatPerCapita(topDebtCity.debtPerCapitaEur, "fi")} kuntalainaa (${formatPct(debtDelta, "fi", { signed: true })} yli kuntamediaanin)`,
      },
      summary: {
        en: `Highest parent-municipality loan stock per resident among all ${peers.length} cities at ${formatEur(topDebtCity.grossDebtEur, "en")} (${formatPerCapita(topDebtCity.debtPerCapitaEur, "en")}/person vs ${formatPerCapita(medianCityDebtPc, "en")} city peer median).`,
        fi: `Kaikkien ${peers.length} kunnan korkein peruskunnan lainakanta asukasta kohden: ${formatEur(topDebtCity.grossDebtEur, "fi")} (${formatPerCapita(topDebtCity.debtPerCapitaEur, "fi")} vs. ${formatPerCapita(medianCityDebtPc, "fi")} kuntamediaani).`,
      },
      caveat: {
        en: "Fast-growing commuter municipalities frequently borrow heavily for new schools, daycare campuses, and street infrastructure ahead of population growth.",
        fi: "Kasvavat kehyskunnat lainaavat usein etupainotteisesti uusiin kouluihin, päiväkoteihin ja yhdyskuntatekniikkaan.",
      },
      metricLabel: {
        en: "Municipal loan stock per person",
        fi: "Kunnan lainakanta asukasta kohden",
      },
      metricUnit: "eur_per_capita",
      metricFormatted: {
        en: formatPerCapita(topDebtCity.debtPerCapitaEur, "en"),
        fi: formatPerCapita(topDebtCity.debtPerCapitaEur, "fi"),
      },
      metricValueEur: topDebtCity.debtPerCapitaEur,
      peerMedianEur: medianCityDebtPc,
      deltaPct: debtDelta,
      fiscalYear: topDebtCity.fiscalYear,
      sourceIds: topDebtCity.sourceIds,
      compareIds: uniqueSlugs([
        topDebtCity.slug,
        "kotka",
        "rovaniemi",
        "porvoo",
      ]),
    });
  }

  // 6. Notable functional spending share outliers across KKTPP service-class municipalities (n=34, excluding Kajaani's cost-type fallback)
  const kktppPeers = peers.filter((m) =>
    m.spendingBreakdown.some((b) => b.slug === "education-early-childhood"),
  );
  const functionalSpecs: Array<{
    catSlug: string;
    idPrefix: string;
    labelEn: string;
    labelFi: string;
    caveatEn: string;
    caveatFi: string;
  }> = [
    {
      catSlug: "education-early-childhood",
      idPrefix: "municipality-education-share",
      labelEn: "Education & early childhood share",
      labelFi: "Kasvatuksen ja koulutuksen osuus",
      caveatEn:
        "Computed strictly across the 34 municipalities with PA-2025-1 service-class KKTPP breakdowns (excluding Kajaani's income-statement cost-type report). High education share reflects family-heavy demographics.",
      caveatFi:
        "Laskettu yksinomaan 34 kunnasta, joilla on PA-2025-1-palveluluokkakohtainen KKTPP-jakauma (ilman Kajaanin kululajipohjaista raporttia). Korkea koulutusosuus heijastaa lapsiperhevaltaista väestörakennetta.",
    },
    {
      catSlug: "urban-environment-transit-utilities",
      idPrefix: "municipality-urban-transit-share",
      labelEn: "Urban environment & transit share",
      labelFi: "Kaupunkiympäristön ja liikenteen osuus",
      caveatEn:
        "Computed across the 34 KKTPP service-class cities. Capital-region public transit (HSL), street networks, and land-use investments lift urban environment shares in dense metros.",
      caveatFi:
        "Laskettu 34 KKTPP-palveluluokkakunnasta. Pääkaupunkiseudun joukkoliikenne (HSL), katuverkko ja maankäyttö nostavat kaupunkiympäristön osuutta suurissa keskuksissa.",
    },
    {
      catSlug: "employment-integration-economy",
      idPrefix: "municipality-employment-share",
      labelEn: "Employment & local economy share",
      labelFi: "Työllisyys- ja elinkeinopalvelujen osuus",
      caveatEn:
        "Public employment (TE) services transferred from the State to municipalities on 1 January 2025; host municipalities of multi-city employment areas report larger gross operating lines.",
      caveatFi:
        "Julkiset TE-työllisyyspalvelut siirtyivät valtiolta kunnille 1.1.2025; työllisyysalueiden vastuukunnilla bruttomenot näkyvät korkeampana osuutena.",
    },
  ];

  for (const spec of functionalSpecs) {
    const shares = kktppPeers
      .map((m) => {
        const item = m.spendingBreakdown.find((b) => b.slug === spec.catSlug);
        return item ? { city: m, item } : null;
      })
      .filter(
        (x): x is { city: JurisdictionBudget; item: JurisdictionBudget["spendingBreakdown"][number] } =>
          x !== null,
      )
      .sort((a, b) => b.item.sharePct - a.item.sharePct);

    if (shares.length === 0) continue;
    const leader = shares[0];
    const medianSharePct = computeFloatMedian(
      shares.map((s) => s.item.sharePct),
    );
    const delta = pctDelta(leader.item.sharePct, medianSharePct);
    const ppDiff = round1(leader.item.sharePct - medianSharePct);

    outliers.push({
      id: `${spec.idPrefix}-${leader.city.slug}`,
      tier: "municipality",
      kind: "function_share_outlier",
      severity: ppDiff >= 10 ? "medium" : "low",
      score: round1(72 + Math.min(10, ppDiff * 0.7)),
      jurisdictionSlug: leader.city.slug,
      title: {
        en: `${leader.city.name.en} devotes ${formatPct(leader.item.sharePct, "en")} to ${leader.item.name.en.toLowerCase()} (vs ${formatPct(medianSharePct, "en")} median)`,
        fi: `${leader.city.name.fi} kohdentaa ${formatPct(leader.item.sharePct, "fi")} tehtävään ${leader.item.name.fi.toLowerCase()} (mediaani ${formatPct(medianSharePct, "fi")})`,
      },
      summary: {
        en: `Highest share among ${shares.length} KKTPP-reporting municipalities: ${formatEur(leader.item.amountEur, "en")} (${formatPerCapita(leader.item.perCapitaEur, "en")}/person), ${formatPct(delta, "en", { signed: true })} above the ${formatPct(medianSharePct, "en")} municipal peer median.`,
        fi: `Korkein osuus ${shares.length} palveluluokittain raportoivasta kunnasta: ${formatEur(leader.item.amountEur, "fi")} (${formatPerCapita(leader.item.perCapitaEur, "fi")}), ${formatPct(delta, "fi", { signed: true })} yli ${formatPct(medianSharePct, "fi")} kuntamediaanin.`,
      },
      caveat: {
        en: spec.caveatEn,
        fi: spec.caveatFi,
      },
      metricLabel: {
        en: spec.labelEn,
        fi: spec.labelFi,
      },
      metricUnit: "pct",
      metricFormatted: {
        en: `${formatPct(leader.item.sharePct, "en")} (${formatPerCapita(leader.item.perCapitaEur, "en")})`,
        fi: `${formatPct(leader.item.sharePct, "fi")} (${formatPerCapita(leader.item.perCapitaEur, "fi")})`,
      },
      metricValueEur: leader.item.amountEur,
      metricValuePct: leader.item.sharePct,
      peerMedianPct: medianSharePct,
      deltaPct: delta,
      fiscalYear: leader.city.fiscalYear,
      sourceIds: leader.city.sourceIds,
      compareIds: uniqueSlugs([
        leader.city.slug,
        shares[1]?.city.slug ?? medianCity.slug,
        shares[shares.length - 1]?.city.slug ?? lowestCity.slug,
      ]),
    });
  }

  return outliers;
}

function buildSocialSecurityOutliers(): FiscalOutlier[] {
  const pensions = socialSecurityJurisdictions.find(
    (s) => s.slug === "employment-pensions",
  );
  const kela = socialSecurityJurisdictions.find(
    (s) => s.slug === "kela-and-other-funds",
  );
  if (!pensions || !kela) return [];

  const pensionBalPct = round1(
    (pensions.fiscalBalanceEur / pensions.totalRevenueEur) * 100,
  );
  const kelaBalPct = round1(
    (kela.fiscalBalanceEur / kela.totalRevenueEur) * 100,
  );
  const kelaStateTransferShare =
    kela.revenueBreakdown.find((r) => r.slug === "central-government-transfers")
      ?.sharePct ?? 0;

  return [
    {
      id: "social-pensions-surplus-2025",
      tier: "social_security",
      kind: "sector_divergence",
      severity: "high",
      score: 92,
      jurisdictionSlug: pensions.slug,
      title: {
        en: `Employment pensions posted a ${formatEur(pensions.fiscalBalanceEur, "en", { signed: true })} surplus while Kela & funds ran ${formatEur(kela.fiscalBalanceEur, "en", { signed: true })}`,
        fi: `Työeläkelaitokset tuottivat ${formatEur(pensions.fiscalBalanceEur, "fi", { signed: true })} ylijäämän Kelan ja muiden rahastojen jäädessä ${formatEur(kela.fiscalBalanceEur, "fi", { signed: true })} alijäämäisiksi`,
      },
      summary: {
        en: `Mandatory earnings-related pension institutions (S13141) collected ${formatEur(pensions.totalRevenueEur, "en")} against ${formatEur(pensions.totalSpendingEur, "en")} in payouts (${formatPerCapita(pensions.balancePerCapitaEur, "en", { signed: true })}/person), partially offsetting central government deficits in Finland's consolidated EU balance.`,
        fi: `Lakisääteisten työeläkelaitosten (S13141) tulot olivat ${formatEur(pensions.totalRevenueEur, "fi")} ja menot ${formatEur(pensions.totalSpendingEur, "fi")} (${formatPerCapita(pensions.balancePerCapitaEur, "fi", { signed: true })}), mikä tasapainottaa osittain valtion alijäämää julkisen talouden EU-tilinpidossa.`,
      },
      caveat: {
        en: "Pension fund surpluses are earmarked for future statutory pension liabilities and cannot be transferred to finance central government day-to-day operations.",
        fi: "Työeläkerahastojen ylijäämä on korvamerkitty tulevien eläkevastuiden kattamiseen eikä sitä voi käyttää valtion budjettialijäämän rahoittamiseen.",
      },
      metricLabel: {
        en: "Employment pension sector balance (S13141)",
        fi: "Työeläkelaitosten rahoitusjäämä (S13141)",
      },
      metricUnit: "eur_total",
      metricFormatted: {
        en: formatEur(pensions.fiscalBalanceEur, "en", { signed: true }),
        fi: formatEur(pensions.fiscalBalanceEur, "fi", { signed: true }),
      },
      metricValueEur: pensions.fiscalBalanceEur,
      metricValuePct: pensionBalPct,
      peerMedianEur: computeMedian([
        pensions.fiscalBalanceEur,
        kela.fiscalBalanceEur,
      ]),
      deltaPct: pensionBalPct,
      fiscalYear: pensions.fiscalYear,
      sourceIds: pensions.sourceIds,
      compareIds: [pensions.slug, kela.slug],
    },
    {
      id: "social-kela-deficit-2025",
      tier: "social_security",
      kind: "sector_divergence",
      severity: "medium",
      score: 79,
      jurisdictionSlug: kela.slug,
      title: {
        en: `Kela & Employment Fund ran a ${formatEur(kela.fiscalBalanceEur, "en", { signed: true })} deficit (${formatPct(kelaStateTransferShare, "en")} state-funded)`,
        fi: `Kela ja Työllisyysrahasto jäivät ${formatEur(kela.fiscalBalanceEur, "fi", { signed: true })} alijäämäisiksi (${formatPct(kelaStateTransferShare, "fi")} valtion rahoitusta)`,
      },
      summary: {
        en: `Other social security funds (S13149) spent ${formatEur(kela.totalSpendingEur, "en")} (${formatPerCapita(kela.perCapitaEur, "en")}/person) on national pensions, sickness insurance, student aid, housing allowance, and unemployment benefits, with ${formatPct(kelaStateTransferShare, "en")} of revenue coming from State transfers.`,
        fi: `Muut sosiaaliturvarahastot (S13149) käyttivät ${formatEur(kela.totalSpendingEur, "fi")} (${formatPerCapita(kela.perCapitaEur, "fi")}) kansaneläkkeisiin, sairausvakuutukseen, opintotukeen, asumistukeen ja työttömyysturvaan; ${formatPct(kelaStateTransferShare, "fi")} tuloista tuli valtion siirroista.`,
      },
      caveat: {
        en: "ESA 2010 sub-sector S13149 combines Kela (mostly state-transfer funded) and the Employment Fund (funded by employee/employer unemployment contributions).",
        fi: "EKT 2010 -alasektori S13149 yhdistää Kelan (pääosin valtion siirroilla rahoitettu) sekä Työllisyysrahaston (rahoitettu työttömyysvakuutusmaksuilla).",
      },
      metricLabel: {
        en: "Kela & Employment Fund balance (S13149)",
        fi: "Kelan ja Työllisyysrahaston jäämä (S13149)",
      },
      metricUnit: "eur_total",
      metricFormatted: {
        en: formatEur(kela.fiscalBalanceEur, "en", { signed: true }),
        fi: formatEur(kela.fiscalBalanceEur, "fi", { signed: true }),
      },
      metricValueEur: kela.fiscalBalanceEur,
      metricValuePct: kelaBalPct,
      peerMedianEur: computeMedian([
        pensions.fiscalBalanceEur,
        kela.fiscalBalanceEur,
      ]),
      deltaPct: kelaBalPct,
      fiscalYear: kela.fiscalYear,
      sourceIds: kela.sourceIds,
      compareIds: [kela.slug, pensions.slug],
    },
  ];
}

const SEVERITY_RANK: Record<OutlierSeverity, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

function sortOutliers(items: FiscalOutlier[]): FiscalOutlier[] {
  return [...items].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (SEVERITY_RANK[b.severity] !== SEVERITY_RANK[a.severity]) {
      return SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    }
    return a.id.localeCompare(b.id);
  });
}

export const ALL_OUTLIERS: readonly FiscalOutlier[] = sortOutliers([
  ...buildStateOutliers(),
  ...buildCountyOutliers(),
  ...buildMunicipalityOutliers(),
  ...buildSocialSecurityOutliers(),
]);

const OUTLIER_BY_ID = new Map<string, FiscalOutlier>(
  ALL_OUTLIERS.map((o) => [o.id, o]),
);

export function getOutliersByTier(tier?: TierId): FiscalOutlier[] {
  if (!tier) return [...ALL_OUTLIERS];
  return ALL_OUTLIERS.filter((o) => o.tier === tier);
}

export function getOutlierById(id: string): FiscalOutlier | undefined {
  return OUTLIER_BY_ID.get(id);
}

/**
 * Curated top high-signal findings for the homepage: guarantees representation
 * across Finland's 4 tiers without repeating the same jurisdiction, then fills
 * remaining slots by descending score.
 */
export function getHomeFindings(limit = 5): FiscalOutlier[] {
  if (limit <= 0) return [];
  const preferredIds = [
    "state-structural-deficit-2025",
    "state-debt-interest-jump-2020-2025",
    "county-deficit-central-finland",
    "municipality-deficit-vantaa",
    "social-pensions-surplus-2025",
    "county-per-capita-high-south-savo",
    "municipality-per-capita-high-helsinki",
    "state-debt-gdp-surge-2020-2025",
  ];

  const picked: FiscalOutlier[] = [];
  const seenIds = new Set<string>();
  const seenJurisdictions = new Set<string>();

  for (const id of preferredIds) {
    if (picked.length >= limit) break;
    const item = OUTLIER_BY_ID.get(id);
    if (!item || seenIds.has(item.id)) continue;
    // Allow at most 2 state findings (only 1 state jurisdiction exists), 1 per peer jurisdiction elsewhere
    if (item.tier !== "state" && seenJurisdictions.has(item.jurisdictionSlug)) {
      continue;
    }
    picked.push(item);
    seenIds.add(item.id);
    seenJurisdictions.add(item.jurisdictionSlug);
  }

  for (const item of ALL_OUTLIERS) {
    if (picked.length >= limit) break;
    if (seenIds.has(item.id)) continue;
    picked.push(item);
    seenIds.add(item.id);
  }

  return picked;
}
