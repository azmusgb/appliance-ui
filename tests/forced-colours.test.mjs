// Forced colours (Windows contrast themes): the system replaces the kit's colours, so a state the kit shows by a fill
// or a tint has to survive on system colours. Design-system audit, 27 Nov 2026: the meter's fill matched its track, a
// lamp's dot matched the page, and a selected chip, tab and strip link were drawn like their neighbours.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let browser;

before(async () => {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts/build.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  browser = await chromium.launch();
});
after(() => browser?.close());

for (const scheme of ['dark', 'light']) {
  test(`forced colours (${scheme}): the meter, the lamps, the swatch and every selected state can still be told apart`, async () => {
    const ctx = await browser.newContext({ viewport: { width: 820, height: 900 }, forcedColors: 'active', colorScheme: scheme, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(path.join(root, 'demo/page.html')).href);
    await page.evaluate(() => document.fonts.ready);
    const r = await page.evaluate(() => {
      const one = (sel, pseudo) => { const el = document.querySelector(sel); return el && getComputedStyle(el, pseudo || null); };
      const look = s => s && [s.backgroundColor, s.borderTopColor, s.borderBottomColor, s.borderBottomStyle, s.color].join(' ');
      const pair = (on, off) => ({ on: look(one(on)), off: look(one(off)) });
      const canvas = getComputedStyle(document.body).backgroundColor;
      const swatch = document.createElement('span');
      swatch.className = 'ui-swatch'; swatch.style.setProperty('--ui-swatch', 'rgb(46, 143, 134)'); document.body.append(swatch);
      return {
        canvas,
        fill: one('.ui-meter > i')?.backgroundColor, track: one('.ui-meter')?.backgroundColor,
        trackEdge: one('.ui-meter') && one('.ui-meter').borderTopStyle + ' ' + one('.ui-meter').borderTopWidth,
        dot: one('.ui-chip', '::before')?.backgroundColor,
        unknownDot: one('.ui-chip--unknown', '::before')?.backgroundColor,
        unknownRing: one('.ui-chip--unknown', '::before')?.borderTopStyle,
        live: one('.ui-prov[data-level="live"]', '::before')?.backgroundColor,
        swatch: getComputedStyle(swatch).backgroundColor,
        chip: pair('.ui-chips [aria-pressed="true"]', '.ui-chips [aria-pressed="false"]'),
        tab: pair('.ui-tabs [aria-selected="true"]', '.ui-tabs [aria-selected="false"]'),
        strip: pair('.ui-strip a[aria-current="page"]', '.ui-strip a:not([aria-current])'),
        stripOffBar: one('.ui-strip a:not([aria-current])')?.borderBottomColor,
        tabOffBar: one('.ui-tabs [aria-selected="false"]')?.borderBottomColor,
        tabOnBar: one('.ui-tabs [aria-selected="true"]')?.borderBottomColor,
      };
    });
    for (const k of ['fill', 'track', 'dot', 'live']) assert.ok(r[k], `demo/page.html draws ${k}`);
    assert.notEqual(r.fill, r.track, 'the meter\'s fill is not its track\'s colour');
    assert.equal(r.trackEdge, 'solid 1px', 'the meter\'s track has an edge, so an empty meter is still a meter');
    assert.notEqual(r.dot, r.canvas, 'a lamp\'s dot is not the page\'s colour');
    assert.equal(r.unknownDot, r.canvas, 'an unknown lamp stays hollow, never drawn like a known one');
    assert.equal(r.unknownRing, 'solid', 'and keeps its ring');
    assert.notEqual(r.live, r.canvas, 'the Live mark is filled');
    assert.equal(r.swatch, 'rgb(46, 143, 134)', 'a swatch keeps the thing\'s own colour: it is data');
    for (const k of ['chip', 'tab', 'strip']) {
      assert.ok(r[k].on && r[k].off, `demo/page.html has a selected and an unselected ${k}`);
      assert.notEqual(r[k].on, r[k].off, `a selected ${k} is drawn differently from an unselected one`);
    }
    // The bar under the current strip link and the selected tab is the mark: the others must not show one.
    assert.equal(r.stripOffBar, r.canvas, 'an unselected strip link has no visible bar');
    assert.notEqual(r.tabOffBar, r.tabOnBar, 'an unselected tab\'s bar is not the selected one\'s');
    await ctx.close();
  });
}


// Audit of 5 Dec 2026, K-01: the palette keeps focus in its input and marks the keyboard's place with the selected
// option alone, so in a contrast theme the selected result has to look different from the others.
for (const scheme of ['dark', 'light']) {
  test(`forced colours (${scheme}): the palette's selected result is drawn differently from the others`, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 800 }, forcedColors: 'active', colorScheme: scheme, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(path.join(root, 'demo/shell.html')).href + '#palette');
    await page.waitForSelector('.ui-palette__option[aria-selected="true"]');
    const r = await page.evaluate(() => {
      const canvas = getComputedStyle(document.querySelector('.ui-palette')).backgroundColor;
      const opts = [...document.querySelectorAll('.ui-palette__option')];
      const on = opts.find(o => o.getAttribute('aria-selected') === 'true'), off = opts.find(o => o.getAttribute('aria-selected') !== 'true');
      const paint = el => { const s = getComputedStyle(el); return { bg: s.backgroundColor === 'rgba(0, 0, 0, 0)' ? canvas : s.backgroundColor, border: s.borderTopColor, color: s.color }; };
      const sub = on && [...on.querySelectorAll('.ui-palette__hint, .ui-palette__area')].map(e => getComputedStyle(e).color);
      return { on: on && paint(on), off: off && paint(off), sub };
    });
    assert.ok(r.off, 'the palette lists a selected result and at least one other');
    assert.notEqual(r.on.bg, r.off.bg, 'the selected result is filled differently from the others');
    assert.notEqual(r.on.border, r.off.border, 'and its edge is drawn differently');
    assert.notEqual(r.on.color, r.on.bg, 'and its words can be read on its fill');
    for (const c of r.sub) assert.equal(c, r.on.color, 'its hint and area are in the same selection text colour, not a kit colour left on the fill');
    await ctx.close();
  });
}

