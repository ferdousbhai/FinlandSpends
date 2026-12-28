import type { ReactNode } from "react";
import type { Locale } from "@/data";
import { t } from "@/i18n/messages";
import {
  buildComparePath,
  buildHomePath,
  buildMethodologyPath,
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
  const { pathname, search } = useRouter();
  const homeHref = buildHomePath(locale);
  const atlasHref = `${homeHref}#atlas`;
  const compareHref = buildComparePath(
    locale,
    "municipality",
    DEFAULT_COMPARE_SLUGS.municipality,
  );
  const methodologyHref = buildMethodologyPath(locale);
  const enHref = switchLocaleHref(pathname, search, "en");
  const fiHref = switchLocaleHref(pathname, search, "fi");

  const isAtlas = route.kind === "home" || route.kind === "budget";
  const isCompare = route.kind === "compare";
  const isMethodology = route.kind === "methodology";

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-finnish-blue focus:px-3 focus:py-2 focus:text-sm focus:text-white"
      >
        {t(locale, "navSkipToContent")}
      </a>

      <header className="sticky top-0 z-30 border-b border-border bg-paper/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <AppLink
            to={homeHref}
            className="inline-flex items-center gap-2.5 text-ink hover:text-finnish-blue transition-colors"
          >
            <span
              aria-hidden="true"
              className="relative inline-block size-5 shrink-0 border border-finnish-blue bg-white"
            >
              <span className="absolute inset-y-0 left-[5px] w-[4px] bg-finnish-blue" />
              <span className="absolute inset-x-0 top-[7px] h-[4px] bg-finnish-blue" />
            </span>
            <span className="editorial-heading text-lg font-semibold tracking-tight leading-none">
              {t(locale, "siteName")}
            </span>
          </AppLink>

          <nav
            aria-label={t(locale, "navMainLabel")}
            className="flex items-center gap-4 sm:gap-6 text-sm"
          >
            <AppLink
              to={atlasHref}
              className={
                isAtlas
                  ? "font-medium text-finnish-blue underline decoration-2 underline-offset-8"
                  : "text-muted hover:text-ink transition-colors"
              }
            >
              {t(locale, "navAtlas")}
            </AppLink>
            <AppLink
              to={compareHref}
              className={
                isCompare
                  ? "font-medium text-finnish-blue underline decoration-2 underline-offset-8"
                  : "text-muted hover:text-ink transition-colors"
              }
            >
              {t(locale, "navCompare")}
            </AppLink>
            <AppLink
              to={methodologyHref}
              className={
                isMethodology
                  ? "font-medium text-finnish-blue underline decoration-2 underline-offset-8"
                  : "text-muted hover:text-ink transition-colors"
              }
            >
              {t(locale, "navMethodology")}
            </AppLink>

            <div
              role="group"
              aria-label={t(locale, "navLanguageLabel")}
              className="inline-flex items-center border-l border-border pl-3 sm:pl-4 text-xs font-medium tracking-wide"
            >
              <AppLink
                to={enHref}
                lang="en"
                aria-current={locale === "en" ? "page" : undefined}
                className={
                  locale === "en"
                    ? "px-1.5 py-0.5 text-finnish-blue font-semibold"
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
                    ? "px-1.5 py-0.5 text-finnish-blue font-semibold"
                    : "px-1.5 py-0.5 text-muted hover:text-ink"
                }
              >
                FI
              </AppLink>
            </div>
          </nav>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <footer className="mt-16 border-t border-border bg-linen/50">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-muted sm:px-6">
          <span>{t(locale, "footerAttribution")}</span>
          <span className="figures">finlandspends.com</span>
        </div>
      </footer>
    </div>
  );
}
