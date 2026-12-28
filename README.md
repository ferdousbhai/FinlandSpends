# Finland Spends

Bilingual (English / Finnish) public-spending explorer for Finland covering all four government tiers:

- **State (*Valtio*, ESA `S1311`)**: Ministry budgets, actual execution, tax and non-tax revenues, COFOG functions, central government debt, and debt interest.
- **Wellbeing Services Counties (*Hyvinvointialueet*, ESA `S13132`)**: All 21 counties plus Helsinki's social, health, and rescue division and Åland.
- **Municipalities (*Kunnat*, ESA `S13131`)**: Finland's 35 largest municipalities (66% of residents) with standalone audited operating expenditure, tax revenues, state transfers, annual margins, and functional breakdowns.
- **Social Security Funds (*Sosiaaliturvarahastot*, ESA `S1314`)**: Employment pension schemes (`S13141`) and Kela / other social security funds (`S13149`).

## Data Sources

All figures come from official Finnish open-data APIs:

- **Statistics Finland (StatFin PxWeb API)**: Tables `12a6` (COFOG expenditure by function), `15ah` (general government revenue and expenditure), `122g` (EDP deficit and debt), and `11ra` (official population).
- **State Treasury (*Valtiokonttori*)**: Budgetary accounting actuals (`api.tutkihallintoa.fi`), central government debt and interest series, and the municipal/county financial statement register (`prodkuntarest`).
- **THL Sotkanet & Suomi.fi**: Verified Valtiokonttori county healthcare/social-care operating splits, SBR XBRL code lists (`PA-2025-1`, `MC-2025-1`), and official business IDs (`PTV`).

## Commands

```bash
pnpm install
pnpm fetch:data   # refresh data/*.json from official APIs
pnpm test         # run reconciliation and contract tests
pnpm typecheck    # run TypeScript type checks
pnpm lint         # run oxlint --deny-warnings
pnpm lint:prose   # run slop-detector --max-warnings=0
pnpm build        # build client + Cloudflare Worker bundle
```
