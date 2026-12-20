"""Keep the original file-based entry point for existing downloads."""

import sys
from pathlib import Path

from flowith.cli import main

if __name__ == "__main__":
    args = sys.argv[1:] or [str(Path(__file__).with_name("sample_sessions.csv"))]
    raise SystemExit(main(args))
