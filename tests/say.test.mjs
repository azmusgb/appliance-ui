// say.js (2.32.0, Pi Hub A37; spec 2026-11-25-spoken-readout-design S2): a page's reading as one or two sentences.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// package.json is "type": "module", so require() would load the classic script as ESM; run it with a CommonJS-style module.
const mod = { exports: {} };
new Function('module', fs.readFileSync(path.join(root, 'dist/say.js'), 'utf8'))(mod);
const { compose, count, duration, PHRASES } = mod.exports;

// A fixed clock: 26 Nov 2026 04:06 UTC. `clock` reads UTC so the expected times don't depend on the machine's zone.
const now = Date.UTC(2026, 10, 26, 4, 6);
const clock = ms => new Date(ms).toISOString().slice(11, 16);
const ago = s => Math.round(s / 60) + ' min ago';
const P = (reading, o = {}) => compose({ page: 'printer', label: 'Printer', reading }, { now, clock, ago, ...o }).sentences;

const fixtures = [
  { state: 'live', status: 'printing', percent: 45.4, job: 'Rift10 pair70', left_min: 684, done_at: now + 684 * 60000 },
  { state: 'live', status: 'printing', percent: 45, job: 'Rift10 pair70 clean x2d with hbs and a much longer name' },
  { state: 'live', status: 'printing', percent: 45, job: 'Clip', left_min: 24 },
  { state: 'live', status: 'printing', percent: 45, job: 'Clip', done_at: now + 60000 },
  { state: 'live', status: 'paused', percent: 12 },
  { state: 'live', status: 'failed', percent: 80 },
  { state: 'live', status: 'idle', finished_at: now - 3600000 },
  { state: 'live', status: 'finished', job: 'A job whose name is long enough to push the sentence past sixty', finished_at: now - 60000, plate_ask: true },
  { state: 'stale', status: 'printing', percent: 45, job: 'A job whose name is long enough to push the sentence past sixty', as_of: now - 720000, source: 'Bambuddy' },
  { state: 'stale', status: 'paused', percent: 45, as_of: now - 720000, source: 'A source with a very long name indeed, far too long to fit' },
  { state: 'unavailable' }, { state: 'unknown' }, { state: 'loading' },
];

test('printing with both estimates', () => assert.deepEqual(
  P(fixtures[0]),
  ['The X2D is 45% through Rift10 pair70.', 'About 11 h 24 min left, done around 15:30.']));

test('printing with one estimate says only that one', () => {
  assert.deepEqual(P(fixtures[2]), ['The X2D is 45% through Clip.', 'About 24 min left.']);
  assert.deepEqual(P(fixtures[3]), ['The X2D is 45% through Clip.', 'Done around 04:07.']);
});

test('long job: a name that would pass 60 characters becomes "its print"', () => assert.equal(
  P(fixtures[1])[0], 'The X2D is 45% through its print.'));

test('a missing or blank job is "its print"', () => {
  for (const job of [undefined, '', '   ', 42, null])
    assert.equal(P({ state: 'live', status: 'printing', percent: 45, job })[0], 'The X2D is 45% through its print.');
});

test('bad percent: the clause is dropped, never NaN% or 0%', () => {
  for (const percent of [NaN, null, -3, 140, '45', undefined, Infinity])
    assert.equal(P({ state: 'live', status: 'printing', percent, job: 'Clip' })[0], 'The X2D is printing Clip.');
  assert.deepEqual(P({ state: 'live', status: 'paused', percent: NaN }), ['The X2D is paused.']);
  assert.deepEqual(P({ state: 'live', status: 'failed', percent: 80 }), ['The X2D stopped at 80%.']);
  assert.equal(P({ state: 'live', status: 'printing', percent: 0, job: 'Clip' })[0], 'The X2D is 0% through Clip.');
});

test('past eta: a finish time that has passed is not an estimate', () => assert.deepEqual(
  P({ state: 'live', status: 'printing', percent: 99, job: 'Clip', done_at: now - 60000 }), ['The X2D is 99% through Clip.']));

test('paused, failed, idle, finished', () => {
  assert.deepEqual(P({ state: 'live', status: 'paused', percent: 12 }), ['The X2D is paused at 12%.']);
  assert.deepEqual(P({ state: 'live', status: 'failed' }), ['The X2D stopped.']);
  assert.deepEqual(P({ state: 'live', status: 'idle', finished_at: now - 3600000 }), ['The X2D is idle.', 'Its last print finished at 03:06.']);
  assert.deepEqual(P({ state: 'live', status: 'idle', finished_at: now - 3 * 86400000 }), ['The X2D is idle.']);
  assert.deepEqual(P({ state: 'live', status: 'idle' }), ['The X2D is idle.']);
  assert.deepEqual(P({ state: 'live', status: 'finished', job: 'Clip', finished_at: now - 60000, plate_ask: true }),
    ['The X2D finished Clip at 04:05.', 'Clear the plate.']);
  assert.deepEqual(P({ state: 'live', status: 'finished', job: 'Clip' }), ['The X2D finished Clip.']);
  assert.deepEqual(P({ state: 'live', status: 'finished', job: 'Clip', plate_ask: 'yes' }), ['The X2D finished Clip.']);
});

test('the reading may name the printer', () => assert.deepEqual(
  P({ state: 'live', status: 'idle', name: 'H2S' }), ['The H2S is idle.']));

test('stale is past tense, with its age and source', () => assert.deepEqual(
  P({ state: 'stale', status: 'printing', percent: 45, job: 'Clip', as_of: now - 720000, source: 'Bambuddy' }),
  ['The X2D was 45% through Clip 12 min ago.', "Bambuddy hasn't answered since 03:54."]));

test('stale never uses the present tense, whatever the status', () => {
  for (const [status, word] of [['idle', 'idle'], ['paused', 'paused'], ['finished', 'finished'], ['failed', 'stopped'], ['printing', 'printing']])
    assert.deepEqual(P({ state: 'stale', status, as_of: now - 720000 }), [`The X2D was ${word} 12 min ago.`]);
  assert.deepEqual(P({ state: 'stale', as_of: now - 720000 }), ["The X2D hasn't reported yet."]);
});

test('stale without age says "earlier", never "now"', () => {
  assert.deepEqual(P({ state: 'stale', status: 'idle' }, { ago: undefined }), ['The X2D was idle earlier.']);
  assert.deepEqual(P({ state: 'stale', status: 'idle' }), ['The X2D was idle earlier.']);
  assert.deepEqual(P({ state: 'stale', status: 'idle', as_of: now - 720000 }, { ago: () => null }), ['The X2D was idle earlier.']);
  assert.deepEqual(P({ state: 'stale', status: 'idle', as_of: 'yesterday' }), ['The X2D was idle earlier.']);
});

test('unavailable, unknown, loading', () => {
  assert.deepEqual(P({ state: 'unavailable' }), ["The X2D isn't answering."]);
  assert.deepEqual(P({ state: 'unknown' }), ["The X2D hasn't reported yet."]);
  assert.deepEqual(P({ state: 'live' }), ["The X2D hasn't reported yet."]);
  assert.deepEqual(P({ state: 'live', status: 'melting' }), ["The X2D hasn't reported yet."]);
  assert.deepEqual(P({ state: 'sideways', status: 'idle' }), ["The X2D hasn't reported yet."]);
  assert.deepEqual(compose({ page: 'printer', label: 'Printer', reading: { state: 'loading' } }, { now }),
    { label: 'Printer', sentences: [], loading: true });
});

test('empty input never throws: an unknown page is empty, a printer with no reading is unknown', () => {
  assert.deepEqual(compose(undefined, { now }), { label: '', sentences: [], loading: false });
  assert.deepEqual(compose({}, { now }), { label: '', sentences: [], loading: false });
  assert.deepEqual(compose({ page: 'nope', label: 'X' }), { label: 'X', sentences: [], loading: false });
  assert.deepEqual(compose({ page: 'printer' }).sentences, ["The X2D hasn't reported yet."]);
  assert.deepEqual(compose({ page: 'printer', reading: null }, null).sentences, ["The X2D hasn't reported yet."]);
});

test('every sentence is at most 60 characters, and the same input gives the same string', () => {
  for (const [say, list] of [[P, fixtures], [L, labFixtures], [Q, quickFixtures], [M, moviesFixtures], [A, papersFixtures], [T, listsFixtures], [D, drivesFixtures], [G, lightsFixtures], [N, internetFixtures], [W, weatherFixtures], [S, healthFixtures], [B, backupsFixtures], [V, versionsFixtures], [E, alertsFixtures], [U, automationsFixtures], [C, missionsFixtures]]) for (const f of list) {
    const a = say(f), b = say(f);
    assert.deepEqual(a, b);
    assert.ok(a.length <= 2, JSON.stringify(a));
    for (const s of a) assert.ok(s.length >= 1 && s.length <= 60, `${s.length}: ${s}`);
  }
});

