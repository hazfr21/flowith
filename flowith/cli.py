"""Command-line interface for Flowith."""

import argparse
import os
import sys
from collections.abc import Sequence
from datetime import date
from pathlib import Path
from tempfile import NamedTemporaryFile

from .analysis import analyze
from .demo import example
from .render import render_html, render_json, render_text
from .sessions import load

RENDERERS = {"text": render_text, "json": render_json, "html": render_html}


def _write(path: Path, content: str) -> None:
    """Publish a complete report or leave the previous one intact."""
    handle = NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=path.parent, delete=False, newline="\n"
    )
    temp = Path(handle.name)
    try:
        with handle:
            handle.write(content)
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="flowith", description="Analyze local focus logs. Without files, use synthetic data."
    )
    parser.add_argument("logs", type=Path, nargs="*", metavar="CSV", help="one or more timer exports")
    parser.add_argument("--through", type=date.fromisoformat, metavar="YYYY-MM-DD",
                        help="last local day to include, counting gaps as zero")
    parser.add_argument("--format", choices=RENDERERS, default="text", help="output format")
    parser.add_argument("-o", "--output", type=Path, help="write to this file instead of stdout")
    args = parser.parse_args(argv)
    try:
        if args.output and any(args.output.resolve() == path.resolve() for path in args.logs):
            parser.error("output must differ from the input files")
        log = load(args.logs) if args.logs else example()
        report = analyze(log, through=args.through, demo=not args.logs)
        content = RENDERERS[args.format](report) + "\n"
        if args.output:
            _write(args.output, content)
        else:
            sys.stdout.write(content)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    return 0
