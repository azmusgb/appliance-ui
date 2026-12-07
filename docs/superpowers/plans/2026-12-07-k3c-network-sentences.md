# K3c: the Network sentences (Lights, Internet, Weather) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `ApplianceSay.compose` writes the sentences for the Lights, Internet and Weather pages, shipped as kit 2.43.0
(skippable), so Pi Hub can move the Network area to a spoken head without writing any sentence text.

**Architecture:** Three more page branches in `src/say.js` (`lights`, `internet`, `weather`), registered in `READINGS`,
each a pure function of a structured reading with all words in the frozen `PHRASES` table. `demo/say.html`'s "Every
sentence" table gains the three Network pages.

**Tech Stack:** plain ES2022 in a classic script, `node --test`, Playwright for the demo checks and screens.

**Spec:** `docs/superpowers/specs/2026-11-25-spoken-readout-design.md` (S2, rules 1 to 7, "Other pages": Internet starts
from `"The internet is fine and ad blocking is on."`); parent plan `docs/superpowers/plans/2026-11-27-kit-owed.md`
Phase 3, K3c; pattern from K3a (`2026-11-30-k3a-workshop-sentences.md`, kit 2.40.0) and K3b
(`2026-11-30-k3b-household-sentences.md`, kit 2.41.0). Pi Hub amendment A37 (R1, R2).

Read on 7 Dec 2026: kit 2.42.1 (`8870f00`); Pi Hub `origin/main` `3d962e5d` (`hub/static/js/devices.js`,
`hub/static/js/control.js`, `hub/static/js/network.js`, `hub/static/js/weather.js`, `hub/homecontrol.py`,
`hub/things/network.py`, `hub/outside.py`).

## Global Constraints

- At most two sentences, each at most 60 characters after substitution (rule 1). A string that would break that
  (a sky description, an NWS alert event name, a source name) falls back to a generic phrasing or drops its clause; a
  sentence that still does not fit is skipped, never cut.
- Counts up to twelve are words, above that digits (rule 2): the existing `count()`.
- A missing or unusable fact drops its clause and is never drawn as zero, NaN or a dash (rule 3). A count or reading
  that could not be read is never "off", "fine", "0°" or "none".
- `stale` is past tense with its age, and the second sentence names the source (rule 4). `unavailable`, `unknown` and
  `loading` have their own output and never the live wording (rules 5 to 7).
- A clock time is said only for a moment today (`earlierToday` / `laterToday`).
- The same input always gives the same strings: `compose` reads no clock (`opts.now`) and nothing random.
- No app writes sentence text: every word is in `PHRASES`, which stays frozen; every sentence template ends in a full
  stop.
- All eight existing pages (`home`, `printer`, `lab`, `quick`, `movies`, `papers`, `lists`, `drives`) stay word for
  word as they are.
- `src/` is the source; `dist/` is written by `npm run build` and committed. No new dependency, token, colour or class.
- Release rule (`AGENTS.md`): `version` rises in `tokens.json`, `package.json`, `package-lock.json` together with one
  `CHANGELOG.md` entry (`## 2.43.0 — skippable`). Update `tests/build.test.mjs`, `DESIGN.md`, `docs/contrast.md`
  (`npm run contrast`), `demo/screens/say-*.png` (`npm run screens`), and `kit-owed.md`. Run `npm ci && npm test`
  before the PR and paste the counts.

## Decisions this plan makes (for the owner's review)

The wording is the design. Every sentence is in the three tables below.

1. **Lights counts controllable devices honestly:** a device whose state Homebridge didn't report (`silent`) is counted
   apart and never treated as off (matching `control.js`). When nothing is on and some devices are silent, the head
   leads with the silent count and says "The rest are off." only when at least one device actually answered off.
2. **Internet starts from the spec's exact sentence** (`"The internet is fine and ad blocking is on."`), combines
   internet + ad-blocking state when both are known, and reports `"AdGuard isn't answering."` as sentence two whenever
   AdGuard is unavailable without claiming ad blocking is on or off.
3. **Weather speaks the current temperature and sky condition first** (`"It's 68 °F, partly cloudy."` — comma framing
   works grammatically for every `WEATHER_CODES` entry, adjectives like "clear" and nouns like "fog" or "light rain"
   alike). Sentence two prioritizes official NWS warnings, then freezing tonight, then imminent/easing rain, then
   today's high and low.
4. **Stale wording:** Lights says when Homebridge was last read; Internet keeps its last status (`fine`, `slow`, `down`)
   in past tense; Weather keeps its last temperature in past tense (`"It was 68 °F 12 min ago."`).

