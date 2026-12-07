// A33 P1 (kit 2.27.0): the Decisions group and its row, in a real browser.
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

async function open(width = 390, scheme = 'light', reducedMotion = 'no-preference') {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme, reducedMotion });
  const page = await ctx.newPage();
  await page.goto(fixture);
  // A fake onAnswer the test settles by hand: window.calls records each call, window.settle(ok|fail|value) ends the oldest.
  await page.evaluate(() => {
    window.calls = [];
    window.pending = [];
    window.onAnswer = (id, answer) => new Promise((res, rej) => { window.calls.push([id, answer]); window.pending.push({ res, rej }); });
    window.mount = (list, opts) => {
      document.getElementById('host').replaceChildren(window.ApplianceNeeds.renderDecisions(list, { here: new URL('http://10.0.0.80/'), onAnswer: window.onAnswer, ...opts }));
    };
  });
  return page;
}
const choice = { id: 'a27-shape', question: 'Which Activity shape?', options: ['Feed', 'Table', 'Cards'], recommended: 'Table', link: '/spec', kind: 'choice' };
const text = { id: 'a30-line', question: 'Write the A30 line', options: [], link: '', kind: 'text' };

test('empty, missing and fully answered lists draw no group', async () => {
  const page = await open();
  const r = await page.evaluate(([c]) => {
    const out = [];
    for (const l of [[], undefined, null, 'x', [{ ...c, answered_at: '2026-11-21T10:00:00Z', answer: 'Feed' }], [{ id: '', question: 'q' }, { id: 'z' }, null]]) {
      window.mount(l);
      out.push(document.getElementById('host').children.length);
    }
    return out;
  }, [choice]);
  assert.deepEqual(r, [0, 0, 0, 0, 0, 0]);
  await page.close();
});

test('renders the heading with a count, option buttons, the recommended mark in words, and the link', async () => {
  const page = await open();
  const r = await page.evaluate(([c, t]) => {
    window.mount([c, t]);
    const sec = document.querySelector('.ui-decisions');
    const rows = [...sec.querySelectorAll('.ui-decision')];
    const btns = [...rows[0].querySelectorAll('button')].map(b => ({ text: b.textContent, primary: b.classList.contains('ui-btn--primary') }));
    return { heading: sec.querySelector('h3').textContent, labelled: sec.getAttribute('aria-labelledby') === sec.querySelector('h3').id, n: rows.length,
      q: rows[0].querySelector('.ui-decision__q').textContent, btns, link: rows[0].querySelector('a')?.getAttribute('href'),
      textarea: rows[1].querySelector('textarea')?.maxLength, send: rows[1].querySelector('button')?.textContent, rowButtons: rows[1].querySelectorAll('button').length,
      tone: rows[0].dataset.tone, group: rows[0].querySelector('[role=group]')?.getAttribute('aria-labelledby') === rows[0].querySelector('.ui-decision__q').id };
  }, [choice, text]);
  assert.equal(r.heading, 'Decisions (2)');
  assert.ok(r.labelled && r.group);
  assert.equal(r.n, 2);
  assert.equal(r.q, 'Which Activity shape?');
  assert.deepEqual(r.btns, [{ text: 'Feed', primary: false }, { text: 'TableRecommended', primary: false }, { text: 'Cards', primary: false }]);
  assert.equal(r.link, 'http://10.0.0.80/spec');
  assert.equal(r.textarea, 500);
  assert.equal(r.send, 'Send');
  assert.equal(r.rowButtons, 1);
  assert.equal(r.tone, 'attention');
  await page.close();
});

