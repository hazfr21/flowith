"""Deterministic synthetic data. The weekly pattern is deliberate."""

from datetime import datetime, timedelta, timezone
from random import Random

from .sessions import Log, Session


def example() -> Log:
    rng = Random(42)
    start = datetime(2026, 1, 5, 9, tzinfo=timezone(timedelta(hours=8)))
    sessions = []
    for offset in range(63):
        day = start + timedelta(days=offset)
        count = (3, 2, 4, 2, 3, 0, 1)[day.weekday()]
        if offset in {10, 21, 46}:
            continue
        for block in range(count):
            minutes = rng.choice((15, 20, 25, 25, 30, 35, 45))
            end = day + timedelta(hours=block * 2, minutes=minutes)
            sessions.append(Session(end, minutes))
    return Log(tuple(sessions))
