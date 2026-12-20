"use strict";

// Task records are shared across tabs. The task assigned to a manual timer
// belongs to its tab, just like that timer. Past logs retain their original names.
const tasks = (() => {
  const prefix = "flowith.task.v1.";
  const selectedKey = "flowith.selected.v1";
  const colors = { Teal: "#319c95", Orange: "#e17b3f", Blue: "#628adf", Plum: "#ab72bd", Rose: "#dc6c82" };
  const dialog = byId("tasks");
  const form = byId("task-form");
  const name = byId("task-name");
  const records = new Map();
  let selected, editing, done = false;
  let color = "Teal";
  const message = text => { byId("task-message").textContent = text; };
  const warning = () => message("Storage unavailable. Tasks last only in this tab.");

  function load(key, raw) {
    try {
      const item = JSON.parse(raw);
      if (item && typeof item.id === "string" && prefix + item.id === key &&
          typeof item.name === "string" && item.name.length <= 48 &&
          typeof item.notes === "string" && typeof item.done === "boolean" &&
          Object.hasOwn(colors, item.color) && typeof item.due === "string" &&
          (!item.due || /^\d{4}-\d{2}-\d{2}$/.test(item.due))) records.set(item.id, item);
    } catch { /* Ignore unreadable records. */ }
  }
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix)) load(key, localStorage.getItem(key));
    }
    selected = sessionStorage.getItem(selectedKey);
  } catch { warning(); }

  function save(item, remove = false) {
    const key = prefix + item.id;
    if (remove) records.delete(item.id);
    else records.set(item.id, item);
    try {
      if (remove) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(item));
    } catch { warning(); }
    refresh();
  }

  function pin(id) {
    selected = id;
    try {
      if (id) sessionStorage.setItem(selectedKey, id);
      else sessionStorage.removeItem(selectedKey);
    } catch { warning(); }
  }

  function el(tag, text, className = "") {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }

  function button(label, action, style) {
    const node = el("button", label, style);
    node.type = "button";
    node.onclick = action;
    return node;
  }

  function chooseColor(value) {
    color = value;
    for (const swatch of byId("swatches").children) swatch.ariaPressed = String(swatch.ariaLabel === color);
  }
  for (const [label, value] of Object.entries(colors)) {
    const swatch = button("", () => chooseColor(label));
    swatch.ariaLabel = swatch.title = label;
    swatch.style.setProperty("--color", value);
    byId("swatches").append(swatch);
  }
  chooseColor(color);

  function edit(item) {
    editing = item;
    form.reset();
    name.value = item?.name ?? "";
    byId("task-details").open = !!item;
    byId("task-date").value = item?.due ?? "";
    byId("task-notes").value = item?.notes ?? "";
    chooseColor(item?.color ?? "Teal");
    byId("save-task").textContent = item ? "Save" : "Add task";
    byId("cancel-task").hidden = !item;
    if (item) name.focus();
  }
  form.onsubmit = event => {
    event.preventDefault();
    if (!name.value.trim()) {
      name.value = "";
      name.reportValidity();
      return;
    }
    if (editing && records.get(editing.id) !== editing) {
      message("This task changed in another tab. Cancel the edit to see the latest version.");
      return;
    }
    const item = {
      id: editing?.id ?? crypto.getRandomValues(new Uint32Array(4)).join("-"),
      created: editing?.created ?? Date.now(),
      name: name.value.trim(),
      due: byId("task-date").value,
      notes: byId("task-notes").value.trim(),
      done: editing?.done ?? false,
      color,
    };
    done = item.done;
    if (item.id === selected) labelFocus(item);
    edit();
    save(item);
    name.focus();
  };
  byId("cancel-task").onclick = () => edit();
  function labelFocus(item) {
    pin(item?.id);
    if (mode === "focus" && (deadline !== null || (remaining > 0 && remaining < durations.focus * 60000))) {
      sessionSubject = item?.name || "";
      saveTimer();
    }
    refresh();
  }
  byId("unpin").onclick = () => labelFocus(null);
  byId("todo").onclick = () => { done = false; refresh(); };
  byId("done").onclick = () => { done = true; refresh(); };

  function attach(item) {
    // Switch back from a live calendar view without pausing its clock.
    if (planner.displaying) byId("manual").click();
    if (mode !== "focus") document.querySelector('button[data-mode="focus"]').click();
    if (mode !== "focus") return;
    labelFocus(item);
    dialog.close();
  }

  function taskCard(item) {
    const row = el("article", "", "task-card");
    row.style.setProperty("--color", colors[item.color]);
    const tick = button(item.done ? "✓" : "", () => {
      if (editing === item) edit();
      save({ ...item, done: !item.done });
    }, "task-check");
    tick.ariaLabel = (item.done ? "Reopen " : "Complete ") + item.name;
    tick.ariaPressed = String(item.done);
    const body = el("div", "", "task-body");
    body.append(el("strong", item.name));
    if (item.notes) body.append(el("p", item.notes));
    if (item.due) {
      const date = new Date(item.due + "T12:00");
      const label = date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
      body.append(el("small", item.due === today ? "Due today" : "Due " + label,
        item.due < today && !item.done ? "late" : ""));
    }
    const actions = el("div", "", "task-actions");
    if (!item.done) {
      actions.append(button(selected === item.id ? "Selected" : "Focus", () => attach(item), "outline"));
      actions.append(button("Schedule", () => { dialog.close(); planner.fromTask(item.name); }, "outline"));
    }
    actions.append(button("Edit", () => edit(item)), button("Delete", () => {
      if (!confirm("Delete “" + item.name + "”? Saved study time and scheduled sessions will stay.")) return;
      if (editing === item) edit();
      save(item, true);
    }, "delete-task"));
    row.append(tick, body, actions);
    return row;
  }

  function refresh() {
    const all = [...records.values()];
    const open = all.filter(item => !item.done);
    const current = open.find(item => item.id === selected);
    if (!current && selected) pin(null);
    byId("task-count").hidden = !open.length;
    byId("task-count").textContent = open.length;
    byId("current-task").hidden = !current;
    if (current) {
      byId("current-task").style.setProperty("--color", colors[current.color]);
      byId("current-task").querySelector("span").textContent = current.name;
    }
    if (!dialog.open) return;
    byId("unpin").hidden = !current;
    byId("todo").textContent = "To do · " + open.length;
    byId("done").textContent = "Done · " + (all.length - open.length);
    byId("todo").ariaPressed = String(!done);
    byId("done").ariaPressed = String(done);
    const list = byId("task-list");
    list.replaceChildren();
    const rows = all.filter(item => item.done === done).sort((a, b) =>
      (a.due || "z").localeCompare(b.due || "z") || a.created - b.created);
    for (const item of rows) list.append(taskCard(item));
    if (!rows.length) list.append(el("p", done ? "Completed tasks appear here." :
      "Add a task to focus on it now or schedule it for later.", "subhead"));
  }

  function show() {
    done = false;
    dialog.showModal();
    refresh();
    dialog.scrollTop = 0;
    byId("close-tasks").focus({ preventScroll: true });
  }
  byId("open-tasks").onclick = byId("current-task").onclick = show;
  byId("close-tasks").onclick = () => dialog.close();
  window.addEventListener("storage", e => {
    if (e.key === null) records.clear();
    else if (e.key.startsWith(prefix)) {
      records.delete(e.key.slice(prefix.length));
      if (e.newValue) load(e.key, e.newValue);
    } else return;
    refresh();
  });
  return { refresh, current: () => records.get(selected)?.name || "" };
})();
