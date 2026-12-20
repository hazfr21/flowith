"""Portable output formats. Only numbers and validated calendar values enter the HTML."""

import json
from dataclasses import asdict
from datetime import date
from importlib.resources import files
from string import Template

from .analysis import Day, Report
from .forecast import Forecast, MIN_CHECKS, WARMUP


def render_json(report: Report) -> str:
    return json.dumps(asdict(report), default=date.isoformat, allow_nan=False, indent=2)


def _number(value: float | None) -> str:
    return "n/a" if value is None else f"{value:.2f}"


def render_text(report: Report) -> str:
    if not report.sessions:
        return "No completed focus sessions in this period."

    lines = [
        "FLOWITH  /  " + ("SYNTHETIC EXAMPLE" if report.demo else "SESSION REPORT"),
        f"{report.daily[0].day} to {report.daily[-1].day}",
        f"{report.total_minutes:,} min  |  {report.sessions} sessions  |  "
        f"{report.active_days} active days  |  {report.duplicates} duplicates removed",
        f"Mean {_number(report.mean_minutes)} min  |  Median {_number(report.median_minutes)} min"
        f"  |  Sample SD {_number(report.sample_sd)} min",
        f"Longest streak: {report.longest_streak} days",
        f"Peak: {max(d.minutes for d in report.daily)} min on "
        + ", ".join(map(str, report.peak_days)),
    ]
    if forecast := report.forecast:
        lines += [
            f"Forecast for {forecast.day}: {forecast.minutes:.1f} min ({forecast.method})",
            f"MAE over {forecast.validation_days} days: weekday ridge {forecast.weekday_mae:.2f} min"
            f"  |  7-day mean {forecast.baseline_mae:.2f} min",
        ]
    else:
        lines.append(f"Forecast needs {WARMUP + MIN_CHECKS} calendar days and a valid next date.")
    lines.extend(["", "Date        Sessions  Minutes"])
    lines.extend(f"{d.day}  {d.sessions:>8}  {d.minutes:>7}" for d in report.daily)
    return "\n".join(lines)


def _chart(days: tuple[Day, ...]) -> str:
    if not days:
        return "<p>No completed focus sessions in this period.</p>"
    visible = days[-28:]
    peak = max(day.minutes for day in visible)
    bars = []
    for day in visible:
        label = f"{day.day} · {day.minutes} min"
        height = day.minutes * 100 / (peak or 1)
        bars.append(
            f'<div class="column" tabindex="0" role="img" aria-label="{label}" '
            f'data-label="{label}"><i style="height:{height:.2f}%"></i></div>'
        )
    return (
        '<div class="bars">' + "".join(bars) + "</div>"
        f'<div class="axis"><span>{visible[0].day}</span><span>Peak {peak} min</span>'
        f'<span>{visible[-1].day}</span></div>'
    )


def _comparison(forecast: Forecast | None) -> str:
    if forecast is None:
        return (
            "<h2>Building a history</h2>"
            f"<p>A forecast needs at least {WARMUP + MIN_CHECKS} calendar days and a valid next date. "
            "The first four weeks train the model. At least one more week tests it.</p>"
        )
    methods = (("Weekday ridge", forecast.weekday_mae), ("7-day mean", forecast.baseline_mae))
    scale = max(error for _, error in methods) or 1
    rows = []
    for name, error in methods:
        css = "winner" if name == forecast.method else ""
        rows.append(
            f'<div class="score {css}"><span>{name}</span><b>{error:.2f} min</b>'
            f'<i style="width:{100 * error / scale:.2f}%"></i></div>'
        )
    return (
        f'<div class="forecast"><div><h2>Forecast for {forecast.day}</h2>'
        f'<p>{forecast.method} selected</p></div><strong>{forecast.minutes:.1f} min</strong></div>'
        + "".join(rows)
        + f"<p>Mean absolute error over {forecast.validation_days} days. Lower is better. "
        "Each prediction used only earlier days.</p>"
    )


def render_html(report: Report) -> str:
    template = Template(files("flowith").joinpath("report.html").read_text(encoding="utf-8"))
    dates = f"{report.daily[0].day} – {report.daily[-1].day}" if report.daily else "No data"
    records = "".join(
        f"<tr><td>{d.day}</td><td>{d.sessions}</td><td>{d.minutes}</td></tr>"
        for d in reversed(report.daily)
    )
    return template.substitute(
        source="Synthetic demo" if report.demo else "Local export",
        dates=dates,
        hours=report.total_minutes // 60,
        minutes=report.total_minutes % 60,
        count=report.sessions,
        active=report.active_days,
        span=len(report.daily),
        streak=f"{report.longest_streak} day" + ("" if report.longest_streak == 1 else "s"),
        mean=_number(report.mean_minutes),
        median=_number(report.median_minutes),
        sd=_number(report.sample_sd),
        chart=_chart(report.daily),
        visible=min(len(report.daily), 28),
        comparison=_comparison(report.forecast),
        records=records,
        duplicates=report.duplicates,
        note="This fictional log has a weekly pattern built in. Your results will differ."
        if report.demo else "This report contains your local activity. Share it only if intended.",
    ).rstrip()
