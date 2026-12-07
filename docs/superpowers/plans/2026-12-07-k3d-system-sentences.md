# K3d: the System sentences (Health, Backups, Versions, Alerts, Automations, Missions) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `ApplianceSay.compose` writes the sentences for the Health, Backups, Versions, Alerts, Automations and Missions pages, shipped as kit 2.44.0 (skippable), so Pi Hub can move the System area to a spoken head without writing any sentence text.

**Architecture:** Six more page branches in `src/say.js` (`health`, `backups`, `versions`, `alerts`, `automations`, `missions`), registered in `READINGS`, each a pure function of a structured reading with all words in the frozen `PHRASES` table. `demo/say.html`'s "Every sentence" table gains the six System pages.

**Tech Stack:** plain ES2022 in a classic script, `node --test`, Playwright for the demo checks and screens.

**Spec:** `docs/superpowers/specs/2026-11-25-spoken-readout-design.md` (S2, rules 1 to 7, "Other pages": Health starts from `"The Pi is at 71 °C and slowed itself at 5:47 PM."` and Backups starts from `"The last backup finished at 3:02 AM."`); parent plan `docs/superpowers/plans/2026-11-27-kit-owed.md` Phase 3, K3d; pattern from K3a (`2026-11-30-k3a-workshop-sentences.md`, kit 2.40.0), K3b (`2026-11-30-k3b-household-sentences.md`, kit 2.41.0) and K3c (`2026-12-07-k3c-network-sentences.md`, kit 2.43.0). Pi Hub amendment A37 (R1, R2).

Read on 7 Dec 2026: kit 2.43.0 (`5345cab`); Pi Hub `origin/main` (`hub/static/js/health.js`, `hub/static/js/backups.js`, `hub/static/js/versions.js`, `hub/static/js/alerts.js`, `hub/static/js/rules.js`, `hub/static/js/missions.js`, `hub/things/house.py`, `hub/things/network.py`, `hub/needs.py`).

## Global Constraints

- At most two sentences, each at most 60 characters after substitution (rule 1). A string that would break that (a top alert title, a source name) falls back or drops its clause; a sentence that still does not fit is skipped, never cut.
- Counts up to twelve are words, above that digits (rule 2): the existing `count()`.
- A missing or unusable fact drops its clause and is never drawn as zero, NaN or a dash (rule 3). A count or reading that could not be read is never "healthy", "up to date", "off" or "nothing waiting".
- `stale` is past tense with its age, and the second sentence names the source (rule 4). `unavailable`, `unknown` and `loading` have their own output and never the live wording (rules 5 to 7).
- A clock time is said only for a moment earlier today (`earlierToday`).
- The same input always gives the same strings: `compose` reads no clock (`opts.now`) and nothing random.
- No app writes sentence text: every word is in `PHRASES`, which stays frozen; every sentence template ends in a full stop.
- All eleven existing pages (`home`, `printer`, `lab`, `quick`, `movies`, `papers`, `lists`, `drives`, `lights`, `internet`, `weather`) stay word for word as they are.
- `src/` is the source; `dist/` is written by `npm run build` and committed. No new dependency, token, colour or class.
- Release rule (`AGENTS.md`): `version` rises in `tokens.json`, `package.json`, `package-lock.json` together with one `CHANGELOG.md` entry (`## 2.44.0 — skippable`). Update `tests/build.test.mjs`, `DESIGN.md`, `docs/contrast.md` (`npm run contrast`), `demo/screens/say-*.png` (`npm run screens`), and `kit-owed.md`. Run `npm ci && npm test` before the PR and paste the counts.

## Decisions this plan makes (for the owner's review)

The wording is the design. Every sentence is in the six tables below.

