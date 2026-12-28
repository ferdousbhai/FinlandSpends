import { useMemo } from "react";
import { ExternalLink } from "lucide-react";
import { getText, type Locale, type TierId } from "@/data";
import {
  OUTLIER_KIND_LABELS,
  getHomeFindings,
  getOutlierById,
} from "@/data/outliers";
import { t, type MessageKey } from "@/i18n/messages";
import { buildAbsoluteUrl, buildLeadsPath } from "@/lib/router";
import {
  OutlierMetricBar,
  formatOutlierHeadlineFigure,
  formatOutlierSubcaption,
  getOutlierBorderClass,
} from "@/components/OutlierMetricBar";
import { useRouter } from "@/components/RouterContext";

const TIER_LABEL_KEY: Record<TierId, MessageKey> = {
  state: "tierState",
  county: "tierCounty",
  municipality: "tierMunicipality",
  social_security: "tierSocialSecurity",
};

const TIER_PILL_CLASS: Record<TierId, string> = {
  state: "fs-pill fs-pill-blue",
  county: "fs-pill fs-pill-deficit",
  municipality: "fs-pill fs-pill-amber",
  social_security: "fs-pill fs-pill-surplus",
};

interface EmbedOutlierPageProps {
  locale: Locale;
}

/**
 * Chromeless journalist embed card for any of the 37 fiscal outliers.
 * Route: /{en|fi}/embed/outlier?id=<outlier.id>
 */
export function EmbedOutlierPage({ locale }: EmbedOutlierPageProps) {
  const { search } = useRouter();
  const { outlier, requestedId } = useMemo(() => {
    const params = new URLSearchParams(search);
    const id = params.get("id")?.trim() ?? "";
    if (!id) {
      return { outlier: getHomeFindings(1)[0], requestedId: "" };
    }
    return { outlier: getOutlierById(id), requestedId: id };
  }, [search]);

  if (!outlier) {
    const allLeadsUrl = buildAbsoluteUrl(buildLeadsPath(locale));
    return (
      <div className="min-h-screen bg-surface p-4 text-ink">
        <div className="mx-auto max-w-xl rounded-[2px] border border-border bg-surface p-4 space-y-2">
          <p className="text-sm font-medium text-ink">
            {t(locale, "embedOutlierNotFound")}
            {requestedId && (
              <span className="fs-mono-code ml-2 text-muted">{requestedId}</span>
            )}
          </p>
          <a
            href={allLeadsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-finnish-blue hover:underline"
          >
            <span>{t(locale, "embedAttribution")}</span>
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  const { text: figure, toneClass } = formatOutlierHeadlineFigure(
    outlier,
    locale,
  );
  const subcaption = formatOutlierSubcaption(outlier, figure, locale);
  const fullUrl = buildAbsoluteUrl(buildLeadsPath(locale, outlier.id));

  return (
    <div className="min-h-screen bg-surface p-3 sm:p-4 text-ink">
      <article
        className={`mx-auto max-w-xl fs-finding-card ${getOutlierBorderClass(outlier)} space-y-3`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={TIER_PILL_CLASS[outlier.tier]}>
              {t(locale, TIER_LABEL_KEY[outlier.tier])}
            </span>
            <span className="text-xs text-muted">
              {getText(OUTLIER_KIND_LABELS[outlier.kind], locale)}
            </span>
          </div>
          <span className="fs-mono-code text-subtle">
            {t(locale, "fyPrefix")} {outlier.fiscalYear}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span className={`fs-display-figure text-2xl sm:text-3xl ${toneClass}`}>
              {figure}
            </span>
            <span className="figures text-xs text-muted">{subcaption}</span>
          </div>
          <h1 className="fs-display text-base leading-snug text-ink sm:text-lg">
            {getText(outlier.title, locale)}
          </h1>
          <p className="text-xs leading-5 text-muted">
            {getText(outlier.summary, locale)}
          </p>
        </div>

        <OutlierMetricBar outlier={outlier} locale={locale} />

        <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5 text-[11px] text-muted">
          <span>{t(locale, "embedSourcesShort")}</span>
          <a
            href={fullUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-finnish-blue hover:underline"
          >
            <span>{t(locale, "embedAttribution")}</span>
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </div>
      </article>
    </div>
  );
}