test('question, options and answers are text, never markup', async () => {
  const page = await open();
  const r = await page.evaluate(() => {
    const evil = { id: 'x', question: '<img src=x onerror=window.x=1><b>q</b>', options: ['<script>window.x=2</script>', '<i>b</i>'], recommended: '<i>b</i>', kind: 'choice' };
    window.mount([evil]);
    const host = document.getElementById('host');
    return { markup: host.querySelectorAll('img,script,b,i').length, q: host.querySelector('.ui-decision__q').textContent, first: host.querySelector('button').textContent, x: window.x };
  });
  assert.equal(r.markup, 0);
  assert.equal(r.q, '<img src=x onerror=window.x=1><b>q</b>');
  assert.equal(r.first, '<script>window.x=2</script>');
  assert.equal(r.x, undefined);
  await page.close();
});

test('a double tap calls onAnswer once; the row is aria-disabled, keeps focus and says so while pending', async () => {
  const page = await open();
  await page.evaluate(([c]) => window.mount([c]), [choice]);
  await page.locator('button', { hasText: 'Feed' }).dblclick();
  const r = await page.evaluate(() => ({ calls: window.calls,
    ariaDisabled: [...document.querySelectorAll('.ui-decision button')].map(b => b.getAttribute('aria-disabled')),
    nativeDisabled: [...document.querySelectorAll('.ui-decision button')].map(b => b.disabled),
    focused: document.activeElement?.textContent,
    note: document.querySelector('.ui-decision__note').textContent, busy: document.querySelector('.ui-decision').getAttribute('aria-busy'),
    state: document.querySelector('.ui-decision').dataset.state }));
  assert.deepEqual(r.calls, [['a27-shape', 'Feed']]);
  assert.deepEqual(r.ariaDisabled, ['true', 'true', 'true']);
  assert.deepEqual(r.nativeDisabled, [false, false, false]);
  assert.equal(r.focused, 'Feed');
  assert.equal(r.note, 'Recording your answer');
  assert.equal(r.busy, 'true');
  assert.equal(r.state, 'pending');
  await page.close();
});

test('success removes the row and says what was recorded; the count drops; the last row leaves only the line', async () => {
  const page = await open();
  await page.evaluate(([c, t]) => window.mount([c, t]), [choice, text]);
  await page.locator('button', { hasText: 'Cards' }).click();
  await page.evaluate(() => window.pending[0].res(true));
  await page.waitForFunction(() => document.querySelectorAll('.ui-decision').length === 1);
  let r = await page.evaluate(() => ({ heading: document.querySelector('h3').textContent, status: document.querySelector('.ui-decisions__status').textContent,
    focus: document.activeElement.tagName }));
  assert.equal(r.heading, 'Decisions (1)');
  assert.equal(r.status, 'Recorded: Cards');
  assert.equal(r.focus, 'TEXTAREA');
  await page.fill('textarea', '  ship it  ');
  await page.locator('.ui-decision__send').click();
  await page.evaluate(() => window.pending[1].res('ship it (stored)'));
  await page.waitForFunction(() => document.querySelectorAll('.ui-decision').length === 0);
  r = await page.evaluate(() => ({ calls: window.calls, status: document.querySelector('.ui-decisions__status').textContent,
    heading: document.querySelector('h3').hidden, list: document.querySelector('ul').hidden, focus: document.activeElement.className }));
  assert.deepEqual(r.calls, [['a27-shape', 'Cards'], ['a30-line', 'ship it']]);
  assert.equal(r.status, 'Recorded: ship it (stored)');
  assert.ok(r.heading && r.list);
  assert.equal(r.focus, 'ui-decisions__status');
  await page.close();
});

