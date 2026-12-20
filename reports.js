"use strict";

const reports = (() => {
  // Use calendar dates, since a clock change can make a local day shorter than 24 hours.
  let reportDays = 7;
  function setPeriod(days) {
    reportDays = days;
    byId("report-week").ariaPressed = String(days === 7);
    byId("report-month").ariaPressed = String(days === 30);
    renderPeriod();
  }
  byId("report-week").onclick = () => setPeriod(7);
  byId("report-month").onclick = () => setPeriod(30);
  function renderPeriod() {
    const days = new Map();
    const end = new Date();
    const label = new Intl.DateTimeFormat(undefined, { weekday: "short" });
    for (let delta = reportDays - 1; delta >= 0; delta--) {
      const date = new Date(end.getFullYear(), end.getMonth(), end.getDate() - delta, 12);
      days.set(dayStamp(date), { label: label.format(date), minutes: 0 });
    }
    const topics = new Map();
    let count = 0;
    for (const row of sessions) {
      const day = days.get(row.completed_at.slice(0, 10));
      if (!day) continue;
      count++;
      day.minutes += row.minutes;
      const name = row.subject || "Other focus";
      topics.set(name, (topics.get(name) || 0) + row.minutes);
    }
    const values = [...days.values()].map(day => day.minutes);
    const peak = Math.max(1, ...values);
    const total = values.reduce((acc, value) => acc + value, 0);
    byId("week-title").textContent = "Last " + reportDays + " days · " + total + " min";
    const chart = byId("week");
    chart.replaceChildren();
    chart.classList.toggle("monthly", reportDays === 30);
    for (const [date, day] of days) {
      const cell = document.createElement(reportDays === 30 ? "button" : "div");
      cell.className = "week-day";
      cell.title = date + " · " + day.minutes + " min";
      if (reportDays === 7) cell.setAttribute("role", "img");
      cell.setAttribute("aria-label", cell.title);
      const bar = document.createElement("i");
      bar.style.height = (day.minutes * 100 / peak) + "%";
      if (reportDays === 30) {
        cell.append(bar);
        cell.tabIndex = date === today ? 0 : -1;
        cell.onkeydown = event => {
          if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === "ArrowLeft" ? cell.previousElementSibling : cell.nextElementSibling;
          if (next) {
            cell.tabIndex = -1;
            next.tabIndex = 0;
            next.focus();
          }
        };
        cell.onfocus = cell.onclick = () => { byId("week-title").textContent = cell.title; };
        cell.onblur = () => { byId("week-title").textContent = "Last 30 days · " + total + " min"; };
      } else cell.append(String(day.minutes), bar, day.label);
      chart.append(cell);
    }
    const axis = byId("chart-dates");
    axis.hidden = reportDays === 7;
    axis.replaceChildren();
    if (!axis.hidden) {
      const formatter = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
      for (const index of [0, 14, 29]) {
        const label = document.createElement("span");
        label.textContent = formatter.format(new Date([...days.keys()][index] + "T12:00"));
        axis.append(label);
      }
    }
    const activeDays = values.filter(v => v > 0).length;
    byId("insights").textContent = total ?
      activeDays + " active " + (activeDays === 1 ? "day" : "days") +
        " · " + Math.round(total / count) + " min per session · Best day " + peak + " min" : "";
    const breakdown = byId("topics");
    breakdown.replaceChildren();
    for (const [name, value] of [...topics].sort((a, b) => b[1] - a[1])) {
      const row = document.createElement("div");
      const title = document.createElement("span");
      const amount = document.createElement("strong");
      const track = document.createElement("i");
      title.textContent = name;
      amount.textContent = value + " min";
      track.style.setProperty("--portion", (value / total * 100) + "%");
      row.append(title, amount, track);
      breakdown.append(row);
    }
  }

  function showLog() {
    renderPeriod();
    const total = sum(sessions);
    byId("totals").textContent = sessions.length
      ? total + (total === 1 ? " minute" : " minutes") + " of focus across " + sessions.length +
        (sessions.length === 1 ? " session." : " sessions.")
      : "Finish a focus session to see it here. Breaks stay out of your totals.";
    byId("export").disabled = !sessions.length;
    const list = byId("log-list");
    list.replaceChildren();
    for (const row of [...sessions].reverse()) {
      const item = document.createElement("li");
      const time = document.createElement("time");
      time.dateTime = row.completed_at;
      time.textContent = row.completed_at.slice(0, 16).replace("T", " · ");
      const duration = document.createElement("strong");
      duration.textContent = row.minutes + " min";
      if (row.subject) {
        const tag = document.createElement("b");
        tag.textContent = row.subject;
        time.prepend(tag);
      }
      item.append(time, duration);
      list.append(item);
    }
  }

  byId("open-log").onclick = () => {
    showLog();
    byId("log").showModal();
  };
  byId("close-log").onclick = () => byId("log").close();
  byId("export").onclick = () => {
    const rows = sessions.map(row => row.completed_at + "," + row.minutes);
    const csv = ["completed_at,minutes", ...rows].join("\r\n") + "\r\n";
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = "flowith-sessions.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  return { showLog };
})();
