# Finland Spends

Bilingual (English / Finnish) public-spending explorer for Finland covering all four government tiers:

- **State (*Valtio*, ESA `S1311`)**: Ministry budgets, actual execution, tax and non-tax revenues, COFOG functions, central government debt, and debt interest.
- **Wellbeing Services Counties (*Hyvinvointialueet*, ESA `S13132`)**: All 21 counties plus Helsinki's social, health, and rescue division and Åland.
- **Municipalities (*Kunnat*, ESA `S13131`)**: Finland's 35 largest municipalities (66% of residents) with standalone audited operating expenditure, tax revenues, state transfers, annual margins, and functional breakdowns.
- **Social Security Funds (*Sosiaaliturvarahastot*, ESA `S1314`)**: Employment pension schemes (`S13141`) and Kela / other social security funds (`S13149`).

## Features

- **Budget Atlas & Peer Compare**: Strict same-tier per-capita rankings, diverging center-zero fiscal balances, and shareable/embeddable comparison cards.
- **Fiscal Outliers (`/en/leads`, `/fi/leads`)**: 37 source-cited same-tier anomalies covering deficits, debt pressure, per-capita gaps, service-mix shifts, and the 2023 sote reform break, plus an RSS 2.0 feed at `/feeds/outliers.xml`.
- **2025 Finnish Taxpayer Receipt (`/en/tax`, `/fi/tax`)**: Real 2025 Finlex statutory State brackets, deductions, TyEL/Kela/Yle contributions, estimated VAT, and all 35 municipal tax rates mapped to resident wellbeing counties without double counting.
- **Bilingual Search (`/en/search`, `/fi/search`)**: Diacritic-insensitive EN/FI search across 61 jurisdictions, 15 ministries, 10 COFOG functions, service categories, and 37 outliers.
- **Open API & Remote MCP**: Read-only `/api/v1/*` JSON endpoints (`/overview`, `/briefing`, `/jurisdictions`, `/compare`, `/anomalies`, `/search`, `/tax`, `/openapi.json`) and Streamable HTTP JSON-RPC 2.0 MCP server at `/api/mcp`.

## Data Sources

All figures come from official Finnish open-data APIs and statutes:

- **Statistics Finland (StatFin PxWeb API)**: Tables `12a6` (COFOG expenditure by function), `15ah` (general government revenue and expenditure), `122g` (EDP deficit and debt), `11ra` (official population), and the 2025 municipality-to-county classification table.
- **State Treasury (*Valtiokonttori*)**: Budgetary accounting actuals (`api.tutkihallintoa.fi`), central government debt and interest series, and the municipal/county financial statement register (`prodkuntarest`).
- **THL Sotkanet & Suomi.fi**: Verified Valtiokonttori county healthcare/social-care operating splits, SBR XBRL code lists (`PA-2025-1`, `MC-2025-1`), and official business IDs (`PTV`).
- **Finlex Open Data**: 2025 statutory tax acts (`701/2024`, `648/2024`, `702/2024`, `694/2024`, `751/2024`, `920/2024`).

## Commands

```bash
pnpm install
pnpm fetch:data                   # refresh data/*.json from official APIs
pnpm fetch:tax                    # refresh data/tax-rates.json from Finlex + StatFin
pnpm tsx scripts/generate-og.ts   # rebuild all 12 1200x630 OG PNG cards
pnpm test                         # run reconciliation, UI, and Worker tests
pnpm typecheck                    # run TypeScript type checks
pnpm lint                         # run oxlint --deny-warnings
pnpm lint:prose                   # run slop-detector --max-warnings=0
pnpm build                        # build client + Cloudflare Worker bundle
```