test('a rejection or a resolved false keeps the row, says Not recorded, re-enables it and returns focus; a retry can succeed', async () => {
  const page = await open();
  await page.evaluate(([c]) => window.mount([c]), [choice]);
  for (const fail of ['rej', 'false']) {
    await page.locator('button', { hasText: 'Feed' }).click();
    await page.evaluate(f => (f === 'rej' ? window.pending.shift().rej(new Error('503')) : window.pending.shift().res(false)), fail);
    await page.waitForFunction(() => document.querySelector('.ui-decision').dataset.state === 'failed');
    const r = await page.evaluate(() => ({ rows: document.querySelectorAll('.ui-decision').length, note: document.querySelector('.ui-decision__note').textContent,
      kind: document.querySelector('.ui-decision__note').dataset.kind, disabled: [...document.querySelectorAll('.ui-decision button')].map(b => b.disabled),
      focus: document.activeElement.textContent, recorded: document.body.textContent.includes('Recorded') }));
    assert.equal(r.rows, 1, fail);
    assert.equal(r.note, 'Not recorded. Try again.');
    assert.equal(r.kind, 'failed');
    assert.deepEqual(r.disabled, [false, false, false]);
    assert.equal(r.focus, 'Feed');
    assert.equal(r.recorded, false);
  }
  await page.locator('button', { hasText: 'Feed' }).click();
  await page.evaluate(() => window.pending.shift().res({}));
  await page.waitForFunction(() => document.querySelectorAll('.ui-decision').length === 0);
  assert.equal(await page.evaluate(() => window.calls.length), 3);
  await page.close();
});

test('a synchronous throw from onAnswer is a failure, not a crash', async () => {
  const page = await open();
  await page.evaluate(([c]) => window.mount([c], { onAnswer: () => { throw new Error('x'); } }), [choice]);
  await page.locator('button', { hasText: 'Feed' }).click();
  await page.waitForFunction(() => document.querySelector('.ui-decision').dataset.state === 'failed');
  assert.equal(await page.evaluate(() => document.querySelector('.ui-decision__note').textContent), 'Not recorded. Try again.');
  await page.close();
});

test('without onAnswer, a one-option choice or an unknown kind the row is disabled and says it cannot be answered here', async () => {
  const page = await open();
  const r = await page.evaluate(([c]) => {
    const out = [];
    for (const [d, o] of [[c, { onAnswer: null }], [{ ...c, options: ['Only'] }, {}], [{ ...c, kind: 'weird' }, {}]]) {
      window.mount([d], o);
      out.push({ disabled: [...document.querySelectorAll('.ui-decision button')].every(b => b.disabled), note: document.querySelector('.ui-decision__note').textContent });
    }
    return out;
  }, [choice]);
  for (const x of r) assert.deepEqual(x, { disabled: true, note: "This decision can't be answered here" });
  await page.close();
});

test('an empty text answer is not sent', async () => {
  const page = await open();
  await page.evaluate(([t]) => window.mount([t]), [text]);
  await page.fill('textarea', '   ');
  await page.locator('.ui-decision__send').click();
  const r = await page.evaluate(() => ({ calls: window.calls.length, note: document.querySelector('.ui-decision__note').textContent }));
  assert.equal(r.calls, 0);
  assert.equal(r.note, 'Write an answer first');
  await page.close();
});

test('loading and error states draw the group line, not rows and not an empty group', async () => {
  const page = await open();
  const r = await page.evaluate(() => {
    const out = [];
    for (const s of ['loading', 'error']) {
      window.mount(undefined, { state: s });
      out.push({ status: document.querySelector('.ui-decisions__status').textContent, title: document.querySelector('h3').hidden, rows: document.querySelectorAll('.ui-decision').length });
    }
    return out;
  });
  assert.deepEqual(r, [{ status: 'Loading decisions', title: true, rows: 0 }, { status: "Decisions couldn't be read", title: true, rows: 0 }]);
  await page.close();
});

test('spec links: same-origin kept, allowed https origin external, others dropped', async () => {
  const page = await open();
  const r = await page.evaluate(([c]) => {
    const href = (link, o) => { window.mount([{ ...c, link }], o); const a = document.querySelector('.ui-decision__link'); return a && { href: a.getAttribute('href'), target: a.target, rel: a.rel, text: a.textContent }; };
    return [href('/spec'), href('https://github.com/azmusgb/pi-hub/x.md', { allowOrigins: ['https://github.com'] }), href('https://github.com/x'), href('javascript:x', { allowOrigins: ['https://github.com'] }), href('http://github.com/x', { allowOrigins: ['https://github.com'] })];
  }, [choice]);
  assert.deepEqual(r[0], { href: 'http://10.0.0.80/spec', target: '', rel: '', text: 'Open the spec' });
  assert.deepEqual(r[1], { href: 'https://github.com/azmusgb/pi-hub/x.md', target: '_blank', rel: 'noopener noreferrer', text: 'Open the spec ↗' });
  assert.deepEqual(r.slice(2), [null, null, null]);
  await page.close();
});

