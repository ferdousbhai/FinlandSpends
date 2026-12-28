import type { TierId } from "@/data";
import type { MessageKey } from "@/i18n/messages";

export interface ComparePreset {
  id: string;
  labelKey: MessageKey;
  tier: TierId;
  slugs: readonly string[];
}

export const COMPARE_PRESETS: readonly ComparePreset[] = [
  {
    id: "big-4-cities",
    labelKey: "presetBig4Cities",
    tier: "municipality",
    slugs: ["helsinki", "espoo", "tampere", "vantaa"],
  },
  {
    id: "largest-counties",
    labelKey: "presetLargestCounties",
    tier: "county",
    slugs: [
      "helsinki-sote",
      "pirkanmaa",
      "southwest-finland",
      "north-ostrobothnia",
    ],
  },
  {
    id: "county-deficits-surpluses",
    labelKey: "presetCountyDeficitSurplus",
    tier: "county",
    slugs: [
      "helsinki-sote",
      "west-uusimaa",
      "central-finland",
      "south-ostrobothnia",
    ],
  },
  {
    id: "social-security-funds",
    labelKey: "presetSocialSecurity",
    tier: "social_security",
    slugs: ["employment-pensions", "kela-and-other-funds"],
  },
] as const;

export const DEFAULT_COMPARE_SLUGS: Record<TierId, readonly string[]> = {
  state: ["finland"],
  county: [
    "helsinki-sote",
    "pirkanmaa",
    "southwest-finland",
    "north-ostrobothnia",
  ],
  municipality: ["helsinki", "espoo", "tampere", "vantaa"],
  social_security: ["employment-pensions", "kela-and-other-funds"],
};
