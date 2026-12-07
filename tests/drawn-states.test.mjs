// The contrast of states as the stylesheets draw them, measured in a browser from the demo pages, light and dark.
// docs/contrast.md is built from a hand-kept list of pairs (scripts/lib/contrast-report.mjs), so a tint or a dimming
// the stylesheet lays that is not on the list was never measured (audit of 5 Dec 2026: the danger hover in a confirm,
// busy and disabled controls dimmed by opacity, the meter's track). This reads what is drawn: the text colour, the
// fill, any opacity, and the page behind them.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const demo = name => pathToFileURL(path.join(root, 'demo', name)).href;
let browser;

before(async () => {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts/build.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  browser = await chromium.launch();
});
after(() => browser?.close());

// Runs in the page: `drawn(el)` is the contrast of an element's text on its own fill, and `edge(el)` the contrast of
// its border against what is behind it. Both lay the real colours (computed styles, alpha, group opacity) over the
// ancestors' fills, so a tint or an opacity counts as drawn.
const helpers = () => {
  const num = s => s.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number);
  const parse = c => {
    const v = num(c);
    if (c.startsWith('color(')) return [v[0] * 255, v[1] * 255, v[2] * 255, v.length > 3 ? v[3] : 1];
    return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1];
  };
  const over = (top, under) => { const a = top[3]; return [0, 1, 2].map(i => top[i] * a + under[i] * (1 - a)).concat(1); };
  const lum = c => { const [r, g, b] = c.slice(0, 3).map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const behind = el => {
    let canvas = [255, 255, 255, 1], opacity = 1;
    const chain = []; for (let n = el.parentElement; n; n = n.parentElement) chain.unshift(n);
    for (const n of chain) { const s = getComputedStyle(n); canvas = over(parse(s.backgroundColor), canvas); opacity *= Number(s.opacity); }
    return { canvas, opacity };
  };
  const drawn = el => {
    const s = getComputedStyle(el), { canvas, opacity: up } = behind(el), o = up * Number(s.opacity);
    const fill = over(parse(s.backgroundColor), canvas), text = over(parse(s.color), fill);
    const mix = (x) => [0, 1, 2].map(i => x[i] * o + canvas[i] * (1 - o)).concat(1);
    return ratio(mix(text), mix(fill));
  };
  const edge = el => {
    const s = getComputedStyle(el), { canvas } = behind(el);
    if (s.borderTopStyle === 'none' || parseFloat(s.borderTopWidth) === 0) return 0;
    return ratio(over(parse(s.borderTopColor), over(parse(s.backgroundColor), canvas)), canvas);
  };
  return { drawn, edge, opacity: el => Number(getComputedStyle(el).opacity) };
};

