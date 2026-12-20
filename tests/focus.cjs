const assert = require("node:assert/strict");

module.exports = async function focusTests(browser, url) {
  const page = await browser.newPage({
    timezoneId: "Asia/Kuala_Lumpur",
    viewport: { width: 320, height: 568 },
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", err => errors.push(err.message));
  const click = selector => page.locator(selector).click();
  const text = selector => page.locator(selector).textContent();
  const fill = value => page.locator("#minutes-input").fill(String(value));
  const progress = () => page.locator("#goal-fill").evaluate(el => el.style.width);
  const setMinutes = async (selector, value) => {
    await click(selector);
    await fill(value);
    await click("#save-minutes");
  };
  const finish = async () => {
    await click("#toggle");
    assert.ok(await page.locator("#duration").isHidden());
    await page.clock.fastForward(60000);
    await click("#dismiss");
  };

  await page.clock.install({ time: new Date("2026-12-20T15:54:00Z") });
  await page.clock.pauseAt(new Date("2026-12-20T15:55:00Z"));
  await page.goto(url);
  await setMinutes("#daily", 2);
  await page.reload();
  assert.equal(await text("#goal-label"), "Goal 2 min");
  await click("#duration");
  await click('#suggestions button[value="45"]');
  await click("#save-minutes");
  assert.equal(await text("#time"), "45:00");
  await click("#duration");
  for (const value of [0, 1.5, 121]) {
    await fill(value);
    await click("#save-minutes");
    assert.ok(await page.locator("#minutes-dialog").isVisible());
  }
  await fill(1);
  await click("#save-minutes");
  assert.equal(await text("#time"), "01:00");
  await finish();
  assert.equal(await progress(), "50%");
  await click("#daily");
  assert.match(await text("#minutes-hint"), /1 min to go/);
  await page.keyboard.press("Escape");
  await click('button[data-mode="short"]');
  await setMinutes("#duration", 1);
  await finish();
  assert.equal(await progress(), "50%");
  await click('button[data-mode="focus"]');
  await finish();
  assert.equal(await text("#goal-label"), "Goal reached");
  await page.reload();
  assert.equal(await progress(), "100%");
  await click("#open-log");
  assert.match(await text("#streak"), /^1 day in a row/);
  await click("#close-log");
  await page.clock.fastForward(180000);
  assert.equal(await progress(), "0%");
  assert.equal(await text("#goal-label"), "Goal 2 min");
  await finish();
  await click("#open-log");
  assert.match(await text("#streak"), /^2 days in a row/);
  await click("#close-log");
  await click("#daily");
  await click("#remove-goal");
  await page.reload();
  assert.equal(await text("#goal-label"), "Set goal");
  assert.equal(await text("#today-minutes"), "1 min");
  await page.clock.fastForward(2 * 86400000);
  assert.ok(await page.locator("#streak").evaluate(el => el.hidden));
  assert.deepEqual(errors, []);
  await page.close();
  console.log("OK Timer presets, custom minutes, persisted goals, break exclusion and local study streaks");
};
