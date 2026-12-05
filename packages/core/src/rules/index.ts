import type { Rule } from "../types.js";
import { accessibilityRules } from "./accessibility.js";
import { aiReadinessRules } from "./ai-readiness.js";
import { contentRules } from "./content.js";
import { crawlabilityRules } from "./crawlability.js";
import { imageRules } from "./images.js";
import { indexabilityRules } from "./indexability.js";
import { internationalRules } from "./international.js";
import { keywordRules } from "./keywords.js";
import { metadataRules } from "./metadata.js";
import { performanceRules } from "./performance.js";
import { securityRules } from "./security.js";
import { socialRules } from "./social.js";
import { structuredDataRules } from "./structured-data.js";

export const builtInRules: Rule[] = [
  ...crawlabilityRules,
  ...indexabilityRules,
  ...metadataRules,
  ...socialRules,
  ...imageRules,
  ...contentRules,
  ...keywordRules,
  ...structuredDataRules,
  ...performanceRules,
  ...accessibilityRules,
  ...securityRules,
  ...internationalRules,
  ...aiReadinessRules,
];

export { ev, pageRule, siteRule, listPreview, isNoindex } from "./helpers.js";
