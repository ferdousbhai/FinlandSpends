import type { Locale } from "@/data";

export const MESSAGES_EN = {
  siteName: "Finland Spends",

  // Navigation
  navAtlas: "Atlas",
  navCompare: "Compare",
  navMethodology: "Methodology",
  navSkipToContent: "Skip to content",
  navMainLabel: "Main navigation",
  navLanguageLabel: "Switch language",
  footerAttribution:
    "Data from Statistics Finland (StatFin) and State Treasury (Valtiokonttori).",

  // Home KPI strip
  homeTitle: "Finland's public spending",
  fyPrefix: "FY",
  esaStandard: "ESA 2010",
  kpiGeneralGov: "General government (S13)",
  kpiCentralState: "Central state (S1311)",
  kpiOnBudget: "On-budget",
  kpiEdpDebt: "EDP gross debt",
  kpiOfGdp: "of GDP",
  kpiPopulation: "Population",
  kpiPerPerson: "Per person",
  kpiBalance: "Balance",
  kpiDeficit: "Deficit",
  kpiSurplus: "Surplus",
  kpiRevenue: "Revenue",
  kpiSpending: "Spending",
  kpiDebtInterest: "Debt interest",
  kpiAnnualMargin: "Annual margin",
  kpiGrossDebt: "Gross debt",
  kpiOfRevenue: "of revenue",

  // State year selector & Sankey
  sankeyHeading: "Central state budget flow",
  year2025Actuals: "2025 Actuals",
  year2024Actuals: "2024 Actuals",
  year2026Budget: "2026 Budget",
  kindActual: "Actuals",
  kindBudget: "Effective budget",
  kindEstimate: "Estimate",
  sankeyInflows: "Revenue & borrowing",
  sankeyOutflows: "Spending by ministry",
  sankeyCenterLabel: "State budget",
  sankeyShareOfTotal: "Share of budget",
  sankeyExactAmount: "Exact amount",
  sankeyHoverHint: "Select any flow to inspect exact EUR, share, and €/person.",
  sankeyResetSelection: "Reset",
  sankeyViewStateDetail: "Open state breakdown",

  // 4-Tier Budget Atlas
  atlasHeading: "4-tier budget atlas",
  atlasTierLabel: "Government tier",
  tierState: "State",
  tierCounty: "Counties",
  tierMunicipality: "Municipalities",
  tierSocialSecurity: "Social Security",
  tierMedianLabel: "Tier median",
  tierEsaTotalLabel: "ESA total",
  tierEntities: "entities",
  tierEntity: "entity",
  atlasSearchPlaceholder: "Filter by name or code...",
  atlasClearSearch: "Clear",
  atlasNoMatches: "No matching jurisdictions in this tier.",
  atlasSortBy: "Sort by",
  colJurisdiction: "Jurisdiction",
  colSpending: "Spending",
  colPerPerson: "€/person",
  colBalance: "Balance (+/-)",
  colPopulation: "Population",
  atlasCompareAction: "Compare selected",
  atlasClearCompare: "Clear",
  atlasSelectForCompare: "Select for comparison",
  atlasSoteNoteShort:
    "2023 sote reform: 21 wellbeing counties + Helsinki sote division (HVA90) took over €25B+ of health, social, and rescue services from municipalities on 1 Jan 2023.",
  atlasHelsinkiNoteShort:
    "Helsinki's municipal row excludes its separately reported sote division (HVA90, €3.07B in Counties), keeping per-person city figures comparable with Espoo and Tampere.",
  atlasCenterZeroCaption: "Zero centered; crimson left = deficit, green right = surplus.",

  // Historical chart
  historyHeading: "2020–2025 spending & 2023 sote reform",
  historySoteMarker: "2023 Sote reform",
  historySoteExplanation:
    "Municipal spending dropped €23B in 2023 as health, social care, and rescue moved to new wellbeing counties. S13 consolidates out intergovernmental transfers.",
  historySeriesGeneralGov: "General gov (S13)",
  historySeriesState: "State (S1311)",
  historySeriesSocial: "Social security (S1314)",
  historySeriesMunicipalities: "Municipalities (S13131)",
  historySeriesCounties: "Counties (S13132)",
  historyYearReadout: "Selected year",
  historyDebtPctGdp: "EDP debt (% GDP)",
  historyBalancePctGdp: "General gov balance (% GDP)",
  historyZeroAnchoredNote: "Y-axis anchored at €0B.",

  // Compare page
  compareTitle: "Peer comparison",
  comparePresetsLabel: "Presets",
  presetBig4Cities: "Big 4 Cities",
  presetLargestCounties: "Largest Counties",
  presetCountyDeficitSurplus: "County Deficits vs Surpluses",
  presetSocialSecurity: "Social Security Funds",
  compareAddPeer: "Add peer in tier",
  compareRemovePeer: "Remove",
  compareMaxReached: "Maximum 6 peers selected",
  compareCopyLink: "Copy share link",
  compareCopyEmbed: "Copy embed code",
  compareCopied: "Copied",
  compareCrossTierNotice: "Ignored slugs outside the active tier:",
  compareKpiTableHeading: "Side-by-side figures",
  comparePerCapitaHeading: "Spending per person",
  compareBalanceHeading: "Fiscal balance (+/-)",
  compareBalanceModeTotal: "Total EUR",
  compareBalanceModePerCapita: "€/person",
  compareBreakdownHeading: "Category breakdown comparison",
  compareCategoryCol: "Category",
  compareShareLabel: "Share",
  compareRankCol: "Tier rank",
  compareStateYearsHeading: "Central state across fiscal years",
  compareStateYearsNote:
    "Central government has one entity (S1311). Compare its on-budget actuals and 2026 effective budget below.",
  compareKajaaniMixedNote:
    "Kajaani reports audited economic categories (KKTPA) rather than service classes (KKTPP); unmatched categories are left blank.",

  // Budget detail page
  detailBackToAtlas: "Back to atlas",
  detailComparePeers: "Compare with peers",
  detailRankOf: "of",
  detailVsMedian: "tier median",
  detailSpendingBreakdown: "Spending breakdown",
  detailRevenueBreakdown: "Revenue breakdown",
  detailViewBudgetary: "On-budget ministries",
  detailViewCofog: "ESA 2010 COFOG",
  detailOfficialSubmetrics: "Official financial statement metrics",
  detailAccountingBasis: "Accounting basis",
  detailNotesHeading: "Notes",
  detailSourcesHeading: "Official sources",
  detailKajaaniNote:
    "Kajaani is reported using State Treasury audited economic expense lines (KKTPA) because a reconciled functional service split (KKTPP) was not available for 2025.",
  subHealthcare: "Healthcare operating",
  subSocialCare: "Social care operating",
  subSoteTotal: "Sote total operating",
  subAuditedResult: "Audited surplus / deficit",
  subAccumulatedResult: "Accumulated surplus / deficit",
  subTaxRevenue: "Tax revenue",
  subStateTransfers: "Central government transfers",
  subOperatingIncome: "Operating income",
  subDepreciations: "Depreciation & amortization",

  // Embed page
  embedAttribution: "Explore on Finland Spends",
  embedTitle: "Finland Spends comparison",

  // Methodology page
  methodologyTitle: "Methodology & official sources",
  methodologyTiersHeading: "4 strictly separated government tiers",
  methodologyReformsHeading: "2023 sote reform, 2025 TE reform & Helsinki HVA90",
  methodologyReformBody1:
    "On 1 January 2023, 21 wellbeing services counties took over healthcare, social welfare, and rescue services from municipalities and hospital districts. Municipal spending roughly halved overnight while county spending started from zero.",
  methodologyReformBody2:
    "The City of Helsinki remained outside the county structure and reports its social, health, and rescue division separately (HVA90, €3.07B). Keeping HVA90 in Tier 2 ensures Helsinki's standalone municipal budget (€4,704/person) compares directly with Espoo, Tampere, and Vantaa.",
  methodologyReformBody3:
    "On 1 January 2025, public employment services (TE) transferred from the central state to municipalities. Autonomous Åland (HVA91) operates outside the mainland county financing model.",
  methodologySourcesHeading: "Official data sources",
  methodologyApiHeading: "Public JSON API",
  methodologyApiNote:
    "Read-only JSON endpoints (GET / HEAD) with CORS enabled and 1-hour public cache.",
  colAgency: "Agency",
  colDataset: "Dataset & table",
  colYears: "Years",
  colBasis: "Accounting basis",
  colEndpoint: "Endpoint",
  colDescription: "Returns",
  apiHealthDesc: "Service status, latest fiscal year, tier and jurisdiction counts",
  apiOverviewDesc: "Consolidated S13 KPIs, State 2024–2026 Sankeys, 2020–2025 history",
  apiTiersDesc: "All 4 tier summaries with ESA totals, medians, and discontinuity notes",
  apiJurisdictionsDesc: "Jurisdiction list, optionally filtered by ?tier=state|county|municipality|social_security",
  apiJurisdictionDetailDesc: "Single jurisdiction budget, same-tier peer rank, and official sources",
  apiCompareDesc: "Strictly same-tier comparison (?tier=<tier>&ids=<slug1,slug2>); rejects cross-tier slugs (400)",
  apiSourcesDesc: "Complete official source registry with URLs and retrieval timestamps",

  // 404 page
  notFoundCode: "404",
  notFoundTitle: "Page not found",
  notFoundBody: "That budget or route does not exist.",
  notFoundAction: "Return to Finland Spends",

  // Document titles
  docTitleHome: "Finland Spends · Finnish Public Spending Atlas",
  docTitleCompare: "Compare Finnish Budgets · Finland Spends",
  docTitleMethodology: "Methodology & Sources · Finland Spends",
  docTitleNotFound: "Page Not Found · Finland Spends",
} as const;

