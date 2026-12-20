# Flowith

[![Checks](https://github.com/hazfr21/flowith/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/hazfr21/flowith/actions/workflows/tests.yml)

A study timer with a calendar, timed breaks and daily goals. Your schedule and session history stay in your browser. Export your log to explore study patterns and forecast tomorrow’s focus time with Python.

**[Open Flowith](https://hazfr21.github.io/flowith/)** · [View a sample report](https://hazfr21.github.io/flowith/demo.html) · [Download ZIP](https://github.com/hazfr21/flowith/archive/refs/heads/main.zip)

<a href="https://hazfr21.github.io/flowith/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/night.jpg">
    <img src="docs/day.jpg" width="100%" alt="Flowith study timer overlooking a mountain lake, with the calendar above the dial and daily progress below">
  </picture>
</a>

[Day view](docs/day.jpg) · [Night view](docs/night.jpg)

## Start a manual session

Open Flowith online, or extract the ZIP and open `index.html` in a modern browser. Keep the files together. The downloaded timer works offline without Python.

1. Choose **Focus**, **Short break** or **Long break**.
2. Select the minutes under the dial to pick a preset or enter 1–120 minutes. Use **−** and **+** for one-minute adjustments.
3. Press **Start**. Press **Space** on the page to pause or resume. Reset the timer to change its length.

Use the sun or moon button to switch themes. Flowith remembers your choice in this browser.

## Track your study time

Select **Set goal** below the dial to choose a daily target. The bar fills as you log focus minutes. Manual focus sessions count automatically. For a scheduled session, choose **Log** when the alarm rings. Breaks and unfinished sessions never count.

Progress resets at local midnight. Your target stays the same until you change or remove it. Select the progress bar to see how many minutes remain.

Open **Session log** or press **L** to see the last seven days and your current study streak. Each day with logged study time adds one day to the streak. Skipping a full day ends it.

Use **Export CSV** to save your completed sessions before switching browsers or clearing browser data. The export excludes future plans and goal settings.

## Plan a study day

Open **Calendar** or press **C**. Pick a day and enter a subject, local start time, study minutes (1–120), break minutes (0–120) and rounds (1–8). Set the break to zero to skip it. Each round includes its break, even the last one. Check the finish time, then choose **Schedule session**.

For example, two rounds of 25 minutes of study and 5 minutes of rest starting at 19:00 run as follows.

| Time | Activity |
| --- | --- |
| 19:00–19:25 | Study |
| 19:25–19:30 | Break |
| 19:30–19:55 | Study |
| 19:55–20:00 | Break |

- Choose **+ Add session** for another time on the same day. Overlaps are allowed. Switch between live timers with the arrows or use **Manual timer** without interrupting the schedule.
- Choose **Edit** to change an upcoming session. Select a different day while editing to move it. **Delete** cancels the remaining schedule, including active rounds.
- Study and break timers switch automatically. Each finish opens an alert. Choose **Log … min** to count a study round, or dismiss it without adding time. Breaks and unattended plans stay out of your totals. The log accepts one entry per finish time.
- Calendar dots mark days with scheduled time. Use arrow keys on a date to move by day or week. Press **Esc** to close a dialog.

## Alarms and notifications

Keep the tab open and the device awake. The alarm repeats until you stop it or press **Esc**. In **Calendar**, choose **Test alarm** to hear it once. Use the speaker to mute or restore repeating sound. After reopening the page, tap to enable audio if prompted.

Turn on **Browser notifications** in the calendar to get system alerts for scheduled starts and timer finishes. Allow the browser prompt when asked. The in-app alerts work even if you decline. Closed tabs cannot send reminders, and a suspended browser can delay them. On return, active timers use their original deadlines.

<a id="analyze-a-log"></a>

## Analyze your own log

With Python 3.11 or newer, open a terminal in the extracted repository folder. The analytics package uses the standard library and needs no runtime dependencies.

Replace the CSV name with the path to your export, then open `report.html` in your browser. On Windows you can use `py` in place of `python`.

```sh
python -m flowith flowith-sessions.csv
python -m flowith flowith-sessions.csv --format html -o report.html
```

| Task | Command |
| --- | --- |
| Print the synthetic report | `python -m flowith` |
| Recreate the interactive demo | `python -m flowith --format html -o demo.html` |
| Merge overlapping exports | `python -m flowith week1.csv week2.csv --format json -o report.json` |
| Choose the final complete day | `python -m flowith sessions.csv --through 2026-03-08` |
| Try the [eight-row example](sample_sessions.csv) | `python analyze.py` |
| Install the optional CLI | `python -m pip install .` then `flowith --help` |

Use `python -m flowith --help` for all options. Reports can be text, JSON or self-contained HTML. The HTML chart supports keyboard navigation. Expand **Daily breakdown** to see all dates.

### Import rules

The [importer](flowith/sessions.py) expects `completed_at` with a UTC offset and `minutes` from 1 to 120. Sessions count toward their local finish date. Overlapping exports count a completion once. If two records for the same instant disagree on duration or local date, the command identifies the file and line.

## Forecasting

Flowith compares a weekday model with a rolling seven-day mean using chronological validation, so each prediction uses only earlier days. It selects the simpler baseline when it ties or wins. See the [model](flowith/forecast.py) for details.

The model estimates the next day’s focus minutes. It shrinks each weekday’s mean toward the overall mean using the weight of two typical days. A prediction uses up to 84 prior days. The first 28 days establish the initial history, then the most recent 7 to 28 predictions determine which method to use. At least 35 calendar days are required.

Days without recorded sessions count as zero. An incomplete export or an unfinished day can bias the estimate. Use `--through` to end on a complete day.

The [synthetic nine-week example](flowith/demo.py) has 127 sessions with a deliberate weekly pattern. Both methods predicted the same final 28 days.

| Method | Mean absolute error |
| --- | ---: |
| Weekday ridge | 18.28 min |
| Rolling seven-day mean | 34.08 min |

These scores describe the demo period used to select the model. Future accuracy depends on your log.

## Tests

Run `python -m unittest -v` from the repository folder. The [test suite](test_analyze.py) covers the public API, CLI, reports, and time-aware forecasting.

The [browser checks](tests/browser.cjs) cover timer controls, CSV downloads and responsive layouts. The [focus tests](tests/focus.cjs) cover custom durations, daily goals, midnight rollover and streaks. The [calendar tests](tests/calendar.cjs) simulate overnight schedules, overlapping rounds, blocked storage, notification permissions and alarm playback. The [hosted checks](tests/hosted.cjs) exercise two tabs on a loopback server and check native notifications when supported. With Node.js installed, set `CHROME_PATH` to your Chrome or Chromium executable and run these commands.

```sh
npm install --no-save --no-package-lock --ignore-scripts playwright-core@1.62.1
node tests/browser.cjs
```

[GitHub Actions](.github/workflows/tests.yml) runs the Python suite on 3.11 and 3.13, checks the installed command outside the checkout, and tests the browser interface. If the report template or synthetic data changes, regenerate `demo.html` before committing.
