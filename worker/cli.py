from __future__ import annotations

import argparse
import json
import logging

from config import load_config
from mirror import run_pending_jobs


def main() -> int:
    parser = argparse.ArgumentParser(description="Artline Streamable->YouTube mirror runner")
    parser.add_argument(
        "mode",
        choices=["run-once", "sync-and-run"],
        default="sync-and-run",
        nargs="?",
        help="run-once processes webhook queue + server check; sync-and-run polls server + retries/backfills",
    )
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
    )

    config = load_config()
    summary = run_pending_jobs(config, include_server_sync=True)
    print(json.dumps(summary))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
