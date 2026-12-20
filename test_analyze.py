"""Regression tests for the public Python API, CLI and published report."""

import io
import json
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from datetime import date
from pathlib import Path

from flowith import Log, analyze, load
from flowith.cli import main
from flowith.demo import example
from flowith.forecast import predict
from flowith.render import render_html, render_json

ROOT = Path(__file__).parent
HEADER = "completed_at,minutes\n"
ROW = "2026-03-02T09:25:00+08:00,25\n"


class FilesTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name)

    def csv(self, contents, name="sessions.csv"):
        path = self.folder / name
        path.write_text(contents, encoding="utf-8")
        return path

    def test_reordered_columns_and_bom(self):
        path = self.csv("\ufeffminutes,extra,completed_at\n15,note,2026-03-01T09:10:00Z\n")
        self.assertEqual(load([path]).sessions[0].minutes, 15)

    def test_overlapping_files(self):
        a = self.csv(HEADER + ROW)
        b = self.csv(HEADER + "2026-03-02T01:25:00Z,25\n", "second.csv")
        report = analyze(load([a, b]))
        self.assertEqual((report.total_minutes, report.duplicates), (25, 1))

    def test_disagreement_rejected(self):
        for duplicate in ("2026-03-02T01:25:00Z,10", "2026-03-01T20:25:00-05:00,25"):
            with self.subTest(duplicate=duplicate), self.assertRaisesRegex(ValueError, ":3: conflict"):
                load([self.csv(HEADER + ROW + duplicate)])

    def test_invalid_rows_identify_source_line(self):
        for row in (
            "not-a-date,25", "2026-03-02T09:25:00,25", "2026-03-02T09:25:00+00:99,25",
            "2026-02-30T12:00:00Z,5", "2026-03-02T12:00:00Z,0", "2026-03-02T12:00:00Z,121",
            "2026-03-02T12:00:00Z,20.5", "2026-03-02T12:00:00Z", 'bad,"unterminated',
        ):
            with self.subTest(row=row), self.assertRaisesRegex(ValueError, "sessions.csv:2:"):
                load([self.csv(HEADER + row)])

    def test_missing_or_repeated_column(self):
        for header in ("date,score", "completed_at,minutes,minutes", ""):
            with self.subTest(header=header), self.assertRaisesRegex(ValueError, "columns"):
                load([self.csv(header)])

    def test_unsorted_midnight_sessions_and_gaps(self):
        path = self.csv(HEADER + ROW + "2026-02-28T00:05:00+08:00,25\n")
        result = analyze(load([path]), through=date(2026, 3, 3))
        self.assertEqual([d.minutes for d in result.daily], [25, 0, 25, 0])
        self.assertEqual(result.peak_days, (date(2026, 2, 28), date(2026, 3, 2)))
        self.assertEqual(result.longest_streak, 1)

    def test_inclusive_cutoff(self):
        result = analyze(load([ROOT / "sample_sessions.csv"]), through=date(2026, 3, 3))
        self.assertEqual((result.total_minutes, result.sessions), (65, 3))

    def test_original_sample(self):
        result = analyze(load([ROOT / "sample_sessions.csv"]))
        self.assertEqual((result.sessions, result.total_minutes, result.active_days), (8, 200, 5))
        self.assertEqual((result.mean_minutes, result.median_minutes, result.sample_sd), (25, 25, 9.64))
        self.assertIsNone(result.forecast)

    def test_no_sample_sd_for_one_record(self):
        result = analyze(load([self.csv(HEADER + ROW)]))
        self.assertIsNone(result.sample_sd)
        self.assertIn("1 day</b>", render_html(result))

    def test_empty_export(self):
        result = analyze(load([self.csv(HEADER)]))
        self.assertEqual(result, analyze(Log(())))
        self.assertIsNone(json.loads(render_json(result))["median_minutes"])
        self.assertIn("No completed", render_html(result))

    def test_cli_json_stdout(self):
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertEqual(main([str(self.csv(HEADER + ROW)), "--format", "json"]), 0)
        self.assertEqual(json.loads(out.getvalue())["daily"][0]["day"], "2026-03-02")

    def test_error_leaves_earlier_report_untouched(self):
        path = self.csv(HEADER + "bad,42\n")
        report = self.folder / "output.html"
        report.write_text("prior", encoding="utf-8")
        with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as error:
            main([str(path), "-o", str(report)])
        self.assertEqual(error.exception.code, 2)
        self.assertEqual(report.read_text(encoding="utf-8"), "prior")

    def test_do_not_overwrite_input(self):
        path = self.csv(HEADER + ROW)
        with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            main([str(path), "-o", str(path)])
        self.assertEqual(path.read_text(encoding="utf-8"), HEADER + ROW)

    def test_cli_writes_the_published_demo(self):
        target = self.folder / "report.html"
        main(["--format", "html", "-o", str(target)])
        self.assertEqual(target.read_bytes(), (ROOT / "demo.html").read_bytes().replace(b"\r\n", b"\n"))


class ForecastTest(unittest.TestCase):
    def test_minimum_history(self):
        end = date(2026, 3, 1)
        self.assertIsNone(predict([20] * 34, end))
        self.assertEqual(predict([20] * 35, end).validation_days, 7)

    def test_constant_series_prefers_baseline(self):
        result = predict([35] * 40, date(2026, 2, 28))
        self.assertEqual((result.minutes, result.method, result.day), (35, "7-day mean", date(2026, 3, 1)))
        self.assertEqual(result.baseline_mae, 0)

    def test_validation_excludes_target(self):
        # Only the last observed day is nonzero. Both methods must miss all 70 minutes.
        result = predict([0] * 34 + [70], date(2026, 3, 1))
        self.assertEqual((result.weekday_mae, result.baseline_mae), (10, 10))

    def test_weekday_alignment_and_shrinkage(self):
        result = predict([70, 0, 0, 0, 0, 0, 0] * 5, date(2026, 3, 1))
        self.assertEqual(result.method, "Weekday ridge")
        self.assertAlmostEqual(result.minutes, (5 * 70 + 2 * 10) / 7, places=2)

    def test_sample_scores_are_reproducible(self):
        score = analyze(example()).forecast
        self.assertEqual((score.validation_days, score.weekday_mae, score.baseline_mae), (28, 18.28, 34.08))


if __name__ == "__main__":
    unittest.main()
