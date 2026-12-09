import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseChangelog } from '../scripts/lib/changelog.mjs';
import { main } from '../scripts/drift.mjs';

const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const changelog = parseChangelog('<!-- classified-from: 2.7.0 -->\n# Changelog\n\n## 2.10.0 — skippable\n## 2.9.0 — skippable\n');
const consumers = [
  { name: 'alpha', repo: 'o/alpha', folder: 'ui', kit: 'web', check: null },
  { name: 'beta', repo: 'o/beta', folder: 'ui', kit: 'display', check: null },
];
const version = (v, files) => JSON.stringify({ version: v, files: Object.fromEntries(Object.entries(files).map(([n, b]) => [n, sha(b)])) });
const stub = repos => async (repo, file) => {
  const r = repos[repo];
  if (r instanceof Error) throw r;
  return file in (r || {}) ? Buffer.from(r[file]) : null;
};

async function run(repos, argv = [], extra = {}) {
  const lines = [], errs = [];
  const code = await main(argv, { fetchFile: stub(repos), out: l => lines.push(l), err: l => errs.push(l), consumers, changelog, kitVersion: '2.10.0', ...extra });
  return { code, text: lines.join('\n'), errs: errs.join('\n') };
}
const clean = { 'ui/VERSION': version('2.10.0', { 'a.css': 'x' }), 'ui/a.css': 'x' };

test('a clean consumer is current, exit 0', async () => {
  const r = await run({ 'o/alpha': clean, 'o/beta': clean });
  assert.equal(r.code, 0);
  assert.match(r.text, /alpha\tcurrent/);
});

test('a changed file is modified and named, exit 1', async () => {
  const r = await run({ 'o/alpha': { ...clean, 'ui/a.css': 'edited' }, 'o/beta': clean });
  assert.equal(r.code, 1);
  assert.match(r.text, /alpha\tmodified.*a\.css/);
  assert.match(r.text, /beta\tcurrent/);
});

test('an unreachable consumer is unreachable, exit 0', async () => {
  const r = await run({ 'o/alpha': new Error('offline'), 'o/beta': clean });
  assert.equal(r.code, 0);
  assert.match(r.text, /alpha\tunreachable/);
});

test('a VERSION that is not JSON is unknown-copy, exit 1', async () => {
  const r = await run({ 'o/alpha': { 'ui/VERSION': 'not json' }, 'o/beta': clean });
  assert.equal(r.code, 1);
  assert.match(r.text, /alpha\tunknown-copy/);
});

test('a missing VERSION is unknown-copy, exit 1', async () => {
  const r = await run({ 'o/alpha': {}, 'o/beta': clean });
  assert.equal(r.code, 1);
  assert.match(r.text, /alpha\tunknown-copy/);
});

test('a file VERSION lists but the consumer lacks is modified', async () => {
  const r = await run({ 'o/alpha': { 'ui/VERSION': version('2.10.0', { 'gone.css': 'x' }) }, 'o/beta': clean });
  assert.equal(r.code, 1);
  assert.match(r.text, /alpha\tmodified.*gone\.css/);
});

test('--only reports one consumer', async () => {
  const r = await run({ 'o/alpha': clean, 'o/beta': { 'ui/VERSION': 'not json' } }, ['--only', 'alpha']);
  assert.equal(r.code, 0);
  assert.match(r.text, /alpha/);
  assert.doesNotMatch(r.text, /beta/);
});

test('--only with an unknown name exits 64 and lists the names', async () => {
  const r = await run({}, ['--only', 'nope']);
  assert.equal(r.code, 64);
  assert.match(r.errs, /alpha, beta/);
});

test('a malformed kit version exits 1 without throwing', async () => {
  const r = await run({ 'o/alpha': clean, 'o/beta': clean }, [], { kitVersion: 'banana' });
  assert.equal(r.code, 1);
  assert.match(r.errs, /banana/);
});

