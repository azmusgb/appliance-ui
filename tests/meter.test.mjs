// 2.39: ApplianceNeeds.meter draws the `ui-meter` markup with its role, name, range and value in agreement, and draws
// nothing for a reading that is unknown (spec 2026-11-28-meter-builder).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = pathToFileURL(path.join(root, 'tests/fixtures/needs.html')).href;
let browser;
before(async () => {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts/build.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  browser = await chromium.launch();
});
after(() => browser?.close());

async function draw(inputs) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(fixture);
  const out = await page.evaluate((list) => list.map((m) => {
    const n = window.ApplianceNeeds.meter(m);
    if (!n) return null;
    document.body.append(n);
    const a = (k) => n.getAttribute(k);
    return { cls: n.className, role: a('role'), label: a('aria-label'), min: a('aria-valuemin'), max: a('aria-valuemax'), now: a('aria-valuenow'),
      valuetext: a('aria-valuetext'), width: n.firstElementChild.style.width, text: n.textContent, fillTag: n.firstElementChild.tagName,
      painted: n.firstElementChild.getBoundingClientRect().width / n.getBoundingClientRect().width };
  }), inputs);
  await ctx.close();
  return out;
}

test('a gauge is role meter, 0 to max, with its width equal to value over max', async () => {
  const [a, b, c] = await draw([{ value: 40, label: 'Steps done' }, { value: 0, label: 'Layers read' }, { value: 3, max: 8, label: 'Gates' }]);
  assert.deepEqual([a.cls, a.role, a.label, a.min, a.max, a.now, a.width, a.fillTag], ['ui-meter', 'meter', 'Steps done', '0', '100', '40', '40%', 'I']);
  assert.equal(a.valuetext, null);
  assert.equal(b.now, '0');
  assert.equal(b.width, '0%');
  assert.deepEqual([c.max, c.now, c.width], ['8', '3', '37.5%']);
  assert.ok(Math.abs(a.painted - 0.4) < 0.01, `painted ${a.painted}`);
});

test('kind "progress" is role progressbar; text is aria-valuetext; nothing is written in the bar', async () => {
  const [p, t] = await draw([{ value: 45, label: 'Upload progress', kind: 'progress' }, { value: 2, max: 5, label: 'Steps done', text: '2 of 5 steps', kind: 'gauge' }]);
  assert.equal(p.role, 'progressbar');
  assert.equal(t.role, 'meter');
  assert.equal(t.valuetext, '2 of 5 steps');
  assert.equal(p.text, '');
  assert.equal(t.text, '');
});

test('a value outside the range is held to it, and 100 fills the track', async () => {
  const [over, under, full] = await draw([{ value: 140, label: 'A' }, { value: -5, label: 'B' }, { value: 100, label: 'C', kind: 'progress' }]);
  assert.deepEqual([over.now, over.width], ['100', '100%']);
  assert.deepEqual([under.now, under.width], ['0', '0%']);
  assert.ok(Math.abs(full.painted - 1) < 0.01);
});

test('a reading that is unknown, or a call that cannot be told, draws nothing', async () => {
  const r = await draw([
    { value: NaN, label: 'a' }, { value: Infinity, label: 'a' }, { value: '40', label: 'a' }, { value: null, label: 'a' }, { label: 'a' },
    { value: 5, max: 0, label: 'a' }, { value: 5, max: -3, label: 'a' }, { value: 5, max: NaN, label: 'a' }, { value: 5, max: '10', label: 'a' },
    { value: 5, label: '' }, { value: 5, label: '   ' }, { value: 5 }, { value: 5, label: 'a', kind: 'ring' },
  ]);
  assert.deepEqual(r, new Array(13).fill(null));
});

test('a call with no argument draws nothing', async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(fixture);
  assert.deepEqual(await page.evaluate(() => [window.ApplianceNeeds.meter(), window.ApplianceNeeds.meter(null)]), [null, null]);
  await ctx.close();
});

test('a label with markup stays text', async () => {
  const [m] = await draw([{ value: 5, label: '<b>x</b>' }]);
  assert.equal(m.label, '<b>x</b>');
});
