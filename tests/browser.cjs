// Test the downloadable files directly, without an HTTP server or a real-time wait.
const { chromium } = require("playwright-core");
const { readFileSync } = require("node:fs");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "..");
const url = pathToFileURL(path.join(root, "index.html")).href;

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    headless: true,
  });
  try {
    const page = await browser.newPage({ timezoneId: 'Asia/Kuala_Lumpur', viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const text = id => page.locator('#'+id).textContent();
    const click = selector => page.locator(selector).click();
    const expectText = async (id, value) => assert.equal(await text(id), value, id);
    function check(label) {
      assert.deepEqual(errors, []);
      console.log("OK", label);
    }
    await page.clock.install({time:new Date("2026-06-01T15:00:00Z")});
    await page.clock.pauseAt(new Date("2026-06-01T15:01:00Z"));
    await page.goto(url);
    await expectText('time', '25:00');
    await page.locator('#theme').dispatchEvent('click');
    const theme = await page.locator('#theme').getAttribute('aria-pressed');
    await page.reload();
    assert.equal(await page.locator('#theme').getAttribute('aria-pressed'), theme);
    await page.keyboard.press('l');
    assert.equal(await page.locator('#week .week-day').count(), 7);
    await expectText('week-title', 'Last 7 days · 0 min');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Space');
    await expectText('action', 'Pause');
    await page.locator('#reset').dispatchEvent('click');
    check('Theme persistence, keyboard shortcuts, weekly chart');

    await click('#open-log');
    assert.equal(await page.locator("#export").isDisabled(), true);
    await click('#close-log');
    await click('[data-mode="short"]');
    await expectText('time', '05:00');
    await click('#toggle');
    await page.clock.fastForward(300100);
    await expectText('time', '00:00');
    await expectText('today-count', '0 sessions');
    await expectText('alarm-title', 'Break complete');
    await click('#dismiss');
    await click('[data-mode="long"]');
    await expectText('time', '15:00');
    await click('#toggle');
    await page.clock.fastForward(2000);
    page.once('dialog', d => d.dismiss());
    await click('button[data-mode="focus"]');
    await expectText('time', '14:58');
    page.once('dialog', d => d.accept());
    await click('button[data-mode="focus"]');
    await expectText('time', '25:00');
    check('Presets, empty log, mode confirmation and excluding breaks');
    await click('#more');
    await expectText('time', '26:00');
    await click('#less');
    await expectText('time', '25:00');
    await click('#sound');
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false');
    await click('#sound');
    await page.waitForFunction(() => document.getElementById("sound").ariaPressed === "true", null, {timeout:4000, polling:100});
    await click('#toggle');
    await page.clock.fastForward(60000);
    await expectText('time', '24:00');
    await click('#toggle');
    await expectText('action', 'Resume');
    await page.clock.fastForward(60000);
    await expectText('time', '24:00');
    await page.reload();
    await expectText('action', 'Resume');
    await click('#toggle');
    await page.clock.fastForward(60000);
    await page.reload();
    await expectText('time', '23:00');
    await page.clock.fastForward(1380000);
    await expectText('status', 'Complete');
    await expectText('alarm-title', 'Study complete');
    await page.keyboard.press('Escape');
    await expectText('today-count', '1 session');
    await expectText('today-minutes', '25 min');
    await page.reload();
    await expectText('today-count', '1 session');
    check('Chime control, play, pause, resume, reload, completion and no double count');
    await click('#toggle');
    await page.clock.fastForward(25000);
    await click('#reset');
    await expectText('time', '25:00');
    await expectText('today-count', '1 session');
    await page.evaluate(() => {
      for (let i = 0; i < 200; i++) document.getElementById('more').click();
    });
    await expectText('time', '120:00');
    await page.evaluate(() => {
      for (let i = 0; i < 200; i++) document.getElementById('less').click();
    });
    await expectText('time', '01:00');
    await click('#toggle');
    await page.clock.fastForward(70000);
    await expectText('today-count', '2 sessions');
    await expectText('today-minutes', '26 min');
    await click('#dismiss');
    await page.clock.fastForward(3600000);
    await expectText('today-count', '0 sessions');
    await expectText('today-minutes', '0 min');
    await click('#toggle');
    await page.clock.fastForward(60100);
    await expectText('today-count', '1 session');
    await expectText('today-minutes', '1 min');
    await click('#dismiss');

    await click('#open-log');
    await expectText('week-title', 'Last 7 days · 27 min');
    assert.equal(await page.locator('li').count(), 3);
    const downloading = page.waitForEvent("download", {timeout:5000});
    await click('#export');
    const download = await downloading;
    assert.equal(download.suggestedFilename(), 'flowith-sessions.csv');
    const file = await download.path();
    const csv = readFileSync(file, "utf8").trim().split(/\r?\n/);
    assert.equal(csv[0], "completed_at,minutes");
    assert.equal(csv.length, 4);
    assert.deepEqual(csv.slice(1).map(row => Number(row.split(",")[1])), [25, 1, 1]);
    check('Reset and duration bounds, midnight rollover, session log, CSV export');
    await page.keyboard.press('Escape');
    await click('#reset');
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() { throw new Error('Blocked'); },
      });
    });
    await page.reload();
    await click('#toggle');
    await page.clock.fastForward(61000);
    await click('#dismiss');
    await click('#open-log');
    assert.match(await text('storage-note'),/unavailable/);
    assert.equal(await page.locator("#export").isDisabled(), false);
    await click('#close-log');
    await click('#daily');
    await click('#save-minutes');
    await expectText("goal-label", "Goal 60 min");
    await click("#open-tasks");
    await page.fill("#task-name", "Practice");
    await click("#save-task");
    await expectText("task-count", "1");
    assert.match(await text("task-message"), /only in this tab/);
    await click("#close-tasks");
    check("Session data stays exportable and tasks and goals work in memory if storage is blocked");
    for (const [width, height] of [[320, 568], [390, 844], [820, 1180], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      for (const file of ["index.html", "demo.html"]) {
        await page.goto(pathToFileURL(path.join(root, file)).href);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          file + " overflows at " + width);
      }
    }
    await page.locator("summary").click();
    assert.equal(await page.locator("tbody tr").count(), 63);
    check("Responsive timer, demo and daily data table");
    await require("./focus.cjs")(browser, url);
    await require("./workspace.cjs")(browser, url);
    await require("./calendar.cjs")(browser, url);
    await require("./hosted.cjs")(browser, root);
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
