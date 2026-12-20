"""Summarize completed Flowith focus sessions using the Python standard library."""

import argparse
import csv
from collections import Counter
from datetime import datetime
from pathlib import Path
from statistics import mean, median, stdev


def read_sessions(path):
    """Read the local finish time and duration of each focus session."""
    sessions = []
    with path.open(encoding="utf-8-sig", newline="") as file:
        rows = csv.DictReader(file, strict=True)
        if not {"completed_at", "minutes"}.issubset(rows.fieldnames or []):
            raise ValueError("The CSV needs completed_at and minutes columns.")

        for row in rows:
            try:
                end = datetime.fromisoformat(row["completed_at"].strip())
                minutes = int(row["minutes"])
                if end.tzinfo is None or not 1 <= minutes <= 120:
                    raise ValueError
            except (AttributeError, TypeError, ValueError) as error:
                raise ValueError(
                    f"Line {rows.line_num}: expected a timestamp with a UTC offset "
                    "and a whole number of minutes from 1 to 120."
                ) from error
            # Use the calendar day recorded by the timer, even on another computer.
            sessions.append((end.date(), minutes))
    return sessions


def report(sessions):
    if not sessions:
        return "No completed focus sessions yet."

    durations = []
    daily = Counter()
    for day, minutes in sessions:
        durations.append(minutes)
        daily[day] += minutes

    spread = f"{stdev(durations):.1f} min" if len(durations) > 1 else "n/a"
    highest = max(daily.values())
    best_days = [str(day) for day in sorted(daily) if daily[day] == highest]
    sessions_label = "session" if len(durations) == 1 else "sessions"
    days_label = "day" if len(daily) == 1 else "days"
    lines = [
        f"{len(durations)} {sessions_label} | {len(daily)} study {days_label} | "
        f"{sum(durations)} min total",
        f"Mean session duration   {mean(durations):.1f} min",
        f"Median session duration {median(durations):.1f} min",
        f"Sample std. deviation   {spread}",
        f"Most focus time         {highest} min on {', '.join(best_days)}",
        "",
        "Focus minutes by day",
    ]
    for day in sorted(daily):
        lines.append(f"{day}  {daily[day]:>4} min")
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "csv_file", type=Path, nargs="?",
        default=Path(__file__).with_name("sample_sessions.csv"),
        help="Path to a Flowith export. Defaults to the sample data.",
    )
    args = parser.parse_args()
    try:
        print(report(read_sessions(args.csv_file)))
    except (OSError, ValueError, csv.Error) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