test('keyboard only: Tab reaches each option, the link, the text box and Send in order, and Enter on an option answers', async () => {
  const page = await open();
  await page.evaluate(([c, t]) => window.mount([c, t]), [choice, text]);
  const seen = [];
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => document.activeElement.textContent || document.activeElement.tagName)); }
  assert.deepEqual(seen, ['Feed', 'TableRecommended', 'Cards', 'Open the spec', 'TEXTAREA', 'Send']);
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(() => window.calls), [['a27-shape', 'Table']]);
  await page.close();
});

test('every control has a visible focus ring and is at least 44px high, at phone and desktop, light and dark, with a long question', async () => {
  for (const [width, scheme] of [[390, 'light'], [390, 'dark'], [1366, 'light'], [1366, 'dark']]) {
    const page = await open(width, scheme, 'reduce');
    const long = { ...choice, question: 'Which shape should the Activity page take when the answer needs a very long and unbroken description ' + 'x'.repeat(120), options: ['A rather long option label that has to wrap on a narrow phone screen without clipping', 'Short'], recommended: 'Short' };
    await page.evaluate(([c, t, l]) => window.mount([c, t, l]), [choice, text, long]);
    const r = await page.evaluate(() => {
      const els = [...document.querySelectorAll('.ui-decision button, .ui-decision textarea, .ui-decision a')];
      return { small: els.filter(e => e.getBoundingClientRect().height < 44).map(e => e.textContent), overflow: document.documentElement.scrollWidth > innerWidth,
        rows: [...document.querySelectorAll('.ui-decision')].map(li => li.scrollWidth <= li.clientWidth) };
    });
    assert.deepEqual(r.small, [], `${width} ${scheme}`);
    assert.equal(r.overflow, false, `${width} ${scheme}`);
    assert.ok(r.rows.every(Boolean), `${width} ${scheme}`);
    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return { style: s.outlineStyle, w: s.outlineWidth }; });
    assert.equal(ring.style, 'solid'); assert.equal(ring.w, '2px');
    await page.close();
  }
});

test('the failed note is the bad colour and the question the text colour, in both themes (pairs docs/contrast.md measures)', async () => {
  for (const scheme of ['light', 'dark']) {
    const page = await open(390, scheme);
    await page.evaluate(([c]) => window.mount([c], { onAnswer: () => Promise.resolve(false) }), [choice]);
    await page.locator('button', { hasText: 'Feed' }).click();
    await page.waitForFunction(() => document.querySelector('.ui-decision').dataset.state === 'failed');
    const r = await page.evaluate(() => {
      const c = v => { const d = document.createElement('i'); d.style.color = `var(${v})`; document.body.append(d); return getComputedStyle(d).color; };
      return { note: getComputedStyle(document.querySelector('.ui-decision__note')).color, bad: c('--ui-bad') };
    });
    assert.equal(r.note, r.bad, scheme);
    await page.close();
  }
});

test('needs.css draws no animation or transition for the group (nothing for reduced motion to switch off)', async () => {
  const css = (await import('node:fs')).readFileSync(path.join(root, 'dist/needs.css'), 'utf8');
  assert.doesNotMatch(css, /animation|transition|@keyframes/);
});

