import { useCallback, useEffect, useMemo, useState } from "react";
import { getText, type Locale } from "@/data";
import { t } from "@/i18n/messages";
import { parseRoute, type AppRoute } from "@/lib/router";
import { Layout } from "@/components/Layout";
import { RouterProvider } from "@/components/RouterContext";
import { BudgetDetailPage } from "@/pages/BudgetDetailPage";
import { ComparePage } from "@/pages/ComparePage";
import { EmbedComparePage } from "@/pages/EmbedComparePage";
import { HomePage } from "@/pages/HomePage";
import { MethodologyPage } from "@/pages/MethodologyPage";
import { NotFoundPage } from "@/pages/NotFoundPage";

interface LocationState {
  pathname: string;
  search: string;
  hash: string;
}

function readWindowLocation(): LocationState {
  if (typeof window === "undefined") {
    return { pathname: "/en", search: "", hash: "" };
  }
  return {
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
  };
}

function detectPreferredLocale(): Locale {
  if (typeof navigator !== "undefined") {
    const lang = navigator.language.toLowerCase();
    if (lang.startsWith("fi")) return "fi";
  }
  return "en";
}

function resolveDocumentTitle(route: AppRoute): string {
  switch (route.kind) {
    case "home":
    case "root-redirect":
      return t(route.kind === "home" ? route.locale : "en", "docTitleHome");
    case "compare":
    case "embed-compare":
      return t(route.locale, "docTitleCompare");
    case "methodology":
      return t(route.locale, "docTitleMethodology");
    case "budget": {
      const name = getText(route.jurisdiction.name, route.locale);
      const site = t(route.locale, "siteName");
      return `${name} (${route.jurisdiction.fiscalYear}) · ${site}`;
    }
    case "not-found":
      return t(route.locale, "docTitleNotFound");
  }
}

export function App() {
  const [loc, setLoc] = useState<LocationState>(readWindowLocation);

  const navigate = useCallback(
    (to: string, options?: { replace?: boolean }) => {
      if (typeof window === "undefined") return;
      const target = new URL(to, window.location.origin);
      const nextUrl = `${target.pathname}${target.search}${target.hash}`;
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const pathChanged = target.pathname !== window.location.pathname;

      if (nextUrl !== currentUrl) {
        if (options?.replace) {
          window.history.replaceState(null, "", nextUrl);
        } else {
          window.history.pushState(null, "", nextUrl);
        }
        setLoc({
          pathname: target.pathname,
          search: target.search,
          hash: target.hash,
        });
      }

      if (target.hash) {
        const targetId = target.hash.slice(1);
        window.requestAnimationFrame(() => {
          const el = document.getElementById(targetId);
          el?.scrollIntoView({ behavior: "smooth" });
        });
      } else if (pathChanged && !options?.replace) {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    },
    [],
  );

  useEffect(() => {
    const onPopState = () => setLoc(readWindowLocation());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const route = useMemo(() => parseRoute(loc.pathname), [loc.pathname]);

  // Client-side root redirect fallback when accessed directly without Worker redirect.
  useEffect(() => {
    if (route.kind === "root-redirect") {
      navigate(`/${detectPreferredLocale()}`, { replace: true });
    }
  }, [route.kind, navigate]);

  const activeLocale: Locale =
    route.kind === "root-redirect" ? "en" : route.locale;

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = activeLocale;
    document.title = resolveDocumentTitle(route);
  }, [activeLocale, route]);

  const routerValue = useMemo(
    () => ({
      pathname: loc.pathname,
      search: loc.search,
      navigate,
    }),
    [loc.pathname, loc.search, navigate],
  );

  if (route.kind === "embed-compare") {
    return (
      <RouterProvider value={routerValue}>
        <EmbedComparePage locale={route.locale} />
      </RouterProvider>
    );
  }

  return (
    <RouterProvider value={routerValue}>
      <Layout locale={activeLocale} route={route}>
        {(route.kind === "home" || route.kind === "root-redirect") && (
          <HomePage locale={activeLocale} />
        )}
        {route.kind === "compare" && <ComparePage locale={route.locale} />}
        {route.kind === "methodology" && (
          <MethodologyPage locale={route.locale} />
        )}
        {route.kind === "budget" && (
          <BudgetDetailPage
            locale={route.locale}
            jurisdiction={route.jurisdiction}
          />
        )}
        {route.kind === "not-found" && <NotFoundPage locale={route.locale} />}
      </Layout>
    </RouterProvider>
  );
}