const open = async (scheme, file) => {
  const ctx = await browser.newContext({ viewport: { width: 820, height: 1000 }, colorScheme: scheme, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(demo(file));
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(`window.m = (${helpers})()`);
  return { page, ctx };
};

for (const scheme of ['dark', 'light']) {
  // K-02. The confirm step tints the danger button with `bad`; its hover must keep the word legible.
  test(`drawn (${scheme}): the danger button in a confirm keeps its word at 4.5:1, at rest and hovered`, async () => {
    const { page, ctx } = await open(scheme, 'page.html');
    await page.click('#stop');
    const btn = page.locator('.ui-confirm .ui-btn--danger');
    await btn.waitFor();
    await page.mouse.move(0, 0);
    const rest = await btn.evaluate(el => window.m.drawn(el));
    await btn.hover();
    const hover = await btn.evaluate(el => window.m.drawn(el));
    assert.ok(rest >= 4.5, `${scheme}: confirm danger at rest is ${rest.toFixed(2)}:1`);
    assert.ok(hover >= 4.5, `${scheme}: confirm danger hovered is ${hover.toFixed(2)}:1`);
    await ctx.close();
  });
}

for (const scheme of ['dark', 'light']) {
  // K-03. Words a person must read (a busy button's "Sending…", a loading card's lines) are 4.5:1 and are not dimmed by
  // opacity. A control that is truly disabled is exempt from WCAG 1.4.3, but the kit keeps it legible at 3:1 and drawn
  // as unavailable (muted word, not-allowed cursor), still without opacity.
  test(`drawn (${scheme}): busy controls and the loading card keep their words at 4.5:1, with no opacity`, async () => {
    const { page, ctx } = await open(scheme, 'index.html');
    const r = await page.evaluate(() => {
      const out = {};
      const add = (name, el) => { out[name] = { ratio: window.m.drawn(el), opacity: window.m.opacity(el) }; };
      const busy = cls => { const b = document.createElement('button'); b.className = 'ui-btn ' + cls; b.textContent = 'Sending…'; b.setAttribute('aria-busy', 'true'); document.querySelector('.actions').append(b); return b; };
      add('busy default (the demo\'s Recording…)', document.querySelector('.ui-btn[aria-busy="true"]'));
      add('busy primary', busy('ui-btn--primary'));
      add('busy ghost', busy('ui-btn--ghost'));
      add('busy danger', busy('ui-btn--danger'));
      return out;
    });
    const chat = await open(scheme, 'chat.html');
    Object.assign(r, await chat.page.evaluate(() => {
      const out = {};
      for (const el of document.querySelectorAll('.ui-result-card--loading > *')) out['loading card ' + el.tagName.toLowerCase()] = { ratio: window.m.drawn(el), opacity: window.m.opacity(el.parentElement) };
      return out;
    }));
    const conf = await open(scheme, 'page.html');
    Object.assign(r, await conf.page.evaluate(async () => {
      const stop = document.getElementById('stop');
      stop.click();
      const b = await new Promise(res => { const t = setInterval(() => { const x = document.querySelector('.ui-confirm .ui-btn--danger'); if (x) { clearInterval(t); res(x); } }, 10); });
      b.setAttribute('aria-busy', 'true');
      return { 'busy danger in a confirm': { ratio: window.m.drawn(b), opacity: window.m.opacity(b) } };
    }));
    await conf.page.hover('.ui-confirm .ui-btn--danger');
    const hovered = await conf.page.evaluate(() => window.m.drawn(document.querySelector('.ui-confirm .ui-btn--danger')));
    r['busy danger in a confirm, hovered'] = { ratio: hovered, opacity: 1 };
    for (const [name, v] of Object.entries(r)) {
      assert.ok(v.ratio >= 4.5, `${scheme}: ${name} is ${v.ratio.toFixed(2)}:1`);
      assert.equal(v.opacity, 1, `${scheme}: ${name} is not dimmed by opacity`);
    }
    await ctx.close(); await chat.ctx.close(); await conf.ctx.close();
  });

  test(`drawn (${scheme}): a disabled button and a disabled field stay legible at 3:1, with no opacity`, async () => {
    const { page, ctx } = await open(scheme, 'index.html');
    const r = await page.evaluate(() => {
      const out = {};
      const add = (name, el) => { out[name] = { ratio: window.m.drawn(el), opacity: window.m.opacity(el), cursor: getComputedStyle(el).cursor }; };
      const btn = document.createElement('button'); btn.className = 'ui-btn'; btn.textContent = 'Restart'; btn.disabled = true; document.querySelector('.actions').append(btn);
      const ghost = document.createElement('button'); ghost.className = 'ui-btn ui-btn--ghost'; ghost.textContent = 'Cancel'; ghost.disabled = true; document.querySelector('.actions').append(ghost);
      const field = document.createElement('input'); field.className = 'ui-field'; field.value = 'Locked'; field.disabled = true; document.querySelector('.actions').append(field);
      add('disabled button', btn); add('disabled ghost button', ghost); add('disabled primary (the demo\'s Save code)', document.querySelector('.ui-btn--primary:disabled')); add('disabled field', field);
      return out;
    });
    for (const [name, v] of Object.entries(r)) {
      assert.ok(v.ratio >= 3, `${scheme}: ${name} is ${v.ratio.toFixed(2)}:1`);
      assert.equal(v.opacity, 1, `${scheme}: ${name} is not dimmed by opacity`);
      assert.equal(v.cursor, 'not-allowed', `${scheme}: ${name} says it is unavailable`);
    }
    await ctx.close();
  });
}

for (const scheme of ['dark', 'light']) {
  // K-06. The track is the well on a plate that is nearly the same grey (1.10:1 dark, 1.19:1 light), so an empty meter
  // was nearly invisible. It has a 1px edge in the field line (3:1), and the fill inside it keeps its size.
  test(`drawn (${scheme}): the meter's track has an edge at 3:1 against what it sits on`, async () => {
    for (const file of ['page.html', 'index.html', 'say.html']) {
      const { page, ctx } = await open(scheme, file);
      const r = await page.evaluate(() => {
        const meter = document.querySelector('.ui-meter');
        const empty = meter.cloneNode(true); empty.querySelector('i').style.width = '0%'; meter.after(empty);
        const box = meter.getBoundingClientRect(), fill = meter.querySelector('i').getBoundingClientRect();
        return { edge: window.m.edge(meter), emptyEdge: window.m.edge(empty), height: box.height, fillHeight: fill.height };
      });
      assert.ok(r.edge >= 3, `${scheme} ${file}: the meter's edge is ${r.edge.toFixed(2)}:1 on its plate`);
      assert.ok(r.emptyEdge >= 3, `${scheme} ${file}: an empty meter's edge is ${r.emptyEdge.toFixed(2)}:1`);
      assert.equal(r.height, 8, `${file}: the meter is still 8px tall, edge included`);
      await ctx.close();
    }
  });
}

// K-04. The table in docs/contrast.md lists pairs by hand; this file measures what the stylesheets draw. So that a
// dimmed state cannot come back unmeasured, no rule may fade a control, field or card that carries words by opacity.
test('no kit rule fades a button, field, card or check with opacity (a state is drawn from tokens and measured above)', async () => {
  const fs = await import('node:fs');
  const css = fs.readFileSync(path.join(root, 'src/components.css'), 'utf8');
  const dimmed = [...css.matchAll(/([^{}]+)\{([^{}]*\bopacity:\s*(?!1\b)[\d.]+[^{}]*)\}/g)]
    .map(m => m[1].trim().split('\n').pop()).filter(sel => /\.ui-(btn|field|result-card|check)/.test(sel));
  assert.deepEqual(dimmed, [], 'these rules dim text by opacity; draw the state from tokens and add it to the measurements above');
});
