"use strict";

// Goals count the same completed focus minutes as the session log and CSV.
const focusTools = (() => {
  const goalKey = "flowith.goal.v1";
  const dialog = byId("minutes-dialog");
  const input = byId("minutes-input");
  const options = byId("suggestions");
  const titles = { focus: "Focus time", short: "Short break", long: "Long break", goal: "Daily study goal" };
  let editing, completed = 0;
  let goal = loadGoal();

  function loadGoal() {
    try {
      const n = Number(localStorage.getItem(goalKey));
      if (Number.isInteger(n) && n >= 1 && n <= 1440) return n;
    } catch { /* In-memory settings remain available. */ }
    return 0;
  }

  function update(total) {
    completed = total;
    byId("goal-label").textContent = goal ? (total >= goal ? "Goal reached" : "Goal " + goal + " min") : "Set goal";
    byId("daily").setAttribute("aria-label", total + " min today, " + byId("today-count").textContent +
      (goal ? ". Edit daily goal of " + goal + " min." : ". Set daily study goal."));
    byId("goal-track").hidden = !goal;
    byId("goal-fill").style.width = (goal ? Math.min(100, 100 * total / goal) : 0) + "%";
    // A streak from yesterday stays active until today's window closes.
    const days = new Set(sessions.map(row => row.completed_at.slice(0, 10)));
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    if (!days.has(dayStamp(d))) d.setDate(d.getDate() - 1);
    let streak = 0;
    while (days.has(dayStamp(d))) {
      streak++;
      d.setDate(d.getDate() - 1);
    }
    byId("streak").hidden = !streak;
    byId("streak").textContent = streak + (streak === 1 ? " day" : " days") + " in a row" +
      (goal ? " · " + total + " of " + goal + " min today" : "");
    if (dialog.open && editing === "goal") {
      goalHint();
      byId("remove-goal").hidden = !goal;
    }
  }

  function goalHint() {
    byId("minutes-hint").textContent = goal ?
      completed + " of " + goal + " min logged today. " +
      (completed >= goal ? "You reached your goal." : (goal - completed) + " min to go.") :
      "You logged " + completed + " min today. Choose a daily target for completed study time.";
  }

  function setGoal(n) {
    goal = n;
    try {
      if (n) localStorage.setItem(goalKey, String(n));
      else localStorage.removeItem(goalKey);
    } catch {
      byId("storage-note").textContent = "Browser storage unavailable. Goals and sessions last only in this tab.";
    }
    update(completed);
    dialog.close();
  }

  function open(key) {
    editing = key;
    const daily = key === "goal";
    byId("minutes-title").textContent = titles[key];
    byId("save-minutes").textContent = daily ? "Save goal" : "Set time";
    byId("remove-goal").hidden = !daily || !goal;
    if (daily) goalHint();
    else byId("minutes-hint").textContent = "Pick a preset or enter 1 to 120 minutes.";
    input.max = daily ? 1440 : 120;
    input.value = daily ? (goal || 60) : durations[key];
    const presets = daily ? [30, 60, 90, 120] : key === "focus" ? [15, 25, 45, 60] : [5, 10, 15, 20];
    options.replaceChildren();
    for (const min of presets) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "outline";
      button.textContent = min + " min";
      button.value = min;
      button.onclick = () => {
        input.value = min;
        markSelected();
      };
      options.append(button);
    }
    markSelected();
    dialog.showModal();
  }

  function markSelected() {
    for (const b of options.children) b.ariaPressed = String(Number(b.value) === input.valueAsNumber);
  }
  input.oninput = markSelected;
  byId("minutes-form").onsubmit = event => {
    event.preventDefault();
    if (editing === "goal") return setGoal(input.valueAsNumber);
    durations[editing] = input.valueAsNumber;
    reset();
    dialog.close();
  };
  byId("daily").onclick = () => open("goal");
  byId("duration").onclick = () => open(mode);
  byId("remove-goal").onclick = () => setGoal(0);
  byId("close-minutes").onclick = () => dialog.close();
  window.addEventListener("storage", e => {
    if (e.key === goalKey || e.key === null) {
      goal = loadGoal();
      update(completed);
    }
  });
  return { update };
})();
