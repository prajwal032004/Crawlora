import type { Rule, RuleHit, Severity } from "../types.js";
import { ev, listPreview, pageRule, siteRule } from "./helpers.js";

const IMPACT: Record<string, Severity> = { critical: "critical", serious: "high", moderate: "medium", minor: "low" };

export const accessibilityRules: Rule[] = [
  pageRule({
    id: "a11y/form-labels",
    category: "accessibility",
    severity: "medium",
    title: "Form fields without labels",
    description: "Inputs without an associated label are not announced meaningfully by screen readers (WCAG 1.3.1, 4.1.2).",
    fix: "Associate a <label for> with each field, or use aria-label / aria-labelledby.",
    verify: "axe-core rule `label` passes.",
    check: ({ page }) => (page.data.formsWithoutLabels ? { evidence: [ev("Unlabelled fields", page.data.formsWithoutLabels)] } : null),
  }),
  pageRule({
    id: "a11y/zoom-disabled",
    category: "accessibility",
    severity: "high",
    title: "Zooming is disabled",
    description: "user-scalable=no or maximum-scale < 2 prevents low-vision users from zooming (WCAG 1.4.4).",
    fix: "Remove user-scalable=no and maximum-scale from the viewport meta tag.",
    verify: "Pinch-zoom works on mobile.",
    check: ({ page }) => {
      const v = page.data.viewport ?? "";
      const max = Number(v.match(/maximum-scale\s*=\s*([\d.]+)/i)?.[1] ?? "10");
      return /user-scalable\s*=\s*(no|0)/i.test(v) || max < 2 ? { evidence: [ev("viewport", v)] } : null;
    },
  }),
  pageRule({
    id: "a11y/landmarks",
    category: "accessibility",
    severity: "low",
    title: "No <main> landmark",
    description: "Landmarks let assistive-tech users jump directly to the main content.",
    fix: "Wrap the primary content in a <main> element (one per page).",
    verify: "axe-core rule `landmark-one-main` passes.",
    check: ({ page }) => (page.data.semantic.main === 0 && page.data.wordCount > 50 ? { evidence: [ev("<main> elements", 0)] } : null),
  }),
  siteRule({
    id: "a11y/axe",
    category: "accessibility",
    severity: "medium",
    title: "WCAG violation",
    description: "Detected by axe-core, the open-source accessibility engine.",
    fix: "Follow the linked axe guidance for each affected element.",
    verify: "Re-run the axe-core scan; the rule should pass.",
    source: "measured",
    check: ({ measurements }) => {
      const hits: RuleHit[] = [];
      for (const m of measurements.accessibility) {
        for (const v of m.violations) {
          hits.push({
            url: m.url,
            severity: IMPACT[v.impact ?? "moderate"] ?? "medium",
            title: `${v.help} (${v.id})`,
            explanation: `${v.description} [axe-core, ${m.mode === "rendered" ? "rendered page" : "static HTML"}]`,
            fix: `See ${v.helpUrl}`,
            evidence: [
              ev("Affected elements", v.nodes.length),
              ev("Examples", listPreview(v.nodes.map((n) => `${n.target}  ${n.html.slice(0, 120)}`), 4)),
              ev("WCAG tags", v.tags.filter((t) => /wcag|best/.test(t)).join(", ")),
            ],
          });
        }
      }
      return hits;
    },
  }),
];
