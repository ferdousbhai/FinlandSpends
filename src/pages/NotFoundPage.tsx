import { ArrowLeft } from "lucide-react";
import type { Locale } from "@/data";
import { t } from "@/i18n/messages";
import { buildHomePath } from "@/lib/router";
import { AppLink } from "@/components/RouterContext";

interface NotFoundPageProps {
  locale: Locale;
}

export function NotFoundPage({ locale }: NotFoundPageProps) {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center sm:px-6">
      <p className="figures text-4xl font-semibold text-finnish-blue">
        {t(locale, "notFoundCode")}
      </p>
      <h1 className="editorial-heading mt-3 text-2xl font-semibold text-ink">
        {t(locale, "notFoundTitle")}
      </h1>
      <p className="mt-2 text-sm text-muted">{t(locale, "notFoundBody")}</p>
      <div className="mt-6">
        <AppLink
          to={buildHomePath(locale)}
          className="inline-flex items-center gap-1.5 border border-finnish-blue bg-finnish-blue px-4 py-2 text-sm font-medium text-white hover:bg-finnish-blue-mid transition-colors"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{t(locale, "notFoundAction")}</span>
        </AppLink>
      </div>
    </div>
  );
}
