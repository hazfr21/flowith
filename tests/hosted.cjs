// A loopback origin allows the static site to register its notification worker.
const http = require("node:http");
const path = require("node:path");
const { readFileSync } = require("node:fs");
const assert = require("node:assert/strict");

module.exports = async function hostedTests(browser, root) {
  const files = new Map([
    ["/flowith/", "index.html"],
    ...[
      "reports.js", "workspace.css", "schedule.js", "tasks.js", "soundscapes.js", "focus.js", "focus.css",
      "landscape.js", "alarms.js", "planner.js", "planner.css", "notifications.js",
    ].map(file => ["/flowith/" + file, file]),
  ]);
  const types = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html" };
  const server = http.createServer((req, res) => {
    const file = files.get(req.url.split("?")[0]);
    if (!file) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": types[path.extname(file)] + "; charset=utf-8" });
    res.end(readFileSync(path.join(root, file)));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = "http://127.0.0.1:" + server.address().port + "/flowith/";
  const context = await browser.newContext({ timezoneId: "Asia/Kuala_Lumpur", permissions: ["notifications"] });
  context.setDefaultTimeout(6000);
  const errors = [];
  const open = async () => {
    const page = await context.newPage();
    page.on("pageerror", e => errors.push(e.message));
    await page.clock.install({ time: new Date("2026-12-20T10:00:00Z") });
    await page.clock.pauseAt(new Date("2026-12-20T10:01:00Z"));
    await page.addInitScript(() => {
      const start = AudioBufferSourceNode.prototype.start;
      window.loops = 0;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.loop) window.loops++;
        return start.apply(this, args);
      };
    });
    await page.goto(url);
    return page;
  };
  try {
    const a = await open();
    const b = await open();
    await a.click("#daily");
    await a.fill("#minutes-input", "15");
    await a.click("#save-minutes");
    await b.getByText("Goal 15 min", { exact: true }).waitFor();
    await a.click("#open-tasks");
    await a.fill("#task-name", "Geography");
    await a.click("#save-task");
    await a.click("#close-tasks");
    await b.click("#open-tasks");
    await b.locator(".task-body strong").waitFor();
    await b.click(".task-check");
    await a.locator("#task-count").waitFor({ state: "hidden" });
    await b.click("#close-tasks");
    const supported = await a.evaluate(() => Notification.permission === "granted");
    await a.click("#open-calendar");
    if (supported) {
      await a.click("#notifications");
      await a.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.active);
    }
    await a.fill("#subject", "Biology");
    await a.fill("#start", "18:02");
    await a.fill("#study", "1");
    await a.click("#save-plan");
    await a.click("#close-calendar");
    await b.waitForSelector("#upcoming");
    await b.click("#open-calendar");
    await Promise.all([a, b].map(p => p.clock.fastForward(120000)));
    for (const p of [a, b]) await p.waitForSelector("#alarm[open]");
    const loopCount = async () => (await a.evaluate(() => window.loops)) + (await b.evaluate(() => window.loops));
    for (let i = 0; i < 40 && !(await loopCount()); i++) await a.waitForTimeout(50);
    assert.equal(await loopCount(), 1);
    if (supported) {
      await a.waitForFunction(async () => {
        const notices = await (await navigator.serviceWorker.ready).getNotifications();
        return notices.some(n => n.title === "Study complete" && n.body.includes("Biology"));
      });
      console.log("OK Native Chrome notification via service worker");
    }
    await a.click("#dismiss");
    await b.waitForSelector("#alarm", { state: "hidden" });
    assert.ok(await b.isVisible("#calendar"));
    assert.equal(await loopCount(), 1);
    assert.deepEqual(errors, []);
    console.log("OK Task, goal and schedule sync and alarm dismissal across tabs");
  } finally {
    await context.close();
    server.close();
  }
};
