![Flowith — Study timer and session statistics](flowith.svg)

# Flowith

A local-first focus timer and Python analytics package. Run a session, export your log, and explore daily focus patterns and a next-day forecast.

[Open the timer](https://hazfr21.github.io/flowith/) · [Explore the synthetic report](https://hazfr21.github.io/flowith/demo.html) · [Download ZIP](https://github.com/hazfr21/flowith/archive/refs/heads/main.zip)

## Start a session

Open the timer online, or extract the ZIP and open `index.html` in a modern browser. The downloaded timer works offline without Python.

Choose Focus, Short break, or Long break, set a duration, and press Start. Pause, resume, or reset as needed; enable the speaker for a chime. Use Session log to review completed focus sessions or export a CSV. Breaks and unfinished sessions do not count toward the daily total.

Keep the tab open for the chime. The log stays in browser storage; clearing browser data can erase it. Export a copy before moving the HTML file or switching browsers.

## Analyze a log

With Python 3.11 or newer, open a terminal in the extracted repository folder. The analytics package uses the standard library and needs no runtime dependencies.

Run `python -m flowith` to print a report using synthetic data. To analyze an exported log and write an HTML report, run `python -m flowith flowith-sessions.csv --format html -o report.html`, then open `report.html` in your browser.

Replace the CSV name with the path to your export. Multiple CSV paths can be supplied to merge logs. Use `--format text`, `json`, or `html`; `--through YYYY-MM-DD` sets the last local day to include. Run `python -m flowith --help` for options.

## Forecasting

Flowith compares a weekday model with a rolling seven-day mean using chronological validation, so each prediction uses only earlier days. It selects the simpler baseline when it ties or wins. See the [model](flowith/forecast.py) for details.

In the synthetic nine-week demo, the weekday model's mean absolute error over the final 28 days is 18.28 minutes, versus 34.08 minutes for the seven-day mean. These are demo results, not a guarantee for a real log.

## Tests

Run `python -m unittest -v` from the repository folder. The [test suite](test_analyze.py) covers the public API, CLI, reports, and time-aware forecasting.