test('count and duration', () => {
  assert.deepEqual([1, 2, 12, 13, 100, 0, 1.5, -1, NaN, '3'].map(count), ['One', 'Two', 'Twelve', '13', '100', '', '', '', '', '']);
  assert.deepEqual([24, 60, 684, 59.6, 0, NaN, -5, '24'].map(duration), ['24 min', '1 h', '11 h 24 min', '1 h', '', '', '', '']);
});

test('PHRASES is frozen and every sentence template ends in a full stop', () => {
  assert.ok(Object.isFrozen(PHRASES));
  for (const [k, v] of Object.entries(PHRASES)) if (!['job_generic', 'name_generic', 'age_unknown', 'age_moment', 'experiment_generic', 'lab_name', 'model_generic', 'quick_name', 'title_generic', 'plex_name', 'paperless_name', 'thing_one', 'thing_many', 'lists_name', 'drives_name', 'homebridge_name', 'net_name', 'weather_name', 'pi_name', 'health_name', 'backrest_name', 'backups_name', 'versions_name', 'alerts_name', 'automations_name', 'missions_name'].includes(k)) assert.ok(v.endsWith('.'), k);
});

// ---- Print lab (kit-owed K3a; plan 2026-11-30-k3a-workshop-sentences) ----
const L = (reading, o = {}) => compose({ page: 'lab', label: 'Print lab', reading }, { now, clock, ago, ...o }).sentences;
const staleLab = { state: 'stale', as_of: now - 720000, source: 'The Mac' };
const labFixtures = [
  { state: 'live', asks: 1, printing: 'E-028', questions: 2 }, { state: 'live', asks: 3, questions: 1 }, { state: 'live', asks: 13 },
  { state: 'live', asks: 0, printing: 'E-028', questions: 2 }, { state: 'live', asks: 0, under_way: 1 }, { state: 'live', asks: 0, under_way: 4 },
  { state: 'live', asks: 0, under_way: 0, questions: 40 }, { state: 'live', asks: 'x' }, { state: 'live', asks: 0 },
  { state: 'live', asks: 4000, printing: 'E-028-ANCHOR-RETEST-LONG', questions: 4000 },
  { ...staleLab, asks: 1 }, { ...staleLab, asks: 4000 }, { ...staleLab, asks: 0, printing: 'E-028-ANCHOR-RETEST-LONG' },
  { ...staleLab, asks: 0, under_way: 4000 }, { ...staleLab, asks: 0, under_way: 0 }, { ...staleLab, asks: NaN },
  { state: 'unavailable' }, { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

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
  const s = staleLab;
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

// ---- Quick Print (kit-owed K3a) ----
const Q = (reading, o = {}) => compose({ page: 'quick', label: 'Quick Print', reading }, { now, clock, ago, ...o }).sentences;
const QUICK_STATUSES = ['none', 'draft', 'waiting', 'slicing', 'sliced', 'attention', 'failed', 'outdated', 'ready', 'starting', 'printing', 'uncertain', 'finished', 'canceled'];
const longJob = 'Rift10 pair70 clean x2d with hbs and a much longer name than fits';
const quickFixtures = [
  ...QUICK_STATUSES.flatMap(status => [
    { state: 'live', status, job: 'Clip', minutes: 84, worker: 'asleep', finished_at: now - 60000 },
    { state: 'live', status, job: longJob, minutes: 6000, worker: 'none', finished_at: now - 60000 },
    { state: 'stale', status, job: longJob, as_of: now - 720000, source: 'Pi Hub' },
  ]),
  { state: 'unavailable' }, { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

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
  for (const job of [longJob, '', '   ', 42, null, undefined]) {
    assert.deepEqual(Q({ state: 'live', status: 'attention', job }), ['The model needs a look before it prints.']);
    assert.deepEqual(Q({ state: 'live', status: 'outdated', job }), ["The model's slice is out of date."]);
  }
  assert.deepEqual(Q({ state: 'live', status: 'finished', job: longJob, finished_at: now - 60000 }), ['The model finished at 04:05.']);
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

// ---- Movies (kit-owed K3b; plan 2026-11-30-k3b-household-sentences) ----
const M = (reading, o = {}) => compose({ page: 'movies', label: 'Movies', reading }, { now, clock, ago, ...o }).sentences;
const longTitle = 'The Assassination of Jesse James by the Coward Robert Ford';
const stalePlex = { state: 'stale', as_of: now - 720000, source: 'Plex' };
const moviesFixtures = [
  { state: 'live', playing: 1, title: 'Dune', device: 'Living Room TV', movies: 312 }, { state: 'live', playing: 2, title: 'Dune', device: 'Apple TV', movies: 312 },
  { state: 'live', playing: 3, title: 'Dune' }, { state: 'live', playing: 0, movies: 312 }, { state: 'live', playing: 0, movies: 1 }, { state: 'live', playing: 0 },
  { state: 'live', playing: 4000, title: longTitle, device: longTitle, movies: 4000000 }, { state: 'live', playing: 1 }, { state: 'live', playing: NaN },
  { ...stalePlex, playing: 1, title: 'Dune', device: 'Apple TV' }, { ...stalePlex, playing: 4000, title: longTitle }, { ...stalePlex, playing: 0 }, { ...stalePlex, playing: NaN },
  { state: 'unavailable' }, { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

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

// ---- Papers (kit-owed K3b; plan 2026-11-30-k3b-household-sentences) ----
const A = (reading, o = {}) => compose({ page: 'papers', label: 'Papers', reading }, { now, clock, ago, ...o }).sentences;
const papersFixtures = [
  { state: 'live', newest: 'Water bill March' }, { state: 'live', newest: longTitle + longTitle }, { state: 'live' }, { state: 'live', papers: 0 },
  { state: 'stale', as_of: now - 720000, source: 'Paperless' }, { state: 'stale' }, { state: 'unavailable' }, { state: 'unavailable', pc: 'asleep' },
  { state: 'unavailable', unanswered: 'Pi Hub', pc: 'asleep' }, { state: 'unknown' }, { state: 'loading' }, {},
];

test('papers: a title that ends its own sentence is not given a second full stop', () => {
  assert.deepEqual(A({ state: 'live', newest: 'Tax return.' }), ['Paperless is answering.', 'The newest paper is Tax return.']);
  assert.deepEqual(A({ state: 'live', newest: 'Is this it?' }), ['Paperless is answering.', 'The newest paper is Is this it?']);
  assert.deepEqual(A({ state: 'live', newest: 'Scan…' }), ['Paperless is answering.', 'The newest paper is Scan…']);
});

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

// ---- Lists (kit-owed K3b; plan 2026-11-30-k3b-household-sentences) ----
const T = (reading, o = {}) => compose({ page: 'lists', label: 'Lists', reading }, { now, clock, ago, ...o }).sentences;
const listsFixtures = [
  { state: 'live', buy: 12, todo: 3 }, { state: 'live', buy: 4000, todo: 4000, next_due: now + 600000 }, { state: 'live', buy: 1, todo: 0 }, { state: 'live', buy: 0, todo: 1 },
  { state: 'live', buy: 0, todo: 0, next_due: now + 600000 }, { state: 'live', buy: NaN, todo: 1 }, { state: 'stale', buy: 1, todo: 1, as_of: now - 720000, source: 'Pi Hub' },
  { state: 'stale' }, { state: 'unavailable' }, { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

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

// ---- Drives (kit-owed K3b; plan 2026-11-30-k3b-household-sentences) ----
const D = (reading, o = {}) => compose({ page: 'drives', label: 'Drives', reading }, { now, clock, ago, ...o }).sentences;
const ok = { state: 'live', drives: 2, failing: 0, wearing: 0, unreported: 0 };
const drivesFixtures = [
  ok, { ...ok, drives: 4000, failing: 4000, movies_drive: false }, { ...ok, drives: 4000, wearing: 4000, copy: 'never' }, { ...ok, drives: 4000, unreported: 4000, copy: 'skipped' },
  { ...ok, drives: 4000, copy: 'ok', copy_at: now - 3600000 }, { ...ok, drives: 0, copy: 'failed' }, { ...ok, drives: NaN }, { ...ok, copy: 'out_of_date' }, { ...ok, copy: 'running' },
  { ...ok, state: 'stale', as_of: now - 720000, source: 'Pi Hub' }, { state: 'stale' }, { state: 'unavailable' }, { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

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

// ---- Lights (kit-owed K3c; plan 2026-12-07-k3c-network-sentences) ----
const G = (reading, o = {}) => compose({ page: 'lights', label: 'Lights', reading }, { now, clock, ago, ...o }).sentences;
const lightsOk = { state: 'live', total: 10, on: 3, silent: 0 };
const lightsFixtures = [
  lightsOk, { state: 'live', total: 10, on: 1, silent: 0 }, { state: 'live', total: 10, on: 3, silent: 1 },
  { state: 'live', total: 8000, on: 4000, silent: 4000 }, { state: 'live', total: 10, on: 0, silent: 2 },
  { state: 'live', total: 2, on: 0, silent: 2 }, { state: 'live', total: 10, on: 0, silent: 0 },
  { state: 'live', total: 0, on: 0, silent: 0 }, { state: 'live', connected: false }, { state: 'live', total: 2, on: 2, silent: 1 },
  { state: 'live', total: NaN, on: 0, silent: 0 }, { state: 'stale', as_of: now - 720000, source: 'Homebridge' },
  { state: 'stale' }, { state: 'unavailable' }, { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

test('lights: devices on, silent counted apart, all off, empty, not connected', () => {
  assert.deepEqual(G({ state: 'live', total: 10, on: 3, silent: 0 }), ['Three devices are on.']);
  assert.deepEqual(G({ state: 'live', total: 10, on: 1, silent: 0 }), ['One device is on.']);
  assert.deepEqual(G({ state: 'live', total: 20, on: 14, silent: 0 }), ['14 devices are on.']);
  assert.deepEqual(G({ state: 'live', total: 10, on: 3, silent: 1 }), ['Three devices are on.', "One isn't answering."]);
  assert.deepEqual(G({ state: 'live', total: 10, on: 3, silent: 2 }), ['Three devices are on.', "Two aren't answering."]);
  assert.deepEqual(G({ state: 'live', total: 10, on: 0, silent: 1 }), ["One device isn't answering.", 'The rest are off.']);
  assert.deepEqual(G({ state: 'live', total: 10, on: 0, silent: 2 }), ["Two devices aren't answering.", 'The rest are off.']);
  assert.deepEqual(G({ state: 'live', total: 2, on: 0, silent: 2 }), ["Two devices aren't answering."]);
  assert.deepEqual(G({ state: 'live', total: 10, on: 0, silent: 0 }), ['All devices are off.']);
  assert.deepEqual(G({ state: 'live', total: 0, on: 0, silent: 0 }), ['Homebridge shows no devices.']);
  assert.deepEqual(G({ state: 'live', connected: false }), ["Homebridge isn't connected."]);
});
test('lights: unreadable or inconsistent counts never say "all off"', () => {
  for (const key of ['total', 'on', 'silent']) for (const bad of ['2', NaN, -1, 1.5, null, undefined])
    assert.deepEqual(G({ state: 'live', total: 4, on: 0, silent: 0, [key]: bad }), ["Couldn't read the devices."]);
  assert.deepEqual(G({ state: 'live', total: 2, on: 2, silent: 1 }), ["Couldn't read the devices."]);
  assert.deepEqual(G({ state: 'live', total: 2, on: 3, silent: 0 }), ["Couldn't read the devices."]);
});
test('lights: stale, unavailable, unknown, loading', () => {
  assert.deepEqual(G({ state: 'stale', total: 10, on: 3, silent: 0, as_of: now - 720000, source: 'Homebridge' }),
    ['Homebridge was last read 12 min ago.', "Homebridge hasn't answered since 03:54."]);
  assert.deepEqual(G({ state: 'stale' }), ['Homebridge was last read earlier.']);
  assert.deepEqual(G({ state: 'unavailable', total: 10, on: 3, silent: 0 }), ["Homebridge isn't answering."]);
  assert.deepEqual(G({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "Homebridge wasn't read."]);
  for (const reading of [{ state: 'unknown', total: 10, on: 0, silent: 0 }, undefined, {}, 'live'])
    assert.deepEqual(G(reading), ["Homebridge hasn't reported yet."]);
  assert.deepEqual(compose({ page: 'lights', label: 'Lights', reading: { state: 'loading' } }), { label: 'Lights', sentences: [], loading: true });
});

// ---- Internet (kit-owed K3c; plan 2026-12-07-k3c-network-sentences) ----
const N = (reading, o = {}) => compose({ page: 'internet', label: 'Internet', reading }, { now, clock, ago, ...o }).sentences;
const internetFixtures = [
  { state: 'live', status: 'ok', adguard: 'on' }, { state: 'live', status: 'ok', adguard: 'paused' },
  { state: 'live', status: 'ok', adguard: 'unavailable' }, { state: 'live', status: 'ok' },
  { state: 'live', status: 'slow', adguard: 'on' }, { state: 'live', status: 'slow', adguard: 'paused' },
  { state: 'live', status: 'slow', adguard: 'unavailable' }, { state: 'live', status: 'slow' },
  { state: 'live', status: 'down', adguard: 'on' }, { state: 'live', status: 'down', adguard: 'paused' },
  { state: 'live', status: 'down', adguard: 'unavailable' }, { state: 'live', status: 'down' },
  { state: 'live', status: 'weird' }, { state: 'stale', status: 'ok', as_of: now - 720000, source: 'Network monitor' },
  { state: 'stale', status: 'slow', as_of: now - 720000 }, { state: 'stale', status: 'down' },
  { state: 'stale', as_of: now - 720000, source: 'Pi Hub' }, { state: 'unavailable' },
  { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

test('internet: connection and ad blocking, starting from the spec sentence', () => {
  assert.deepEqual(N({ state: 'live', status: 'ok', adguard: 'on' }), ['The internet is fine and ad blocking is on.']);
  assert.deepEqual(N({ state: 'live', status: 'ok', adguard: 'paused' }), ['The internet is fine, but ad blocking is off.']);
  assert.deepEqual(N({ state: 'live', status: 'ok', adguard: 'unavailable' }), ['The internet is fine.', "AdGuard isn't answering."]);
  for (const adguard of [undefined, 'unknown', null, true, 'toString'])
    assert.deepEqual(N({ state: 'live', status: 'ok', adguard }), ['The internet is fine.']);
  assert.deepEqual(N({ state: 'live', status: 'slow', adguard: 'on' }), ['The internet is slow and ad blocking is on.']);
  assert.deepEqual(N({ state: 'live', status: 'slow', adguard: 'paused' }), ['The internet is slow, and ad blocking is off.']);
  assert.deepEqual(N({ state: 'live', status: 'slow', adguard: 'unavailable' }), ['The internet is slow.', "AdGuard isn't answering."]);
  assert.deepEqual(N({ state: 'live', status: 'slow' }), ['The internet is slow.']);
  assert.deepEqual(N({ state: 'live', status: 'down', adguard: 'on' }), ['The internet is down.']);
  assert.deepEqual(N({ state: 'live', status: 'down', adguard: 'paused' }), ['The internet is down.', 'Ad blocking is off.']);
  assert.deepEqual(N({ state: 'live', status: 'down', adguard: 'unavailable' }), ['The internet is down.', "AdGuard isn't answering."]);
  assert.deepEqual(N({ state: 'live', status: 'down' }), ['The internet is down.']);
  for (const status of [undefined, '', 'up', 'toString', null, 1])
    assert.deepEqual(N({ state: 'live', status, adguard: 'on' }), ["The internet hasn't reported yet."]);
});
test('internet: stale keeps the last status in past tense; unavailable, unknown, loading', () => {
  assert.deepEqual(N({ state: 'stale', status: 'ok', as_of: now - 720000, source: 'Network monitor' }),
    ['The internet was fine 12 min ago.', "Network monitor hasn't answered since 03:54."]);
  assert.deepEqual(N({ state: 'stale', status: 'slow', as_of: now - 720000 }), ['The internet was slow 12 min ago.']);
  assert.deepEqual(N({ state: 'stale', status: 'down' }), ['The internet was down earlier.']);
  assert.deepEqual(N({ state: 'stale', as_of: now - 720000, source: 'Pi Hub' }),
    ['The internet was last read 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(N({ state: 'unavailable', status: 'ok' }), ["Network checks aren't answering."]);
  assert.deepEqual(N({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "The internet wasn't read."]);
  for (const reading of [{ state: 'unknown', status: 'ok' }, undefined, {}, 'live'])
    assert.deepEqual(N(reading), ["The internet hasn't reported yet."]);
  assert.deepEqual(compose({ page: 'internet', label: 'Internet', reading: { state: 'loading' } }), { label: 'Internet', sentences: [], loading: true });
});

// ---- Weather (kit-owed K3c; plan 2026-12-07-k3c-network-sentences) ----
const W = (reading, o = {}) => compose({ page: 'weather', label: 'Weather', reading }, { now, clock, ago, ...o }).sentences;
const wx = { state: 'live', temp: 68, units: 'F', sky: 'Partly cloudy', high: 74, low: 52 };
const longAlert = 'Extreme Hazardous Tropical Cyclone Coastal Flooding Emergency';
const weatherFixtures = [
  wx, { ...wx, units: 'C', temp: 20, high: 23, low: 11, sky: 'Light rain' }, { state: 'live', temp: -4, sky: 'Snow' },
  { ...wx, sky: 'A condition description far too long to fit inside one sixty-character sentence' },
  { ...wx, alerts: 1, alert: 'Wind Advisory' }, { ...wx, alerts: 1, alert: longAlert }, { ...wx, alerts: 2, alert: 'Wind Advisory' },
  { ...wx, freeze_tonight: true, tonight_low: 28 }, { ...wx, freeze_tonight: true },
  { ...wx, rain: 'likely', rain_at: now + 600000 }, { ...wx, rain: 'likely' },
  { ...wx, rain: 'easing', rain_at: now + 600000 }, { ...wx, rain: 'continuing' },
  { state: 'live', place_set: false }, { state: 'live', temp: NaN },
  { state: 'stale', temp: 68, units: 'F', as_of: now - 720000, source: 'Open-Meteo' }, { state: 'stale', as_of: now - 720000, source: 'Open-Meteo' },
  { state: 'unavailable' }, { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

test('weather: temperature and sky, with warnings, freeze, rain, or high/low', () => {
  assert.deepEqual(W(wx), ["It's 68 °F, partly cloudy.", 'High 74 °F, low 52 °F.']);
  assert.deepEqual(W({ state: 'live', temp: 20.4, units: 'C', sky: 'Light rain.', high: 23, low: 11 }),
    ["It's 20 °C, light rain.", 'High 23 °C, low 11 °C.']);
  assert.deepEqual(W({ state: 'live', temp: 0, units: 'C', sky: 'Clear' }), ["It's 0 °C, clear."]);
  assert.deepEqual(W({ state: 'live', temp: 68, sky: 'Fog' }), ["It's 68°, fog."]);
  assert.deepEqual(W({ state: 'live', temp: 68, units: 'F', sky: 'x'.repeat(55) }), ["It's 68 °F."]);
  assert.deepEqual(W({ ...wx, alerts: 1, alert: 'Wind Advisory', freeze_tonight: true, rain: 'continuing' }),
    ["It's 68 °F, partly cloudy.", 'Wind Advisory is in effect.']);
  assert.deepEqual(W({ ...wx, alerts: 1, alert: longAlert }),
    ["It's 68 °F, partly cloudy.", 'One weather warning is in effect.']);
  assert.deepEqual(W({ ...wx, alerts: 2, alert: 'Wind Advisory' }),
    ["It's 68 °F, partly cloudy.", 'Two weather warnings are in effect.']);
  assert.deepEqual(W({ ...wx, freeze_tonight: true, tonight_low: 28, rain: 'continuing' }),
    ["It's 68 °F, partly cloudy.", 'Freezing tonight, down to 28 °F.']);
  assert.deepEqual(W({ ...wx, freeze_tonight: true }), ["It's 68 °F, partly cloudy.", 'Freezing tonight.']);
  assert.deepEqual(W({ ...wx, rain: 'likely', rain_at: now + 600000 }),
    ["It's 68 °F, partly cloudy.", 'Rain likely around 04:16.']);
  assert.deepEqual(W({ ...wx, rain: 'likely', rain_at: now - 60000 }),
    ["It's 68 °F, partly cloudy.", 'Rain likely later today.']);
  assert.deepEqual(W({ ...wx, rain: 'likely', rain_at: now + 3 * 86400000 }),
    ["It's 68 °F, partly cloudy.", 'Rain likely later today.']);
  assert.deepEqual(W({ ...wx, rain: 'easing', rain_at: now + 600000 }),
    ["It's 68 °F, partly cloudy.", 'Rain should ease around 04:16.']);
  assert.deepEqual(W({ ...wx, rain: 'easing', rain_at: now - 60000 }),
    ["It's 68 °F, partly cloudy.", 'High 74 °F, low 52 °F.']);
  assert.deepEqual(W({ ...wx, rain: 'continuing' }),
    ["It's 68 °F, partly cloudy.", 'Rain likely for the rest of the day.']);
  assert.deepEqual(W({ state: 'live', place_set: false }), ['No town is set for the weather.']);
});
test('weather: unusable temperature or bounds are never drawn as 0° or NaN', () => {
  for (const temp of [undefined, null, '68', NaN, Infinity, -200, 200])
    assert.deepEqual(W({ state: 'live', temp, units: 'F', sky: 'Clear', high: 74, low: 52 }), ["Couldn't read the weather."]);
  assert.deepEqual(W({ state: 'live', temp: 68, units: 'F', high: 74, low: NaN }), ["It's 68 °F."]);
});
test('weather: stale keeps the last temperature in past tense; unavailable, unknown, loading', () => {
  assert.deepEqual(W({ state: 'stale', temp: 68, units: 'F', as_of: now - 720000, source: 'Open-Meteo' }),
    ['It was 68 °F 12 min ago.', "Open-Meteo hasn't answered since 03:54."]);
  assert.deepEqual(W({ state: 'stale', as_of: now - 720000, source: 'Open-Meteo' }),
    ['The weather was last read 12 min ago.', "Open-Meteo hasn't answered since 03:54."]);
  assert.deepEqual(W({ state: 'stale', temp: 68, units: 'F' }), ['It was 68 °F earlier.']);
  assert.deepEqual(W({ state: 'unavailable', temp: 68 }), ["The weather isn't answering."]);
  assert.deepEqual(W({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "The weather wasn't read."]);
  for (const reading of [{ state: 'unknown', temp: 68 }, undefined, {}, 'live'])
    assert.deepEqual(W(reading), ["The weather hasn't reported yet."]);
  assert.deepEqual(compose({ page: 'weather', label: 'Weather', reading: { state: 'loading' } }), { label: 'Weather', sentences: [], loading: true });
});

// ---- Health (kit-owed K3d; plan 2026-12-07-k3d-system-sentences) ----
const S = (reading, o = {}) => compose({ page: 'health', label: 'Health', reading }, { now, clock, ago, ...o }).sentences;
const healthFixtures = [
  { state: 'live', temp: 71, slowed: 'earlier', slowed_at: now - 3600000 },
  { state: 'live', temp: 82, slowed: 'now', power: 'problem' },
  { state: 'live', temp: 71, slowed: 'earlier' },
  { state: 'live', temp: 58, power: 'problem', services_failed: 2 },
  { state: 'live', temp: 52, check_passed: true },
  { state: 'live', temp: 52, services_failed: 1, check_failed: 2 },
  { state: 'live', temp: 52, check_failed: 1 },
  { state: 'live', slowed: 'now' },
  { state: 'live', slowed: 'earlier', slowed_at: now - 3600000 },
  { state: 'live', power: 'problem' },
  { state: 'live', services_failed: 2, check_failed: 1 },
  { state: 'live', check_passed: true },
  { state: 'live' },
  { state: 'stale', temp: 71, as_of: now - 720000, source: 'Pi Hub' },
  { state: 'stale', as_of: now - 720000, source: 'Pi Hub' },
  { state: 'unavailable' }, { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

test('health: temperature, throttling, power, services and self-check', () => {
  // Spec starting point: "The Pi is at 71 °C and slowed itself at 5:47 PM."
  assert.deepEqual(S({ state: 'live', temp: 71.2, slowed: 'earlier', slowed_at: now - 3600000 }, { clock: () => '5:47 PM' }),
    ['The Pi is at 71 °C and slowed itself at 5:47 PM.']);
  assert.deepEqual(S({ state: 'live', temp: 71, slowed: 'earlier', slowed_at: now - 3600000 }),
    ['The Pi is at 71 °C and slowed itself at 03:06.']);
  assert.deepEqual(S({ state: 'live', temp: 71, slowed: 'earlier', slowed_at: now - 2 * 86400000 }),
    ['The Pi is at 71 °C and slowed itself earlier.']);
  assert.deepEqual(S({ state: 'live', temp: 82, slowed: 'now', power: 'problem', services_failed: 1 }),
    ['The Pi is at 82 °C and slowing itself.', 'It also has a power problem.']);
  assert.deepEqual(S({ state: 'live', temp: 58, power: 'problem', services_failed: 2 }),
    ['The Pi is at 58 °C with a power problem.', 'Two services have failed.']);
  assert.deepEqual(S({ state: 'live', temp: 52, services_failed: 1, check_failed: 2, check_passed: false }),
    ['The Pi is at 52 °C.', 'One service has failed.']);
  assert.deepEqual(S({ state: 'live', temp: 52, check_failed: 3 }),
    ['The Pi is at 52 °C.', 'Three self-checks failed.']);
  assert.deepEqual(S({ state: 'live', temp: 52, check_passed: true }),
    ['The Pi is at 52 °C.', 'The last self-check passed.']);
  assert.deepEqual(S({ state: 'live', temp: 52 }), ['The Pi is at 52 °C.']);
});
test('health: missing temperature still reports throttling, power, services or self-check; nothing usable is unreadable', () => {
  assert.deepEqual(S({ state: 'live', temp: NaN, slowed: 'now' }), ['The Pi is slowing itself.']);
  assert.deepEqual(S({ state: 'live', slowed: 'earlier', slowed_at: now - 3600000 }), ['The Pi slowed itself at 03:06.']);
  assert.deepEqual(S({ state: 'live', slowed: 'earlier' }), ['The Pi slowed itself earlier.']);
  assert.deepEqual(S({ state: 'live', power: 'problem', check_failed: 1 }), ['The Pi has a power problem.', 'One self-check failed.']);
  assert.deepEqual(S({ state: 'live', services_failed: 2, check_failed: 1 }), ['Two services have failed.', 'One self-check failed.']);
  assert.deepEqual(S({ state: 'live', check_failed: 1 }), ['One self-check failed.']);
  assert.deepEqual(S({ state: 'live', check_passed: true }), ['The last self-check passed.']);
  // Invalid failed counts prevent claiming the self-check passed, and out-of-range temps are ignored.
  assert.deepEqual(S({ state: 'live', temp: 52, services_failed: 'bad', check_passed: true }), ['The Pi is at 52 °C.']);
  for (const temp of [undefined, null, '52', NaN, Infinity, -50, 200])
    assert.deepEqual(S({ state: 'live', temp }), ["Couldn't read the Pi's health."]);
  // An over-long clock falls back to "earlier" without exceeding 60 chars.
  const longClock = () => 'half past five in the afternoon Eastern Time';
  assert.deepEqual(S({ state: 'live', temp: 71, slowed: 'earlier', slowed_at: now - 3600000 }, { clock: longClock }),
    ['The Pi is at 71 °C and slowed itself earlier.']);
});
test('health: stale keeps temperature in past tense; unavailable, unknown, loading', () => {
  assert.deepEqual(S({ state: 'stale', temp: 71, as_of: now - 720000, source: 'Pi Hub' }),
    ['The Pi was at 71 °C 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(S({ state: 'stale', as_of: now - 720000, source: 'Pi Hub' }),
    ['The Pi was last read 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(S({ state: 'stale', temp: 71 }), ['The Pi was at 71 °C earlier.']);
  assert.deepEqual(S({ state: 'unavailable', temp: 52 }), ["Health checks aren't answering."]);
  assert.deepEqual(S({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "The Pi's health wasn't read."]);
  for (const reading of [{ state: 'unknown', temp: 52 }, undefined, {}, 'live'])
    assert.deepEqual(S(reading), ["The Pi hasn't reported yet."]);
  assert.deepEqual(compose({ page: 'health', label: 'Health', reading: { state: 'loading' } }), { label: 'Health', sentences: [], loading: true });
});

// ---- Backups (kit-owed K3d; plan 2026-12-07-k3d-system-sentences) ----
const B = (reading, o = {}) => compose({ page: 'backups', label: 'Backups', reading }, { now, clock, ago, ...o }).sentences;
const backupsFixtures = [
  { state: 'live', repos: 2, behind: 0, last_at: now - 3600000 },
  { state: 'live', repos: 2, behind: 0 },
  { state: 'live', repos: 2, behind: 1, last_at: now - 3600000 },
  { state: 'live', repos: 2, behind: 2 },
  { state: 'live', repos: 2, behind: 2, never: 2 },
  { state: 'live', repos: 0, behind: 0 },
  { state: 'live', repos: null, behind: 0 },
  { state: 'stale', as_of: now - 720000, source: 'Backrest' },
  { state: 'unavailable' }, { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

test('backups: up to date, behind, never finished, none set up', () => {
  // Spec starting point: "The last backup finished at 3:02 AM."
  assert.deepEqual(B({ state: 'live', repos: 2, behind: 0, last_at: now - 3600000 }, { clock: () => '3:02 AM' }),
    ['The last backup finished at 3:02 AM.']);
  assert.deepEqual(B({ state: 'live', repos: 2, behind: 0, last_at: now - 3600000 }), ['The last backup finished at 03:06.']);
  assert.deepEqual(B({ state: 'live', repos: 2, behind: 0, last_at: now - 2 * 86400000 }), ['Backups are up to date.']);
  assert.deepEqual(B({ state: 'live', repos: 2, behind: 0 }), ['Backups are up to date.']);
  assert.deepEqual(B({ state: 'live', repos: 2, behind: 1, last_at: now - 3600000 }),
    ['One backup is behind.', 'The last backup finished at 03:06.']);
  assert.deepEqual(B({ state: 'live', repos: 3, behind: 2 }), ['Two backups are behind.']);
  assert.deepEqual(B({ state: 'live', repos: 14, behind: 13 }), ['13 backups are behind.']);
  assert.deepEqual(B({ state: 'live', repos: 2, behind: 2, never: 2 }), ['No backup has finished yet.']);
  assert.deepEqual(B({ state: 'live', repos: 2, behind: 2, never: 1 }), ['Two backups are behind.']);
  assert.deepEqual(B({ state: 'live', repos: 0, behind: 0 }), ['No backups are set up yet.']);
});
test('backups: unreadable or contradictory counts are never up to date; stale, unavailable, unknown, loading', () => {
  for (const r of [
    { repos: null, behind: 0 }, { repos: 2, behind: NaN }, { repos: 2, behind: 3 },
    { repos: 2, behind: 1, never: 2 }, { repos: 2, behind: 1, never: '1' }, { repos: -1, behind: 0 },
  ]) assert.deepEqual(B({ state: 'live', ...r }), ["Couldn't read the backups."], JSON.stringify(r));
  assert.deepEqual(B({ state: 'stale', as_of: now - 720000, source: 'Backrest' }),
    ['The backups were last read 12 min ago.', "Backrest hasn't answered since 03:54."]);
  assert.deepEqual(B({ state: 'unavailable' }), ["Backrest isn't answering."]);
  assert.deepEqual(B({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "The backups weren't read."]);
  for (const reading of [{ state: 'unknown' }, undefined, {}, 'live'])
    assert.deepEqual(B(reading), ["Backrest hasn't reported yet."]);
  assert.deepEqual(compose({ page: 'backups', label: 'Backups', reading: { state: 'loading' } }), { label: 'Backups', sentences: [], loading: true });
});

// ---- Versions (kit-owed K3d; plan 2026-12-07-k3d-system-sentences) ----
const V = (reading, o = {}) => compose({ page: 'versions', label: 'Versions', reading }, { now, clock, ago, ...o }).sentences;
const versionsFixtures = [
  { state: 'live', known: 4, attention: 0, unsure: 0 },
  { state: 'live', known: 1, attention: 0, unsure: 0 },
  { state: 'live', known: 4, attention: 1, unsure: 0 },
  { state: 'live', known: 4, attention: 2, unsure: 1 },
  { state: 'live', known: 4, attention: 0, unsure: 1 },
  { state: 'live', known: 4, attention: 0, unsure: 4 },
  { state: 'live', known: 0, attention: 0, unsure: 0 },
  { state: 'live', known: null, attention: 0, unsure: 0 },
  { state: 'stale', as_of: now - 720000, source: 'Pi Hub' },
  { state: 'unavailable' }, { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

test('versions: attention first, unsure never claimed up to date, all current', () => {
  assert.deepEqual(V({ state: 'live', known: 4, attention: 0, unsure: 0 }), ['All systems are up to date.']);
  assert.deepEqual(V({ state: 'live', known: 1, attention: 0, unsure: 0 }), ['One system is up to date.']);
  assert.deepEqual(V({ state: 'live', known: 4, attention: 1, unsure: 0 }), ['One system needs a look.']);
  assert.deepEqual(V({ state: 'live', known: 4, attention: 2, unsure: 1 }), ['Two systems need a look.', "One couldn't be checked."]);
  assert.deepEqual(V({ state: 'live', known: 16, attention: 13, unsure: 2 }), ['13 systems need a look.', "Two couldn't be checked."]);
  assert.deepEqual(V({ state: 'live', known: 4, attention: 0, unsure: 1 }), ["One system couldn't be checked.", 'The rest are up to date.']);
  assert.deepEqual(V({ state: 'live', known: 4, attention: 0, unsure: 2 }), ["Two systems couldn't be checked.", 'The rest are up to date.']);
  assert.deepEqual(V({ state: 'live', known: 3, attention: 0, unsure: 3 }), ["Three systems couldn't be checked."]);
  assert.deepEqual(V({ state: 'live', known: 0, attention: 0, unsure: 0 }), ['No system has reported a version yet.']);
});
test('versions: unreadable counts, stale, unavailable, unknown, loading', () => {
  for (const r of [
    { known: null, attention: 0, unsure: 0 }, { known: 4, attention: '1', unsure: 0 },
    { known: 4, attention: 0, unsure: NaN }, { known: 3, attention: 2, unsure: 2 },
  ]) assert.deepEqual(V({ state: 'live', ...r }), ["Couldn't read the versions."], JSON.stringify(r));
  assert.deepEqual(V({ state: 'stale', as_of: now - 720000, source: 'Pi Hub' }),
    ['The versions were last read 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(V({ state: 'unavailable' }), ["The versions aren't answering."]);
  assert.deepEqual(V({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "The versions weren't read."]);
  for (const reading of [{ state: 'unknown' }, undefined, {}, 'live'])
    assert.deepEqual(V(reading), ["The versions haven't reported yet."]);
  assert.deepEqual(compose({ page: 'versions', label: 'Versions', reading: { state: 'loading' } }), { label: 'Versions', sentences: [], loading: true });
});

// ---- Alerts (kit-owed K3d; plan 2026-12-07-k3d-system-sentences) ----
const E = (reading, o = {}) => compose({ page: 'alerts', label: 'Alerts', reading }, { now, clock, ago, ...o }).sentences;
const alertsFixtures = [
  { state: 'live', open: 0 },
  { state: 'live', open: 0, any: false },
  { state: 'live', open: 1, top: 'The movies drive is missing' },
  { state: 'live', open: 3, problems: 1 },
  { state: 'live', open: 3, problems: 2, top: 'x'.repeat(70) },
  { state: 'live', open: 14, problems: 1 },
  { state: 'live', open: null },
  { state: 'stale', open: 2, as_of: now - 720000, source: 'Pi Hub' },
  { state: 'stale', open: 0, as_of: now - 720000, source: 'Pi Hub' },
  { state: 'stale', as_of: now - 720000, source: 'Pi Hub' },
  { state: 'unavailable' }, { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

test('alerts: open count, top title or problem count, none open, none recorded', () => {
  assert.deepEqual(E({ state: 'live', open: 0 }), ['No alerts are open.']);
  assert.deepEqual(E({ state: 'live', open: 0, any: false }), ['No alerts have been recorded yet.']);
  assert.deepEqual(E({ state: 'live', open: 1, top: 'The movies drive is missing' }),
    ['One alert is open.', 'The movies drive is missing.']);
  assert.deepEqual(E({ state: 'live', open: 1, top: 'The internet is down.' }),
    ['One alert is open.', 'The internet is down.']);
  assert.deepEqual(E({ state: 'live', open: 1, problems: 1 }), ['One alert is open.']);
  assert.deepEqual(E({ state: 'live', open: 3, problems: 1 }), ['Three alerts are open.', 'One is a problem.']);
  assert.deepEqual(E({ state: 'live', open: 3, problems: 2, top: 'x'.repeat(70) }), ['Three alerts are open.', 'Two are problems.']);
  assert.deepEqual(E({ state: 'live', open: 14 }), ['14 alerts are open.']);
});
test('alerts: unreadable counts, stale keeps open count in past tense, unavailable, unknown, loading', () => {
  for (const r of [{ open: null }, { open: '1' }, { open: -1 }, { open: 1, problems: 2 }, { open: 1, problems: 'bad' }])
    assert.deepEqual(E({ state: 'live', ...r }), ["Couldn't read the alerts."], JSON.stringify(r));
  assert.deepEqual(E({ state: 'stale', open: 1, as_of: now - 720000, source: 'Pi Hub' }),
    ['One alert was open 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(E({ state: 'stale', open: 3, as_of: now - 720000, source: 'Pi Hub' }),
    ['Three alerts were open 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(E({ state: 'stale', open: 0, as_of: now - 720000, source: 'Pi Hub' }),
    ['No alerts were open 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(E({ state: 'stale', as_of: now - 720000, source: 'Pi Hub' }),
    ['The alerts were last read 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(E({ state: 'unavailable' }), ["The alerts aren't answering."]);
  assert.deepEqual(E({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "The alerts weren't read."]);
  for (const reading of [{ state: 'unknown' }, undefined, {}, 'live'])
    assert.deepEqual(E(reading), ["The alerts haven't reported yet."]);
  assert.deepEqual(compose({ page: 'alerts', label: 'Alerts', reading: { state: 'loading' } }), { label: 'Alerts', sentences: [], loading: true });
});

// ---- Automations (kit-owed K3d; plan 2026-12-07-k3d-system-sentences) ----
const U = (reading, o = {}) => compose({ page: 'automations', label: 'Automations', reading }, { now, clock, ago, ...o }).sentences;
const automationsFixtures = [
  { state: 'live', total: 5, on: 4, attention: 0, last_run: now - 3600000 },
  { state: 'live', total: 5, on: 1, attention: 0, alerts_ready: false },
  { state: 'live', total: 5, on: 4, attention: 1, last_run: now - 3600000 },
  { state: 'live', total: 5, on: 4, attention: 2, alerts_ready: false },
  { state: 'live', total: 3, on: 0, attention: 0 },
  { state: 'live', total: 1, on: 0, attention: 0, alerts_ready: false },
  { state: 'live', total: 0, on: 0, attention: 0 },
  { state: 'live', total: null, on: 0, attention: 0 },
  { state: 'stale', as_of: now - 720000, source: 'Pi Hub' },
  { state: 'unavailable' }, { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

test('automations: attention first, enabled or off, phone alerts and last run', () => {
  assert.deepEqual(U({ state: 'live', total: 5, on: 4, attention: 0, last_run: now - 3600000 }),
    ['Four automations are on.', 'The last run was at 03:06.']);
  assert.deepEqual(U({ state: 'live', total: 5, on: 1, attention: 0, last_run: now - 2 * 86400000 }),
    ['One automation is on.']);
  assert.deepEqual(U({ state: 'live', total: 5, on: 4, attention: 0, alerts_ready: false, last_run: now - 3600000 }),
    ['Four automations are on.', "Phone alerts aren't set up."]);
  assert.deepEqual(U({ state: 'live', total: 5, on: 4, attention: 1, last_run: now - 3600000 }),
    ['One automation needs a look.', 'The last run was at 03:06.']);
  assert.deepEqual(U({ state: 'live', total: 5, on: 4, attention: 2, alerts_ready: false }),
    ['Two automations need a look.', "Phone alerts aren't set up."]);
  assert.deepEqual(U({ state: 'live', total: 3, on: 0, attention: 0 }), ['All automations are off.']);
  assert.deepEqual(U({ state: 'live', total: 1, on: 0, attention: 0, alerts_ready: false }),
    ['One automation is off.', "Phone alerts aren't set up."]);
  assert.deepEqual(U({ state: 'live', total: 0, on: 0, attention: 0 }), ['No automations are set up.']);
});
test('automations: unreadable counts, stale, unavailable, unknown, loading', () => {
  for (const r of [
    { total: null, on: 0, attention: 0 }, { total: 3, on: 4, attention: 0 },
    { total: 3, on: 2, attention: NaN }, { total: -1, on: 0, attention: 0 },
  ]) assert.deepEqual(U({ state: 'live', ...r }), ["Couldn't read the automations."], JSON.stringify(r));
  assert.deepEqual(U({ state: 'stale', as_of: now - 720000, source: 'Pi Hub' }),
    ['The automations were last read 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(U({ state: 'unavailable' }), ["The automations aren't answering."]);
  assert.deepEqual(U({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "The automations weren't read."]);
  for (const reading of [{ state: 'unknown' }, undefined, {}, 'live'])
    assert.deepEqual(U(reading), ["The automations haven't reported yet."]);
  assert.deepEqual(compose({ page: 'automations', label: 'Automations', reading: { state: 'loading' } }), { label: 'Automations', sentences: [], loading: true });
});

// ---- Missions (kit-owed K3d; plan 2026-12-07-k3d-system-sentences) ----
const C = (reading, o = {}) => compose({ page: 'missions', label: 'Missions', reading }, { now, clock, ago, ...o }).sentences;
const missionsFixtures = [
  { state: 'live', missions: 3, open: 2 },
  { state: 'live', missions: 1, open: 1 },
  { state: 'live', missions: 3, open: 2, unread: 1 },
  { state: 'live', missions: 3, open: 0 },
  { state: 'live', missions: 3, open: 0, unread: 2 },
  { state: 'live', missions: 3, open: 0, unread: 'bad' },
  { state: 'live', missions: 2, open: null },
  { state: 'live', missions: 0, open: 0 },
  { state: 'live', missions: null },
  { state: 'stale', as_of: now - 720000, source: 'Pi Hub' },
  { state: 'unavailable' }, { state: 'unavailable', unanswered: 'Pi Hub' }, { state: 'unknown' }, { state: 'loading' }, {},
];

test('missions: waiting decisions first, unread missions never claimed clear', () => {
  assert.deepEqual(C({ state: 'live', missions: 3, open: 2 }), ['Two decisions are waiting.', 'Three missions are under way.']);
  assert.deepEqual(C({ state: 'live', missions: 1, open: 1 }), ['One decision is waiting.', 'One mission is under way.']);
  assert.deepEqual(C({ state: 'live', missions: 3, open: 2, unread: 1 }), ['Two decisions are waiting.', "One mission couldn't be read."]);
  assert.deepEqual(C({ state: 'live', missions: 3, open: 0 }), ['Three missions are under way.', 'No decisions are waiting.']);
  assert.deepEqual(C({ state: 'live', missions: 1, open: 0 }), ['One mission is under way.', 'No decisions are waiting.']);
  assert.deepEqual(C({ state: 'live', missions: 3, open: 0, unread: 2 }), ['Three missions are under way.', "Two missions couldn't be read."]);
  assert.deepEqual(C({ state: 'live', missions: 2, open: 0, unread: 5 }), ['Two missions are under way.', "Some decisions couldn't be read."]);
  assert.deepEqual(C({ state: 'live', missions: 2, open: 0, unread: NaN }), ['Two missions are under way.', "Some decisions couldn't be read."]);
  assert.deepEqual(C({ state: 'live', missions: 2, open: null }), ['Two missions are under way.', "Couldn't read their decisions."]);
  assert.deepEqual(C({ state: 'live', missions: 0, open: 0 }), ['No missions are under way.']);
});
test('missions: unreadable count, stale, unavailable, unknown, loading', () => {
  for (const missions of [undefined, null, '2', NaN, -1])
    assert.deepEqual(C({ state: 'live', missions }), ["Couldn't read the missions."]);
  assert.deepEqual(C({ state: 'stale', as_of: now - 720000, source: 'Pi Hub' }),
    ['The missions were last read 12 min ago.', "Pi Hub hasn't answered since 03:54."]);
  assert.deepEqual(C({ state: 'unavailable' }), ["The missions aren't answering."]);
  assert.deepEqual(C({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "The missions weren't read."]);
  for (const reading of [{ state: 'unknown' }, undefined, {}, 'live'])
    assert.deepEqual(C(reading), ["The missions haven't reported yet."]);
  assert.deepEqual(compose({ page: 'missions', label: 'Missions', reading: { state: 'loading' } }), { label: 'Missions', sentences: [], loading: true });
});

// ---- Home (spec S2; Pi Hub A36 D7, A33) ----
const H = (i, o = {}) => compose({ page: 'home', label: 'Home', ...i }, { now, clock, ago, ...o }).sentences;
const printing = { state: 'live', status: 'printing', percent: 45, job: 'Rift10', done_at: now + 684 * 60000 };

test('home: asks and the printer', () => assert.deepEqual(H({ asks: 1, printer: printing }),
  ['One thing needs you.', 'The X2D is 45% through its print, done about 15:30.']));
test('home: calm', () => assert.deepEqual(H({ asks: 0 }), ['Nothing needs you.']));
test('home: thirteen', () => assert.equal(H({ asks: 13 })[0], '13 things need you.'));
test('home: unreadable list says so and nothing else', () => assert.deepEqual(
  H({ asks: null, printer: printing, unread: ['Local AI'] }), ["Couldn't read what needs you."]));
test('home: a count that is not a whole number of asks is unreadable, never "nothing"', () => {
  for (const asks of [undefined, NaN, -1, 1.5, '3', {}]) assert.deepEqual(H({ asks }), ["Couldn't read what needs you."]);
});
test('home: part unread', () => {
  assert.deepEqual(H({ asks: 0, unread: ['Local AI'], printer: printing }), ['Nothing needs you here.', "Local AI wasn't read."]);
  assert.deepEqual(H({ asks: 2, unread: ['Local AI'], printer: printing }), ['Two things need you.', "Local AI wasn't read."]);
  assert.deepEqual(H({ asks: 0, unread: ['', null, 7] }), ['Nothing needs you.']);
});
test('home: decisions when there are no asks', () => {
  assert.equal(H({ asks: 0, decisions: 2 })[0], 'Two decisions are waiting.');
  assert.equal(H({ asks: 0, decisions: 1 })[0], 'One decision is waiting.');
  assert.equal(H({ asks: 3, decisions: 2 })[0], 'Three things need you.');
  assert.equal(H({ asks: 0, decisions: undefined })[0], 'Nothing needs you.');
});
test('home: bad beats running, running beats warn, a stale printer is not "running"', () => {
  const c = [{ tone: 'warn', title: 'The Pi ran hot' }, { tone: 'bad', title: 'The internet is down.' }];
  assert.equal(H({ asks: 0, conditions: c, printer: printing })[1], 'The internet is down.');
  assert.equal(H({ asks: 0, conditions: [c[0]], printer: printing })[1], 'The X2D is 45% through its print, done about 15:30.');
  assert.equal(H({ asks: 0, conditions: [c[0]], printer: { ...printing, state: 'stale' } })[1], 'The Pi ran hot.');
  assert.equal(H({ asks: 0, conditions: [c[0]], printer: { ...printing, status: 'paused' } })[1], 'The Pi ran hot.');
});
test('home: the printer without a finish time, or without a usable percent', () => {
  assert.equal(H({ asks: 0, printer: { ...printing, done_at: now - 1 } })[1], 'The X2D is 45% through its print.');
  assert.deepEqual(H({ asks: 0, printer: { ...printing, percent: NaN } }), ['Nothing needs you.']);
});
test('home: an over-long condition is skipped, not cut', () => {
  assert.deepEqual(H({ asks: 0, conditions: [{ tone: 'bad', title: 'x'.repeat(70) }] }), ['Nothing needs you.']);
  assert.deepEqual(H({ asks: 0, conditions: [{ tone: 'bad', title: 'x'.repeat(70) }, { tone: 'warn', title: 'The Pi ran hot' }] }),
    ['Nothing needs you.', 'The Pi ran hot.']);
  assert.deepEqual(H({ asks: 0, conditions: [null, { tone: 'bad' }, { tone: 'bad', title: '  ' }, 'x'] }), ['Nothing needs you.']);
});
test('home: empty input', () => assert.deepEqual(H({}), ["Couldn't read what needs you."]));

// ---- Found by the branch review (25 Nov 2026) ----
const needsMod = { exports: {} };
new Function('module', fs.readFileSync(path.join(root, 'dist/needs.js'), 'utf8'))(needsMod);
const realAgo = needsMod.exports.ago;

test('review 1: a stale reading never says "now", with the real ApplianceNeeds.ago', () => {
  const st = (as_of, status = 'paused') => P({ state: 'stale', status, as_of }, { ago: realAgo })[0];
  assert.equal(st(now - 20000), 'The X2D was paused a moment ago.');
  assert.equal(st(now - 59000), 'The X2D was paused a moment ago.');
  assert.equal(st(now), 'The X2D was paused a moment ago.');
  assert.equal(st(now + 60000), 'The X2D was paused earlier.');            // a reading from the future has no age
  assert.equal(st(now - 720000), 'The X2D was paused 12 min ago.');
  assert.equal(st(now - 3 * 3600000), 'The X2D was paused earlier.');       // past the last age rule, ago() is null
  for (const s of [20, 59, 0, 720, 7200]) assert.ok(!/\bnow\b/.test(st(now - s * 1000, 'printing')), String(s));
});

test('review 2: a long name never drops the subject or passes 60 characters', () => {
  const long = 'A printer with a name far too long to fit in any sentence at all';
  for (const name of [long, 'x'.repeat(41), 'Seventeen chars!!']) {
    assert.deepEqual(P({ state: 'unavailable', name }), ["The printer isn't answering."]);
    assert.deepEqual(P({ state: 'unknown', name }), ["The printer hasn't reported yet."]);
    assert.deepEqual(P({ state: 'live', status: 'idle', name }), ['The printer is idle.']);
    assert.deepEqual(P({ state: 'live', status: 'printing', percent: 45, job: 'Clip', left_min: 20, name }),
      ['The printer is 45% through Clip.', 'About 20 min left.']);
    assert.equal(H({ asks: 0, printer: { state: 'live', status: 'printing', percent: 45, name } })[1], 'The printer is 45% through its print.');
  }
  assert.deepEqual(P({ state: 'live', status: 'idle', name: 'Sixteen chars!!!' }), ['The Sixteen chars!!! is idle.']);
});

test('review 2: no second sentence without a first, whatever the clock, the age or the source say', () => {
  const wordy = { clock: () => 'half past ten in the morning, Eastern Standard Time, more or less', ago: () => 'a very long while ago, longer than anyone could say exactly' };
  const cases = [
    { state: 'live', status: 'printing', percent: 100, job: 'j'.repeat(80), left_min: 9999, done_at: now + 1000 },
    { state: 'live', status: 'finished', job: 'Clip', finished_at: now - 1000, plate_ask: true },
    { state: 'live', status: 'idle', finished_at: now - 1000 },
    { state: 'stale', status: 'printing', percent: 100, job: 'Clip', as_of: now - 720000, source: 'Bambuddy' },
    { state: 'stale', status: 'failed', as_of: now - 720000, source: 's'.repeat(70) },
  ];
  for (const name of ['X2D', 'Sixteen chars!!!']) for (const c of cases) for (const o of [{}, wordy]) {
    const out = P({ ...c, name }, o);
    assert.ok(out.length >= 1 && out.length <= 2, JSON.stringify(out));
    assert.ok(out[0].startsWith(`The ${name} `), JSON.stringify(out));
    for (const s of out) assert.ok(s.length <= 60, `${s.length}: ${s}`);
  }
  for (const i of [{ asks: 1, unread: ['u'.repeat(70)], conditions: [{ tone: 'bad', title: 'b'.repeat(70) }], printer: { ...cases[0], name: 'Sixteen chars!!!' } }])
    for (const s of H(i, wordy)) assert.ok(s.length <= 60, s);
});

test('review 3: a time on another day, or in the future, is not said as a time today', () => {
  assert.deepEqual(P({ state: 'live', status: 'finished', job: 'Clip', finished_at: now - 3 * 86400000, plate_ask: true }),
    ['The X2D finished Clip.', 'Clear the plate.']);
  assert.deepEqual(P({ state: 'live', status: 'finished', job: 'Clip', finished_at: now + 3600000 }), ['The X2D finished Clip.']);
  assert.deepEqual(P({ state: 'live', status: 'idle', finished_at: now + 3600000 }), ['The X2D is idle.']);
  assert.deepEqual(P({ state: 'stale', status: 'idle', as_of: now - 40 * 86400000, source: 'Bambuddy' }, { ago: realAgo }), ['The X2D was idle earlier.']);
  assert.deepEqual(compose({ page: 'printer', reading: { state: 'live', status: 'finished', job: 'Clip', finished_at: now - 1000 } }, { clock }).sentences,
    ['The X2D finished Clip.']);   // no now: nothing to compare the time with
});

test('review 4: Home has a loading state, and decisions that could not be read are not "nothing"', () => {
  assert.deepEqual(compose({ page: 'home', label: 'Home', loading: true }, { now }), { label: 'Home', sentences: [], loading: true });
  assert.deepEqual(compose({ page: 'home', label: 'Home', loading: true, asks: 3 }, { now }).loading, true);
  for (const decisions of [null, NaN, -1, 1.5, '2', {}]) assert.deepEqual(H({ asks: 0, decisions }), ['Nothing needs you here.'], String(decisions));
  assert.deepEqual(H({ asks: 0, decisions: 0 }), ['Nothing needs you.']);
  assert.equal(H({ asks: 2, decisions: null })[0], 'Two things need you.');
});

test('review: a time that is not a date is no time, and a print under way is never "100%"', () => {
  assert.deepEqual(P({ state: 'live', status: 'printing', percent: 45, job: 'Clip', done_at: 1e20 }), ['The X2D is 45% through Clip.']);
  assert.deepEqual(H({ asks: 0, printer: { state: 'live', status: 'printing', percent: 45, done_at: 1e20 } }), ['Nothing needs you.', 'The X2D is 45% through its print.']);
  assert.equal(P({ state: 'live', status: 'printing', percent: 99.6, job: 'Clip' })[0], 'The X2D is 99% through Clip.');
  assert.equal(P({ state: 'live', status: 'printing', percent: 100, job: 'Clip' })[0], 'The X2D is 100% through Clip.');
});

// 2.37.0 (kit-owed K2, Decision 3): an unavailable reading may name what didn't answer. The printer was never asked
// when the hub itself failed, so the head names the hub and says the printer wasn't read.
test('unavailable with unanswered names who failed and says the printer was not read', () => {
  assert.deepEqual(P({ state: 'unavailable', unanswered: 'Pi Hub' }), ["Pi Hub isn't answering.", "The X2D wasn't read."]);
  assert.deepEqual(P({ state: 'unavailable', unanswered: '  Bambuddy ', name: 'H2S' }), ["Bambuddy isn't answering.", "The H2S wasn't read."]);
});

test('unavailable without a usable unanswered keeps the unnamed words', () => {
  for (const unanswered of [undefined, null, '', '   ', 42, {}, ['Pi Hub'], 'x'.repeat(17), 'A source with a very long name indeed, far too long to fit']) {
    assert.deepEqual(P({ state: 'unavailable', unanswered }), ["The X2D isn't answering."], JSON.stringify(unanswered));
  }
});

test('unanswered is said only for unavailable: a stale, live or unknown reading keeps its own words', () => {
  const stale = { state: 'stale', status: 'paused', percent: 45, as_of: now - 720000, source: 'Bambuddy' };
  assert.deepEqual(P({ ...stale, unanswered: 'Pi Hub' }), P(stale));
  const live = { state: 'live', status: 'idle' };
  assert.deepEqual(P({ ...live, unanswered: 'Pi Hub' }), P(live));
  assert.deepEqual(P({ state: 'unknown', unanswered: 'Pi Hub' }), ["The X2D hasn't reported yet."]);
});

test('named or not, every unavailable sentence fits and the same input gives the same words', () => {
  for (const unanswered of ['Pi Hub', 'x'.repeat(16), 'x'.repeat(17)]) for (const name of [undefined, 'x'.repeat(16), 'x'.repeat(40)]) {
    const a = P({ state: 'unavailable', unanswered, name }), b = P({ state: 'unavailable', unanswered, name });
    assert.deepEqual(a, b);
    assert.ok(a.length >= 1 && a.length <= 2 && a.every(s => s.length > 0 && s.length <= 60), JSON.stringify(a));
  }
});

test('A45: an opted-in live Printer headline uses progress and one usable estimate, not the job name', () => {
  const reading = { state: 'live', status: 'printing', percent: 45.4, job: 'Rift10 pair70', left_min: 376, done_at: now + 376 * 60000, headline: 'progress-first' };
  for (const job of [reading.job, 'A Rift job whose name is much longer than a sixty-character sentence', undefined])
    assert.deepEqual(P({ ...reading, job }), ['Printing, 45% complete.', 'About 6 h 16 min left.']);
  assert.deepEqual(P({ ...reading, percent: 0, left_min: null, done_at: now + 60000 }), ['Printing, 0% complete.', 'Done around 04:07.']);
  for (const percent of [undefined, '40', NaN, -1, 101])
    assert.deepEqual(P({ ...reading, percent, left_min: 0, done_at: now - 60000 }), ['Printing.']);
  assert.deepEqual(P({ ...reading, left_min: null, done_at: null }), ['Printing, 45% complete.']);
});

test('A45: the opt-in does not change other Printer states or Home', () => {
  for (const fixture of fixtures.filter(x => x.state !== 'live' || x.status !== 'printing'))
    assert.deepEqual(P({ ...fixture, headline: 'progress-first' }), P(fixture));
  const opts = { now, clock, ago };
  const input = { page: 'home', asks: 0, printer: fixtures[0] };
  assert.deepEqual(compose({ ...input, printer: { ...input.printer, headline: 'progress-first' } }, opts), compose(input, opts));
});