export type MessageKey = keyof typeof MESSAGES_EN;

export const MESSAGES_FI: Record<MessageKey, string> = {
  siteName: "Suomi kuluttaa",

  // Navigation
  navAtlas: "Talousatlas",
  navCompare: "Vertaile",
  navMethodology: "Menetelmät",
  navSkipToContent: "Siirry sisältöön",
  navMainLabel: "Päävalikko",
  navLanguageLabel: "Vaihda kieli",
  footerAttribution:
    "Lähde: Tilastokeskus (StatFin) ja Valtiokonttori (Tutkihallintoa.fi).",

  // Home KPI strip
  homeTitle: "Suomen julkiset menot",
  fyPrefix: "Tilivuosi",
  esaStandard: "EKT 2010",
  kpiGeneralGov: "Julkisyhteisöt (S13)",
  kpiCentralState: "Valtio (S1311)",
  kpiOnBudget: "Budjettitalous",
  kpiEdpDebt: "EDP-bruttovelka",
  kpiOfGdp: "BKT:sta",
  kpiPopulation: "Väestö",
  kpiPerPerson: "€/asukas",
  kpiBalance: "Tulos",
  kpiDeficit: "Alijäämä",
  kpiSurplus: "Ylijäämä",
  kpiRevenue: "Tulot",
  kpiSpending: "Menot",
  kpiDebtInterest: "Velan korot",
  kpiAnnualMargin: "Vuosikate",
  kpiGrossDebt: "Bruttovelka",
  kpiOfRevenue: "tuloista",

  // State year selector & Sankey
  sankeyHeading: "Valtion talousarvion rahavirrat",
  year2025Actuals: "2025 toteuma",
  year2024Actuals: "2024 toteuma",
  year2026Budget: "2026 talousarvio",
  kindActual: "Toteuma",
  kindBudget: "Voimassa oleva talousarvio",
  kindEstimate: "Ennakko",
  sankeyInflows: "Tulot ja lainanotto",
  sankeyOutflows: "Menot hallinnonaloittain",
  sankeyCenterLabel: "Valtion budjetti",
  sankeyShareOfTotal: "Osuus budjetista",
  sankeyExactAmount: "Tarkka summa",
  sankeyHoverHint:
    "Valitse mikä tahansa virta nähdäksesi tarkan summan, osuuden ja €/asukas-luvun.",
  sankeyResetSelection: "Tyhjennä",
  sankeyViewStateDetail: "Avaa valtion erittely",

  // 4-Tier Budget Atlas
  atlasHeading: "4-tasoinen talousatlas",
  atlasTierLabel: "Hallintotaso",
  tierState: "Valtio",
  tierCounty: "Hyvinvointialueet",
  tierMunicipality: "Kunnat",
  tierSocialSecurity: "Sosiaaliturvarahastot",
  tierMedianLabel: "Tason mediaani",
  tierEsaTotalLabel: "EKT-yhteensä",
  tierEntities: "toimijaa",
  tierEntity: "toimija",
  atlasSearchPlaceholder: "Suodata nimellä tai koodilla...",
  atlasClearSearch: "Tyhjennä",
  atlasNoMatches: "Tällä hallintotasolla ei löytynyt osumia.",
  atlasSortBy: "Järjestys",
  colJurisdiction: "Julkisyhteisö",
  colSpending: "Menot",
  colPerPerson: "€/asukas",
  colBalance: "Yli-/alijäämä",
  colPopulation: "Väestö",
  atlasCompareAction: "Vertaile valittuja",
  atlasClearCompare: "Tyhjennä",
  atlasSelectForCompare: "Valitse vertailuun",
  atlasSoteNoteShort:
    "Vuoden 2023 sote-uudistus: 21 hyvinvointialuetta ja Helsingin sotepe-toimiala (HVA90) ottivat 1.1.2023 kunnilta yli 25 mrd. € sote- ja pelastusmenot.",
  atlasHelsinkiNoteShort:
    "Helsingin kuntarivi ei sisällä erikseen raportoitua sotepe-toimialaa (HVA90, 3,07 mrd. € Hyvinvointialueet-välilehdellä), joten asukaskohtaiset kuntamenot ovat vertailukelpoisia Espooseen ja Tampereeseen.",
  atlasCenterZeroCaption:
    "Nollakohta keskellä; punainen vasemmalle = alijäämä, vihreä oikealle = ylijäämä.",

  // Historical chart
  historyHeading: "Menokehitys 2020–2025 ja vuoden 2023 sote-uudistus",
  historySoteMarker: "2023 Sote-uudistus",
  historySoteExplanation:
    "Kuntien menot laskivat 23 mrd. € vuonna 2023 sote- ja pelastuspalvelujen siirryttyä hyvinvointialueille. Julkisyhteisöt (S13) sulauttaa sektoreiden väliset siirrot.",
  historySeriesGeneralGov: "Julkisyhteisöt (S13)",
  historySeriesState: "Valtio (S1311)",
  historySeriesSocial: "Sosiaaliturva (S1314)",
  historySeriesMunicipalities: "Kunnat (S13131)",
  historySeriesCounties: "Hyvinvointialueet (S13132)",
  historyYearReadout: "Valittu vuosi",
  historyDebtPctGdp: "EDP-velka (% BKT)",
  historyBalancePctGdp: "Julkisyhteisöjen jäämä (% BKT)",
  historyZeroAnchoredNote: "Y-akseli alkaa nollasta (0 mrd. €).",

  // Compare page
  compareTitle: "Vertaile julkisyhteisöjä",
  comparePresetsLabel: "Pikavalinnat",
  presetBig4Cities: "4 suurinta kaupunkia",
  presetLargestCounties: "Suurimmat hyvinvointialueet",
  presetCountyDeficitSurplus: "Alijäämä- ja ylijäämäalueet",
  presetSocialSecurity: "Sosiaaliturvarahastot",
  compareAddPeer: "Lisää vertailuun",
  compareRemovePeer: "Poista",
  compareMaxReached: "Enintään 6 vertailtavaa valittu",
  compareCopyLink: "Kopioi linkki",
  compareCopyEmbed: "Kopioi upotuskoodi",
  compareCopied: "Kopioitu",
  compareCrossTierNotice: "Toisen hallintotason tunnisteet ohitettiin:",
  compareKpiTableHeading: "Tunnusluvut rinnakkain",
  comparePerCapitaHeading: "Menot asukasta kohti",
  compareBalanceHeading: "Tilikauden yli-/alijäämä",
  compareBalanceModeTotal: "Yhteensä (€)",
  compareBalanceModePerCapita: "€/asukas",
  compareBreakdownHeading: "Menoluokkien vertailu",
  compareCategoryCol: "Menoluokka",
  compareShareLabel: "Osuus",
  compareRankCol: "Sijoitus tasolla",
  compareStateYearsHeading: "Valtion budjettitalous vuosittain",
  compareStateYearsNote:
    "Valtionhallinnossa on yksi toimija (S1311). Alla verrataan vuosien 2024–2025 toteumia ja vuoden 2026 talousarviota.",
  compareKajaaniMixedNote:
    "Kajaanin tiedot perustuvat tilinpäätöksen kululajeihin (KKTPA) palveluluokkien (KKTPP) sijaan; puuttuvat rivit jätetään tyhjiksi.",

  // Budget detail page
  detailBackToAtlas: "Takaisin talousatlakseen",
  detailComparePeers: "Vertaile verrokkeihin",
  detailRankOf: "/",
  detailVsMedian: "tason mediaani",
  detailSpendingBreakdown: "Menojen erittely",
  detailRevenueBreakdown: "Tulojen erittely",
  detailViewBudgetary: "Budjettitalous (hallinnonalat)",
  detailViewCofog: "EKT 2010 COFOG",
  detailOfficialSubmetrics: "Tilinpäätöksen viralliset lisäluvut",
  detailAccountingBasis: "Laskentaperuste",
  detailNotesHeading: "Huomiot",
  detailSourcesHeading: "Viralliset lähteet",
  detailKajaaniNote:
    "Kajaanin erittely perustuu Valtiokonttorin tilintarkastettuihin kululajeihin (KKTPA), koska täsmäytettyä palveluluokkajakoa (KKTPP) ei ollut saatavilla vuodelle 2025.",
  subHealthcare: "Terveydenhuollon toimintakulut",
  subSocialCare: "Sosiaalihuollon toimintakulut",
  subSoteTotal: "Sote-toimintakulut yhteensä",
  subAuditedResult: "Tilikauden yli-/alijäämä",
  subAccumulatedResult: "Kertynyt yli-/alijäämä",
  subTaxRevenue: "Verotulot",
  subStateTransfers: "Valtionosuudet",
  subOperatingIncome: "Toimintatuotot",
  subDepreciations: "Poistot ja arvonalentumiset",

  // Embed page
  embedAttribution: "Avaa Suomi kuluttaa -palvelussa",
  embedTitle: "Suomi kuluttaa -vertailu",

  // Methodology page
  methodologyTitle: "Menetelmät ja viralliset lähteet",
  methodologyTiersHeading: "4 toisistaan erotettua hallintotasoa",
  methodologyReformsHeading:
    "Vuoden 2023 sote-uudistus, 2025 TE-uudistus ja Helsingin HVA90",
  methodologyReformBody1:
    "1.1.2023 aloittaneet 21 hyvinvointialuetta ottivat kunnilta ja sairaanhoitopiireiltä vastuun terveydenhuollosta, sosiaalipalveluista ja pelastustoimesta. Kuntien menot suunnilleen puolittuivat samalla kun hyvinvointialueiden aikasarja alkoi nollasta.",
  methodologyReformBody2:
    "Helsingin kaupunki ei kuulu hyvinvointialueeseen vaan raportoi sosiaali-, terveys- ja pelastustoimialansa erillisenä (HVA90, 3,07 mrd. €). Kun HVA90 pidetään tasolla 2, Helsingin peruskunnan menot (4 704 €/as.) ovat suoraan vertailukelpoisia Espooseen, Tampereeseen ja Vantaaseen.",
  methodologyReformBody3:
    "1.1.2025 julkiset työvoimapalvelut (TE) siirtyivät valtiolta kunnille. Itsehallinnollinen Ahvenanmaa (HVA91) toimii Manner-Suomen hyvinvointialuerahoituksen ulkopuolella.",
  methodologySourcesHeading: "Viralliset tietolähteet",
  methodologyApiHeading: "Avoin JSON-rajapinta",
  methodologyApiNote:
    "Vain luku -muotoiset JSON-päätepisteet (GET / HEAD), CORS sallittu ja tunnin välimuisti.",
  colAgency: "Viranomainen",
  colDataset: "Aineisto ja taulu",
  colYears: "Vuodet",
  colBasis: "Laskentaperuste",
  colEndpoint: "Päätepiste",
  colDescription: "Sisältö",
  apiHealthDesc: "Palvelun tila, uusin tilivuosi sekä tasojen ja toimijoiden lukumäärä",
  apiOverviewDesc: "Julkisyhteisöjen S13-luvut, valtion 2024–2026 Sankeyt ja 2020–2025 aikasarja",
  apiTiersDesc: "Kaikki 4 hallintotasoa, EKT-summat, mediaanit ja aikasarjakatkosten kuvaukset",
  apiJurisdictionsDesc: "Julkisyhteisöjen listaus, valinnainen suodatus ?tier=state|county|municipality|social_security",
  apiJurisdictionDetailDesc: "Yksittäisen julkisyhteisön budjetti, saman tason verrokkisijoitus ja lähteet",
  apiCompareDesc: "Saman hallintotason vertailu (?tier=<taso>&ids=<tunnisteet>); hylkää eri tasojen yhdistämisen (400)",
  apiSourcesDesc: "Virallinen lähdeluettelo osoitteineen ja hakuaikoineen",

  // 404 page
  notFoundCode: "404",
  notFoundTitle: "Sivua ei löytynyt",
  notFoundBody: "Haettua budjettia tai sivua ei ole olemassa.",
  notFoundAction: "Palaa etusivulle",

  // Document titles
  docTitleHome: "Suomi kuluttaa · Suomen julkisen talouden atlas",
  docTitleCompare: "Vertaile julkisia budjetteja · Suomi kuluttaa",
  docTitleMethodology: "Menetelmät ja lähteet · Suomi kuluttaa",
  docTitleNotFound: "Sivua ei löytynyt · Suomi kuluttaa",
};

export function t(locale: Locale, key: MessageKey): string {
  return locale === "fi" ? MESSAGES_FI[key] : MESSAGES_EN[key];
}
