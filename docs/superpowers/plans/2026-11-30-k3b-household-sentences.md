# K3b: the Household sentences (Movies, Papers, Lists, Drives) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `ApplianceSay.compose` writes the sentences for the Movies, Papers, Lists and Drives pages, shipped as kit
2.41.0 (skippable), so Pi Hub can move those four pages to a spoken head without writing any sentence text.

**Architecture:** Four more page branches in `src/say.js`, each a pure function of a structured reading, with their
words in the frozen `PHRASES` table. The words every page shares for "not answering", "not read", "not reported" and
"last read" become four templates with a name in them, in a singular and a plural form, so a page adds only the
sentences that are its own. `demo/say.html`'s "Every sentence" table gains the four pages.

**Tech Stack:** plain ES2022 in a classic script, `node --test`, Playwright for the demo checks.

**Spec:** `docs/superpowers/specs/2026-11-25-spoken-readout-design.md` (S2, rules 1 to 7, "Other pages": Lists starts
from "Twelve things to buy, three to do."); parent plan `docs/superpowers/plans/2026-11-27-kit-owed.md` Phase 3, K3b;
the pattern is K3a's (`2026-11-30-k3a-workshop-sentences.md`, kit 2.40.0). Pi Hub amendment A37 (R1, R2).

Read on 30 Nov 2026: kit 2.40.0 (`3718ea4`); Pi Hub `origin/main` `4cc1e56` (`hub/static/js/movies.js` plate at
line 1861, `documents.js`, `lists.js`, `drives.js`).

## Global Constraints

- At most two sentences, each at most 60 characters after substitution (rule 1). A name that would break that is
  replaced by a generic noun or its clause is dropped; a sentence that still does not fit is skipped, never cut.
- Counts up to twelve are words, above that digits (rule 2): the existing `count()`.
- A missing or unusable fact drops its clause and is never drawn as zero, NaN or a dash (rule 3). A count that could not
  be read is never "none" or "nothing".
- `stale` is past tense with its age, and the second sentence names the source (rule 4). `unavailable`, `unknown` and
  `loading` have their own output and never the live wording (rules 5 to 7). A sleeping PC is "asleep" (rule 5).
- A clock time is said only for a moment today: earlier today for something that happened (`earlierToday`), later today
  for something to come.
- The same input always gives the same strings: `compose` reads no clock (`opts.now`) and nothing random.
- No app writes sentence text: every word is in `PHRASES`, which stays frozen; every sentence template ends in a full
  stop.
- Home's, the Printer's, the Print lab's and Quick Print's sentences stay word for word as they are.
- `src/` is the source; `dist/` is written by `npm run build` and committed. No new dependency, token, colour or class.
- Release rule (`AGENTS.md`): `version` rises in `tokens.json` and `package.json` together with one `CHANGELOG.md`
  entry. A minor release also changes the version pattern in `tests/build.test.mjs` and the header of
  `docs/contrast.md` (`npm run contrast`). `npm ci && npm test` before the PR, counts pasted.
- Not in this plan: any Pi Hub change; the two bounds K3a's review left open (a count of 1e21, an estimate of a
  billion minutes).

## Decisions this plan makes (for the owner's review)

The wording is the design. Every sentence is in the four tables below.

1. **Movies speaks about what is playing**, then how many movies the Pi holds. Rejected: the library count first (it
   changes weekly; what is playing is why the page is opened).
2. **Papers has little to report:** whether Paperless answers, and the newest paper's title when the hub has it. The
   hub's search returns a page of results, not a total, so no count is said.
3. **Lists says the spec's sentence** ("Twelve things to buy, three to do."); notes are not counted (a note is not a
   thing to do). The second sentence is the next reminder, only when it is later today.
4. **Drives leads with the worst thing about the drives**, then the movies drive being absent, then the copy from the
   PC. A drive whose enclosure hides its health is "connected", never "healthy".
5. **A stale reading on these four pages says only when it was read**, except Movies, which keeps what was playing
   (the one fact that is still useful ten minutes later).
6. **A signed-out viewer gets the page's plain title, not a sentence.** Papers and Drives are private; Pi Hub does not
   call `compose` for them until the viewer may see the reading. The kit needs no "private" state.

### Movies (`page: "movies"`)