### Lights (`page: "lights"`)

| State | Facts | Sentence one | Sentence two |
|---|---|---|---|
| live | `connected: false` | Homebridge isn't connected. | none |
| live | `total`, `on` or `silent` not a whole number, or `on + silent > total` | Couldn't read the devices. | none |
| live | `total: 0` | Homebridge shows no devices. | none |
| live | `on` 1 / N | One device is on. / {N} devices are on. | `silent` 1 / N: One isn't answering. / {N} aren't answering. |
| live | `on: 0`, `silent` 1 / N | One device isn't answering. / {N} devices aren't answering. | `silent < total`: The rest are off. |
| live | `on: 0`, `silent: 0` | All devices are off. | none |
| stale | | Homebridge was last read {age}. | {source} hasn't answered since {time}. |
| unavailable | | Homebridge isn't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | Homebridge wasn't read. |
| unknown | | Homebridge hasn't reported yet. | none |

### Internet (`page: "internet"`)

| State | Facts | Sentence one | Sentence two |
|---|---|---|---|
| live | `status: "ok"`, `adguard: "on"` | The internet is fine and ad blocking is on. | none |
| live | `status: "ok"`, `adguard: "paused"` | The internet is fine, but ad blocking is off. | none |
| live | `status: "ok"`, `adguard: "unavailable"` | The internet is fine. | AdGuard isn't answering. |
| live | `status: "ok"`, other/missing `adguard` | The internet is fine. | none |
| live | `status: "slow"`, `adguard: "on"` | The internet is slow and ad blocking is on. | none |
| live | `status: "slow"`, `adguard: "paused"` | The internet is slow, and ad blocking is off. | none |
| live | `status: "slow"`, `adguard: "unavailable"` | The internet is slow. | AdGuard isn't answering. |
| live | `status: "slow"`, other/missing `adguard` | The internet is slow. | none |
| live | `status: "down"` | The internet is down. | `adguard: "unavailable"`: AdGuard isn't answering. · `adguard: "paused"`: Ad blocking is off. |
| live | `status` missing or unknown | The internet hasn't reported yet. | none |
| stale | `status` in `ok` / `slow` / `down` | The internet was fine/slow/down {age}. | {source} hasn't answered since {time}. |
| stale | `status` missing or unknown | The internet was last read {age}. | the same |
| unavailable | | Network checks aren't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | The internet wasn't read. |
| unknown | | The internet hasn't reported yet. | none |

### Weather (`page: "weather"`)

| State | Facts | Sentence one | Sentence two (first that applies) |
|---|---|---|---|
| live | `place_set: false` | No town is set for the weather. | none |
| live | `temp` missing or unusable | Couldn't read the weather. | none |
| live | `temp` usable (`units`: `"F"` / `"C"` / none) | It's {temp}, {sky}. / It's {temp}. | 1. Warning (`alerts` 1: `{event} is in effect.` / `One weather warning is in effect.`; `alerts` N: `{N} weather warnings are in effect.`) · 2. `freeze_tonight: true`: `Freezing tonight, down to {low}.` / `Freezing tonight.` · 3. `rain`: `likely` (`Rain likely around {time}.` / `Rain likely later today.`), `easing` (`Rain should ease around {time}.`), `continuing` (`Rain likely for the rest of the day.`) · 4. `high` & `low`: `High {high}, low {low}.` |
| stale | `temp` usable | It was {temp} {age}. | {source} hasn't answered since {time}. |
| stale | `temp` missing or unusable | The weather was last read {age}. | the same |
| unavailable | | The weather isn't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | The weather wasn't read. |
| unknown | | The weather hasn't reported yet. | none |

## Tasks

- [x] **Task 1:** Add `lights`, `internet`, and `weather` composers and `PHRASES` to `src/say.js`, registered in `READINGS`.
- [x] **Task 2:** Add unit tests in `tests/say.test.mjs` covering every live, stale, unavailable, unknown, loading, invalid-input, long-string, 60-char, and determinism case, plus pinning all existing pages unchanged.
- [x] **Task 3:** Add Lights, Internet, and Weather rows to `demo/say.html` and assertions in `tests/say-dom.test.mjs`.
- [x] **Task 4:** Release kit `2.43.0` (`tokens.json`, `package.json`, `package-lock.json`, `CHANGELOG.md`, `DESIGN.md`, `tests/build.test.mjs`, `docs/contrast.md`, `docs/superpowers/plans/2026-11-27-kit-owed.md`, `npm run screens`, `npm ci && npm test`, `npm run literals`).
