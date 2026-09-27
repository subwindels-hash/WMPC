/**
 * WMPC — axe harness for component-level accessibility tests.
 *
 * Static linting (eslint-plugin-jsx-a11y) reads JSX and catches what is
 * visible in the source. It cannot see the rendered DOM, so it misses the
 * failures that only exist after composition: a label whose `htmlFor` points
 * at an id that was never set, an icon button whose accessible name is empty,
 * duplicated ids from a list, `aria-describedby` referencing a node that is
 * conditionally absent. Those are what this harness is for.
 *
 * Scope honesty: this runs in jsdom, which has no layout and no styling, so
 * rules that need geometry or computed colour cannot run. Colour contrast in
 * particular is DISABLED here rather than silently reported as passing — it
 * is checked against design tokens by `tokens:check` and belongs to a real
 * browser otherwise. A test that appears to check contrast but never could is
 * worse than no test.
 */
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import axe, { type Result, type RunOptions } from 'axe-core';
import { expect } from 'vitest';

/** WCAG 2.1 A and AA — the level the platform claims to meet. */
export const WCAG_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/**
 * Rules that cannot produce a trustworthy result in jsdom.
 * Each is disabled with a reason; none is disabled because it was failing.
 */
export const JSDOM_UNRUNNABLE_RULES = {
  // Needs computed colour and layout, neither of which jsdom provides.
  'color-contrast': 'requires a rendering engine; covered by design tokens and browser e2e',
} as const;

export interface AxeOptions {
  /**
   * Rules to disable for this specific assertion, each with a justification.
   * Used when a fragment is legitimately incomplete — e.g. rendering a <td>
   * in isolation, which has no parent <table>.
   */
  fragmentExceptions?: Record<string, string>;
}

function formatViolations(violations: Result[]): string {
  return violations
    .map((violation) => {
      const targets = violation.nodes
        .slice(0, 4)
        .map((node) => `      ${node.target.join(' ')}\n        ${node.failureSummary?.split('\n').join('\n        ')}`)
        .join('\n');
      return `  [${violation.impact}] ${violation.id} — ${violation.help}\n    ${violation.helpUrl}\n${targets}`;
    })
    .join('\n\n');
}

/** Run axe over an already-mounted container. */
export async function analyze(container: HTMLElement, options: AxeOptions = {}): Promise<Result[]> {
  const disabled = { ...JSDOM_UNRUNNABLE_RULES, ...(options.fragmentExceptions ?? {}) };
  const runOptions: RunOptions = {
    runOnly: { type: 'tag', values: WCAG_AA_TAGS },
    rules: Object.fromEntries(Object.keys(disabled).map((rule) => [rule, { enabled: false }])),
  };
  const results = await axe.run(container, runOptions);
  return results.violations;
}

/**
 * Render a component and assert it has no WCAG A/AA violations.
 * Failure output names the rule, the impact, the offending nodes and the
 * remedy, so a red test tells you what to fix rather than that something is
 * wrong somewhere.
 */
export async function expectNoAxeViolations(ui: ReactElement, options: AxeOptions = {}): Promise<void> {
  const { container } = render(ui);
  const violations = await analyze(container, options);
  if (violations.length > 0) {
    throw new Error(
      `${violations.length} accessibility violation(s):\n\n${formatViolations(violations)}\n`,
    );
  }
  expect(violations).toHaveLength(0);
}
