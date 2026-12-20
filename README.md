![Flowith — Study timer and session statistics](flowith.svg)

Flowith pairs an offline study timer with a small Python project. Run a focus session, export your log, and find out which day you studied the most.

**[Download Flowith (.zip)](https://github.com/hzrl2101-png/flowith/archive/refs/heads/main.zip)** · [Timer source](index.html) · [Python analysis](analyze.py) · [Sample data](sample_sessions.csv)

## Start a session

1. Extract the ZIP and open `index.html` in a modern browser. The timer works offline without Python.
2. Choose **Focus** (25 min), **Short break** (5 min), or **Long break** (15 min). Use **−** and **+** to set any duration from 1 to 120 minutes.
3. Press **Start**. You can pause, resume, or reset. Turn on the speaker for a chime at the end.
4. Open **Session log** to review completed focus sessions or choose **Export CSV**. Breaks and unfinished sessions never count toward your daily total.

Keep the tab open for the chime. Refreshing the page restores the countdown when browser storage is available. Your log stays in your browser, and clearing browser data can erase it. Export a copy before moving the HTML file or switching browsers.

## Explore the numbers

The [Python script](analyze.py) uses only the standard library. With Python 3.9 or newer, open a terminal in the extracted folder and try the eight fictional sessions in [sample_sessions.csv](sample_sessions.csv).

```sh
python analyze.py
```

The sample report shows how much session lengths vary even when the mean and median are both 25 minutes.

```text
8 sessions | 5 study days | 200 min total
Mean session duration   25.0 min
Median session duration 25.0 min
Sample std. deviation   9.6 min
Most focus time         100 min on 2026-03-04

Focus minutes by day
2026-03-02    50 min
2026-03-03    15 min
2026-03-04   100 min
2026-03-05    20 min
2026-03-06    15 min
```

To analyze your own sessions, put the exported file beside `analyze.py` and run the command below. You can also pass the full path to the file.

```sh
python analyze.py flowith-sessions.csv
```

Each row contains the local finish time with its UTC offset (`completed_at`) and the focus duration (`minutes`). A session that crosses midnight counts toward the day it ends. The script reports every day tied for the highest total and shows `n/a` for sample standard deviation when there is only one session.

On Windows, use `py` if `python` is unavailable. On macOS or Linux, try `python3`.

## Run the analysis tests

```sh
python -m unittest -v
```

The [tests](test_analyze.py) cover the example report, empty logs, a single session near midnight, tied days, and invalid rows.
