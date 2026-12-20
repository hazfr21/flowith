"""Run with python -m unittest from the project directory."""

import tempfile
import unittest
from pathlib import Path

from analyze import read_sessions, report


class SessionTests(unittest.TestCase):
    def parse(self, text):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "sessions.csv"
            path.write_text(text, encoding="utf-8")
            return read_sessions(path)

    def test_sample(self):
        sample = Path(__file__).with_name("sample_sessions.csv")
        summary = report(read_sessions(sample))
        self.assertIn("8 sessions | 5 study days | 200 min total", summary)
        self.assertIn("100 min on 2026-03-04", summary)
        self.assertIn("Median session duration 25.0 min", summary)

    def test_no_data(self):
        self.assertEqual(report(self.parse("completed_at,minutes\n")),
                         "No completed focus sessions yet.")

    def test_one_session_at_local_midnight(self):
        summary = report(self.parse("completed_at,minutes\n2026-06-01T00:05:00+08:00,5\n"))
        self.assertIn("5 min on 2026-06-01", summary)
        self.assertIn("Sample std. deviation   n/a", summary)

    def test_tied_days(self):
        summary = report(self.parse(
            "completed_at,minutes\n"
            "2026-06-02T08:20:00+08:00,20\n"
            "2026-06-01T20:20:00+08:00,20\n"
        ))
        self.assertIn("20 min on 2026-06-01, 2026-06-02", summary)

    def test_invalid_input(self):
        with self.assertRaisesRegex(ValueError, "columns"):
            self.parse("date,score\n")
        for row in ("bad,25", "2026-06-02T12:00:00,25", "2026-06-02T12:00:00+08:00,0",
                    "2026-06-02T12:00:00+08:00,121", "2026-06-02T12:00:00+08:00"):
            with self.subTest(row=row), self.assertRaisesRegex(ValueError, "Line 2"):
                self.parse("completed_at,minutes\n" + row)
