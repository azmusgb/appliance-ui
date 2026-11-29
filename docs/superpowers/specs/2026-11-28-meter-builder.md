# A meter builder for the kit (proposal), 28 November 2026

Status: proposal for the owner. Nothing under `src/`, `dist/`, `pages.json` or `tokens.json` is edited, and no consumer is
touched. Nothing is built until the owner approves this and answers the three decisions below.
Found by a sprawl audit of Pi Hub (`origin/main` `e4f79d3`). The kit's own audit (`2026-11-26-kit-audit.md`) and the
kit-owed plan (`docs/superpowers/plans/2026-11-27-kit-owed.md`) do not list it; checked with the session that owns that
plan.

## Problem

The kit draws a meter's look (`.ui-meter`, `.ui-meter>i`, `src/components.css:69-70`) but not its markup. The markup is
the part with rules (a role, a name, a range, a value, a width that agrees with the value), and five Pi Hub pages each write
it by hand. They already disagree:

| Site (Pi Hub `origin/main`) | Role | Range | Width | Extra |
|---|---|---|---|---|
| `hub/static/js/mission-parts.js:112` (`meter(n, of, label)`) | `meter` | 0 to `of` | `toFixed(1)` | none; `of` 0 draws nothing |
| `hub/static/js/assistant-run.js:61` | `meter` | 0 to `total` | `Math.round` | `aria-valuetext` (`stepsText`); only when `total > 1` |
| `hub/static/js/page-parts.js:97` | `progressbar` | 0 to 100 | integer `pct` | only while busy, fresh and `pct` known |
| `hub/static/js/quick-layers.js:195` | `meter` | 0 to 100 | integer `pct` | only when `pct` is known |
| `hub/static/js/quick.js:421` | `meter` | 0 to 100 | `Math.round(100 * sent / size)` | none; `size` 0 gives `NaN` |

Findings from that table: the same fact (a task's progress) is `progressbar` in one place and `meter` in three; two sites
guard a missing denominator or value and one does not (`quick.js:421` can write `NaN%`); only one gives screen readers a
`aria-valuetext`; the clamp to the range (`Math.min`) is in one site. Each is a small defect risk repeated, and the next
page that shows progress will write a sixth copy.

Not in scope: `hub/static/js/print.js:103` (`ink-bar`). It is its own part (a level that changes tone at 15 and 30), not a
`ui-meter`, and it would stay in Pi Hub.

## Proposal

One builder in the kit, drawing the markup the CSS already styles. Nothing visual changes.

```js
ApplianceNeeds.meter({ value, max = 100, label, text = null, kind = "gauge" })  // returns a node, or null
```

Rules (each becomes a test):

1. Returns `null`, draws nothing, when `max` is not a number greater than 0, when `value` is not a finite number, or when
   `label` is empty. An unknown reading is not drawn as an empty or full bar (the owner's rule: a read that failed or is
   unknown is its own state). The caller says what is unknown in words.
2. `value` is clamped to 0 to `max`; the width is `100 * value / max` rounded to one decimal; `aria-valuemin`, `-valuemax`
   and `-valuenow` carry the numbers; `aria-label` is `label`.
3. `kind: "progress"` sets `role="progressbar"`; `"gauge"` (default) sets `role="meter"`. `text`, when given, is
   `aria-valuetext`.
4. The fill has no text and no percentage is written into the page; a caller that wants a figure writes it beside the
   meter in its own words (Missions' spec §17.8 forbids a bare percentage on its pages).
5. No hand-written value: the markup uses the existing classes only; `npm run literals` does not grow.

Consumers then replace their five copies with one call; `mission-parts.js` `meter(n, of, label)` becomes a one-line
wrapper or goes.

## Decisions for the owner

1. **Is a task's progress a `progressbar` or a `meter`?** ARIA's `progressbar` is for a task moving to completion (print,
   upload, layers read); `meter` is for a quantity in a range (steps done as "n of m" is either). Recommendation: the
   builder takes `kind`, the defaults follow ARIA (`progressbar` for a task, `meter` for a count), and the five sites are
   mapped to one or the other in the sync PR so none changes role by accident. Option: keep today's mix and only share the
   markup.
2. **Where does it live?** `ApplianceNeeds` (`src/needs.js`) already carries the other node builder, `provenance`, but a
   meter isn't a Needs part. Recommendation: `ApplianceNeeds.meter`, to avoid a new global and a new file in every
   consumer's copy, and say in the README that it is the kit's one builder for the part. Option: a new `src/parts.js`
   (`ApplianceParts`), which grows the file list and every consumer's verify list.
3. **Release shape.** Recommendation: one skippable minor release (the builder, a demo row in `demo/`, tests in
   `tests/needs.test.mjs`, a CHANGELOG entry, `dist/` rebuilt), then one Pi Hub sync PR and one Pi Hub PR swapping the five
   sites. LocalAI's own code has no `ui-meter`; print-lab has one in `tools/camera_fit/index.html`, a tool page that is not a consumer of the kit's builders today (not read in detail). Neither needs a PR unless the owner wants that page moved.

## Acceptance (when built)

- `npm ci && npm test` exits 0 with counts pasted; new tests fail before and pass after (value 0, `max` 0, `value` over
  `max`, `value` `NaN`, empty label, each `kind`, `text`).
- `npm run literals` unchanged; `npm run contrast` committed if it changes (it should not; no colour moves).
- A demo row in `demo/` with the meter at 0, 40, 100 and unknown (nothing drawn), seen in a browser at phone and desktop, light
  and dark; the demo's axe sweep passes.
- In Pi Hub, each of the five pages is seen drawing its meter, and a failed-source case is tested for each (value unknown
  draws no bar).

## Not measured

- LocalAI and print-lab: a grep for `ui-meter` on `origin/main` only. LocalAI has none; print-lab has `tools/camera_fit/index.html`, which I did not open.
- Screen reader output of `meter` against `progressbar` in iOS VoiceOver; the role choice follows the ARIA definitions, not
  a test.
- Pi Hub tests that mention `ui-meter` and will need checking when the sites change: `tests/browser/printer-say.mjs`, `tests/test_a37_home_readout.mjs`, `tests/test_a37_printer_plate.mjs`, `tests/test_assistant_native.mjs`, `tests/test_missions_page.mjs`, `tests/test_missions_tabs.mjs`. I did not read them for what they assert.
