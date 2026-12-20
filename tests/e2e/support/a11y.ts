/**
 * Accessibility harness: axe plus the two assertions axe cannot make.
 *
 * axe cannot judge target geometry or focus visibility, so `focusAppearance`
 * and `targetSizes` read the rendered box instead (docs/test-plan.md E-AXE-07/08).
 */
import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] as const;

/**
 * Owner decision 2026-12-06: colour contrast is advisory. axe still reports it,
 * but it does not fail the gate; every other rule (roles, names, structure,
 * targets, focus order) stays blocking.
 */
const ADVISORY_RULES: ReadonlySet<string> = new Set(["color-contrast"]);

type AxeReport = Awaited<ReturnType<AxeBuilder["analyze"]>>;
type AxeViolation = AxeReport["violations"][number];

export async function analyzeA11y(page: Page): Promise<AxeReport> {
  const report = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
  const advisories = report.violations.filter((violation) => ADVISORY_RULES.has(violation.id));
  for (const violation of advisories) {
    console.warn(
      `[contrast advisory] ${violation.id} (${violation.impact ?? "unknown"}): ${violation.nodes
        .map((node) => node.target.join(" "))
        .join(", ")}`,
    );
  }
  return report;
}

/**
 * The dated baseline for `moderate` findings. Empty on 2026-12-06: every surface
 * scanned is clean. A new moderate finding fails the gate until it is either
 * fixed or added here with its date and reason (test-plan §6.10 E-AXE-01).
 */
export const MODERATE_BASELINE: ReadonlyMap<string, number> = new Map<string, number>();

export function blockingViolations(violations: AxeViolation[]): AxeViolation[] {
  return violations.filter((violation) => {
    if (ADVISORY_RULES.has(violation.id)) return false;
    if (violation.impact === "critical" || violation.impact === "serious") return true;
    if (violation.impact !== "moderate") return false;
    return (MODERATE_BASELINE.get(violation.id) ?? 0) < violation.nodes.length;
  });
}

/** Compact failure text, because "1 violation" is not a report. */
export function describeViolations(violations: AxeViolation[]): string[] {
  return violations.map(
    (violation) =>
      `${violation.impact ?? "unknown"} ${violation.id}: ${violation.nodes
        .map((node) => node.target.join(" "))
        .join(", ")}`,
  );
}

export interface FocusAppearance {
  readonly tag: string;
  readonly label: string;
  readonly outlineStyle: string;
  readonly outlineWidth: number;
  readonly outlineOffset: number;
  /** Ring colour against the nearest opaque ancestor background. */
  readonly contrast: number;
}

/**
 * Read the focus ring actually painted, not the stylesheet's intent. Returns
 * `null` when the active element has no box (document, body, closed dialog).
 */
export function focusAppearance(page: Page): Promise<FocusAppearance | null> {
  return page.evaluate(() => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) return null;
    if (active === document.body || active === document.documentElement) return null;

    const parseColor = (value: string): [number, number, number, number] => {
      const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
      return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
    };
    const luminance = ([red, green, blue]: [number, number, number, number]): number => {
      const channel = (value: number): number => {
        const scaled = value / 255;
        return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
    };
    const ratio = (
      first: [number, number, number, number],
      second: [number, number, number, number],
    ): number => {
    const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
    return ((values[0] ?? 0) + 0.05) / ((values[1] ?? 0) + 0.05);
    };

    const style = getComputedStyle(active);
    const ring = parseColor(style.outlineColor);

    let node: HTMLElement | null = active.parentElement;
    let background: [number, number, number, number] | null = null;
    while (node !== null) {
      const candidate = parseColor(getComputedStyle(node).backgroundColor);
      if (candidate[3] > 0.9) {
        background = candidate;
        break;
      }
      node = node.parentElement;
    }
    background ??= parseColor(getComputedStyle(document.body).backgroundColor);

    return {
      tag: active.tagName,
      label: (active.getAttribute("aria-label") ?? active.textContent ?? "").trim().slice(0, 60),
      outlineStyle: style.outlineStyle,
      outlineWidth: Number.parseFloat(style.outlineWidth),
      outlineOffset: Number.parseFloat(style.outlineOffset),
      contrast: ratio(ring, background),
    };
  });
}

export interface TargetSize {
  readonly label: string;
  readonly width: number;
  readonly height: number;
}

/** Every visible control on the page, measured in CSS pixels. */
export function targetSizes(page: Page): Promise<TargetSize[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll("button, a[href], [role='button']")]
      .filter((element) => element instanceof HTMLElement)
      .filter((element) => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0;
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          label: (
            element.getAttribute("aria-label") ??
            element.textContent ??
            ""
          )
            .trim()
            .slice(0, 60),
          width: rect.width,
          height: rect.height,
        };
      }),
  );
}

/** The axe project is Chromium-only; state the engine rather than silently skipping. */
export const SKIP_NON_CHROMIUM_AXE = "axe gate runs on Chromium; other engines run the journey suites";

export function isChromium(browserName: string): boolean {
  return browserName === "chromium";
}
