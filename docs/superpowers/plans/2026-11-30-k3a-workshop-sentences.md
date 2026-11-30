# K3a: the Workshop sentences (Print lab, Quick Print) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `ApplianceSay.compose` writes the sentences for the Print lab and Quick Print pages, shipped as kit 2.40.0
(skippable), so Pi Hub can move those two pages to a spoken head without writing any sentence text.

**Architecture:** Two more page branches in `src/say.js` (`lab`, `quick`), each a pure function of a structured reading,
with their words in the existing frozen `PHRASES` table. The printer's "who didn't answer" branch becomes one helper all
three pages use. `demo/say.html` gains a table of every sentence, which is also what the owner reads in the PR.

**Tech Stack:** plain ES2022 in a classic script (no build step beyond `scripts/build.mjs` copying to `dist/`),
`node --test`, Playwright for the demo checks.

**Spec:** `docs/superpowers/specs/2026-11-25-spoken-readout-design.md` (S2 "How a sentence is made", rules 1 to 7,
"Other pages"); parent plan `docs/superpowers/plans/2026-11-27-kit-owed.md` Phase 3, K3a. Pi Hub amendment A37 (R1, R2).

Read on 30 Nov 2026: kit 2.39.1 (`25da11a`); Pi Hub `origin/main` `4cc1e56` (`hub/lab.py` `workshop_summary`,
`hub/quick.py` `STATES`, `hub/static/js/quick.js` `STATE_WORDS`, `hub/static/js/printer-reading.js`).

## Global Constraints

- At most two sentences, each at most 60 characters after substitution (rule 1). A name that would break that is
  replaced by a generic noun; a sentence that still does not fit is skipped, never cut.
- Counts up to twelve are words, above that digits (rule 2): use the existing `count()`.
- An estimate says "about" and is said only when its source gave one; a missing or unusable fact drops its clause and
  is never drawn as zero, NaN or a dash (rule 3).
- `stale` is past tense with its age, and the second sentence names the source (rule 4). `unavailable`, `unknown` and
  `loading` have their own output and never the live wording (rules 5 to 7).
- The same input always gives the same strings: `compose` reads no clock (`opts.now`) and nothing random.
- No app writes sentence text: every word is in `PHRASES`, which stays frozen, and every sentence template ends in a
  full stop.
- A count that could not be read is never "none" or "nothing".
- `src/` is the source; `dist/` is written by `npm run build` and committed with the change. No new dependency, token,
  colour or class.
- Release rule (`AGENTS.md`): `version` rises in `tokens.json` and `package.json` together, with one `CHANGELOG.md`
  entry, newest first. `npm ci && npm test` before the PR, counts pasted.
- Not in this plan: any Pi Hub change. After the release: one sync PR to pi-hub, then one Pi Hub PR per page (Print lab,
  then Quick Print), each with A37's evidence (parent plan, Phase 3).

## Decisions this plan makes (for the owner's review)

The wording is the design. Every sentence is in the two tables below; change a cell here and the tests follow.

1. **What the lab page's sentence is about:** what the lab needs from the owner first, then what is on the printer,
   then what is under way. Rejected: the newest experiment's status (one of many, and not what the page is opened for).
2. **What Quick Print's sentence is about:** the one job the page has selected. With no job at all it says so.
   Rejected: a count of jobs (the page works on one at a time).