1. **Health starts from the spec's exact sentence** (`"The Pi is at 71 °C and slowed itself at 5:47 PM."`), reports current or earlier thermal throttling and power trouble alongside temperature, and puts failed services, failed self-checks, or a passing self-check in sentence two. When nothing is readable it says `"Couldn't read the Pi's health."` rather than assuming healthy.
2. **Backups starts from the spec's exact sentence** (`"The last backup finished at 3:02 AM."`) when all configured repositories are up to date and the newest backup ran earlier today, falling back to `"Backups are up to date."` when the last backup was yesterday. Behind repositories lead in sentence one; when no repository has ever backed up it says `"No backup has finished yet."`.
3. **Versions never claims up to date when any target's standing is unsure** (matching `versions.js`): systems needing a look lead, then systems that couldn't be checked (with `"The rest are up to date."` only when at least one system was checked and current).
4. **Alerts keeps open alerts factual:** `"One alert is open."` / `"{N} alerts are open."` with the top alert's title (if it fits) or problem count in sentence two; `"No alerts are open."` when clear (or `"No alerts have been recorded yet."` when `any: false`).
5. **Automations puts rules needing a look first**, then enabled count or all-off, with `"Phone alerts aren't set up."` or `"The last run was at {time}."` in sentence two.
6. **Missions puts waiting decisions first** (reusing Home's `"One decision is waiting."` / `"{N} decisions are waiting."`), never claims no decisions are waiting when decisions couldn't be read or any mission was unread, and keeps the mission count visible.
7. **Stale wording:** Health keeps the Pi's last temperature in past tense (`"The Pi was at 71 °C 12 min ago."`); Alerts keeps the open alert count in past tense (`"Two alerts were open 12 min ago."`); Backups, Versions, Automations and Missions say when they were last read.

### Health (`page: "health"`)

| State | Facts | Sentence one | Sentence two (first that applies) |
|---|---|---|---|
| live | `temp` usable (`-40..150` °C), `slowed: "now"` | The Pi is at {temp} and slowing itself. | 1. `power: "problem"`: It also has a power problem. · 2. `services_failed` 1 / N: One service has failed. / {N} services have failed. · 3. `check_failed` 1 / N: One self-check failed. / {N} self-checks failed. · 4. `check_passed: true` (and failed counts valid): The last self-check passed. |
| live | `temp` usable, `slowed: "earlier"`, `slowed_at` earlier today | The Pi is at {temp} and slowed itself at {time}. | same |
| live | `temp` usable, `slowed: "earlier"`, no time today | The Pi is at {temp} and slowed itself earlier. | same |
| live | `temp` usable, `power: "problem"` | The Pi is at {temp} with a power problem. | 2–4 above |
| live | `temp` usable, normal | The Pi is at {temp}. | 2–4 above |
| live | `temp` missing/unusable, `slowed` / `power` known | The Pi is slowing itself. / The Pi slowed itself at {time}. / The Pi slowed itself earlier. / The Pi has a power problem. | same |
| live | `temp`, `slowed`, `power` absent; `services_failed > 0` | One service has failed. / {N} services have failed. | `check_failed > 0`: One self-check failed. / {N} self-checks failed. |
| live | only `check_failed > 0` / `check_passed: true` | One self-check failed. / {N} self-checks failed. / The last self-check passed. | none |
| live | nothing usable | Couldn't read the Pi's health. | none |
| stale | `temp` usable | The Pi was at {temp} {age}. | {source} hasn't answered since {time}. |
| stale | `temp` missing/unusable | The Pi was last read {age}. | the same |
| unavailable | | Health checks aren't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | The Pi's health wasn't read. |
| unknown | | The Pi hasn't reported yet. | none |

### Backups (`page: "backups"`)

| State | Facts | Sentence one | Sentence two |
|---|---|---|---|
| live | `repos` or `behind` unusable, `behind > repos`, or `never` invalid / `> behind` | Couldn't read the backups. | none |
| live | `repos: 0` | No backups are set up yet. | none |
| live | `never === repos` (`repos > 0`) | No backup has finished yet. | none |
| live | `behind` 1 / N | One backup is behind. / {N} backups are behind. | `last_at` earlier today: The last backup finished at {time}. |
| live | `behind: 0`, `last_at` earlier today | The last backup finished at {time}. | none |
| live | `behind: 0`, no `last_at` today | Backups are up to date. | none |
| stale | | The backups were last read {age}. | {source} hasn't answered since {time}. |
| unavailable | | Backrest isn't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | The backups weren't read. |
| unknown | | Backrest hasn't reported yet. | none |

### Versions (`page: "versions"`)

| State | Facts | Sentence one | Sentence two |
|---|---|---|---|
| live | `known`, `attention`, or `unsure` unusable, or `attention + unsure > known` | Couldn't read the versions. | none |
| live | `known: 0` | No system has reported a version yet. | none |
| live | `attention` 1 / N | One system needs a look. / {N} systems need a look. | `unsure` 1 / N: One couldn't be checked. / {N} couldn't be checked. |
| live | `attention: 0`, `unsure` 1 / N | One system couldn't be checked. / {N} systems couldn't be checked. | `unsure < known`: The rest are up to date. |
| live | `attention: 0`, `unsure: 0`, `known` 1 / N | One system is up to date. / All systems are up to date. | none |
| stale | | The versions were last read {age}. | {source} hasn't answered since {time}. |
| unavailable | | The versions aren't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | The versions weren't read. |
| unknown | | The versions haven't reported yet. | none |

### Alerts (`page: "alerts"`)

| State | Facts | Sentence one | Sentence two |
|---|---|---|---|
| live | `open` unusable, or `problems` invalid / `> open` | Couldn't read the alerts. | none |
| live | `open: 0`, `any: false` | No alerts have been recorded yet. | none |
| live | `open: 0` | No alerts are open. | none |
| live | `open` 1 / N | One alert is open. / {N} alerts are open. | 1. `top` (if it fits): `{top}.` · 2. `open > 1` & `problems` 1 / N: One is a problem. / {N} are problems. |
| stale | `open: 0` | No alerts were open {age}. | {source} hasn't answered since {time}. |
| stale | `open` 1 / N | One alert was open {age}. / {N} alerts were open {age}. | the same |
| stale | `open` unusable | The alerts were last read {age}. | the same |
| unavailable | | The alerts aren't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | The alerts weren't read. |
| unknown | | The alerts haven't reported yet. | none |

### Automations (`page: "automations"`)

| State | Facts | Sentence one | Sentence two (first that applies) |
|---|---|---|---|
| live | `total`, `on`, or `attention` unusable, or `on > total` | Couldn't read the automations. | none |
| live | `total: 0` | No automations are set up. | none |
| live | `attention` 1 / N | One automation needs a look. / {N} automations need a look. | 1. `alerts_ready: false`: Phone alerts aren't set up. · 2. `last_run` earlier today: The last run was at {time}. |
| live | `attention: 0`, `on: 0`, `total` 1 / N | One automation is off. / All automations are off. | `alerts_ready: false`: Phone alerts aren't set up. |
| live | `attention: 0`, `on` 1 / N | One automation is on. / {N} automations are on. | 1. `alerts_ready: false`: Phone alerts aren't set up. · 2. `last_run` earlier today: The last run was at {time}. |
| stale | | The automations were last read {age}. | {source} hasn't answered since {time}. |
| unavailable | | The automations aren't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | The automations weren't read. |
| unknown | | The automations haven't reported yet. | none |

### Missions (`page: "missions"`)

| State | Facts | Sentence one | Sentence two |
|---|---|---|---|
| live | `missions` unusable | Couldn't read the missions. | none |
| live | `missions: 0` | No missions are under way. | none |
| live | `missions` 1 / N, `open` unusable | One mission is under way. / {N} missions are under way. | Couldn't read their decisions. |
| live | `missions` 1 / N, `open` 1 / M | One decision is waiting. / {M} decisions are waiting. | `unread` 1 / K: One mission couldn't be read. / {K} missions couldn't be read. · `unread` invalid: Some decisions couldn't be read. · else: One mission is under way. / {N} missions are under way. |
| live | `missions` 1 / N, `open: 0` | One mission is under way. / {N} missions are under way. | `unread` 1 / K: One mission couldn't be read. / {K} missions couldn't be read. · `unread` invalid: Some decisions couldn't be read. · else: No decisions are waiting. |
| stale | | The missions were last read {age}. | {source} hasn't answered since {time}. |
| unavailable | | The missions aren't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | The missions weren't read. |
| unknown | | The missions haven't reported yet. | none |

## Tasks

- [x] **Task 1:** Add `health`, `backups`, `versions`, `alerts`, `automations` and `missions` composers and `PHRASES` to `src/say.js`, registered in `READINGS`.
- [x] **Task 2:** Add unit tests in `tests/say.test.mjs` covering every live, stale, unavailable, unknown, loading, invalid-input, long-string, 60-char, and determinism case, plus pinning all existing pages unchanged.
- [x] **Task 3:** Add Health, Backups, Versions, Alerts, Automations and Missions rows to `demo/say.html` and assertions in `tests/say-dom.test.mjs`.
- [x] **Task 4:** Release kit `2.44.0` (`tokens.json`, `package.json`, `package-lock.json`, `CHANGELOG.md`, `DESIGN.md`, `tests/build.test.mjs`, `docs/contrast.md`, `docs/superpowers/plans/2026-11-27-kit-owed.md`, `npm run screens`, `npm ci && npm test`, `npm run literals`).
