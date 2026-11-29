# Who owns the CSS: what the kit should add, and what the apps should migrate (proposal), 28 November 2026

Status: proposal for the owner. Nothing under `src/`, `dist/`, `pages.json` or `tokens.json` is edited, and no consumer is
touched. Nothing is built until the owner answers the decisions below.
Asked by the owner after a CSS critique of Pi Hub and Local AI. Read-only measurement of `origin/main` for each repo
(kit 2.39.0, `tokens.json`); scripts are in the appendix. The kit audit (`2026-11-26-kit-audit.md`) and the kit-owed plan
(`docs/superpowers/plans/2026-11-27-kit-owed.md`) do not cover this.

## Problem

`DESIGN.md` says the kit owns the tokens and the shared parts, and an app owns its page layout from them. In practice
the apps hold almost all of the CSS: the kit's four stylesheets are 409 lines; Pi Hub has about 6,000 lines of its own
and Local AI one 2,815-line `app.css`. The literals check counts what an app wrote by hand (Pi Hub 758, Local AI 1,885
in their baselines) but is a ratchet: it stops a count rising and never asks for it to fall. Nobody owns the fall.

## What the literals are (measured, `check/literals.mjs --list`, then each value against `tokens.json`)

| App | Kind | Count | Exact token | Within 2 px of a step | Off the scale | Other |
|---|---|---|---|---|---|---|
| Pi Hub | space | 385 | 3 | 275 | 69 | 37 `em` |
| Pi Hub | type | 118 | 4 | 64 | 11 | 39 `em` |
| Pi Hub | radius | 23 | 0 | 20 | 3 | |
| Pi Hub | colour | 196 | 4 | | 111 | 81 black or white with alpha |
| Local AI (not `street/`, `aw/`) | space | 1,035 | 412 | 551 | 69 | 3 `em` |
| Local AI | radius | 58 | 5 | 18 | 3 | about 30 are `999px` (the kit's `pill`) |
| Local AI | colour | 645 | 24 | | 458 | 163 black or white with alpha |

Motion, shadow, layer and target literals (Pi Hub 50, Local AI 119) all have a kit token: they are swaps.

Corrections to a first reading of these numbers:
- Local AI's colour count is mostly art: about 395 of 480 colours in `app/public/ui.js` sit in lines 1164 to 2140, the
  agent-world city drawing. That belongs on the allow list, not in a migration.
- Pi Hub's `hub/static/js/lab-v2.js:354` hex values are `var(--ui-ok, #3ecf8e)` fallbacks, not departures (22 of Pi
  Hub's 90 hex colours are fallbacks). The kit does not need a status colour.
- 25 of the 61 `em` sizes in Pi Hub's `home.css` are in `.wall-board`, which `DESIGN.md` says keeps its own board.

## Proposals

1. **Make the ratchet fall (kit tooling, no visual change).** `literals.mjs --write-baseline` already writes lower counts.
   Add a step to the consumer-sync PR and the kit-owed plan's close-out: report each app's count against its last baseline,
   so a fall is written back and the trend is visible. Local AI's `ui.js` art and Pi Hub's wall board go in
   `.kit-literals-allow.json` (the file already exists as a concept), so the number that is left is the number that can be
   migrated.
2. **Spacing: snap, do not add a step.** The scale is 4, 8, 12, 16, 24, 32, 48, 64. The most used off-scale value in
   both apps is `1.25rem` (20 px): 37 uses in 10 Pi Hub files. Recommendation: snap to `s4` or `s5` per site and add no
   token, because a 20 px step would sit between two steps that already carry the rhythm. Cost: about 275 Pi Hub and 551
   Local AI values move by 1 to 2 px, so each page needs a look.
3. **Tints: document `color-mix`, add no colour token.** 49 Pi Hub and 163 Local AI colours are black or white with
   alpha (mostly `background`, then `border`, then `box-shadow`). Recommendation: `DESIGN.md` names
   `color-mix(in srgb, var(--ui-text) N%, transparent)` as the way to draw a tint, and `docs/contrast.md` measures the
   steps an app may use. The kit already has `backdrop` and two shadows for the rest.
4. **Count `em` as relative, and exempt the wall.** Recommendation: the literals check does not count an `em` size inside
   an allowed folder or selector, and the wall board is allowed. Type and spacing in `em` outside the wall are rewritten
   to `rem` or a token, an app task.
5. **Script access to tokens: no kit change now.** One site reads a token from script (Local AI
   `owner-facts.js:387`, `getPropertyValue('--ui-s-3')`). That is not enough demand for a helper.

Not proposed: a new colour for weather or status. Pi Hub's weather colours (`.wx-sun` `#f2c45c`, `home.css:533`) and
the other off-palette hex (68 outside fallbacks, not yet listed site by site) are for the owner to rule on when that list
exists.

## Corrections found while starting the work (28 November, later)

- Proposal 1 overstates the gap. `check/literals.mjs` already fails on a fall as well as a rise ("a fall must be written
  back", exit 1), so the ratchet does go down once someone migrates. What is missing is a report of the trend and an owner
  for the work, not a stricter check.
- Proposal 3 and 4 need more than an allow file. `--allow` exempts whole files and custom property names only
  (`check/literals.mjs:8-9, 193-198`). Pi Hub's wall board is a set of selectors inside the mixed `home.css`, and Local
  AI's city drawing is lines 1164 to 2140 inside the mixed `ui.js`. Neither can be exempted without either moving it into
  its own file (an app task, no visual change) or adding a range or selector marker to the check (a kit change).
  Recommended: move it into its own file.
- The tint rule, applied to text on a tint, needs the contrast numbers `DESIGN.md` already requires for a new pairing.

## Decisions for the owner

1. Snap off-scale spacing to the nearest step, or add a 20 px step? Recommended: snap.
2. Tints by `color-mix` in `DESIGN.md`, or tint tokens? Recommended: `color-mix`.
3. Exempt the wall board and Local AI's art from the count? Recommended: yes, by the allow file.
4. Who runs the migrations: an app task per file, in size order (Pi Hub `home.css`, `pages.css`; Local AI `app.css` split
   first), each its own PR in the app, never in this repo.

## Acceptance

- A release or sync PR reports each app's literal count against its baseline.
- The allow files exist for Pi Hub (wall) and Local AI (art), and the baselines are re-measured against them.
- `DESIGN.md` states the spacing snap rule and the tint rule once.
- No visual change is claimed until an app's sweep (320 to 2560 px, both themes) is run on its migration PR.

## Not measured

- The 68 off-palette hex colours outside fallbacks, and Pi Hub's `rgb(160,190,220)` (12 uses), by site.
- Colours the check cannot see (values set from script).
- Pages in a browser: no render, sweep or axe run for this proposal.
- print-lab: it has no literals check or baseline.

## Appendix: how the numbers were made

- `node ~/dev/appliance-ui/check/literals.mjs <ui folder> --list`, run in a `git archive` of each repo's `origin/main`
  (`hub/static`, `app/public`), skipping the vendored `ui/tokens.css`.
- Each `space`, `type` and `radius` value converted to px (1 rem = 16) and compared with `tokens.json`: exact, within 2 px
  (snap), or off-scale. `em` values counted separately. Colour compared with the `color` hex values; plain black or white
  with alpha counted separately. The check's list truncates `rgba(` values, so colour counts are approximate.
- Pattern counts (`@media`, `!important`, `text-transform`) with `grep -o` over each repo's `*.css` outside `ui/`.