3. **Quick Print has fourteen statuses of its own**, not the hub's nineteen states: the hub maps its states onto them in
   its page PR, as `printer-reading.js` does for the printer. Proposed mapping (Pi Hub's to confirm): `draft`,
   `ready_to_slice` → `draft`; `queued` → `waiting`; `preparing`, `slicing`, `validating` → `slicing`; `sliced`;
   `needs_attention` → `attention`; `failed`; `stale` → `outdated`; `staging`, `staged`, `queued_in_bambuddy` → `ready`;
   `start_requested`, `start_accepted` → `starting`; `printing_confirmed` → `printing`; `outcome_uncertain` →
   `uncertain`; `finished`; `canceled`; no job → `none`.
4. **A stale Quick Print reading says only when it was read** ("{job} was last read 12 min ago."), not what the job was
   doing. Fourteen past-tense variants are fourteen more sentences to review for a state that lasts a refresh or two.
   The lab's stale sentence keeps its fact, because a sleeping Mac makes that state last hours.
5. **"The Mac hasn't answered since {time}."** reuses the printer's stale-source words for the lab's mirror, although
   the Mac pushes rather than answers: the same state gets the same words.

### Print lab (`page: "lab"`)

| State | Facts | Sentence one | Sentence two (first that exists and fits) |
|---|---|---|---|
| live | `asks` not a whole number | Couldn't read what the lab needs. | none |
| live | `asks` 1 / N | One experiment needs you. / {N} experiments need you. | {id} is on the printer. · One question is open. / {N} questions are open. |
| live | `asks` 0, `printing` | {id} is on the printer. | One question is open. / {N} questions are open. |
| live | `asks` 0, `under_way` 1 / N | One experiment is under way. / {N} experiments are under way. | the questions line |
| live | `asks` 0, `under_way` 0 | No experiment is under way. | the questions line |
| live | `asks` 0, `under_way` not a whole number | Nothing in the lab needs you. | the questions line |
| stale | `asks` 1 / N | One experiment needed you {age}. / {N} experiments needed you {age}. | The Mac hasn't answered since {time}. |
| stale | `asks` 0, `printing` | {id} was on the printer {age}. | the same |
| stale | `asks` 0, `under_way` 1 / N | One experiment was under way {age}. / {N} experiments were under way {age}. | the same |
| stale | `asks` 0, `under_way` 0 | No experiment was under way {age}. | the same |
| stale | `asks` or `under_way` not a whole number | The lab was last read {age}. | the same |
| unavailable | none | The lab isn't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | The lab wasn't read. |
| unknown | (no project synced yet) | The lab hasn't reported yet. | none |
| loading | | two skeleton lines, no text | |

`{id}` is the experiment's id ("E-028"); one longer than 16 characters is said as "An experiment". A blank id, or one
that is not text, means nothing is known to be printing: its clause is dropped.

### Quick Print (`page: "quick"`)

| State | `status` | Sentence one | Sentence two |
|---|---|---|---|
| live | `none` | No model is waiting in Quick Print. | none |
| live | `draft` | {job} hasn't been sliced. | none |
| live | `waiting` | {job} is waiting for the Mac. | `worker: "asleep"`: The Mac is asleep. · `worker: "none"`: The Mac hasn't asked for a slice yet. |
| live | `slicing` | {job} is being sliced. | none |
| live | `sliced` | {job} is sliced. | About {duration} to print. |
| live | `attention` | {job} needs a look before it prints. | none |
| live | `failed` | {job} failed. | none |
| live | `outdated` | {job}'s slice is out of date. | none |
| live | `ready` | {job} is ready to print. | About {duration} to print. |
| live | `starting` | {job} is starting. | none |
| live | `printing` | {job} is printing. | none |
| live | `uncertain` | {job} may or may not have started. | none |
| live | `finished` | {job} finished at {time}. / {job} finished. | none |
| live | `canceled` | {job} was canceled. | none |
| stale | a job | {job} was last read {age}. | {source} hasn't answered since {time}. |
| stale | `none` | Quick Print was last read {age}. | the same |
| unavailable | | Quick Print isn't answering. | none |
| unavailable | `unanswered: "Pi Hub"` | Pi Hub isn't answering. | Quick Print wasn't read. |
| unknown | (or a status the kit does not know) | Quick Print hasn't reported yet. | none |
| loading | | two skeleton lines, no text | |

`{job}` is the model's name when the sentence still fits in 60 characters, else "The model". `{time}` is said only for
a moment earlier today (the existing `earlierToday`).

## Review Focus

1. **An ask count that is not a count** (`"2"`, `NaN`, `-1`, `1.5`, missing): the lab says "Couldn't read what the lab
   needs.", never "No experiment is under way." (Task 1, step 1).
2. **A status the kit has never heard of** (the hub adds a state, or sends `null`): Quick Print says it hasn't reported
   yet, never a live sentence with a blank in it (Task 2, step 1).
3. **A name that will not fit** (an 80-character file name, an experiment id that is a sentence, a number, blank): the
   generic noun is said and the sentence keeps its subject (Tasks 1 and 2, step 1).
4. **An estimate that is not one** (`minutes` 0, negative, `NaN`, a string): no second sentence, never "About 0 min"
   (Task 2, step 1).
5. **A stale reading with no usable age** (`as_of` missing, in the future, or no `opts.now`): "earlier", never the
   present tense and never "now" (Tasks 1 and 2, step 1).

---

### Task 1: the lab's sentences

**Files:**
- Modify: `src/say.js` (header comment, `PHRASES`, a new `lab()`, a shared `silent()`, `compose`)
- Test: `tests/say.test.mjs`

**Interfaces:**
- Produces: `compose({ page: "lab", label, reading }, opts)` with
  `reading: { state, as_of? (ms), source? ("The Mac"), unanswered?, asks, printing? (experiment id), under_way?, questions? }`.
  `asks` is the number of lab asks the page drew under "Needs you here"; `under_way` is how many experiments are
  printing, ready, awaiting approval, approved or built; `questions` is how many questions are open.
- Produces, for Task 2: `silent(r, plain, notRead)` in `say.js`, returning the sentences for an `unavailable` reading:
  `[fill('unanswered', { who }), notRead]` when `text(r.unanswered)` is 1 to `NAME_MAX` characters, else `[plain]`.
- New `PHRASES` keys, exact text: `lab_asks_unreadable` "Couldn't read what the lab needs.", `lab_asks_one`
  "One experiment needs you.", `lab_asks_many` "{N} experiments need you.", `lab_printing` "{id} is on the printer.",
  `lab_under_way_one` "One experiment is under way.", `lab_under_way_many` "{N} experiments are under way.",
  `lab_none` "No experiment is under way.", `lab_quiet` "Nothing in the lab needs you.", `lab_question_one`
  "One question is open.", `lab_question_many` "{N} questions are open.", `lab_was_asks_one`
  "One experiment needed you {age}.", `lab_was_asks_many` "{N} experiments needed you {age}.", `lab_was_printing`
  "{id} was on the printer {age}.", `lab_was_under_way_one` "One experiment was under way {age}.",
  `lab_was_under_way_many` "{N} experiments were under way {age}.", `lab_was_none`
  "No experiment was under way {age}.", `lab_was_read` "The lab was last read {age}.", `experiment_generic`
  "An experiment", `lab_name` "lab". Unavailable, not-read and unknown reuse `unavailable`, `printer_not_read` and
  `unknown` with `{name}` = `lab_name`.

- [ ] **Step 1: Write the failing tests** in `tests/say.test.mjs`, after the printer's tests, with
  `const L = (reading, o = {}) => compose({ page: 'lab', label: 'Print lab', reading }, { now, clock, ago, ...o }).sentences;`

```js
test('lab: asks first, then the printer, then what is under way', () => {
  assert.deepEqual(L({ state: 'live', asks: 1, printing: 'E-028', questions: 2 }), ['One experiment needs you.', 'E-028 is on the printer.']);
  assert.deepEqual(L({ state: 'live', asks: 3, questions: 1 }), ['Three experiments need you.', 'One question is open.']);
  assert.deepEqual(L({ state: 'live', asks: 13 }), ['13 experiments need you.']);
  assert.deepEqual(L({ state: 'live', asks: 0, printing: 'E-028', questions: 2 }), ['E-028 is on the printer.', 'Two questions are open.']);
  assert.deepEqual(L({ state: 'live', asks: 0, under_way: 1 }), ['One experiment is under way.']);
  assert.deepEqual(L({ state: 'live', asks: 0, under_way: 4 }), ['Four experiments are under way.']);
  assert.deepEqual(L({ state: 'live', asks: 0, under_way: 0 }), ['No experiment is under way.']);
});
test('lab: a count that could not be read is never "none"', () => {
  for (const asks of ['2', NaN, -1, 1.5, undefined, null])
    assert.deepEqual(L({ state: 'live', asks, under_way: 0 }), ["Couldn't read what the lab needs."]);
  for (const under_way of ['2', NaN, -1, undefined])
    assert.deepEqual(L({ state: 'live', asks: 0, under_way }), ['Nothing in the lab needs you.']);
  for (const questions of ['2', NaN, 0, -1, undefined])
    assert.deepEqual(L({ state: 'live', asks: 0, under_way: 0, questions }), ['No experiment is under way.']);
});
test('lab: an id that will not fit is "An experiment"; one that is blank or not text is no print', () => {
  assert.deepEqual(L({ state: 'live', asks: 0, printing: 'E-028-ANCHOR-RETEST-LONG' }), ['An experiment is on the printer.']);
  assert.deepEqual(L({ state: 'stale', asks: 0, printing: 'E-028-ANCHOR-RETEST-LONG' }), ['An experiment was on the printer earlier.']);
  for (const printing of ['', '   ', undefined, null, 42, {}])
    assert.deepEqual(L({ state: 'live', asks: 0, under_way: 0, printing }), ['No experiment is under way.']);
});
test('lab: stale is past tense with its age and names the Mac', () => {
  const s = { state: 'stale', as_of: now - 720000, source: 'The Mac' };
  assert.deepEqual(L({ ...s, asks: 1 }), ['One experiment needed you 12 min ago.', "The Mac hasn't answered since 03:54."]);
  assert.equal(L({ ...s, asks: 2 })[0], 'Two experiments needed you 12 min ago.');
  assert.equal(L({ ...s, asks: 0, printing: 'E-028' })[0], 'E-028 was on the printer 12 min ago.');
  assert.equal(L({ ...s, asks: 0, under_way: 1 })[0], 'One experiment was under way 12 min ago.');
  assert.equal(L({ ...s, asks: 0, under_way: 12 })[0], 'Twelve experiments were under way 12 min ago.');
  assert.equal(L({ ...s, asks: 0, under_way: 0 })[0], 'No experiment was under way 12 min ago.');
  assert.equal(L({ ...s, asks: NaN })[0], 'The lab was last read 12 min ago.');
  assert.equal(L({ ...s, asks: 0 })[0], 'The lab was last read 12 min ago.');
  assert.deepEqual(L({ state: 'stale', asks: 1, as_of: now + 60000 }), ['One experiment needed you earlier.']);
  assert.deepEqual(L({ state: 'stale', asks: 1, as_of: now - 720000 }, { now: undefined }), ['One experiment needed you earlier.']);
  assert.deepEqual(L({ state: 'stale', asks: 1, as_of: now - 3 * 86400000, source: 'The Mac' }, { ago: () => '3 days ago' }), ['One experiment needed you 3 days ago.']);
});
test('lab: unavailable, unknown, loading', () => {
  assert.deepEqual(L({ state: 'unavailable', asks: 1 }), ["The lab isn't answering."]);
  assert.deepEqual(L({ state: 'unavailable', unanswered: 'Pi Hub', asks: 1 }), ["Pi Hub isn't answering.", "The lab wasn't read."]);
  assert.deepEqual(L({ state: 'unavailable', unanswered: 'A source with a very long name' }), ["The lab isn't answering."]);
  assert.deepEqual(L({ state: 'unknown', asks: 1 }), ["The lab hasn't reported yet."]);
  for (const reading of [undefined, null, {}, { state: 'fine', asks: 1 }, 'live']) assert.deepEqual(L(reading), ["The lab hasn't reported yet."]);
  assert.deepEqual(compose({ page: 'lab', label: 'Print lab', reading: { state: 'loading' } }), { label: 'Print lab', sentences: [], loading: true });
});
```

  Also extend the existing test `'every sentence is at most 60 characters, and the same input gives the same string'`
  to run every lab reading above twice and assert each sentence is 1 to 60 characters and both runs are deep-equal; and
  add `experiment_generic` and `lab_name` to the names that test `'PHRASES is frozen and every sentence template ends
  in a full stop'` already exempts.

- [ ] **Step 2: Run them and see them fail**

Run: `node scripts/build.mjs && node --test tests/say.test.mjs`
Expected: the five `lab:` tests FAIL (`[]` where sentences are expected); every earlier test passes.

- [ ] **Step 3: Implement** in `src/say.js`: the `PHRASES` keys above; `silent(r, plain, notRead)`, with the printer's
  `unavailable` branch rewritten to call it (no change to what it returns); `lab(reading, o) → string[]` following the
  table's rows top to bottom; and a `page === 'lab'` branch in `compose` shaped like the printer's (loading first). Use
  `whole()`, `count()`, `ageOf()`, `earlierToday()` and `firstFit()` as they are; a stale first sentence tries the real
  age, then `age_unknown`, as the printer's does. Document the `lab` input in the header comment beside `printer`.

- [ ] **Step 4: Run the tests and see them pass**

Run: `node scripts/build.mjs && node --test tests/say.test.mjs`
Expected: all pass, 0 fail.

- [ ] **Step 5: Commit**

```bash
git add src/say.js dist/say.js tests/say.test.mjs
git commit -m "say.js: the Print lab page's sentences"
```

### Task 2: Quick Print's sentences

**Files:**
- Modify: `src/say.js` (header comment, `PHRASES`, a new `quick()`, `compose`)
- Test: `tests/say.test.mjs`

**Interfaces:**
- Consumes: `silent(r, plain, notRead)` from Task 1.
- Produces: `compose({ page: "quick", label, reading }, opts)` with
  `reading: { state, as_of? (ms), source?, unanswered?, status, job?, minutes?, finished_at? (ms), worker? ("asleep" | "none") }`
  and `status` one of `none`, `draft`, `waiting`, `slicing`, `sliced`, `attention`, `failed`, `outdated`, `ready`,
  `starting`, `printing`, `uncertain`, `finished`, `canceled`.
- New `PHRASES` keys, exact text: `quick_none` "No model is waiting in Quick Print.", `quick_draft`
  "{job} hasn't been sliced.", `quick_waiting` "{job} is waiting for the Mac.", `quick_slicing`
  "{job} is being sliced.", `quick_sliced` "{job} is sliced.", `quick_attention`
  "{job} needs a look before it prints.", `quick_failed` "{job} failed.", `quick_outdated`
  "{job}'s slice is out of date.", `quick_ready` "{job} is ready to print.", `quick_starting` "{job} is starting.",
  `quick_printing` "{job} is printing.", `quick_uncertain` "{job} may or may not have started.", `quick_finished_at`
  "{job} finished at {time}.", `quick_finished` "{job} finished.", `quick_canceled` "{job} was canceled.",
  `quick_to_print` "About {left} to print.", `mac_asleep` "The Mac is asleep.", `mac_not_asked`
  "The Mac hasn't asked for a slice yet.", `quick_was_read` "{job} was last read {age}.", `quick_unavailable`
  "Quick Print isn't answering.", `quick_unknown` "Quick Print hasn't reported yet.", `model_generic` "The model",
  `quick_name` "Quick Print". Not-read reuses `not_read` with `{name}` = `quick_name`; stale with `status: "none"`
  fills `quick_was_read` with `{job}` = `quick_name`.

- [ ] **Step 1: Write the failing tests**, with
  `const Q = (reading, o = {}) => compose({ page: 'quick', label: 'Quick Print', reading }, { now, clock, ago, ...o }).sentences;`

```js
test('quick: one sentence per status', () => {
  const q = status => Q({ state: 'live', status, job: 'Clip' });
  assert.deepEqual(Q({ state: 'live', status: 'none' }), ['No model is waiting in Quick Print.']);
  assert.deepEqual(q('draft'), ["Clip hasn't been sliced."]);
  assert.deepEqual(q('waiting'), ['Clip is waiting for the Mac.']);
  assert.deepEqual(q('slicing'), ['Clip is being sliced.']);
  assert.deepEqual(q('sliced'), ['Clip is sliced.']);
  assert.deepEqual(q('attention'), ['Clip needs a look before it prints.']);
  assert.deepEqual(q('failed'), ['Clip failed.']);
  assert.deepEqual(q('outdated'), ["Clip's slice is out of date."]);
  assert.deepEqual(q('ready'), ['Clip is ready to print.']);
  assert.deepEqual(q('starting'), ['Clip is starting.']);
  assert.deepEqual(q('printing'), ['Clip is printing.']);
  assert.deepEqual(q('uncertain'), ['Clip may or may not have started.']);
  assert.deepEqual(q('finished'), ['Clip finished.']);
  assert.deepEqual(q('canceled'), ['Clip was canceled.']);
});
test('quick: the second sentence is the estimate, or why the slice waits', () => {
  assert.deepEqual(Q({ state: 'live', status: 'sliced', job: 'Clip', minutes: 84 }), ['Clip is sliced.', 'About 1 h 24 min to print.']);
  assert.deepEqual(Q({ state: 'live', status: 'ready', job: 'Clip', minutes: 24.4 }), ['Clip is ready to print.', 'About 24 min to print.']);
  for (const minutes of [0, -5, NaN, '84', null, undefined, 0.2])
    assert.deepEqual(Q({ state: 'live', status: 'sliced', job: 'Clip', minutes }), ['Clip is sliced.']);
  assert.deepEqual(Q({ state: 'live', status: 'printing', job: 'Clip', minutes: 84 }), ['Clip is printing.']);
  assert.deepEqual(Q({ state: 'live', status: 'waiting', job: 'Clip', worker: 'asleep' }), ['Clip is waiting for the Mac.', 'The Mac is asleep.']);
  assert.deepEqual(Q({ state: 'live', status: 'waiting', job: 'Clip', worker: 'none' }), ['Clip is waiting for the Mac.', "The Mac hasn't asked for a slice yet."]);
  for (const worker of ['idle', 'busy', undefined, 7])
    assert.deepEqual(Q({ state: 'live', status: 'waiting', job: 'Clip', worker }), ['Clip is waiting for the Mac.']);
  assert.deepEqual(Q({ state: 'live', status: 'sliced', job: 'Clip', worker: 'asleep' }), ['Clip is sliced.']);
  assert.deepEqual(Q({ state: 'live', status: 'finished', job: 'Clip', finished_at: now - 60000 }), ['Clip finished at 04:05.']);
  assert.deepEqual(Q({ state: 'live', status: 'finished', job: 'Clip', finished_at: now - 3 * 86400000 }), ['Clip finished.']);
});
test('quick: a name that will not fit, or is not text, is "The model"', () => {
  const long = 'Rift10 pair70 clean x2d with hbs and a much longer name than fits';
  for (const job of [long, '', '   ', 42, null, undefined]) {
    assert.deepEqual(Q({ state: 'live', status: 'attention', job }), ['The model needs a look before it prints.']);
    assert.deepEqual(Q({ state: 'live', status: 'outdated', job }), ["The model's slice is out of date."]);
  }
  assert.deepEqual(Q({ state: 'live', status: 'finished', job: long, finished_at: now - 60000 }), ['The model finished at 04:05.']);
});
test('quick: a status the kit does not know is "not reported", never a live sentence', () => {
  for (const status of ['queued_in_bambuddy', 'toString', '', null, undefined, 3])
    assert.deepEqual(Q({ state: 'live', status, job: 'Clip' }), ["Quick Print hasn't reported yet."]);
  for (const reading of [undefined, null, {}, 'live', { state: 'fine', status: 'sliced', job: 'Clip' }]) assert.deepEqual(Q(reading), ["Quick Print hasn't reported yet."]);
});
test('quick: stale says when it was read, never what it is doing', () => {
  const s = { state: 'stale', as_of: now - 720000, source: 'Pi Hub' };
  assert.deepEqual(Q({ ...s, status: 'slicing', job: 'Clip' }), ['Clip was last read 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(Q({ ...s, status: 'none' }), ['Quick Print was last read 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(Q({ state: 'stale', status: 'sliced', job: 'Clip', minutes: 84 }), ['Clip was last read earlier.']);
  assert.deepEqual(Q({ state: 'stale', status: 'sliced', job: 'Clip', as_of: now + 60000 }), ['Clip was last read earlier.']);
  assert.deepEqual(Q({ state: 'stale', status: 'nonsense', job: 'Clip', as_of: now - 720000 }), ["Quick Print hasn't reported yet."]);
});
test('quick: unavailable, unknown, loading', () => {
  assert.deepEqual(Q({ state: 'unavailable', status: 'sliced', job: 'Clip' }), ["Quick Print isn't answering."]);
  assert.deepEqual(Q({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "Quick Print wasn't read."]);
  assert.deepEqual(Q({ state: 'unknown', status: 'sliced', job: 'Clip' }), ["Quick Print hasn't reported yet."]);
  assert.deepEqual(compose({ page: 'quick', label: 'Quick Print', reading: { state: 'loading' } }), { label: 'Quick Print', sentences: [], loading: true });
});
```

  Extend the 60-character and determinism test with every Quick Print reading above, and add `model_generic` and
  `quick_name` to the full-stop test's exemptions.

- [ ] **Step 2: Run them and see them fail**

Run: `node scripts/build.mjs && node --test tests/say.test.mjs`
Expected: the six `quick:` tests FAIL; every other test passes.

- [ ] **Step 3: Implement** `quick(reading, o) → string[]` and its `compose` branch. A lookup from status to phrase key
  made with `Object.hasOwn` (so `"toString"` is not a status); `{job}` is tried with the model's name, then
  `model_generic`, through `firstFit`. The estimate uses the existing `duration()`. Document the `quick` input and its
  fourteen statuses in the header comment.

- [ ] **Step 4: Run the tests and see them pass**

Run: `node scripts/build.mjs && node --test tests/say.test.mjs`
Expected: all pass, 0 fail.

- [ ] **Step 5: Commit**

```bash
git add src/say.js dist/say.js tests/say.test.mjs
git commit -m "say.js: the Quick Print page's sentences"
```

### Task 3: the demo shows every sentence

**Files:**
- Modify: `demo/say.html`
- Test: `tests/say-dom.test.mjs`

**Interfaces:**
- Consumes: `compose` for `printer`, `home`, `lab` and `quick`.
- Produces: a section `<section class="ui-section" aria-labelledby="every">` with the heading "Every sentence" and one
  table (`id="sentences"`), columns Page, State, Sentences, drawn by the page's script from a list of sample readings
  with the demo's fixed clock. One row per row of this plan's two tables, plus the printer's and Home's states. The
  table uses the kit's existing table part as `demo/index.html` draws it, inside a wrapper that scrolls sideways on a
  narrow screen; no new class in `src/`.

- [ ] **Step 1: Write the failing test** in `tests/say-dom.test.mjs`: open `demo/say.html`; assert `#sentences tbody tr`
  has at least 30 rows; that the rows whose first cell is "Print lab" include one whose third cell is exactly
  `One experiment needs you. E-028 is on the printer.` and those for "Quick Print" include `Clip is sliced. About 1 h
  24 min to print.`; that no third cell is empty except rows whose State is "loading"; that no sentence in the table is
  longer than 60 characters; and that `document.documentElement.scrollWidth <= innerWidth` at 320 px wide.

- [ ] **Step 2: Run it and see it fail**

Run: `node scripts/build.mjs && node --test tests/say-dom.test.mjs`
Expected: FAIL, `#sentences` not found.

- [ ] **Step 3: Add the section and its script** to `demo/say.html`, text set with `textContent` only.

- [ ] **Step 4: Run the page's checks**

Run: `node scripts/build.mjs && node --test tests/say-dom.test.mjs tests/demo-a11y.test.mjs`
Expected: all pass, 0 fail (axe has no violation on `say.html`).

- [ ] **Step 5: Redraw the screenshots and look at them**

Run: `npm run screens`
Expected: the four `demo/screens/say-*.png` images change and nothing else does. Open the phone and laptop images in light and dark and confirm
the table reads and nothing overflows.

- [ ] **Step 6: Commit**

```bash
git add demo/say.html tests/say-dom.test.mjs
git add -u
git commit -m "demo: every sentence the kit can say, in one table"
```

### Task 4: release 2.40.0

**Files:**
- Modify: `tokens.json`, `package.json` (and `package-lock.json`'s own version), `CHANGELOG.md`, `DESIGN.md`,
  `docs/superpowers/plans/2026-11-27-kit-owed.md`, `dist/` (rebuilt)

- [ ] **Step 1:** `version` to `2.40.0` in `tokens.json` and `package.json`. Add the `CHANGELOG.md` entry above 2.39.1:
  `## 2.40.0 — skippable`, saying that `ApplianceSay.compose` now knows `page: "lab"` and `page: "quick"`, each
  reading's shape in one line, that a page which does not call them is unchanged, and pointing here.
- [ ] **Step 2:** In `DESIGN.md`, where the spoken readout is described (the paragraph that names `ui-say` and A37), add
  one sentence: the pages `compose` knows are Home, Printer, Print lab and Quick Print, and a page it does not know
  keeps its title. Tick K3a in the kit-owed plan with this release's number.
- [ ] **Step 3: Run everything**

Run: `npm ci && npm test`
Expected: 0 fail; record the pass count. `git status` shows only `dist/` files this change rebuilt.

Run: `npm run literals`
Expected: matches the baseline (no CSS was added).

- [ ] **Step 4: Commit and open the PR**

```bash
git add -A
git commit -m "Kit 2.40.0: the Workshop sentences (Print lab, Quick Print)"
```

  The PR body carries: the two sentence tables from this plan as the code now says them (copied from the demo's table,
  not from this file); the `npm test` counts; the requirement it implements (spec S2 "Other pages", rules 1 to 7; A37
  R1, R2; coverage: full for the kit half of Print lab and Quick Print, none for Pi Hub's pages); and what was not
  checked (no real device, no VoiceOver, no Pi Hub page draws these yet).

## After this plan (not built here)

1. `node scripts/sync.mjs ~/dev/pi-hub --dir hub/static/ui --dry-run`, then the sync PR.
2. Pi Hub, Print lab page: map `workshop_summary` (or the page's own data) to the lab reading, with a failed-source
   test; then Quick Print, mapping `STATES` as in Decision 3. One PR each, A37's evidence in each.
3. K3b (Household) gets its own step plan.

## Not verified at the time of writing

- That Pi Hub's lab page has, in the browser, the number of asks it drew and the experiment on the printer as separate
  values: `workshop_summary` has `needs` and `active` (capped at six each), and the page reads `/api/lab/<project>`
  itself. The cap matters to the count: Pi Hub's PR must pass the uncapped number or say it could not be read.
