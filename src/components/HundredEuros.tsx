import {
  formatPerCapita,
  getText,
  overview,
  type BilingualText,
  type Locale,
} from "@/data";
import { t } from "@/i18n/messages";
import { PositiveBar } from "./DivergingBar";

/** What each COFOG function covers, in everyday words, keyed by its code. */
const COVERS: Record<string, BilingualText> = {
  G10: {
    en: "Pensions, disability and unemployment benefits, family support, elderly care",
    fi: "Eläkkeet, työkyvyttömyys- ja työttömyysturva, perhetuet, vanhustenhoito",
  },
  G07: {
    en: "Hospitals, health centres, medicines",
    fi: "Sairaalat, terveyskeskukset, lääkkeet",
  },
  G01: {
    en: "Debt interest, parliament and administration, EU payments, foreign aid",
    fi: "Velan korot, eduskunta ja hallinto, EU-maksut, kehitysapu",
  },
  G09: {
    en: "Schools, vocational training, universities",
    fi: "Peruskoulut, lukiot, ammattikoulutus, korkeakoulut",
  },
  G04: {
    en: "Roads and rail, energy, farming, business and job support",
    fi: "Tiet ja radat, energia, maatalous, yritys- ja työllisyystuet",
  },
  G02: { en: "Defence Forces, equipment", fi: "Puolustusvoimat, kalusto" },
  G08: {
    en: "Libraries, sports, arts, broadcasting, churches",
    fi: "Kirjastot, liikunta, taide, yleisradiotoiminta, kirkot",
  },
  G03: {
    en: "Police, rescue services, courts, prisons",
    fi: "Poliisi, pelastustoimi, tuomioistuimet, vankilat",
  },
  G06: {
    en: "Housing, water supply, street lighting",
    fi: "Asuminen, vesihuolto, katuvalaistus",
  },
  G05: {
    en: "Waste, wastewater, nature protection",
    fi: "Jätehuolto, jätevedet, luonnonsuojelu",
  },
};

function formatOutOfHundred(sharePct: number, locale: Locale): string {
  const value = new Intl.NumberFormat(locale === "fi" ? "fi-FI" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(sharePct);
  return locale === "fi" ? `${value} €` : `€${value}`;
}

/** The whole consolidated public sector by purpose, scaled to a 100 euro note. */
export function HundredEuros({ locale }: { locale: Locale }) {
  const items = [...overview.generalGovCofog].sort(
    (a, b) => b.amountEur - a.amountEur,
  );
  const max = items[0]?.sharePct ?? 0;

  return (
    <section
      aria-labelledby="hundred-heading"
      className="fs-card p-4 sm:p-6"
    >
      <h2 id="hundred-heading" className="fs-display text-xl sm:text-2xl">
        {t(locale, "hundredHeading")}
      </h2>
      <ol className="mt-3 divide-y divide-border">
        {items.map((item) => (
          <li
            key={item.code}
            className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-2 py-3 md:grid-cols-[6rem_minmax(0,1fr)_minmax(0,1fr)_7rem]"
          >
            <span className="fs-display-figure text-xl whitespace-nowrap sm:text-2xl">
              {formatOutOfHundred(item.sharePct, locale)}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink">
                {getText(item.name, locale)}
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-muted">
                {COVERS[item.code] && getText(COVERS[item.code], locale)}
              </span>
            </span>
            <span className="max-md:col-span-2">
              <PositiveBar value={item.sharePct} maxValue={max} />
            </span>
            <span className="figures text-right text-xs text-muted max-md:hidden">
              {formatPerCapita(item.perCapitaEur, locale)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
