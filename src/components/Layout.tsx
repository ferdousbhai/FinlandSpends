import type { ReactNode } from "react";
import type { Locale } from "@/data";
import { t, type MessageKey } from "@/i18n/messages";
import {
  buildComparePath,
  buildHomePath,
  buildLeadsPath,
  buildMethodologyPath,
  buildSearchPath,
  buildTaxPath,
  switchLocaleHref,
  type AppRoute,
} from "@/lib/router";
import { DEFAULT_COMPARE_SLUGS } from "@/lib/presets";
import { AppLink, useRouter } from "./RouterContext";

interface LayoutProps {
  locale: Locale;
  route: AppRoute;
  children: ReactNode;
}

export function Layout({ locale, route, children }: LayoutProps) {
  const { pathname, search, hash } = useRouter();
  const homeHref = buildHomePath(locale);
  const enHref = switchLocaleHref(pathname, search, "en", hash);
  const fiHref = switchLocaleHref(pathname, search, "fi", hash);

  const navItems: readonly {
    key: MessageKey;
    href: string;
    active: boolean;
  }[] = [
    {
      key: "navAtlas",
      href: homeHref,
      active: route.kind === "home" || route.kind === "budget",
    },
    {
      key: "navOutliers",
      href: buildLeadsPath(locale),
      active: route.kind === "leads",
    },
    {
      key: "navCompare",
      href: buildComparePath(
        locale,
        "municipality",
        DEFAULT_COMPARE_SLUGS.municipality,
      ),
      active: route.kind === "compare",
    },
    {
      key: "navTax",
      href: buildTaxPath(locale),
      active: route.kind === "tax",
    },
    {
      key: "navSearch",
      href: buildSearchPath(locale),
      active: route.kind === "search",
    },
    {
      key: "navMethodology",
      href: buildMethodologyPath(locale),
      active: route.kind === "methodology",
    },
  ];

  const localeSwitch = (
    <div
      role="group"
      aria-label={t(locale, "navLanguageLabel")}
      className="inline-flex shrink-0 items-center text-xs font-medium tracking-wide"
    >
      <AppLink
        to={enHref}
        lang="en"
        aria-current={locale === "en" ? "page" : undefined}
        className={
          locale === "en"
            ? "px-1.5 py-0.5 font-semibold text-finnish-blue"
            : "px-1.5 py-0.5 text-muted hover:text-ink"
        }
      >
        EN
      </AppLink>
      <span className="text-border-strong" aria-hidden="true">
        |
      </span>
      <AppLink
        to={fiHref}
        lang="fi"
        aria-current={locale === "fi" ? "page" : undefined}
        className={
          locale === "fi"
            ? "px-1.5 py-0.5 font-semibold text-finnish-blue"
            : "px-1.5 py-0.5 text-muted hover:text-ink"
        }
      >
        FI
      </AppLink>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-finnish-blue focus:px-3 focus:py-2 focus:text-sm focus:text-white"
      >
        {t(locale, "navSkipToContent")}
      </a>

      <header className="sticky top-0 z-30 border-t-2 border-t-finnish-blue border-b border-border bg-paper/95 backdrop-blur-xs">
        <div className="fs-shell flex items-center justify-between gap-4 py-3">
          <AppLink
            to={homeHref}
            className="inline-flex shrink-0 items-center gap-2.5 text-ink transition-colors hover:text-finnish-blue"
          >
            <span
              aria-hidden="true"
              className="relative inline-block size-5 shrink-0 border border-finnish-blue bg-white"
            >
              <span className="absolute inset-y-0 left-[5px] w-[4px] bg-finnish-blue" />
              <span className="absolute inset-x-0 top-[7px] h-[4px] bg-finnish-blue" />
            </span>
            <span className="editorial-heading text-lg leading-none font-semibold tracking-tight">
              {t(locale, "siteName")}
            </span>
          </AppLink>

          {/* Desktop single-row navigation */}
          <nav
            aria-label={t(locale, "navMainLabel")}
            className="hidden items-center gap-5 text-sm md:flex"
          >
            {navItems.map((item) => (
              <AppLink
                key={item.key}
                to={item.href}
                aria-current={item.active ? "page" : undefined}
                className={
                  item.active
                    ? "font-semibold text-finnish-blue underline decoration-2 underline-offset-8"
                    : "text-muted transition-colors hover:text-ink"
                }
              >
                {t(locale, item.key)}
              </AppLink>
            ))}

            <div className="border-l border-border pl-4">{localeSwitch}</div>
          </nav>

          {/* Mobile locale switch beside wordmark */}
          <div className="md:hidden">{localeSwitch}</div>
        </div>

        {/* Mobile scrollable single-rail nav (zero page overflow at 390px) */}
        <nav
          aria-label={t(locale, "navMainLabel")}
          className="border-t border-border/80 md:hidden"
        >
          <div className="fs-shell flex items-center gap-3.5 overflow-x-auto py-2 text-[12.5px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {navItems.map((item) => (
              <AppLink
                key={item.key}
                to={item.href}
                aria-current={item.active ? "page" : undefined}
                className={
                  item.active
                    ? "shrink-0 font-semibold text-finnish-blue underline decoration-2 underline-offset-6"
                    : "shrink-0 text-muted transition-colors hover:text-ink"
                }
              >
                {t(locale, item.key)}
              </AppLink>
            ))}
          </div>
        </nav>
      </header>

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <footer className="mt-16 border-t border-border bg-linen/50">
        <div className="fs-shell flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-5 text-xs text-muted">
          <span>{t(locale, "footerAttribution")}</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <a
              href={`/feeds/outliers.xml?lang=${locale}`}
              className="hover:text-finnish-blue hover:underline"
            >
              {t(locale, "footerRss")}
            </a>
            <a
              href="/api/v1/openapi.json"
              className="hover:text-finnish-blue hover:underline"
            >
              {t(locale, "footerOpenApi")}
            </a>
            <a
              href="/api/mcp"
              className="hover:text-finnish-blue hover:underline"
            >
              {t(locale, "footerMcp")}
            </a>
            <a
              href="https://github.com/ferdousbhai/FinlandSpends"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-finnish-blue hover:underline"
            >
              {t(locale, "footerGitHub")}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
