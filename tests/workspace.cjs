const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");

module.exports = async function workspaceTests(browser, url) {
  const errors = [];
  const page = await browser.newPage({
    timezoneId: "Asia/Kuala_Lumpur", viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(5000);
  page.on("pageerror", error => errors.push(error.message));
  const click = selector => page.locator(selector).click();
  const fill = (id, value) => page.locator("#" + id).fill(String(value));
  const text = selector => page.locator(selector).textContent();
  const pressed = selector => page.locator(selector).getAttribute("aria-pressed");
  const advance = seconds => page.clock.fastForward(seconds * 1000);
  const check = label => {
    assert.deepEqual(errors, []);
    console.log("OK", label);
  };
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    const stop = AudioBufferSourceNode.prototype.stop;
    window.layers = [];
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer.numberOfChannels === 2) window.layers.push(this.loop &&
        this.buffer.getChannelData(0).some(v => v > .01));
      return start.apply(this, args);
    };
    AudioBufferSourceNode.prototype.stop = function (...args) {
      if (this.buffer.numberOfChannels === 2) window.layers.pop();
      return stop.apply(this, args);
    };
  });
  await page.clock.install({ time: new Date("2026-12-18T09:59:00Z") });
  await page.clock.pauseAt(new Date("2026-12-18T10:00:00Z"));
  await page.goto(url);
  await page.keyboard.press("t");
  await fill("task-name", "Chemistry");
  await click("#task-details summary");
  await fill("task-date", "2026-12-20");
  await fill("task-notes", "Read pages 12–16");
  await click('#swatches [aria-label="Blue"]');
  await click("#save-task");
  assert.equal(await text(".task-body p"), "Read pages 12–16");
  await click(".task-actions button:text('Edit')");
  await fill("task-name", "Physics");
  await click("#save-task");
  await click(".task-actions button:text('Focus')");
  await page.reload();
  assert.equal(await text("#current-task span"), "Physics");
  await click("#duration");
  await fill("minutes-input", 1);
  await click("#save-minutes");
  await click("#toggle");
  await advance(30);
  await page.reload();
  await click("#zen");
  assert.ok(await page.locator("header").isHidden());
  await page.keyboard.press("Escape");
  assert.ok(await page.locator("header").isVisible());
  await advance(30);
  assert.equal(await text("#next-phase"), "Start 5 min break");
  await click("#next-phase");
  assert.equal(await text("#status"), "Resting");
  await advance(300);
  await click("#next-phase");
  assert.equal(await text("#status"), "Focusing");
  await click("#reset");
  await click("#open-log");
  assert.equal(await text("#log-list b"), "Physics");
  assert.equal(await text("#topics strong"), "1 min");
  await click("#report-month");
  assert.equal(await text("#week-title"), "Last 30 days · 1 min");
  assert.equal(await page.locator("#week button").count(), 30);
  const peak = await page.locator("#week button:last-child i").boundingBox();
  assert.ok(peak.width > 0 && peak.height > 60, "Monthly bar must be visible");
  await click("#week button:last-child");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await text("#week-title"), "2026-12-17 · 0 min");
  await click("#close-log");
  check("Task notes, editing, a tagged timer across reload, focus view, next phase and reports");

  await page.keyboard.press("s");
  for (const id of ["rain", "sea", "brown"]) await click("#play-" + id);
  assert.deepEqual(await page.evaluate(() => window.layers), [true, true, true]);
  await page.locator(".track input").first().press("End");
  assert.equal(await text(".track:first-child span"), "100%");
  await click("#silence-mix");
  assert.deepEqual(await page.evaluate(() => window.layers), []);
  await page.reload();
  await click("#open-mixer");
  assert.equal(await pressed("#play-rain"), "false");
  assert.equal(await text(".track:first-child span"), "100%");
  await click("#close-mixer");
  check("Ambient audio layers, stopping, remembered volume and no autoplay");

  await click("#open-tasks");
  await click(".task-actions button:text('Schedule')");
  assert.equal(await page.inputValue("#subject"), "Physics");
  await fill("start", "18:08");
  await fill("rest", 0);
  await page.selectOption("#repeat", "weekdays");
  await fill("repeat-count", 3);
  assert.match(await text("#finish"), /3 sessions through 22 Dec/);
  await click("#save-plan");
  assert.equal(await page.locator("#days .marked").count(), 3);
  assert.ok(await page.isVisible('[data-date="2026-12-21"].marked'));
  assert.ok(!await page.isVisible('[data-date="2026-12-19"].marked'));
  await click('[data-date="2026-12-22"]');
  await click(".plan button:text('Edit')");
  const title = "研究".repeat(12) + ", Focus; part 1";
  await fill("subject", title);
  await click("#save-plan");
  const downloading = page.waitForEvent("download");
  await click("#export-ics");
  const file = await downloading;
  assert.equal(file.suggestedFilename(), "flowith-calendar.ics");
  const raw = readFileSync(await file.path(), "utf8");
  const content = raw.replaceAll("\r\n ", "");
  assert.ok(raw.split("\r\n").every(line => Buffer.byteLength(line) <= 75));
  assert.equal(content.match(/BEGIN:VEVENT/g).length, 3);
  assert.match(content, /DTSTART:20261218T100800Z/);
  assert.match(content, /DTEND:20261218T100900Z/);
  assert.ok(content.includes("SUMMARY:" + "研究".repeat(12) + "\\, Focus\\; part 1"));
  await click('[data-date="2026-12-21"]');
  page.once("dialog", d => d.accept());
  await click(".plan button:text('Delete series')");
  assert.equal(await page.locator("#days .marked").count(), 1);
  await click("#close-calendar");
  await page.reload();
  await advance(180);
  assert.equal(await text("#alarm-title"), "Study complete");
  assert.ok(await page.locator("#next-phase").isHidden());
  await click("#alarm-items button");
  await click("#open-log");
  assert.equal(await text("#topics strong"), "2 min");
  await click("#close-log");
  check("Recurring weekdays, individual edit, UTF-8 iCalendar export, series deletion and scheduled study attribution");

  await click("#open-tasks");
  await click(".task-check");
  assert.equal(await text("#todo"), "To do · 0");
  await click("#done");
  await click(".task-check");
  await click("#todo");
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    assert.ok(await page.evaluate(() => ["html", "#tasks", "#task-form"].every(selector => {
      const el = document.querySelector(selector);
      return el.scrollWidth <= el.clientWidth;
    })), "Task panel overflow at " + width);
  }
  page.once("dialog", d => d.accept());
  await click(".delete-task");
  await click("#close-tasks");
  assert.ok(await page.locator("#current-task").isHidden());
  await click("#open-log");
  assert.equal(await text("#topics strong"), "2 min");
  const expansion = await page.evaluate(() => {
    const start = new Date("2026-12-18T18:00").getTime();
    const run = pattern => schedule.expand({ start }, pattern, 3).map(plan => dayStamp(new Date(plan.start)));
    return [run("daily"), run("weekly")];
  });
  assert.deepEqual(expansion, [
    ["2026-12-18", "2026-12-19", "2026-12-20"],
    ["2026-12-18", "2026-12-25", "2027-01-01"],
  ]);
  check("Completing, reopening and deleting tasks, preserving history, daily and weekly repeats");
  await page.close();

  const ny = await browser.newPage({ timezoneId: "America/New_York" });
  ny.on("pageerror", error => errors.push(error.message));
  await ny.goto(url);
  const hours = await ny.evaluate(() => {
    const plan = { start: +new Date("2027-03-13T09:30") };
    return schedule.expand(plan, "daily", 3).map(row => new Date(row.start).getHours());
  });
  assert.deepEqual(hours, [9, 9, 9]);
  await assert.rejects(ny.evaluate(() =>
    schedule.expand({ start: +new Date("2027-03-13T02:30") }, "daily", 3)), /skipped/);
  await ny.close();
  check("Local time across a daylight-saving transition and validation of a skipped hour");
};