test('drift.mjs run through a symlinked path still runs (Node realpaths the entry; so must the guard)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drift-link-'));
  try {
    const link = path.join(dir, 'drift.mjs');
    fs.symlinkSync(fileURLToPath(new URL('../scripts/drift.mjs', import.meta.url)), link);
    const r = spawnSync(process.execPath, [link, '--only', 'nope'], { encoding: 'utf8' });
    assert.equal(r.status, 64);
    assert.match(r.stderr, /known consumers: pi-hub/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('anything thrown outside the consumer fetch exits 2, not 1 (a hook reads above 1 as unavailable)', async () => {
  const r = await run({}, [], { consumers: [null] });
  assert.equal(r.code, 2);
  assert.ok(r.errs.length > 0);
});

test('a consumer with no kit named is still classified (nothing is skipped by audience)', async () => {
  const r = await run({ 'o/alpha': { ...clean, 'ui/VERSION': version('2.9.0', { 'a.css': 'x' }) } }, ['--only', 'alpha'],
    { consumers: [{ name: 'alpha', repo: 'o/alpha', folder: 'ui', check: null }], changelog: parseChangelog('<!-- classified-from: 2.7.0 -->\n## 2.10.0 — needs consumer change (display): x\n## 2.9.0 — skippable\n') });
  assert.equal(r.code, 1);
});

// --root: read each consumer's kit copy from a working tree instead of GitHub.
function tree(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drift-root-'));
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  }
  return dir;
}
const rooted = [
  { name: 'alpha', repo: 'o/alpha', path: 'apps/alpha', folder: 'ui', kit: 'web', check: null },
  { name: 'firmware', repo: 'o/firmware', folder: 'assets/ui', kit: 'display', check: null },
];
const neverFetch = async () => { throw new Error('gh must not be used with --root'); };

test('drift reads a consumer from --root', async () => {
  const dir = tree({ 'apps/alpha/ui/VERSION': version('2.10.0', { 'a.css': 'x' }), 'apps/alpha/ui/a.css': 'x' });
  try {
    const r = await run({}, ['--root', dir, '--only', 'alpha'], { consumers: rooted, fetchFile: neverFetch });
    assert.equal(r.code, 0);
    assert.match(r.text, /alpha\tcurrent/);
    fs.writeFileSync(path.join(dir, 'apps/alpha/ui/a.css'), 'edited');
    const m = await run({}, ['--root', dir, '--only', 'alpha'], { consumers: rooted, fetchFile: neverFetch });
    assert.equal(m.code, 1);
    assert.match(m.text, /alpha\tmodified.*a\.css/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('drift with --root and a missing consumer folder reports unknown and exits 0', async () => {
  const dir = tree({ 'apps/other/x': 'y' });
  try {
    const r = await run({}, ['--root', dir], { consumers: rooted, fetchFile: neverFetch });
    assert.equal(r.code, 0);
    assert.match(r.text, /alpha\tunknown/);
    assert.match(r.text, /firmware\tunknown.*no path/);
    assert.doesNotMatch(r.text, /current/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('drift with --root: a failed disk read is unknown, never ok or empty', async () => {
  // VERSION is a directory, so readFileSync throws EISDIR (not ENOENT).
  const dir = tree({ 'apps/alpha/ui/VERSION/x': 'y' });
  try {
    const r = await run({}, ['--root', dir, '--only', 'alpha'], { consumers: rooted, fetchFile: neverFetch });
    assert.equal(r.code, 0);
    assert.match(r.text, /^alpha\tunknown\tnot read: apps\/alpha\/ui\/VERSION/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('drift with --root rejects a missing dir argument and a path that escapes the root', async () => {
  const bad = await run({}, ['--root']);
  assert.equal(bad.code, 64);
  const dir = tree({});
  try {
    const r = await run({}, ['--root', dir, '--only', 'alpha'], { consumers: [{ ...rooted[0], path: '../escape' }], fetchFile: neverFetch });
    assert.equal(r.code, 0);
    assert.match(r.text, /alpha\tunknown/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('drift with --root: folder present but VERSION absent, or a listed file absent, is unknown (exit 0)', async () => {
  const dir = tree({ 'apps/alpha/ui/other': 'z' });
  try {
    const r = await run({}, ['--root', dir, '--only', 'alpha'], { consumers: rooted, fetchFile: neverFetch });
    assert.equal(r.code, 0);
    assert.match(r.text, /^alpha\tunknown\tnot read: apps\/alpha\/ui\/VERSION/);
    fs.writeFileSync(path.join(dir, 'apps/alpha/ui/VERSION'), version('2.10.0', { 'gone.css': 'x' }));
    const m = await run({}, ['--root', dir, '--only', 'alpha'], { consumers: rooted, fetchFile: neverFetch });
    assert.equal(m.code, 0);
    assert.match(m.text, /^alpha\tunknown\tnot read: apps\/alpha\/ui\/gone\.css/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('drift with --root: a symlink out of the root, a traversing folder and an absolute path are unknown', async () => {
  const outside = tree({ 'ui/VERSION': version('2.10.0', { 'a.css': 'x' }), 'ui/a.css': 'x' });
  const dir = tree({ 'apps/alpha/keep': 'k' });
  try {
    fs.symlinkSync(path.join(outside, 'ui'), path.join(dir, 'apps/alpha/link'));
    const cases = [
      { ...rooted[0], folder: 'link' },
      { ...rooted[0], folder: `../../../${path.basename(outside)}/ui` },
      { ...rooted[0], path: outside, folder: 'ui' },
    ];
    for (const c of cases) {
      const r = await run({}, ['--root', dir, '--only', 'alpha'], { consumers: [c], fetchFile: neverFetch });
      assert.equal(r.code, 0);
      assert.match(r.text, /^alpha\tunknown\t/);
    }
    // a file inside a real folder that is a symlink out of the root
    fs.mkdirSync(path.join(dir, 'apps/alpha/ui'));
    fs.writeFileSync(path.join(dir, 'apps/alpha/ui/VERSION'), version('2.10.0', { 'a.css': 'x' }));
    fs.symlinkSync(path.join(outside, 'ui/a.css'), path.join(dir, 'apps/alpha/ui/a.css'));
    const r = await run({}, ['--root', dir, '--only', 'alpha'], { consumers: rooted, fetchFile: neverFetch });
    assert.equal(r.code, 0);
    assert.match(r.text, /^alpha\tunknown\tnot read: apps\/alpha\/ui\/a\.css/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(outside, { recursive: true, force: true }); }
});

test('drift without --root is unchanged: exact lines and exit code through the injected reader', async () => {
  const seen = [];
  const reader = async (repo, file) => { seen.push(`${repo}:${file}`); return stub({ 'o/alpha': { ...clean, 'ui/a.css': 'edited' } })(repo, file); };
  const r = await run({}, [], { consumers: rooted.slice(0, 1), fetchFile: reader });
  assert.equal(r.code, 1);
  assert.deepEqual(seen, ['o/alpha:ui/VERSION', 'o/alpha:ui/a.css']);
  assert.match(r.text, /^alpha\tmodified\t.*a\.css.*$/);
  assert.equal(r.text.split('\n').length, 1);
});

test('drift with --root: a folder or path that steps ".." into a sibling consumer is unknown', async () => {
  const dir = tree({
    'a/x': 'x',
    'b/kit/VERSION': version('2.10.0', { 'a.css': 'x' }), 'b/kit/a.css': 'x',
  });
  try {
    for (const c of [{ ...rooted[0], path: 'a', folder: '../b/kit' }, { ...rooted[0], path: 'a/../b', folder: 'kit' }]) {
      const r = await run({}, ['--root', dir, '--only', 'alpha'], { consumers: [c], fetchFile: neverFetch });
      assert.equal(r.code, 0);
      assert.match(r.text, /^alpha\tunknown\t/);
      assert.doesNotMatch(r.text, /current/);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