// Audit of 5 Dec 2026, K-05: the rail's attention dot and the skeleton are fills, and a fill the system repaints is the
// page's colour: both vanished.
for (const scheme of ['dark', 'light']) {
  test(`forced colours (${scheme}): the rail's attention dot and the skeleton are still drawn`, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 800 }, forcedColors: 'active', colorScheme: scheme, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(path.join(root, 'demo/shell.html')).href);
    const dot = await page.evaluate(() => {
      const badge = document.querySelector('.ui-rail-badge');
      badge.dataset.dot = ''; badge.textContent = '';
      const probe = document.body.appendChild(document.createElement('i')); probe.style.background = 'Canvas';
      return { canvas: getComputedStyle(probe).backgroundColor, bg: getComputedStyle(badge).backgroundColor };
    });
    assert.notEqual(dot.bg, dot.canvas, 'the rail\'s attention dot is not painted as the page (Canvas)');
    await page.goto(pathToFileURL(path.join(root, 'demo/index.html')).href);
    const sk = await page.evaluate(() => {
      const s = getComputedStyle(document.querySelector('.ui-skeleton'));
      const probe = document.body.appendChild(document.createElement('i')); probe.style.background = 'Canvas';
      return { canvas: getComputedStyle(probe).backgroundColor, edge: s.outlineStyle + ' ' + s.outlineWidth, edgeColor: s.outlineColor };
    });
    assert.equal(sk.edge, 'solid 1px', 'the skeleton has an edge, so loading is not an empty gap');
    assert.notEqual(sk.edgeColor, sk.canvas, 'and its edge is not the page\'s colour');
    await ctx.close();
  });
}
