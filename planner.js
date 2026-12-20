"use strict";

// Calendar sessions use fixed local start instants and elapsed minutes. They
// never pause or overwrite a manual timer, even when several plans overlap.
const planner = (() => {
  const minute = 60000;
  const prefix = "flowith.plan.v1.";
  const calendar = byId("calendar");
  const form = byId("plan-form");
  const dayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short" });
  const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
  const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
  const time = ms => {
    const d = new Date(ms);
    return pad(d.getHours()) + ":" + pad(d.getMinutes());
  };
  const onDay = (date, offset = 0) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
  const finish = plan => plan.start + plan.rounds * (plan.study + plan.rest) * minute;
  const endLabel = plan => {
    const end = new Date(finish(plan));
    return (dayStamp(end) === dayStamp(new Date(plan.start)) ? "" : dateLabel.format(end) + ", ") + time(end);
  };
  const plans = new Map();
  let selected = onDay(new Date());
  let editing = null;
  let dirty = false;
  let active = [];
  let displayed = null;
  let lastCheck = Date.now();
  let nextChange = 0;
  let manualView = false;
  const activeCards = new Map();

  function valid(plan) {
    return plan && typeof plan.subject === "string" && plan.subject.length <= 48 &&
      Number.isSafeInteger(plan.start) && Number.isFinite(new Date(finish(plan)).getTime()) &&
      validMinutes(plan.study) && (plan.rest === 0 || validMinutes(plan.rest)) &&
      Number.isInteger(plan.rounds) && plan.rounds >= 1 && plan.rounds <= 8;
  }

  function loadPlan(key, raw) {
    try {
      const plan = JSON.parse(raw);
      if (valid(plan) && typeof plan.id === "string" && prefix + plan.id === key) plans.set(plan.id, plan);
    } catch { /* Leave unrelated and unreadable entries alone. */ }
  }

  function storageWarning() {
    byId("plan-storage").textContent = "Browser storage unavailable. Changes last only in this tab.";
  }

  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix)) loadPlan(key, localStorage.getItem(key));
    }
  } catch { storageWarning(); }

  function store(plan, remove = false) {
    const key = prefix + plan.id;
    if (remove) plans.delete(plan.id);
    else plans.set(plan.id, plan);
    try {
      if (remove) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(plan));
    } catch { storageWarning(); }
  }

  window.addEventListener("storage", event => {
    if (event.key === null) plans.clear();
    else if (event.key.startsWith(prefix)) {
      plans.delete(event.key.slice(prefix.length));
      if (event.newValue) loadPlan(event.key, event.newValue);
    } else return;
    refresh();
  });

  function element(tag, text, className) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  function drawMonth() {
    byId("export-ics").disabled = !plans.size;
    byId("month").textContent = monthLabel.format(selected);
    const first = new Date(selected.getFullYear(), selected.getMonth(), 1);
    const grid = byId("days");
    grid.replaceChildren();
    const marked = new Set();
    for (const plan of plans.values()) {
      for (let d = onDay(new Date(plan.start)); +d < finish(plan); d = onDay(d, 1)) {
        marked.add(dayStamp(d));
      }
    }
    for (let d = first; d.getMonth() === first.getMonth(); d = onDay(d, 1)) {
      const stamp = dayStamp(d);
      const button = element("button", d.getDate());
      button.dataset.date = stamp;
      button.ariaPressed = String(stamp === dayStamp(selected));
      button.tabIndex = stamp === dayStamp(selected) ? 0 : -1;
      if (d.getDate() === 1) button.style.gridColumnStart = (d.getDay() + 6) % 7 + 1;
      if (stamp === today) button.setAttribute("aria-current", "date");
      button.classList.toggle("marked", marked.has(stamp));
      button.ariaLabel = dayLabel.format(d) + (marked.has(stamp) ? ", scheduled" : "");
      button.onclick = () => {
        selectDate(d);
        grid.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
      };
      grid.append(button);
    }
  }

  byId("days").onkeydown = event => {
    const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!offset) return;
    event.preventDefault();
    selectDate(onDay(selected, offset));
    byId("days").querySelector('[aria-pressed="true"]').focus();
  };

  function cardAction(row, name, action) {
    const button = element("button", name);
    button.onclick = action;
    row.append(button);
  }

  function drawDay(now) {
    const start = +selected;
    const end = +onDay(selected, 1);
    byId("chosen-day").textContent = dayLabel.format(selected);
    const list = byId("plans");
    list.replaceChildren();
    activeCards.clear();
    const rows = [...plans.values()].filter(p => p.start < end && finish(p) > start)
      .sort((a, b) => a.start - b.start);
    for (const plan of rows) {
      const row = element("article", "", "plan");
      row.dataset.id = plan.id;
      const starts = (plan.start < start ? dateLabel.format(plan.start) + ", " : "") + time(plan.start);
      const info = element("div", "", "plan-info");
      info.append(element("strong", plan.subject), element("span", starts + " – " + endLabel(plan)));
      const detail = plan.study + " min study" + (plan.rest ? " + " + plan.rest + " min break" : "") +
        (plan.rounds > 1 ? " × " + plan.rounds + " rounds" : "");
      const actions = element("div", "", "plan-actions");
      if (now < plan.start) {
        cardAction(actions, "Edit", () => {
          selected = onDay(new Date(plan.start));
          beginForm(plan);
          drawMonth();
          drawDay(Date.now());
          byId("subject").focus();
        });
      } else if (now < finish(plan)) {
        row.classList.add("in-progress");
        const state = element("span", "", "plan-left");
        activeCards.set(plan.id, state);
        actions.append(state);
        cardAction(actions, "View", () => {
          manualView = false;
          displayed = plan.id;
          calendar.close();
          refresh();
        });
      } else {
        actions.append(element("span", "Ended"));
      }
      if (plan.series && now < plan.start) {
        const following = [...plans.values()].filter(other =>
          other.series === plan.series && other.start >= plan.start);
        if (following.length > 1) cardAction(actions, "Delete series", () => {
          if (!confirm("Delete this session and all later sessions in the series (" + following.length + " in total)?")) return;
          if (following.includes(editing)) cancelForm();
          for (const other of following) store(other, true);
          refresh();
          byId("plan-status").textContent = following.length + " sessions deleted.";
        });
      }
      cardAction(actions, "Delete", () => {
        if (!confirm("Delete “" + plan.subject + "” and cancel its remaining alarms?")) return;
        if (editing === plan) cancelForm();
        store(plan, true);
        refresh();
        byId("plan-status").textContent = "Session deleted.";
      });
      row.append(info, element("div", detail), actions);
      list.append(row);
    }
    if (!rows.length && form.hidden) list.append(element("p", "No sessions on this day."));
    byId("add-plan").hidden = !form.hidden || +onDay(selected, 1) - minute <= now;
  }

  function selectDate(date) {
    selected = onDay(date);
    byId("plan-status").textContent = "";
    const now = Date.now();
    if (!editing && !dirty) form.hidden = true;
    drawMonth();
    drawDay(now);
    if (form.hidden && !byId("plans").querySelector("article") && !byId("add-plan").hidden) beginForm();
    preview();
    updateCountdowns(now);
  }

  function changeMonth(delta) {
    selectDate(new Date(selected.getFullYear(), selected.getMonth() + delta, 1));
  }

  function openCalendar(date) {
    editing = null;
    dirty = false;
    byId("zone").textContent = Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll("_", " ");
    selectDate(date);
    calendar.showModal();
    calendar.scrollTop = 0;
    byId("close-calendar").focus({ preventScroll: true });
  }

  byId("export-ics").onclick = () => schedule.exportCalendar(plans.values(), finish);

  function fromTask(name) {
    const date = new Date();
    if (+onDay(date, 1) - minute <= +date) date.setDate(date.getDate() + 1);
    openCalendar(date);
    beginForm();
    byId("subject").value = name;
    byId("study").value = durations.focus;
    byId("rest").value = durations.short;
    dirty = true;
    preview();
    byId("start").focus();
  }

  byId("prev-month").onclick = () => changeMonth(-1);
  byId("next-month").onclick = () => changeMonth(1);
  byId("today").onclick = () => selectDate(new Date());
  byId("open-calendar").onclick = () => openCalendar(new Date());
  byId("close-calendar").onclick = () => calendar.close();

  function beginForm(plan = null) {
    editing = plan;
    dirty = false;
    form.hidden = false;
    byId("plans").querySelector("p")?.remove();
    form.reset();
    byId("repetition").hidden = !!plan;
    byId("repeat-count-label").hidden = byId("repeat-count").disabled = true;
    byId("add-plan").hidden = true;
    byId("plan-status").textContent = "";
    byId("form-title").textContent = plan ? "Edit session" : "New session";
    byId("save-plan").textContent = plan ? "Save changes" : "Schedule session";
    if (plan) {
      for (const key of ["subject", "study", "rest", "rounds"]) byId(key).value = plan[key];
      byId("start").value = time(plan.start);
    } else {
      const next = Math.floor(Date.now() / (5 * minute) + 1) * 5 * minute;
      const initial = dayStamp(selected) === today ? Math.min(next, +onDay(selected, 1) - minute)
        : +new Date(selected.getFullYear(), selected.getMonth(), selected.getDate(), 9);
      const slots = [...plans.values()].map(finish).filter(t => t >= initial && t < +onDay(selected, 1));
      byId("start").value = time(Math.max(initial, ...slots));
    }
    preview();
  }

  function cancelForm() {
    editing = null;
    dirty = false;
    form.hidden = true;
    byId("plan-status").textContent = "";
    drawDay(Date.now());
    updateCountdowns(Date.now());
  }

  byId("add-plan").onclick = () => {
    beginForm();
    byId("subject").focus();
  };
  byId("cancel-plan").onclick = cancelForm;

  function readForm() {
    return {
      subject: byId("subject").value.trim() || "Study session",
      start: new Date(dayStamp(selected) + "T" + byId("start").value).getTime(),
      study: byId("study").valueAsNumber,
      rest: byId("rest").valueAsNumber,
      rounds: byId("rounds").valueAsNumber,
    };
  }

  function preview() {
    if (form.hidden) return;
    const plan = readForm();
    const bar = byId("timeline");
    bar.replaceChildren();
    const label = byId("finish");
    if (!valid(plan)) {
      label.textContent = "Use 1–120 study minutes, 0–120 break minutes and 1–8 rounds.";
      return;
    }
    for (let i = 0; i < plan.rounds; i++) {
      for (const key of ["study", "rest"]) {
        if (!plan[key]) continue;
        const part = element("i", "", key);
        part.style.flexGrow = plan[key];
        bar.append(part);
      }
    }
    let series;
    try {
      series = schedule.expand(plan, byId("repeat").value, byId("repeat-count").valueAsNumber);
    } catch (error) {
      label.textContent = error.message;
      return;
    }
    const overlaps = series.some((one, i) => (i && finish(series[i - 1]) > one.start) ||
      [...plans.values()].some(p => p !== editing && p.start < finish(one) && finish(p) > one.start));
    label.textContent = plan.rounds * plan.study + " min study · " + plan.rounds * plan.rest +
      " min break · Ends " + endLabel(plan) +
      (series.length > 1 ? " · " + series.length + " sessions through " + dateLabel.format(series.at(-1).start) : "") +
      (overlaps ? " · Runs alongside another session" : "");
  }

  form.oninput = () => {
    byId("repeat-count-label").hidden = byId("repeat-count").disabled = byId("repeat").value === "none";
    dirty = true;
    byId("plan-status").textContent = "";
    preview();
  };

  form.onsubmit = event => {
    event.preventDefault();
    const plan = readForm();
    const message = byId("plan-status");
    if (!valid(plan) || time(plan.start) !== byId("start").value || dayStamp(new Date(plan.start)) !== dayStamp(selected)) {
      message.textContent = "Choose a valid local time for this day.";
      return;
    }
    if (plan.start <= Date.now()) {
      message.textContent = "Choose a start time in the future.";
      return;
    }
    if (editing && (editing.start <= Date.now() || plans.get(editing.id) !== editing)) {
      message.textContent = "This session has started or changed. Cancel this edit and check the schedule.";
      return;
    }
    let series;
    try {
      series = schedule.expand(plan, byId("repeat").value, byId("repeat-count").valueAsNumber);
    } catch (error) {
      message.textContent = error.message;
      return;
    }
    const uid = () => crypto.getRandomValues(new Uint32Array(4)).join("-");
    const group = series.length > 1 ? uid() : editing?.series;
    for (const item of series) {
      item.id = editing?.id ?? uid();
      if (group) item.series = group;
      store(item);
    }
    const updated = !!editing;
    cancelForm();
    refresh();
    message.textContent = updated ? "Changes saved." :
      series.length > 1 ? series.length + " sessions scheduled." : "Session scheduled.";
    byId("add-plan").focus({ preventScroll: true });
    const saved = byId("plans").querySelector('[data-id="' + CSS.escape(plan.id) + '"]');
    saved?.scrollIntoView({ block: "nearest" });
  };

  // Walk actual boundaries only when a timer changes phase. A delayed callback
  // still reaches the right round without chaining setTimeout calls.
  function phases(plan) {
    let start = plan.start;
    const result = [];
    for (let round = 1; round <= plan.rounds; round++) {
      for (const kind of ["study", "rest"]) {
        const minutes = plan[kind];
        if (!minutes) continue;
        const end = start + minutes * minute;
        result.push({ plan, round, kind, start, end, minutes });
        start = end;
      }
    }
    return result;
  }

  function announce(phase, next) {
    const { plan, kind, minutes, end, round } = phase;
    const study = kind === "study";
    const detail = next ? (next.kind === "rest" ? "Break" : "Study") + " until " + time(next.end)
      : "Session finished";
    alarms.ring({
      id: plan.id + "-" + end,
      planId: plan.id,
      title: study ? "Study complete" : "Break complete",
      body: plan.subject + (plan.rounds > 1 ? " · Round " + round : "") + " · " + detail,
      log: study ? { end, minutes, subject: plan.subject } : null,
    });
  }

  function showTimers(now, upcoming) {
    if (!active.length) manualView = false;
    const manualBusy = deadline !== null || (remaining > 0 && remaining < durations[mode] * minute);
    if (active.length && !displayed && manualBusy) manualView = true;
    const current = !manualView && (active.find(p => p.plan.id === displayed) || active[0]);
    const previous = displayed;
    displayed = current ? current.plan.id : null;
    document.querySelector(".modes").hidden = byId("manual-controls").hidden = !!current;
    byId("live-head").hidden = byId("live-controls").hidden = !current;
    if (current) {
      const { plan, kind, end, round } = current;
      const index = active.indexOf(current) + 1;
      byId("previous-live").hidden = byId("next-live").hidden = active.length < 2;
      byId("live-title").textContent = plan.subject;
      byId("live-detail").textContent = (active.length > 1 ? "Timer " + index + " of " + active.length + " · " : "") +
        (plan.rounds > 1 ? "Round " + round + " of " + plan.rounds : "Scheduled session");
      document.body.dataset.mode = kind === "study" ? "focus" : "short";
      byId("status").textContent = kind === "study" ? "Studying" : "Resting";
      byId("less").hidden = byId("more").hidden = byId("duration").hidden = true;
      byId("info").hidden = false;
      byId("info").textContent = "Ends at " + time(end);
      byId("view-plan").onclick = () => openCalendar(new Date(plan.start));
    } else if (previous) render();

    const bar = byId("upcoming");
    const other = !current && active[0];
    bar.hidden = !other && !upcoming;
    if (other) {
      bar.querySelector("span").textContent = "Live · " + other.plan.subject +
        (active.length > 1 ? " +" + (active.length - 1) : "");
      bar.onclick = () => { manualView = false; displayed = other.plan.id; refresh(); };
    } else if (upcoming) {
      const date = new Date(upcoming.start);
      bar.querySelector("span").textContent = "Next · " + (dayStamp(date) === today ? "" : dateLabel.format(date) + " · ") +
        time(date) + " · " + upcoming.subject;
      bar.onclick = () => openCalendar(date);
    }
  }

  function changeTimer(delta) {
    const i = active.findIndex(phase => phase.plan.id === displayed);
    displayed = active[(i + delta + active.length) % active.length].plan.id;
    refresh();
  }
  byId("next-live").onclick = () => changeTimer(1);
  byId("previous-live").onclick = () => changeTimer(-1);
  byId("manual").onclick = () => { manualView = true; refresh(); };

  function updateCountdowns(now) {
    for (const phase of active) {
      const left = Math.max(0, phase.end - now);
      if (phase.plan.id === displayed) drawClock(left, phase.minutes, " · " + phase.plan.subject);
      const card = activeCards.get(phase.plan.id);
      if (calendar.open && card) {
        const seconds = Math.ceil(left / 1000);
        const text = (phase.kind === "study" ? "Study " : "Break ") + pad(Math.floor(seconds / 60)) + ":" + pad(seconds % 60);
        if (card.textContent !== text) card.textContent = text;
      }
    }
  }

  function tick(now) {
    if (now >= nextChange || now < lastCheck) {
      active = [];
      let upcoming;
      nextChange = +onDay(new Date(now), 1);
      for (const plan of plans.values()) {
        if (plan.start > now) {
          if (!upcoming || plan.start < upcoming.start) upcoming = plan;
          nextChange = Math.min(nextChange, plan.start);
          continue;
        }
        if (finish(plan) <= lastCheck && finish(plan) <= now) continue;
        const parts = phases(plan);
        const current = parts.find(p => p.end > now);
        if (current) {
          active.push(current);
          nextChange = Math.min(nextChange, current.end);
          if (plan.start > lastCheck && current === parts[0]) {
            alarms.notify("Study starting", plan.subject + " · " + plan.study + " min", plan.id);
          }
        }
        // On wake, give one useful alert per plan, never a backlog of old alarms.
        const previous = parts[current ? parts.indexOf(current) - 1 : parts.length - 1];
        if (previous && previous.end > lastCheck && now - previous.end < 5 * minute) {
          announce(previous, current);
        }
      }
      active.sort((a, b) => a.plan.start - b.plan.start || a.plan.subject.localeCompare(b.plan.subject));
      showTimers(now, upcoming);
      alarms.checkAudio();
      if (calendar.open) {
        drawMonth();
        drawDay(now);
        preview();
      }
    }
    lastCheck = now;
    updateCountdowns(now);
  }

  function refresh() {
    nextChange = 0;
    tick(Date.now());
  }

  return { tick, fromTask, get displaying() { return displayed !== null; } };
})();
