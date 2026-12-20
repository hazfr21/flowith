"use strict";

// Expand a finite series into ordinary plans. Moving by local calendar date
// keeps the chosen wall time across daylight-saving changes.
const schedule = (() => {
  function expand(plan, interval, count) {
    if (interval === "none") return [plan];
    if (!Number.isInteger(count) || count < 2 || count > 52) {
      throw new Error("Choose 2–52 sessions, including the first one.");
    }
    const first = new Date(plan.start);
    const weekend = date => date.getDay() === 0 || date.getDay() === 6;
    if (interval === "weekdays" && weekend(first)) {
      throw new Error("Select a Monday to Friday start for weekday sessions.");
    }
    const list = [plan];
    const day = new Date(first);
    day.setHours(12, 0, 0, 0);
    while (list.length < count) {
      day.setDate(day.getDate() + (interval === "weekly" ? 7 : 1));
      if (interval === "weekdays" && weekend(day)) continue;
      const start = new Date(day);
      start.setHours(first.getHours(), first.getMinutes(), 0, 0);
      if (start.getHours() !== first.getHours() || start.getMinutes() !== first.getMinutes()) {
        throw new Error("That time is skipped by a clock change on " + dayStamp(day) + ". Choose another time.");
      }
      list.push({ ...plan, start: +start });
    }
    return list;
  }

  // iCalendar content lines are folded at 75 UTF-8 octets, including the
  // continuation space. Escape text before folding, never split a character.
  function fold(line) {
    const encoder = new TextEncoder();
    let result = "", used = 0;
    for (const ch of line) {
      const length = encoder.encode(ch).length;
      if (used + length > 75) {
        result += "\r\n ";
        used = 1;
      }
      result += ch;
      used += length;
    }
    return result;
  }

  function exportCalendar(plans, finish) {
    const escapeText = s => s.replace(/([\\,;])/g, "\\$1").replace(/\r\n?|\n/g, "\\n");
    const utc = value => new Date(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const now = utc(Date.now());
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Flowith//Study schedule//EN"];
    for (const plan of [...plans].sort((a, b) => a.start - b.start)) {
      const description = plan.rounds + (plan.rounds === 1 ? " round" : " rounds") +
        " of " + plan.study + " min study" + (plan.rest ? " + " + plan.rest + " min break" : "");
      lines.push("BEGIN:VEVENT", "UID:" + escapeText(plan.id) + "@flowith", "DTSTAMP:" + now,
        "DTSTART:" + utc(plan.start), "DTEND:" + utc(finish(plan)), "SUMMARY:" + escapeText(plan.subject),
        "DESCRIPTION:" + escapeText(description), "END:VEVENT");
    }
    lines.push("END:VCALENDAR");
    const blob = new Blob([lines.map(fold).join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "flowith-calendar.ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return { expand, exportCalendar };
})();
