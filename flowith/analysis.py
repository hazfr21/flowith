"""Aggregate by recorded local day, independently of the computer's time zone."""

from collections import Counter
from dataclasses import dataclass
from datetime import date, timedelta
from statistics import fmean, median, stdev

from .forecast import Forecast, predict
from .sessions import Log


@dataclass(frozen=True, slots=True)
class Day:
    day: date
    minutes: int
    sessions: int


@dataclass(frozen=True, slots=True)
class Report:
    sessions: int
    duplicates: int
    total_minutes: int
    active_days: int
    mean_minutes: float | None
    median_minutes: float | None
    sample_sd: float | None
    longest_streak: int
    peak_days: tuple[date, ...]
    daily: tuple[Day, ...]
    forecast: Forecast | None
    demo: bool = False


def analyze(log: Log, *, through: date | None = None, demo: bool = False) -> Report:
    """Include days without a recorded session up to the inclusive cutoff."""
    totals: Counter[date] = Counter()
    counts: Counter[date] = Counter()
    durations: list[int] = []
    for row in log.sessions:
        day = row.completed_at.date()
        if through is not None and day > through:
            continue
        durations.append(row.minutes)
        counts[day] += 1
        totals[day] += row.minutes

    daily: list[Day] = []
    streak = longest = 0
    if totals:
        first, last = min(totals), through or max(totals)
        span = (last - first).days + 1
        if span > 36_600:
            raise ValueError("date range exceeds 100 years, check the export and cutoff")
        for offset in range(span):
            day = first + timedelta(days=offset)
            streak = streak + 1 if totals[day] else 0
            longest = max(longest, streak)
            daily.append(Day(day, totals[day], counts[day]))

    peak = max(totals.values(), default=0)
    return Report(
        sessions=len(durations),
        duplicates=log.duplicates,
        total_minutes=sum(durations),
        active_days=len(totals),
        mean_minutes=round(fmean(durations), 2) if durations else None,
        median_minutes=median(durations) if durations else None,
        sample_sd=round(stdev(durations), 2) if len(durations) > 1 else None,
        longest_streak=longest,
        peak_days=tuple(sorted(day for day in totals if totals[day] == peak)),
        daily=tuple(daily),
        forecast=predict([row.minutes for row in daily], daily[-1].day) if daily else None,
        demo=demo,
    )
