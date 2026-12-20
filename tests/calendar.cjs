// Exercise the same static files as the downloadable offline timer.
const assert = require("node:assert/strict");

module.exports = async function calendarTests(browser, url) {
  const page = await browser.newPage({
    timezoneId: "Asia/Kuala_Lumpur",
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", err => errors.push(err.message));
  const click = selector => page.locator(selector).click();
  const text = selector => page.locator(selector).textContent();
  const fill = (id, value) => page.locator("#" + id).fill(String(value));
  const shown = selector => page.locator(selector).isVisible();
  const advance = seconds => page.clock.fastForward(seconds * 1000);
  const check = label => {
    assert.deepEqual(errors, []);
    console.log("OK", label);
  };

  await page.addInitScript(() => {
    // Observe the real Web Audio graph without playing audio through the OS.
    window.sounds = [];
    const proto = AudioBufferSourceNode.prototype;
    for (const method of ["start", "stop"]) {
      const original = proto[method];
      proto[method] = function (...args) {
        const audible = this.buffer.getChannelData(0).some(v => v > .01);
        window.sounds.push([method, this.loop, audible]);
        return original.apply(this, args);
      };
    }
    // A permission prompt and native UI are unavailable in headless file tests.
    window.notices = [];
    window.Notification = class {
      static permission = "default";
      static async requestPermission() {
        window.permissionRequests = (window.permissionRequests || 0) + 1;
        return this.permission = "granted";
      }
      constructor(title, options) {
        this.title = title;
        this.body = options.body;
        window.notices.push(this);
      }
      close() { this.closed = true; }
    };
  });
  await page.clock.install({ time: new Date("2026-12-30T15:54:00Z") });
  await page.clock.pauseAt(new Date("2026-12-30T15:55:00Z"));
  await page.goto(url);
  await page.keyboard.press("c");
  assert.equal(await text("#month"), "December 2026");
  await click("#next-month");
  assert.equal(await text("#month"), "January 2027");
  await click("#prev-month");
  await click('[data-date="2026-12-31"]');
  assert.equal(await text("#chosen-day"), "Thursday 31 Dec");
  await click("#today");
  for (const [width, height] of [[320, 568], [390, 844], [768, 900], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.evaluate(() => ["html", "#calendar", "#plan-form", ".dates"].every(
      selector => {
        const element = document.querySelector(selector);
        return element.scrollWidth <= element.clientWidth;
      })), "calendar overflow at " + width);
  }
  await fill("subject", "Calculus");
  await page.locator("#subject").press("l");
  assert.equal(await shown("#log"), false);
  await fill("subject", "Calculus");
  await click('[data-date="2026-12-31"]');
  await page.keyboard.press("ArrowLeft");
  assert.equal(await text("#chosen-day"), "Wednesday 30 Dec");
  assert.equal(await page.locator("#subject").inputValue(), "Calculus");
  await fill("start", "23:54");
  await click("#save-plan");
  assert.match(await text("#plan-status"), /future/);
  await fill("start", "23:57");
  await fill("study", 121);
  assert.ok(await page.locator("#study").evaluate(input => !input.validity.valid));
  await fill("study", 2);
  await fill("rest", 1);
  await fill("rounds", 2);
  assert.match(await text("#finish"), /4 min study · 2 min break · Ends 31 Dec, 00:03/);
  await click("#save-plan");
  assert.equal(await page.locator("#days .marked").count(), 2);
  await click(".plan button:text('Edit')");
  await fill("subject", "Algebra");
  await click("#save-plan");
  assert.equal(await text(".plan strong"), "Algebra");
  await click("#add-plan");
  await fill("subject", "Physics");
  await fill("start", "23:57");
  await fill("study", 2);
  await fill("rest", 0);
  assert.match(await text("#finish"), /alongside/);
  await click("#save-plan");
  assert.equal(await page.locator(".plan").count(), 2);
  await page.reload();
  assert.ok(await shown("#enable-sound"));
  await click("#open-calendar");
  assert.equal(await page.locator(".plan").count(), 2);
  check("Calendar navigation, responsive form, validation, edits, overlaps and storage");

  assert.equal(await page.evaluate(() => window.permissionRequests), undefined);
  await click("#notifications");
  assert.equal(await page.evaluate(() => window.permissionRequests), 1);
  await click("#test-alarm");
  assert.deepEqual(await page.evaluate(() => window.sounds[0]), ["start", false, true]);
  await click("#close-calendar");
  await advance(120);
  assert.equal(await text("#time"), "02:00");
  assert.ok(!await shown("#duration"));
  const first = await text("#live-title");
  await click("#next-live");
  assert.notEqual(await text("#live-title"), first);
  await click("#previous-live");
  assert.equal(await text("#live-title"), first);
  await click("#manual");
  assert.ok(await shown("#duration"));
  await click("#toggle");
  await advance(30);
  await click("#upcoming");
  assert.equal(await text("#time"), "01:30");
  await click("#manual");
  assert.equal(await text("#time"), "24:30");
  await click("#reset");
  await click("#upcoming");
  await advance(90);
  assert.equal(await page.locator("#alarm-items > div").count(), 2);
  assert.equal(await text("#status"), "Resting");
  assert.equal(await text("#time"), "01:00");
  assert.equal(await text("#today-count"), "0 sessions");
  assert.deepEqual(await page.evaluate(() => window.sounds.filter(s => s[1])), [["start", true, true]]);
  assert.equal(await page.evaluate(() => window.notices.filter(n => n.title === "Study complete").length), 2);
  await advance(8);
  assert.ok(await shown("#alarm"));
  await click("#alarm-items > div:has-text('Algebra') button");
  assert.equal(await text("#today-minutes"), "2 min");
  assert.ok(await page.locator("#alarm-items button").isDisabled());
  await click("#dismiss");
  assert.deepEqual(await page.evaluate(() => window.sounds.at(-1)), ["stop", true, true]);
  assert.equal(await page.evaluate(() => window.notices.filter(n => n.closed && n.title === "Study complete").length), 2);
  check("Parallel timers, manual timer isolation, grouped alerts, sound loop, notifications and logging");

  await advance(52);
  assert.equal(await text("#alarm-title"), "Break complete");
  assert.equal(await text("#today-minutes"), "0 min");
  assert.equal(await text("#time"), "02:00");
  await page.keyboard.press("Escape");
  assert.ok(!await shown("#alarm"));
  await advance(20);
  await page.reload();
  assert.equal(await text("#time"), "01:40");
  assert.equal(await text("#live-title"), "Algebra");
  await click("#sound");
  await advance(100);
  assert.equal(await text("#alarm-title"), "Study complete");
  assert.equal(await page.evaluate(() => window.sounds.length), 0);
  await click("#alarm-items button");
  assert.equal(await text("#today-minutes"), "2 min");
  await advance(60);
  assert.equal(await text("#alarm-title"), "Break complete");
  await click("#dismiss");
  assert.equal(await text("#time"), "25:00");
  await click("#open-log");
  assert.equal(await text("#week-title"), "Last 7 days · 4 min");
  await click("#close-log");
  check("Overnight rounds, muted alerts, mid-session reload and break exclusion");

  await click("#open-calendar");
  await click("#add-plan");
  await fill("subject", "Cancelled");
  await fill("start", "00:05");
  await click("#save-plan");
  page.once("dialog", dialog => dialog.accept());
  await click(".plan:has-text('Cancelled') button:text('Delete')");
  await click("#close-calendar");
  await page.reload();
  await advance(120);
  assert.ok(!await shown("#live-head"));
  assert.equal(await page.locator("#sound").getAttribute("aria-pressed"), "false");
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("Blocked"); } });
    window.Notification.permission = "denied";
  });
  await page.reload();
  await click("#open-calendar");
  assert.ok(await page.locator("#notifications").isDisabled());
  await fill("start", "00:06");
  await fill("study", 1);
  await fill("rest", 0);
  await click("#save-plan");
  assert.match(await text("#plan-storage"), /only in this tab/);
  await advance(120);
  assert.equal(await text("#alarm-title"), "Study complete");
  await click("#dismiss");
  assert.ok(await shown("#calendar"));
  check("Delete, persistent mute, blocked notifications, unavailable storage and alarms over the calendar");
  await page.close();
};
