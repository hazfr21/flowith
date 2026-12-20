"""Read overlapping exports without counting the same completion twice."""

import csv
import re
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

_STAMP = re.compile(
    r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)",
    re.ASCII,
)


@dataclass(frozen=True, slots=True)
class Session:
    completed_at: datetime
    minutes: int

    def __post_init__(self) -> None:
        if self.completed_at.utcoffset() is None:
            raise ValueError("completion time needs a UTC offset")
        if type(self.minutes) is not int or not 1 <= self.minutes <= 120:
            raise ValueError("minutes must be an integer from 1 to 120")


@dataclass(frozen=True, slots=True)
class Log:
    sessions: tuple[Session, ...]
    duplicates: int = 0


def _parse(timestamp: str, minutes: str) -> Session:
    if not _STAMP.fullmatch(timestamp):
        raise ValueError("expected an ISO timestamp such as 2026-03-02T09:25:00+08:00")
    if not re.fullmatch(r"[0-9]{1,3}", minutes):
        raise ValueError("expected whole minutes")
    return Session(datetime.fromisoformat(timestamp), int(minutes))


def _read(path: Path) -> Iterator[tuple[int, Session]]:
    with path.open(encoding="utf-8-sig", newline="") as source:
        rows = csv.reader(source, strict=True)
        try:
            fields = [field.strip() for field in next(rows, [])]
            if not {"completed_at", "minutes"} <= set(fields) or len(fields) != len(set(fields)):
                raise ValueError("expected unique columns including completed_at and minutes")
            time_index, minutes_index = fields.index("completed_at"), fields.index("minutes")
            for row in rows:
                if not row:
                    continue
                if len(row) != len(fields):
                    raise ValueError(f"expected {len(fields)} fields, got {len(row)}")
                yield rows.line_num, _parse(row[time_index].strip(), row[minutes_index].strip())
        except (csv.Error, ValueError) as exc:
            raise ValueError(f"{path}:{max(1, rows.line_num)}: {exc}") from exc


def load(paths: Sequence[Path]) -> Log:
    """Merge exports by absolute finish time. Keep local dates unambiguous."""
    seen: dict[datetime, Session] = {}
    duplicates = 0
    for path in paths:
        for line, session in _read(path):
            end = session.completed_at
            if end in seen:
                prior = seen[end]
                if prior.minutes != session.minutes or prior.completed_at.date() != end.date():
                    raise ValueError(f"{path}:{line}: conflicting log entries at {end.isoformat()}")
                duplicates += 1
            else:
                seen[end] = session
    return Log(tuple(seen[key] for key in sorted(seen)), duplicates)
