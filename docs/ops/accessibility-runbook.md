# Accessibility runbook

Target: WCAG 2.1 level AA.

This document records what is *enforced*, what was *found and fixed*, and what
is *still open*. The platform has an "accessibility framework" feature that
stores audit scores for merchants; that is a product feature about
accessibility and says nothing about whether WMPC's own interface is usable.
Until 2026-09-27 nothing measured the latter.

---

## What runs, and where

| Layer | Command | Runs in | Catches |
| --- | --- | --- | --- |
| Static (all JSX) | `cd frontend && npm run lint` | `frontend-gates` | Unassociated labels, keyboard-inoperable handlers, ARIA misuse, missing captions |
| Runtime (rendered DOM) | `cd frontend && npx vitest run tests/a11y` | `frontend-gates` | Accessible names, focus management, `aria-describedby` targets, duplicate ids |

`eslint-plugin-jsx-a11y`'s recommended ruleset is enabled in
`frontend/.eslintrc.json`. Every remaining exception is an inline
`eslint-disable` with a written justification — there are five, listed
below. A disable without a reason should not pass review.

The runtime tests use axe-core via `frontend/tests/a11y/harness.tsx`.

### What the runtime layer deliberately cannot check

jsdom has no layout engine and no styling, so `color-contrast` is disabled
rather than reported as passing. A rule that appears to run but can never
fail is worse than an absent one: it manufactures confidence. Contrast is
governed by the design tokens (`npm run tokens:check`) and belongs to a real
browser otherwise.

---

## Findings fixed on 2026-09-27

An initial sweep found 67 static violations across 28 files and a critical
defect in a shared primitive. All are fixed.

### 1. 107 form labels announced nothing

`frontend/src/components/ui/Input.tsx` rendered `<label htmlFor={undefined}>`
whenever the caller omitted `id`. Of the 152 labelled `<Input>` usages in the
application, 107 passed no id. Those labels looked correct on screen, were
invisible to assistive technology, and did not focus the field when clicked.

Fixed in the primitive with `useId`, so all 107 call sites were repaired by one
change. The same degradation (`id ?? name`) existed in the design-system
`Input` and `Select` and was fixed the same way.

### 2. Error messages were visible but unannounced

Field errors were rendered as plain text with no relationship to the field. A
screen-reader user heard the field name and no reason for the rejection. Errors
are now linked with `aria-describedby`, marked `aria-invalid`, and given
`role="alert"` so they are announced when they appear rather than when the
field is next focused.

### 3. The Modal claimed to be accessible and was not

`packages/wmpc-ui/src/components/Modal.tsx` set `role="dialog"` and
`aria-modal="true"` — which reads as a correct dialog — while:

- having no accessible name (announced as an anonymous "dialog");
- leaving focus on the trigger behind the overlay;
- letting Tab walk into the page behind it. `aria-modal` asks assistive
  technology to ignore background content; it does not stop the browser
  focusing it, so a keyboard user silently ended up operating a page they
  could not see;
- never restoring focus on close.

All four are fixed and covered by tests. Focus moves to the panel rather than
the first control, because in DOM order the first control is Close — entering
a dialog should announce what you opened, not park you on a way out of it.

### 4. Overlays that only a mouse could close

Three admin overlays, the media picker and the popup runtime dismissed on
backdrop click and nothing else. `useEscapeToClose`
(`frontend/src/hooks/useEscapeToClose.ts`) gives them keyboard dismissal;
their backdrops are now `role="presentation"` — which is only honest *because*
the keyboard path exists. Panels carry `role="dialog"` and a name.

### 5. Pointer-only interactions

- The page-builder canvas could only select a node by click. Selection is the
  entry point to every editing action, so a keyboard user could not edit at
  all. Nodes are now `role="button"`, focusable, and activate on Enter/Space.
- A role-picker rendered as three buttons is now a `radiogroup` with
  `aria-checked`, so the selected option is announced.
- A no-op `onMouseEnter` on a menu was removed.

### 6. Video captions were impossible to provide

The builder's video widget accepted no captions input, so a merchant could not
add captions even if they had them. The widget and the page renderer now emit
`<track kind="captions">` when the author supplies one. Where none is supplied
the video is left uncaptioned rather than given an empty track that would
falsely claim captions exist — an authoring gap, surfaced instead of hidden.

---

## Accepted exceptions

Nine inline disables, each with a reason in the source. A guard test fails
the build if any accessibility disable lacks a written justification, and a
tripwire fails it if the count grows.

| Rule | Where | Why |
| --- | --- | --- |
| `no-autofocus` | 4 search/location popovers | Focus lands in a field the user just deliberately opened. Autofocus is harmful on page load; here it saves a tab rather than stealing focus. |
| `media-has-caption` | 2 video renderers | A captions track *is* rendered when the author supplies one; the rule cannot see a conditional child. |
| `media-has-caption` | `LiveStreamPlayer` | A real gap, not a false positive. See below. |
| `media-has-caption` | `ProductMediaVideo` | A real gap, not a false positive. Vendor-uploaded product videos arrive with no caption track, and an empty track would falsely claim captions exist. One renderer serves both the product gallery and the full-size viewer, so the exception is stated once rather than once per surface. Closing it needs captions from the vendor or an ingest-side captioning service. |
| `no-noninteractive-tabindex` | `licensing/Reports` | The licensing reports table needs `tabindex="0"` so keyboard users can scroll it in both directions; the table body is not interactive content, so the rule fires on a deliberate, scoped scroll container. |

### The live-stream caption gap

`frontend/src/components/live/LiveStreamPlayer.tsx` suppressed this rule with
no explanation before 2026-09-27. Live video with no captions fails WCAG
1.2.4 (Captions, Live), level AA — the level this platform claims. Closing
it requires a real-time captioning service on the ingest side, which is
infrastructure rather than markup. It is recorded here and justified in the
source instead of being silently suppressed, because a suppressed rule with
no reason is indistinguishable from a rule nobody understood.

---

## Known gaps

Recorded rather than quietly closed:

- Drag reordering in the page builder has no keyboard equivalent. Node
  selection and editing now work from the keyboard; moving a node by drag does
  not. This needs a keyboard reorder affordance (move up/down commands), which
  is a feature, not a fix.
- Colour contrast is not verified in CI. It needs a real browser; the
  Playwright suite is the right home for an axe pass, and the tokens check
  only covers the palette, not every composed surface.
- Coverage is primitives-first. The runtime tests cover shared components,
  not all 211 pages. Static linting covers every file, so the gap is DOM-level
  issues on individual pages.
- Live streams have no captions (WCAG 1.2.4, level AA) — see above.
- No screen-reader testing by a human. Automated tooling catches roughly
  a third of WCAG issues. Phase 8 remains `FORMAL_AUDIT_REQUIRED` in
  `docs/ops/production-status.json` for exactly this reason: nothing here is a
  substitute for someone navigating the checkout with a screen reader.

---

## Adding a component

1. Give every input a label, or an `aria-label` if the design has no visible
   one. Do not rely on `placeholder` — it disappears on typing.
2. Interactive elements are `<button>`/`<a>`. If a `div` must handle a click,
   it needs a role, `tabIndex`, and a key handler — or it is not operable.
3. Anything that opens over the page needs a name, focus moved in, focus
   trapped, focus restored, and Escape. Use `Modal` from `@wmpc/ui` rather
   than rebuilding it.
4. Add the component to `frontend/tests/a11y/` if it manages focus or composes
   labels and descriptions.
