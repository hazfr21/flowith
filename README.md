[![Flowith — Focus timer and local analytics](flowith.svg)](https://hazfr21.github.io/flowith/)

# Flowith

[![Checks](https://github.com/hazfr21/flowith/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/hazfr21/flowith/actions/workflows/tests.yml)

A local-first focus timer and Python analytics package. Run a session, export your log, and explore daily focus patterns and a next-day forecast.

[Open the timer](https://hazfr21.github.io/flowith/) · [Explore the synthetic report](https://hazfr21.github.io/flowith/demo.html) · [Download ZIP](https://github.com/hazfr21/flowith/archive/refs/heads/main.zip)

## Start a session

Open the timer online, or extract the ZIP and open `index.html` in a modern browser. The downloaded timer works offline without Python.

Choose **Focus**, **Short break**, or **Long break**, set a duration from 1 to 120 minutes, and press **Start**. Pause, resume, or reset as needed. Use the speaker for an optional chime and the sun or moon to change themes.

- Press **Space** to start or pause when the page has focus.
- Press **L** to review the last seven days. Choose **Session log → Export CSV** to save completed sessions. Breaks and unfinished sessions stay out of the totals.
- Press **Esc** to close the log.

Keep the tab open for the chime. The timer stores sessions in this browser. Clearing browser data can erase them. Export a copy before moving the HTML file or switching browsers.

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

The [browser checks](tests/browser.cjs) cover theme persistence, refresh recovery, keyboard controls, midnight rollover, CSV downloads, disabled storage and responsive layouts. With Node.js installed, set `CHROME_PATH` to your Chrome or Chromium executable and run these commands.

```sh
npm install --no-save --no-package-lock --ignore-scripts playwright-core@1.62.1
node tests/browser.cjs
```

[GitHub Actions](.github/workflows/tests.yml) runs the Python suite on 3.11 and 3.13, checks the installed command outside the checkout, and tests the browser interface. If the report template or synthetic data changes, regenerate `demo.html` before committing.