// The recommended tag is drawn in its button's own label colour, a pair docs/contrast.md measures (onAccent on accent for
// a primary button); fading it would make an unmeasured pair (DESIGN.md: a new pairing gets a row before it ships).
test('the recommended tag is not faded: it keeps its button label colour', async () => {
  const css = (await import('node:fs')).readFileSync(path.join(root, 'dist/needs.css'), 'utf8');
  const rule = css.match(/\.ui-decision__rec\{[^}]*\}/)?.[0];
  assert.ok(rule, 'the .ui-decision__rec rule exists');
  assert.doesNotMatch(rule, /opacity|color/);
});

// Plan decision 5 (pi-hub docs/superpowers/plans/2026-11-21-a33-owner-decisions.md) & Issue #50: a failed refresh keeps
// the last rows, marked not current in a warn notice above the rows (with age when as_of is given); with no rows it
// draws a bad notice saying it could not be read.
test('stale and error: notice sits above the rows, uses warn/bad border and text colour (never grey), and includes age when given', async () => {
  const page = await open();
  const r = await page.evaluate(() => {
    const c = v => { const d = document.createElement('i'); d.style.color = `var(${v})`; document.body.append(d); return getComputedStyle(d).color; };
    const list = [{ id: 'a27-activity', question: 'Activity shape?', options: ['List', 'Cards'], recommended: 'List', kind: 'choice' }];
    window.mount(list, { state: 'stale' });
    const sec = document.querySelector('.ui-decisions');
    const st = sec.querySelector('.ui-decisions__status');
    const ul = sec.querySelector('.ui-decisions__list');
    const withRows = {
      status: st.textContent, kind: st.dataset.kind, rows: sec.querySelectorAll('.ui-decision').length,
      title: sec.querySelector('h3').textContent,
      aboveRows: (st.compareDocumentPosition(ul) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      color: getComputedStyle(st).color, border: getComputedStyle(st).borderLeftColor,
      text: c('--ui-text'), warn: c('--ui-warn'), bad: c('--ui-bad'),
    };
    window.mount(list, { state: 'stale', as_of: '2026-11-25T14:00:00Z', now: '2026-11-25T15:30:00Z', when: () => '10:41 PM' });
    const withAge = document.querySelector('.ui-decisions__status').textContent;
    window.mount([], { state: 'stale' });
    const stErr = document.querySelector('.ui-decisions__status');
    const none = {
      status: stErr?.textContent, rows: document.querySelectorAll('.ui-decision').length,
      color: getComputedStyle(stErr).color, border: getComputedStyle(stErr).borderLeftColor,
    };
    window.mount([{ id: 'a30-line', question: 'Write the A30 line', options: [], kind: 'text' }]);
    const labelSize = getComputedStyle(document.querySelector('.ui-decision__label')).fontSize;
    const fs2 = (() => { const d = document.createElement('i'); d.style.fontSize = 'var(--ui-fs-2)'; document.body.append(d); return getComputedStyle(d).fontSize; })();
    return { withRows, withAge, none, labelSize, fs2 };
  });
  assert.equal(r.withRows.status, "Not current: couldn't refresh the decisions");
  assert.equal(r.withRows.kind, 'stale');
  assert.equal(r.withRows.rows, 1);
  assert.equal(r.withRows.title, 'Decisions (1)');
  assert.equal(r.withRows.aboveRows, true, 'stale notice sits above the decision rows');
  assert.equal(r.withRows.color, r.withRows.text, 'stale notice text is primary text colour, never grey');
  assert.equal(r.withRows.border, r.withRows.warn, 'stale notice border is warn colour');
  assert.equal(r.withAge, "Not current: couldn't refresh the decisions (since 10:41 PM)");
  assert.equal(r.none.status, "Decisions couldn't be read");
  assert.equal(r.none.rows, 0);
  assert.equal(r.none.color, r.withRows.text, 'error notice text is primary text colour, never grey');
  assert.equal(r.none.border, r.withRows.bad, 'error notice border is bad colour');
  assert.equal(r.labelSize, r.fs2, 'Your answer label uses --ui-fs-2, not --ui-fs-1');
  await page.close();
});

// 2.33.0 (Pi Hub A35 M1b): the multi and yes/no rows, the asker's context, and provenance labels.
const multi = { id: 'a35-pick', question: 'Which tabs first?', options: ['Overview', 'Decisions', 'Evidence'], recommended: ['Overview', 'Evidence'], kind: 'multi',
  context: 'M1b draws three of five tabs.', why_needed: 'It sets the order of PRs.', rationale: 'Overview answers most questions.' };
const yesno = { id: 'a35-yes', question: 'Ship the summary view now?', options: [], recommended: 'Yes', kind: 'yesno' };

test('a multi row is a labelled box per option and one Send; the answer is the ticked options in their order', async () => {
  const page = await open();
  await page.evaluate(([m]) => window.mount([m]), [multi]);
  const before = await page.evaluate(() => {
    const row = document.querySelector('.ui-decision');
    return { legend: row.querySelector('legend').textContent, boxes: [...row.querySelectorAll('input[type=checkbox]')].map(b => b.labels[0].textContent),
      context: row.querySelector('.ui-decision__context').textContent, why: [...row.querySelectorAll('.ui-decision__why')].map(p => p.textContent),
      sends: row.querySelectorAll('button').length };
  });
  assert.equal(before.legend, 'Choose any that apply');
  assert.deepEqual(before.boxes, ['OverviewRecommended', 'Decisions', 'EvidenceRecommended']);
  assert.equal(before.context, 'M1b draws three of five tabs.');
  assert.deepEqual(before.why, ['Why it is asked: It sets the order of PRs.', 'Why it is recommended: Overview answers most questions.']);
  assert.equal(before.sends, 1);
  await page.locator('.ui-decision__send').click();
  const empty = await page.evaluate(() => ({ calls: window.calls.length, note: document.querySelector('.ui-decision__note').textContent, focus: document.activeElement.type }));
  assert.deepEqual(empty, { calls: 0, note: 'Choose at least one first', focus: 'checkbox' });
  await page.getByRole('checkbox', { name: 'Evidence' }).check();
  await page.getByRole('checkbox', { name: 'Overview' }).check();
  await page.locator('.ui-decision__send').dblclick();
  await page.evaluate(() => window.pending[0].res(true));
  await page.waitForFunction(() => document.querySelectorAll('.ui-decision').length === 0);
  const r = await page.evaluate(() => ({ calls: window.calls, status: document.querySelector('.ui-decisions__status').textContent }));
  assert.deepEqual(r.calls, [['a35-pick', ['Overview', 'Evidence']]]);
  assert.equal(r.status, 'Recorded: Overview, Evidence');
  await page.close();
});

test('a failed multi answer keeps the ticks and re-enables the boxes', async () => {
  const page = await open();
  await page.evaluate(([m]) => window.mount([m]), [multi]);
  await page.getByRole('checkbox', { name: 'Decisions' }).check();
  await page.locator('.ui-decision__send').click();
  await page.evaluate(() => window.pending[0].res(false));
  await page.waitForFunction(() => document.querySelector('.ui-decision').dataset.state === 'failed');
  const r = await page.evaluate(() => ({ ticked: [...document.querySelectorAll('.ui-decision input:checked')].map(b => b.value),
    disabled: [...document.querySelectorAll('.ui-decision input, .ui-decision button')].some(c => c.disabled) }));
  assert.deepEqual(r, { ticked: ['Decisions'], disabled: false });
  await page.close();
});

test('a yes/no row draws Yes and No in the kit\'s words, whatever options it carries', async () => {
  const page = await open();
  await page.evaluate(([y]) => window.mount([{ ...y, options: ['<b>Sure</b>'] }]), [yesno]);
  const btns = await page.evaluate(() => [...document.querySelectorAll('.ui-decision button')].map(b => [b.textContent, b.classList.contains('ui-btn--primary')]));
  assert.deepEqual(btns, [['YesRecommended', false], ['No', false]]);
  await page.locator('button', { hasText: 'No' }).click();
  assert.deepEqual(await page.evaluate(() => window.calls), [['a35-yes', 'No']]);
  await page.close();
});

test('a kind the kit does not draw yet stays disabled with its reason', async () => {
  const page = await open();
  await page.evaluate(() => window.mount([{ id: 'a35-rank', question: 'Order these', options: ['a', 'b'], kind: 'rank' }]));
  const r = await page.evaluate(() => ({ note: document.querySelector('.ui-decision__note').textContent,
    disabled: [...document.querySelectorAll('.ui-decision button')].every(b => b.disabled) }));
  assert.deepEqual(r, { note: "This decision can't be answered here", disabled: true });
  await page.close();
});

test('provenance: each level in its words; only live draws a lamp; a level missing its words draws nothing', async () => {
  const page = await open();
  const r = await page.evaluate(() => {
    const P = window.ApplianceNeeds.provenance;
    const out = {};
    for (const [lvl, v] of [['live', {}], ['reported', { when: '09:40' }], ['checked', { when: '09:40' }], ['imported', { source: 'pi-hub@4ef3c14' }],
      ['owner', {}], ['unavailable', { when: '09:12' }], ['unavailable', {}]]) {
      const s = P(lvl, v);
      document.body.append(s);
      out[lvl + (v.when || v.source ? '' : '-bare')] = [s.textContent, getComputedStyle(s, '::before').backgroundColor];
    }
    return { out, bad: [P('verified', {}), P('reported', {}), P('imported', { when: 'x' })].map(x => x === null),
      markup: P('imported', { source: '<b>x</b>' }).children.length };
  });
  assert.equal(r.out['live-bare'][0], 'Live');
  assert.equal(r.out.reported[0], 'Reported 09:40');
  assert.equal(r.out.checked[0], 'Checked 09:40');
  assert.equal(r.out.imported[0], 'Imported from pi-hub@4ef3c14');
  assert.equal(r.out['owner-bare'][0], 'Recorded by you');
  assert.equal(r.out.unavailable[0], 'No report since 09:12');
  assert.equal(r.out['unavailable-bare'][0], 'No report yet');
  for (const [k, [, bg]] of Object.entries(r.out)) assert.equal(bg === 'rgba(0, 0, 0, 0)', k !== 'live-bare', k);
  assert.deepEqual(r.bad, [true, true, true]);
  assert.equal(r.markup, 0);
  await page.close();
});

test('after a row is recorded, focus lands on the next multi row\'s first box, not its Send; a multi row is one option per row', async () => {
  const page = await open(820);
  await page.evaluate(([y, m]) => window.mount([y, m]), [yesno, multi]);
  const lefts = await page.evaluate(() => new Set([...document.querySelectorAll('.ui-decision__check')].map(l => Math.round(l.getBoundingClientRect().left))).size);
  assert.equal(lefts, 1);
  await page.locator('button', { hasText: 'No' }).click();
  await page.evaluate(() => window.pending[0].res(true));
  await page.waitForFunction(() => document.querySelectorAll('.ui-decision').length === 1);
  assert.deepEqual(await page.evaluate(() => [document.activeElement.type, document.activeElement.value]), ['checkbox', 'Overview']);
  await page.close();
});

// Audit rank 1 (kit 2.35.0): "One primary per area" and the recommended answer is "marked in words", not in the accent.
// Only a Send (text, multi) is the group's primary action; a choice or yes/no answer is never accent-filled.
test('2.35.0: the recommended answer and yes/no are neutral buttons marked in words; only Send is primary', async () => {
  const page = await open();
  const r = await page.evaluate(([c, t, m, y]) => {
    window.mount([c, t, m, y]);
    const accent = (() => { const d = document.createElement('i'); d.style.color = getComputedStyle(document.documentElement).getPropertyValue('--ui-accent'); document.body.append(d); const v = getComputedStyle(d).color; d.remove(); return v; })();
    const filled = [...document.querySelectorAll('.ui-decisions button')].filter(b => getComputedStyle(b).backgroundColor === accent).map(b => b.textContent);
    const rec = [...document.querySelectorAll('.ui-decisions .ui-decision__options button')].find(b => b.textContent.startsWith('Table'));
    return { filled, recText: rec.textContent, recClass: rec.className };
  }, [choice, text, multi, yesno]);
  assert.deepEqual(r.filled, ['Send', 'Send'], 'the two Send buttons are the only accent-filled ones');
  assert.equal(r.recText, 'TableRecommended');
  assert.doesNotMatch(r.recClass, /primary/);
  await page.close();
});

// Audit rank 3: the group title is a section heading (same size, weight and stretch as ui-section h2).
test('2.35.0: the Decisions title takes the ui-section heading style', async () => {
  const page = await open();
  const r = await page.evaluate(([c]) => {
    window.mount([c]);
    const sec = document.createElement('section'); sec.className = 'ui-section'; sec.innerHTML = '<h2>Answered</h2>';
    document.getElementById('host').append(sec);
    const f = e => { const s = getComputedStyle(e); return [s.fontSize, s.fontWeight, s.fontStretch]; };
    return { title: f(document.querySelector('.ui-decisions__title')), h2: f(sec.querySelector('h2')) };
  }, [choice]);
  assert.deepEqual(r.title, r.h2);
  await page.close();
});

// Audit rank 9: a busy button looks waiting (not-allowed, no hover change); since 2.42 it is drawn (the well, muted word, dashed edge), not dimmed.
test('2.35.0: .ui-btn[aria-busy="true"] is drawn as waiting, not-allowed and ignores hover', async () => {
  const page = await open();
  await page.evaluate(() => {
    const b = document.createElement('button'); b.className = 'ui-btn'; b.id = 'busy'; b.type = 'button'; b.textContent = 'Recording'; b.setAttribute('aria-busy', 'true');
    const n = document.createElement('button'); n.className = 'ui-btn'; n.id = 'idle'; n.type = 'button'; n.textContent = 'Record';
    document.getElementById('host').append(b, n);
  });
  const st = () => page.evaluate(() => { const s = getComputedStyle(document.getElementById('busy')); return { opacity: s.opacity, cursor: s.cursor, bg: s.backgroundColor, edge: s.borderTopStyle }; });
  const before = await st();
  await page.hover('#busy');
  const after = await st();
  assert.equal(before.cursor, 'not-allowed');
  assert.equal(before.opacity, '1', 'not dimmed: its word is drawn at full strength');
  assert.equal(before.edge, 'dashed', 'waiting is shown by a dashed edge');
  assert.equal(after.bg, before.bg, 'no hover change');
  await page.hover('#idle');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('idle')).opacity), '1');
  await page.close();
});

test('recording a text answer containing {text} does not double-substitute', async () => {
  const page = await open();
  await page.evaluate(([t]) => window.mount([t], { onAnswer: (_, a) => Promise.resolve(a) }), [text]);
  await page.fill('textarea', 'Keep {text} literal');
  await page.locator('.ui-decision__send').click();
  await page.waitForFunction(() => document.querySelector('.ui-decisions__status').dataset.kind === 'recorded');
  assert.equal(await page.locator('.ui-decisions__status').textContent(), 'Recorded: Keep {text} literal');
  await page.close();
});

test('recording a decision skips a disabled unanswerable sibling and focuses status', async () => {
  const page = await open();
  const unanswerable = { id: 'bad-q', question: 'Broken choice?', options: ['Only one'], kind: 'choice' };
  await page.evaluate(([c, u]) => window.mount([c, u], { onAnswer: () => Promise.resolve(true) }), [choice, unanswerable]);
  await page.locator('button', { hasText: 'Feed' }).click();
  await page.waitForFunction(() => document.querySelector('.ui-decisions__status').dataset.kind === 'recorded');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'ui-decisions__status');
  await page.close();
});
