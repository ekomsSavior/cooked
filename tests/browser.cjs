// Build first. This offline smoke test needs Playwright and Chromium.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const html = fs.readFileSync(path.resolve(__dirname, '../dist/index.html'), 'utf8');

test('COOKED offline workspace', async (t) => {
  const server = require('node:http').createServer((request, response) => {
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.end(html);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  t.after(() => browser.close());
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [820, 768],
  ]) {
    await t.test(width + 'px', async () => {
      const page = await browser.newPage({ viewport: { width, height } });
      const unexpected = [];
      page.on('pageerror', (error) => unexpected.push(error.message));
      await page.route('**/*', (r) => {
        if (r.request().url() === url) return r.continue();
        unexpected.push(r.request().url());
        return r.abort();
      });
      page.setDefaultTimeout(9000);
      const click = (selector) => page.locator(selector).click();
      await page.goto(url + '#data');
      await page.fill('#filter', 'SGP');
      await click('#records button');
      const coords = await page.locator('.tag.chosen').first().boundingBox();
      assert.ok(coords.x > 0 && coords.y > 0);
      await page.keyboard.press('/');
      assert.ok(await page.locator('#query').evaluate((el) => el === document.activeElement));
      await click('nav [data-view=galaxy]');
      const text = (selector) => page.locator(selector).innerText();
      const find = async (query) => {
        await page.fill('#query', query);
        await page.press('#query', 'Enter');
      };
      assert.match(await text('#metrics'), /9,865/);
      assert.equal(await page.locator('.tag:not(.center)').count(), 6);
      assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
      await page.locator('.tag').filter({ hasText: 'Oceania' }).click();
      assert.equal(await page.locator('#members button').count(), 6);
      assert.match(await text('#members'), /French Polynesia/);
      await click('#close-selection');
      await find('Ashburn');
      assert.match(await text('#inspector'), /57 Atlas records/);
      assert.match(await text('#inspector'), /57 of 57 records named/);
      await click('#all-orgs');
      assert.equal(await page.locator('#org-results button').count(),29);
      await page.fill('#org-query','Equinix');
      await click('#org-results button');
      assert.match(await text('#content'), /Equinix/);
      await click('#dismiss');
      await click('#close-selection');
      await click('[data-view=galaxy]');
      await find('Singapore');
      assert.match(await text('#inspector'), /69 Atlas records/);
      assert.match(await text('#inspector'), /1.1 EB/);
      assert.match(await text('#inspector'), /Alphabet Inc/);
      await click('#switch');
      assert.ok(page.url().endsWith('#map'));
      await click('#close-selection');
      for (const view of ['globe', 'flat']) {
        await click('[data-projection="' + view + '"]');
        await click('#plus');
        await click('#minus');
        await click('#fit');
      }
      await click('[data-view=galaxy]');
      await click('#pause');
      await page.waitForTimeout(120);
      await click('#pause');
      assert.match(await text('#tally'), /4,399/);
      await click('#layer');
      await click('[data-layer=internet]');
      assert.match(await text('#metrics'), /106/);
      await click('#layer');
      await click('[data-layer=traffic]');
      await page.setInputFiles('#import', {
        name: 'empty.json',
        mimeType: 'application/json',
        buffer: Buffer.from('{}'),
      });
      await page.waitForSelector('#alert:not(:empty)');
      const input = {
        start: '2026-01-01T00:00:00Z',
        end: '2026-01-02T00:00:00Z',
        rule: 'Validation only',
        rows: [{ id: 'SGP', requests: 0, flagged: 0 }],
      };
      await page.setInputFiles('#import', {
        name: 'validation.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(input)),
      });
      await page.waitForSelector('#modal', { state: 'hidden' });
      await find('SGP');
      assert.match(await text('#inspector'), /Flagged\s+0 · —/);
      await click('[data-view=data]');
      assert.equal(await page.locator('#records tr').count(), 126);
      await page.selectOption('#filter-region', 'OC');
      assert.equal(await page.locator('#records tr').count(), 6);
      await page.selectOption('#filter-region', '');
      await page.fill('#filter', 'SGP');
      assert.equal(await page.locator('#records tr').count(), 1);
      await click('#export');
      const read = async (selector) => {
        const [file] = await Promise.all([page.waitForEvent('download'), click(selector)]);
        const txt = fs.readFileSync(await file.path(), 'utf8');
        assert.ok(!txt.includes(input.rule));
        return txt;
      };
      assert.equal(JSON.parse(await read('[data-save=json]')).countries[0].n_records, 69);
      const geo=JSON.parse(await read('[data-save=geojson]'));
      assert.equal(geo.features.length, 3);
      assert.equal(new Set(geo.features.map(f=>f.geometry.coordinates.join(','))).size, 3);
      assert.equal(geo.features.reduce((s,f)=>s+f.properties.n_records,0),50);
      assert.ok(geo.features.every(f=>f.properties.coord_precision==='city'));
      assert.equal((await read('[data-save=csv]')).trim().split('\n').length, 2);
      assert.equal(
        await read('[data-save=original]'),
        fs.readFileSync(path.resolve(__dirname, '../data/dc_atlas_count_adm0.csv'), 'utf8'),
      );
      assert.equal(JSON.parse(await read('#company-export')).length, 35);
      assert.equal((await read('#itu-export')).trim().split('\n').length, 143);
      assert.equal((await read('#org-export')).trim().split('\n').length,2710);
      await click('#dismiss');
      await click('#reports summary');
      await page.selectOption('#evidence','yes');
      assert.equal(await page.locator('#report-rows tr').count(),5);
      await page.fill('#report-query','B02');
      await click('[data-report]');
      assert.match(await text('#content'), /16.488 PB/);
      assert.doesNotMatch(await text('#content'), /VIH-B01/);
      await click('#dismiss');
      assert.equal((await read('#download-volumes')).trim().split('\n').length,6);
      await page.selectOption('#evidence','no');
      await page.fill('#report-query','');
      assert.equal(await page.locator('#report-rows tr').count(),30);
      await click('#reports summary');
      await click('#records button');
      assert.match(await text('#inspector h2'), /Singapore/);
      assert.ok(!(await text('#inspector')).includes(input.rule));
      assert.deepEqual(unexpected, []);
      await page.close();
    });
  }
});
