"""One-step forecasts with chronological validation and a simple fallback."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from statistics import fmean

WARMUP = 28
MIN_CHECKS = 7
MAX_CHECKS = 28
WINDOW = 84
PENALTY = 2.0


@dataclass(frozen=True, slots=True)
class Forecast:
    day: date
    minutes: float
    method: str
    validation_days: int
    weekday_mae: float
    baseline_mae: float


def _estimates(past: Sequence[int]) -> tuple[float, float]:
    """Predict the next calendar day from a contiguous series ending yesterday."""
    recent = past[-WINDOW:]
    peers = recent[-7::-7]
    # Ridge fit on a weekday indicator, shrinking its mean toward the global mean.
    # The prior contributes the weight of two typical days to each weekday.
    weekday = (sum(peers) + PENALTY * fmean(recent)) / (len(peers) + PENALTY)
    return weekday, fmean(recent[-7:])


def predict(minutes: Sequence[int], last_day: date) -> Forecast | None:
    """Select by mean absolute error. Every prediction precedes its target."""
    if len(minutes) < WARMUP + MIN_CHECKS or last_day == date.max:
        return None

    start = max(WARMUP, len(minutes) - MAX_CHECKS)
    weekday_errors, baseline_errors = [], []
    for index in range(start, len(minutes)):
        weekday, baseline = _estimates(minutes[max(0, index - WINDOW):index])
        actual = minutes[index]
        weekday_errors.append(abs(weekday - actual))
        baseline_errors.append(abs(baseline - actual))

    model_mae, base_mae = fmean(weekday_errors), fmean(baseline_errors)
    model, baseline = _estimates(minutes)
    use_model = model_mae < base_mae
    return Forecast(
        day=last_day + timedelta(days=1),
        minutes=round(model if use_model else baseline, 2),
        method="Weekday ridge" if use_model else "7-day mean",
        validation_days=len(weekday_errors),
        weekday_mae=round(model_mae, 2),
        baseline_mae=round(base_mae, 2),
    )