| State | Facts | Sentence one | Sentence two (first that exists and fits) |
|---|---|---|---|
| live | `playing` not a whole number | Couldn't read what's playing. | none |
| live | `playing` 1 or more | {title} is playing on {device}. / {title} is playing. / Something is playing on {device}. / Something is playing. | One more is playing. / {N} more are playing. · the library line |
| live | `playing` 0 | Nothing is playing. | One movie is on the Pi. / {N} movies are on the Pi. |
| stale | `playing` 1 or more | {title} was playing {age}. / Something was playing {age}. | Plex hasn't answered since {time}. |
| stale | `playing` 0 | Nothing was playing {age}. | the same |
| stale | `playing` not a whole number | Plex was last read {age}. | the same |
| unavailable | | Plex isn't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | Plex wasn't read. |
| unknown | | Plex hasn't reported yet. | none |

The first sentence is the first of its four forms that fits. `movies` of zero, or not a whole number, drops the library
line.

### Papers (`page: "papers"`)

| State | Facts | Sentence one | Sentence two |
|---|---|---|---|
| live | `papers: 0` | Paperless shows the hub no papers. | none |
| live | otherwise | Paperless is answering. | The newest paper is {title}. (when `newest` is given and fits) |
| stale | | Paperless was last read {age}. | Paperless hasn't answered since {time}. |
| unavailable | | Paperless isn't answering. | `pc: "asleep"`: The PC is asleep. |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | Paperless wasn't read. |
| unknown | | Paperless hasn't reported yet. | none |

### Lists (`page: "lists"`)

| State | Facts | Sentence one | Sentence two |
|---|---|---|---|
| live | `buy` or `todo` not a whole number | Couldn't read the lists. | none |
| live | both above zero | Twelve things to buy, three to do. / One thing to buy, one to do. | The next reminder is at {time}. (when `next_due` is later today) |
| live | only `buy` | One thing to buy. / {N} things to buy. | the same |
| live | only `todo` | One thing to do. / {N} things to do. | the same |
| live | both zero | Nothing to buy or do. | the same |
| stale | | The lists were last read {age}. | Pi Hub hasn't answered since {time}. |
| unavailable | | The lists aren't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | The lists weren't read. |
| unknown | | The lists haven't reported yet. | none |

### Drives (`page: "drives"`)

| State | Facts | Sentence one | Sentence two (first that applies) |
|---|---|---|---|
| live | any of `drives`, `failing`, `wearing`, `unreported` not a whole number | Couldn't read the drives. | none |
| live | `drives` 0 | No drives are connected. | the copy line |
| live | `failing` 1 / N | One drive is failing. / {N} drives are failing. | The movies drive isn't among them. · the copy line |
| live | `wearing` 1 / N | One drive is wearing out. / {N} drives are wearing out. | the same |
| live | `unreported` above zero | One drive is connected. / {N} drives are connected. | the same |
| live | all healthy | One drive is healthy. / {N} drives are healthy. | the same |
| stale | | The drives were last read {age}. | {source} hasn't answered since {time}. |
| unavailable | | The drives aren't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | The drives weren't read. |
| unknown | | The drives haven't reported yet. | none |

"The movies drive isn't among them." is said only when `movies_drive` is exactly `false` and at least one drive is
connected. The copy line, by `copy`: `failed` "The copy from the PC stopped." · `running` "The copy from the PC is
running." · `out_of_date` "The copy from the PC is out of date." · `skipped` "The last copy from the PC was skipped." ·
`never` "Nothing has been copied from the PC yet." · `ok` "The last copy finished at {time}." when `copy_at` is earlier
today, else "The copy from the PC is up to date." · anything else: no line.

## Review Focus

1. **A count that is not a count** (`"2"`, `NaN`, `-1`, `1.5`, missing) on any of the four pages: the page says it
   couldn't read, never "Nothing is playing.", "Nothing to buy or do." or "… drives are healthy." (Tasks 1 to 4, step 1).
2. **A healthy sentence for drives the hub cannot vouch for:** any drive with unreported health makes the sentence
   "connected", and `failing` outranks `wearing` outranks `unreported` (Task 4, step 1).
3. **A title or device that will not fit, or is not text** (an 80-character film title, a number, blank): Movies falls
   back through its four forms; Papers drops its second sentence (Tasks 1 and 2, step 1).
4. **A reminder or a copy time on another day:** no clock time is said, since "at 9:00 AM" about tomorrow or
   yesterday reads as today (Tasks 3 and 4, step 1).
