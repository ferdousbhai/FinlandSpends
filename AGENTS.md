# FinlandSpends

Bilingual (EN/FI) Finnish public-spending explorer built with Vite 8, React 19, Tailwind CSS 4, TypeScript, and Cloudflare Workers (`finlandspends` Worker, live at https://finlandspends.com).

## Commands

- `pnpm dev` - run local Vite + Cloudflare Workers dev server.
- `pnpm fetch:data` - refresh official Finnish public-spending datasets from Statistics Finland (StatFin) and State Treasury (Valtiokonttori).
- `pnpm test` - run the Vitest suite (including data reconciliation and Worker tests).
- `pnpm lint` - run `oxlint --deny-warnings`.
- `pnpm lint:prose` - run `slop-detector --max-warnings=0`.
- `pnpm typecheck` - run `tsc --noEmit`.
- `pnpm build` - build production client and Cloudflare Worker bundle.
- `pnpm run deploy` - build and deploy to Cloudflare Workers (never `pnpm deploy` built-in).

## Audit, UI & Ship Rules

- **Scales & 4-tier separation**: keep Finland's 4 government tiers strictly separated across scales, medians, and peer rankings — State (*Valtio*, `state`), 21 Wellbeing Services Counties + Helsinki sote & Åland (*Hyvinvointialueet*, `county`), Municipalities (*Kunnat*, `municipality`), and Social Security Funds (*Sosiaaliturvarahastot*, `social_security`). Never mix incomparable tiers or units on one axis, flag the 2023 sote reform discontinuity clearly, use diverging center-zero bars for signed (+/-) fiscal balances, and never floor bar scales at an arbitrary constant.
- **Subtractive UI & clean EN/FI copy**: cut redundant sections, controls, and filler; never repeat a CTA, link, or logo already visible on the same screen; merge overlapping inputs/views; drop restating subtitles and defensive hedges; maintain `0` missing FI strings and pass `slop-detector --max-warnings=0`.
- **Security & SEO**: never trust raw `X-Forwarded-Host`/`X-Forwarded-Proto` on cached responses (strict host allowlist + HTTPS clamp); ship security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `CSP frame-ancestors`), explicit `Cache-Control` for HTML, API, OG cards, and immutable assets, plus per-page `canonical`, `hreflang` (`en`/`fi`/`x-default`), and OG metadata.
- **Verify locally**: pass `pnpm test`, `pnpm lint`, `pnpm lint:prose`, `pnpm typecheck`, `pnpm build`, and headless desktop (`1440x900`) + mobile (`390x844`) visual checks via an isolated `agent-browser --session finlandspends` with `trap` cleanup (zero leftover windows or processes).
- **Ship means live**: commit straight to `main`, push, watch GitHub Actions CI green (`gh run watch`), run `pnpm run deploy` (CI does not auto-deploy), and verify `https://finlandspends.com` live (HTTP 200, HTTP->HTTPS 301, security headers, locale redirects, spoofed host ignored, OG cards, `/robots.txt`, `/sitemap.xml`, and `/api/v1/*`).