5. **The shared templates must not change anyone's words:** the Printer's, Home's, the lab's and Quick Print's output
   is compared before and after (Task 1, step 1's last test; the existing tests stay green untouched).

---

### Task 1: shared words, and the Movies page

**Files:**
- Modify: `src/say.js` (header comment, `PHRASES`, three helpers, a new `movies()`, `compose`)
- Test: `tests/say.test.mjs`

**Interfaces:**
- Produces, for Tasks 2 to 4, in `say.js`:
  - `PHRASES`: `source_unavailable` "{name} isn't answering.", `source_unknown` "{name} hasn't reported yet.",
    `source_was_read` "{name} was last read {age}.", and the plural `plural_unavailable`
    "The {names} aren't answering.", `plural_not_read` "The {names} weren't read.", `plural_unknown`
    "The {names} haven't reported yet.", `plural_was_read` "The {names} were last read {age}.". The singular "wasn't
    read" is the existing `not_read`.
  - `quiet(r, o, words) → string[] | null`: the sentences for a reading that is not live and has nothing of its own to
    say. `words` is `{ unavailable, notRead, unknown, wasRead(age) }` (three strings and a function). Returns
    `silent(r, words.unavailable, words.notRead)` for `unavailable`; `[first, staleSource?]` for `stale`, where `first`
    is `words.wasRead` with the real age, then with `age_unknown`; `[words.unknown]` for anything that is not `live`;
    and `null` for `live`, so the caller writes its own sentences.
  - `laterToday(o, ms) → string`: the clock text for a moment after `o.now` on the same day, else `''`.
  - `pair(first, second) → string[]`: `[first, second]` when both fit, `[first]` when only the first does.
- Produces: `compose({ page: "movies", label, reading }, opts)` with
  `reading: { state, as_of?, source? ("Plex"), unanswered?, playing, title?, device?, movies? }`.
- New `PHRASES` keys for Movies, exact text: `movies_unreadable` "Couldn't read what's playing.", `movies_playing_on`
  "{title} is playing on {device}.", `movies_playing` "{title} is playing.", `movies_more_one`
  "One more is playing.", `movies_more_many` "{N} more are playing.", `movies_none` "Nothing is playing.",
  `movies_library_one` "One movie is on the Pi.", `movies_library_many` "{N} movies are on the Pi.",
  `movies_was_playing` "{title} was playing {age}.", `movies_was_none` "Nothing was playing {age}.", `title_generic`
  "Something", `plex_name` "Plex".

- [ ] **Step 1: Write the failing tests** in `tests/say.test.mjs`, before the Home section, with
  `const M = (reading, o = {}) => compose({ page: 'movies', label: 'Movies', reading }, { now, clock, ago, ...o }).sentences;`

```js
test('movies: what is playing, then how many more, then the library', () => {
  assert.deepEqual(M({ state: 'live', playing: 1, title: 'Dune', device: 'Living Room TV', movies: 312 }), ['Dune is playing on Living Room TV.', '312 movies are on the Pi.']);
  assert.deepEqual(M({ state: 'live', playing: 2, title: 'Dune', device: 'Apple TV', movies: 312 }), ['Dune is playing on Apple TV.', 'One more is playing.']);
  assert.deepEqual(M({ state: 'live', playing: 3, title: 'Dune' }), ['Dune is playing.', 'Two more are playing.']);
  assert.deepEqual(M({ state: 'live', playing: 0, movies: 312 }), ['Nothing is playing.', '312 movies are on the Pi.']);
  assert.deepEqual(M({ state: 'live', playing: 0, movies: 12 }), ['Nothing is playing.', 'Twelve movies are on the Pi.']);
  assert.deepEqual(M({ state: 'live', playing: 0, movies: 1 }), ['Nothing is playing.', 'One movie is on the Pi.']);
});
test('movies: a title or device that will not fit, or is not text, falls back to "Something"', () => {
  const long = 'The Assassination of Jesse James by the Coward Robert Ford';
  assert.deepEqual(M({ state: 'live', playing: 1, title: long, device: 'Apple TV' }), ['Something is playing on Apple TV.']);
  assert.deepEqual(M({ state: 'live', playing: 1, title: 'Dune', device: 'A television with a name far too long to say in a sentence' }), ['Dune is playing.']);
  for (const title of ['', '   ', 42, null, undefined]) assert.deepEqual(M({ state: 'live', playing: 1, title }), ['Something is playing.']);
  assert.deepEqual(M({ state: 'stale', playing: 1, title: long }), ['Something was playing earlier.']);
});
test('movies: a count that could not be read is never "nothing", and no library is not zero movies', () => {
  for (const playing of ['1', NaN, -1, 1.5, null, undefined]) assert.deepEqual(M({ state: 'live', playing, movies: 312 }), ["Couldn't read what's playing."]);
  for (const movies of ['312', NaN, -1, 0, null, undefined]) assert.deepEqual(M({ state: 'live', playing: 0, movies }), ['Nothing is playing.']);
});
test('movies: stale keeps what was playing, in the past tense', () => {
  const s = { state: 'stale', as_of: now - 720000, source: 'Plex' };
  assert.deepEqual(M({ ...s, playing: 1, title: 'Dune', device: 'Apple TV' }), ['Dune was playing 12 min ago.', "Plex hasn't answered since 03:54."]);
  assert.deepEqual(M({ ...s, playing: 0, movies: 312 }), ['Nothing was playing 12 min ago.', "Plex hasn't answered since 03:54."]);
  assert.deepEqual(M({ ...s, playing: NaN }), ['Plex was last read 12 min ago.', "Plex hasn't answered since 03:54."]);
  assert.deepEqual(M({ state: 'stale', playing: 0 }, { now: undefined }), ['Nothing was playing earlier.']);
});
test('movies: unavailable, unknown, loading', () => {
  assert.deepEqual(M({ state: 'unavailable', playing: 1, title: 'Dune' }), ["Plex isn't answering."]);
  assert.deepEqual(M({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "Plex wasn't read."]);
  for (const reading of [{ state: 'unknown', playing: 0 }, undefined, null, {}, 'live', { state: 'fine', playing: 0 }]) assert.deepEqual(M(reading), ["Plex hasn't reported yet."]);
  assert.deepEqual(compose({ page: 'movies', label: 'Movies', reading: { state: 'loading' } }), { label: 'Movies', sentences: [], loading: true });
});
test('the pages that already spoke say what they said in 2.40.0', () => {
  assert.deepEqual(P({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "The X2D wasn't read."]);
  assert.deepEqual(L({ state: 'unknown' }), ["The lab hasn't reported yet."]);
  assert.deepEqual(Q({ state: 'stale', status: 'none', as_of: now - 720000, source: 'Pi Hub' }), ['Quick Print was last read 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(Q({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "Quick Print wasn't read."]);
});
```

  Add a `moviesFixtures` list (every reading above, plus `playing: 4000`, `movies: 4000000`) to the existing
  60-character and determinism test, and `title_generic`, `plex_name` to the full-stop test's exemptions.

- [ ] **Step 2: Run them and see them fail**

Run: `node scripts/build.mjs && node --test tests/say.test.mjs`
Expected: the five `movies:` tests FAIL; "the pages that already spoke" PASSES (it pins what must not change).

- [ ] **Step 3: Implement** the shared keys and the three helpers, `movies(reading, o)` following the table, and its
  `compose` branch (loading first). `movies()` handles `stale` itself (it has its own past tense) and calls `quiet()`
  for the rest. Do not rewrite the lab's or Quick Print's branches onto `quiet()`: their words differ ("The lab …").
  Document the `movies` input in the header comment.

- [ ] **Step 4: Run the tests and see them pass**

Run: `node scripts/build.mjs && node --test tests/say.test.mjs`
Expected: all pass, 0 fail.

- [ ] **Step 5: Commit**

```bash
git add src/say.js dist/say.js tests/say.test.mjs
git commit -m "say.js: the Movies page's sentences, and the words every page shares"
```

### Task 2: the Papers page

**Files:**
- Modify: `src/say.js` (header comment, `PHRASES`, a new `papers()`, `compose`)
- Test: `tests/say.test.mjs`

**Interfaces:**
- Consumes: `quiet`, `pair`, the `source_*` templates and `not_read` from Task 1.
- Produces: `compose({ page: "papers", label, reading }, opts)` with
  `reading: { state, as_of?, source? ("Paperless"), unanswered?, papers? (0 when Paperless shows the hub none), newest? (a title), pc? ("asleep") }`.
- New `PHRASES` keys, exact text: `papers_live` "Paperless is answering.", `papers_newest`
  "The newest paper is {title}.", `papers_empty` "Paperless shows the hub no papers.", `pc_asleep`
  "The PC is asleep.", `paperless_name` "Paperless".

- [ ] **Step 1: Write the failing tests**, with
  `const A = (reading, o = {}) => compose({ page: 'papers', label: 'Papers', reading }, { now, clock, ago, ...o }).sentences;`

```js
test('papers: Paperless answers, and the newest paper when it fits', () => {
  assert.deepEqual(A({ state: 'live', newest: 'Water bill March' }), ['Paperless is answering.', 'The newest paper is Water bill March.']);
  assert.deepEqual(A({ state: 'live' }), ['Paperless is answering.']);
  for (const newest of ['A scanned statement whose title runs on far past what one sentence holds', '', '  ', 42, null])
    assert.deepEqual(A({ state: 'live', newest }), ['Paperless is answering.']);
  assert.deepEqual(A({ state: 'live', papers: 0, newest: 'Water bill March' }), ['Paperless shows the hub no papers.']);
  for (const papers of [3, '0', NaN, null]) assert.deepEqual(A({ state: 'live', papers }), ['Paperless is answering.']);
});
test('papers: stale, unavailable, unknown, loading', () => {
  assert.deepEqual(A({ state: 'stale', as_of: now - 720000, source: 'Paperless', newest: 'Water bill March' }), ['Paperless was last read 12 min ago.', "Paperless hasn't answered since 03:54."]);
  assert.deepEqual(A({ state: 'stale' }), ['Paperless was last read earlier.']);
  assert.deepEqual(A({ state: 'unavailable', newest: 'Water bill March' }), ["Paperless isn't answering."]);
  assert.deepEqual(A({ state: 'unavailable', pc: 'asleep' }), ["Paperless isn't answering.", 'The PC is asleep.']);
  for (const pc of ['on', true, undefined]) assert.deepEqual(A({ state: 'unavailable', pc }), ["Paperless isn't answering."]);
  assert.deepEqual(A({ state: 'unavailable', unanswered: 'Pi Hub', pc: 'asleep' }), ["Pi Hub isn't answering.", "Paperless wasn't read."]);
  for (const reading of [{ state: 'unknown' }, undefined, {}, 'live']) assert.deepEqual(A(reading), ["Paperless hasn't reported yet."]);
  assert.deepEqual(compose({ page: 'papers', label: 'Papers', reading: { state: 'loading' } }), { label: 'Papers', sentences: [], loading: true });
});
```

  Add a `papersFixtures` list to the 60-character test and `paperless_name` to the full-stop exemptions.

- [ ] **Step 2: Run and see them fail.** Run: `node scripts/build.mjs && node --test tests/say.test.mjs`. Expected: the
  two `papers:` tests FAIL.
- [ ] **Step 3: Implement** `papers(reading, o)` and its `compose` branch. The "PC is asleep" line is added only to the
  plain unavailable sentence, never after "Pi Hub isn't answering."
- [ ] **Step 4: Run and see them pass.** Same command. Expected: all pass, 0 fail.
- [ ] **Step 5: Commit**

```bash
git add src/say.js dist/say.js tests/say.test.mjs
git commit -m "say.js: the Papers page's sentences"
```

### Task 3: the Lists page

**Files:**
- Modify: `src/say.js` (header comment, `PHRASES`, a new `lists()`, `compose`)
- Test: `tests/say.test.mjs`

**Interfaces:**
- Consumes: `quiet`, `pair`, `laterToday` and the `plural_*` templates from Task 1.
- Produces: `compose({ page: "lists", label, reading }, opts)` with
  `reading: { state, as_of?, source? ("Pi Hub"), unanswered?, buy, todo, next_due? (ms) }`: `buy` and `todo` are the
  open items on the shopping and to-do lists.
- New `PHRASES` keys, exact text: `lists_unreadable` "Couldn't read the lists.", `lists_both`
  "{things} to buy, {n} to do.", `lists_buy` "{things} to buy.", `lists_todo` "{things} to do.", `lists_none`
  "Nothing to buy or do.", `lists_reminder` "The next reminder is at {time}.", `thing_one` "One thing", `thing_many`
  "{N} things", `lists_name` "lists". `{n}` is `count()` in lower case ("three", "one", "14").

- [ ] **Step 1: Write the failing tests**, with
  `const T = (reading, o = {}) => compose({ page: 'lists', label: 'Lists', reading }, { now, clock, ago, ...o }).sentences;`

```js
test('lists: what there is to buy and to do', () => {
  assert.deepEqual(T({ state: 'live', buy: 12, todo: 3 }), ['Twelve things to buy, three to do.']);
  assert.deepEqual(T({ state: 'live', buy: 1, todo: 1 }), ['One thing to buy, one to do.']);
  assert.deepEqual(T({ state: 'live', buy: 13, todo: 14 }), ['13 things to buy, 14 to do.']);
  assert.deepEqual(T({ state: 'live', buy: 2, todo: 0 }), ['Two things to buy.']);
  assert.deepEqual(T({ state: 'live', buy: 1, todo: 0 }), ['One thing to buy.']);
  assert.deepEqual(T({ state: 'live', buy: 0, todo: 1 }), ['One thing to do.']);
  assert.deepEqual(T({ state: 'live', buy: 0, todo: 5 }), ['Five things to do.']);
  assert.deepEqual(T({ state: 'live', buy: 0, todo: 0 }), ['Nothing to buy or do.']);
});
test('lists: a count that could not be read is never "nothing"', () => {
  for (const bad of ['2', NaN, -1, 1.5, null, undefined]) {
    assert.deepEqual(T({ state: 'live', buy: bad, todo: 0 }), ["Couldn't read the lists."]);
    assert.deepEqual(T({ state: 'live', buy: 0, todo: bad }), ["Couldn't read the lists."]);
  }
});
test('lists: the next reminder is said only when it is later today', () => {
  assert.deepEqual(T({ state: 'live', buy: 0, todo: 1, next_due: now + 600000 }), ['One thing to do.', 'The next reminder is at 04:16.']);
  assert.deepEqual(T({ state: 'live', buy: 0, todo: 0, next_due: now + 600000 }), ['Nothing to buy or do.', 'The next reminder is at 04:16.']);
  for (const next_due of [now + 3 * 86400000, now - 600000, now, NaN, '1', null, undefined])
    assert.deepEqual(T({ state: 'live', buy: 0, todo: 1, next_due }), ['One thing to do.']);
  assert.deepEqual(T({ state: 'live', buy: 0, todo: 1, next_due: now + 600000 }, { now: undefined }), ['One thing to do.']);
});
test('lists: stale, unavailable, unknown, loading', () => {
  assert.deepEqual(T({ state: 'stale', buy: 12, todo: 3, as_of: now - 720000, source: 'Pi Hub' }), ['The lists were last read 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(T({ state: 'unavailable', buy: 12, todo: 3 }), ["The lists aren't answering."]);
  assert.deepEqual(T({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "The lists weren't read."]);
  for (const reading of [{ state: 'unknown', buy: 1, todo: 1 }, undefined, {}, 'live']) assert.deepEqual(T(reading), ["The lists haven't reported yet."]);
  assert.deepEqual(compose({ page: 'lists', label: 'Lists', reading: { state: 'loading' } }), { label: 'Lists', sentences: [], loading: true });
});
```

  Add a `listsFixtures` list (with `buy: 4000, todo: 4000`) to the 60-character test and `thing_one`, `thing_many`,
  `lists_name` to the full-stop exemptions.

- [ ] **Step 2: Run and see them fail.** Run: `node scripts/build.mjs && node --test tests/say.test.mjs`. Expected: the
  four `lists:` tests FAIL.
- [ ] **Step 3: Implement** `lists(reading, o)` and its `compose` branch.
- [ ] **Step 4: Run and see them pass.** Same command. Expected: all pass, 0 fail.
- [ ] **Step 5: Commit**

```bash
git add src/say.js dist/say.js tests/say.test.mjs
git commit -m "say.js: the Lists page's sentences"
```

### Task 4: the Drives page

**Files:**
- Modify: `src/say.js` (header comment, `PHRASES`, a new `drives()`, `compose`)
- Test: `tests/say.test.mjs`

**Interfaces:**
- Consumes: `quiet`, `pair`, `oneOrMany`, `earlierToday` and the `plural_*` templates.
- Produces: `compose({ page: "drives", label, reading }, opts)` with
  `reading: { state, as_of?, source?, unanswered?, drives, failing, wearing, unreported, movies_drive? (false when it is not among them), copy? ("ok" | "running" | "out_of_date" | "skipped" | "failed" | "never"), copy_at? (ms, the last good copy) }`.
  `drives` is how many are connected; the other three count the connected drives that report failing, report wear, or
  report no health at all.
- New `PHRASES` keys, exact text: `drives_unreadable` "Couldn't read the drives.", `drives_none`
  "No drives are connected.", `drives_failing_one` "One drive is failing.", `drives_failing_many`
  "{N} drives are failing.", `drives_wearing_one` "One drive is wearing out.", `drives_wearing_many`
  "{N} drives are wearing out.", `drives_connected_one` "One drive is connected.", `drives_connected_many`
  "{N} drives are connected.", `drives_healthy_one` "One drive is healthy.", `drives_healthy_many`
  "{N} drives are healthy.", `drives_no_movies` "The movies drive isn't among them.", `copy_failed`
  "The copy from the PC stopped.", `copy_running` "The copy from the PC is running.", `copy_out_of_date`
  "The copy from the PC is out of date.", `copy_skipped` "The last copy from the PC was skipped.", `copy_never`
  "Nothing has been copied from the PC yet.", `copy_at` "The last copy finished at {time}.", `copy_ok`
  "The copy from the PC is up to date.", `drives_name` "drives".

- [ ] **Step 1: Write the failing tests**, with
  `const D = (reading, o = {}) => compose({ page: 'drives', label: 'Drives', reading }, { now, clock, ago, ...o }).sentences;`
  and `const ok = { state: 'live', drives: 2, failing: 0, wearing: 0, unreported: 0 };`

```js
test('drives: the worst thing first, and never "healthy" for a drive that reports nothing', () => {
  assert.deepEqual(D(ok), ['Two drives are healthy.']);
  assert.deepEqual(D({ ...ok, drives: 1 }), ['One drive is healthy.']);
  assert.deepEqual(D({ ...ok, unreported: 1 }), ['Two drives are connected.']);
  assert.deepEqual(D({ ...ok, drives: 1, unreported: 1 }), ['One drive is connected.']);
  assert.deepEqual(D({ ...ok, wearing: 1, unreported: 1 }), ['One drive is wearing out.']);
  assert.deepEqual(D({ ...ok, wearing: 2 }), ['Two drives are wearing out.']);
  assert.deepEqual(D({ ...ok, failing: 1, wearing: 1, unreported: 1 }), ['One drive is failing.']);
  assert.deepEqual(D({ ...ok, drives: 3, failing: 2 }), ['Two drives are failing.']);
  assert.deepEqual(D({ ...ok, drives: 0 }), ['No drives are connected.']);
});
test('drives: a count that could not be read is never "healthy" or "none"', () => {
  for (const key of ['drives', 'failing', 'wearing', 'unreported']) for (const bad of ['1', NaN, -1, 1.5, null, undefined])
    assert.deepEqual(D({ ...ok, copy: 'ok', [key]: bad }), ["Couldn't read the drives."]);
});
test('drives: the second sentence is the missing movies drive, else the copy from the PC', () => {
  assert.deepEqual(D({ ...ok, movies_drive: false, copy: 'failed' }), ['Two drives are healthy.', "The movies drive isn't among them."]);
  assert.deepEqual(D({ ...ok, drives: 0, movies_drive: false, copy: 'failed' }), ['No drives are connected.', 'The copy from the PC stopped.']);
  for (const movies_drive of [true, undefined, null, 0, 'no']) assert.deepEqual(D({ ...ok, movies_drive, copy: 'running' }), ['Two drives are healthy.', 'The copy from the PC is running.']);
  assert.deepEqual(D({ ...ok, copy: 'out_of_date' }), ['Two drives are healthy.', 'The copy from the PC is out of date.']);
  assert.deepEqual(D({ ...ok, copy: 'skipped' }), ['Two drives are healthy.', 'The last copy from the PC was skipped.']);
  assert.deepEqual(D({ ...ok, copy: 'never' }), ['Two drives are healthy.', 'Nothing has been copied from the PC yet.']);
  assert.deepEqual(D({ ...ok, copy: 'ok', copy_at: now - 3600000 }), ['Two drives are healthy.', 'The last copy finished at 03:06.']);
  for (const copy_at of [now - 3 * 86400000, now + 60000, NaN, undefined]) assert.deepEqual(D({ ...ok, copy: 'ok', copy_at }), ['Two drives are healthy.', 'The copy from the PC is up to date.']);
  for (const copy of ['toString', 'done', '', 7, undefined]) assert.deepEqual(D({ ...ok, copy }), ['Two drives are healthy.']);
  assert.deepEqual(D({ ...ok, failing: 1, copy: 'failed' }), ['One drive is failing.', 'The copy from the PC stopped.']);
});
test('drives: stale, unavailable, unknown, loading', () => {
  assert.deepEqual(D({ ...ok, state: 'stale', as_of: now - 720000, source: 'Pi Hub', copy: 'failed' }), ['The drives were last read 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(D({ ...ok, state: 'unavailable' }), ["The drives aren't answering."]);
  assert.deepEqual(D({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "The drives weren't read."]);
  for (const reading of [{ ...ok, state: 'unknown' }, undefined, {}, 'live']) assert.deepEqual(D(reading), ["The drives haven't reported yet."]);
  assert.deepEqual(compose({ page: 'drives', label: 'Drives', reading: { state: 'loading' } }), { label: 'Drives', sentences: [], loading: true });
});
```

  Add a `drivesFixtures` list (with `drives: 4000, failing: 4000`) to the 60-character test and `drives_name` to the
  full-stop exemptions.

- [ ] **Step 2: Run and see them fail.** Run: `node scripts/build.mjs && node --test tests/say.test.mjs`. Expected: the
  four `drives:` tests FAIL.
- [ ] **Step 3: Implement** `drives(reading, o)` and its `compose` branch. The copy line is a lookup made with
  `Object.hasOwn`, so `"toString"` is not a copy state.
- [ ] **Step 4: Run and see them pass.** Same command. Expected: all pass, 0 fail.
- [ ] **Step 5: Commit**

```bash
git add src/say.js dist/say.js tests/say.test.mjs
git commit -m "say.js: the Drives page's sentences"
```

### Task 5: the demo's table, and release 2.41.0

**Files:**
- Modify: `demo/say.html`, `tests/say-dom.test.mjs`, `tokens.json`, `package.json`, `CHANGELOG.md`, `DESIGN.md`,
  `tests/build.test.mjs`, `docs/contrast.md`, `docs/superpowers/plans/2026-11-27-kit-owed.md`,
  `demo/screens/say-*.png`, `dist/` (rebuilt)

**Interfaces:**
- Consumes: `compose` for the four new pages.
- Produces: rows in `#sentences` whose first cell is "Movies", "Papers", "Lists" or "Drives": one per row of this
  plan's four tables.

- [ ] **Step 1: Extend the failing test** in `tests/say-dom.test.mjs` ("the demo lists every sentence…"): the row count
  is at least 100; each of the four new names has at least 8 rows; "Lists" includes exactly
  `Twelve things to buy, three to do.`; "Drives" includes `Two drives are healthy. The last copy finished at 10:06 PM.`;
  "Movies" includes `Dune is playing on Living Room TV. 312 movies are on the Pi.`

- [ ] **Step 2: Run it and see it fail.** Run: `node scripts/build.mjs && node --test tests/say-dom.test.mjs`.
  Expected: FAIL on the row count.

- [ ] **Step 3: Add the rows** to the `samples` list in `demo/say.html`, with a helper per page like `lab` and `quick`.

- [ ] **Step 4: Run the page's checks.** Run:
  `node scripts/build.mjs && node --test tests/say-dom.test.mjs tests/demo-a11y.test.mjs`. Expected: all pass, 0 fail.

- [ ] **Step 5: Redraw the screenshots.** Run: `npm run screens`. Keep only the four `demo/screens/say-*.png`; restore
  any other image it rewrote (`git checkout -- demo/screens/page-*.png`): those drift on `main` and are not this
  change. Look at the new rows at phone and desktop width, light and dark.

- [ ] **Step 6: Release.** `version` to `2.41.0` in `tokens.json` and `package.json`; the version pattern in
  `tests/build.test.mjs` to `/^2\.41\.\d+$/`; `npm run contrast`; a `## 2.41.0 — skippable` entry above 2.40.0 naming
  the four pages, each reading's shape in one line, and that nothing existing changes; in `DESIGN.md`, the sentence
  listing the pages `compose` knows gains Movies, Papers, Lists and Drives; tick K3b in the kit-owed plan.

- [ ] **Step 7: Run everything.** Run: `npm ci && npm test`, three times. Expected: 0 fail each time; record the count.
  Run: `npm run literals`. Expected: matches the baseline.

- [ ] **Step 8: Commit and open the PR**

```bash
git add -A
git commit -m "Kit 2.41.0: the Household sentences (Movies, Papers, Lists, Drives)"
```

  The PR body carries the four sentence tables copied from the demo's table (not from this file), the `npm test`
  counts, the requirement (spec S2 "Other pages", rules 1 to 7; A37 R1, R2; coverage: full for the kit half of the four
  pages, none for Pi Hub's), and what was not checked.

## After this plan (not built here)

1. The sync PR to pi-hub (by hand into a `wt new` worktree, with the service worker's `SHELL` raised).
2. Pi Hub, one PR per page in the rail's order (Movies, Papers, Lists, Drives), each mapping its data to the reading
   with a failed-source test and A37's evidence. Notes for those PRs, from the read of `4cc1e56`:
   - Movies: `data.playing` is `null` when Plex didn't answer, which is `unavailable`, not zero playing.
   - Papers: `available: false` is `unavailable`; the `pc` record says whether the PC is asleep. Signed out, the page
     keeps its plain title (Decision 6).
   - Lists: `buy` and `todo` count items that are not done; `next_due` is the soonest `due`.
   - Drives: `health()` gives each drive `ok`, `warn`, `bad` or no report; a good copy older than two days is
     `out_of_date`. The report can take 150 s, which is `loading`, not `unavailable`.
3. K3c (Network) gets its own step plan.

## Not verified at the time of writing

- That Pi Hub can tell a sleeping PC from one that is off when Paperless doesn't answer; if it can't, it never passes
  `pc: "asleep"` and the second sentence is not said.
- The device names Plex reports ("Living Room TV" is a sample): a long one drops to "{title} is playing."
- Whether `/api/documents` returns the newest paper first for an empty search; if not, Pi Hub passes no `newest`.
