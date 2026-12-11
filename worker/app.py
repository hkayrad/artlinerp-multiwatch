from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

from flask import Flask, jsonify, request

from config import load_config
from mirror import (
    enqueue_video,
    extract_streamable_code,
    is_metadata_sync_job,
    is_quota_blocked,
    queue_size,
    verify_webhook_signature,
)

app = Flask(__name__)


def _spawn_runner() -> None:
    cli_path = Path(__file__).resolve().parent / "cli.py"
    subprocess.Popen(
        [sys.executable, str(cli_path), "run-once"],
        cwd=str(cli_path.parent),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )


@app.get("/health")
def health():
    config = load_config()
    return jsonify(
        {
            "ok": bool(
                config.website_api_url
                and config.mirror_shared_secret
                and config.youtube_refresh_token
            ),
            "queueSize": queue_size(config),
            "quotaBlockedUntil": is_quota_blocked(config),
        }
    )


@app.post("/webhook")
def webhook():
    config = load_config()
    raw_body = request.get_data()
    timestamp = request.headers.get("X-Mirror-Timestamp", "")
    signature = request.headers.get("X-Mirror-Signature", "")

    if not verify_webhook_signature(
        config.mirror_shared_secret,
        raw_body,
        timestamp,
        signature,
        max_skew_seconds=config.webhook_max_skew_seconds,
    ):
        return jsonify({"error": "Invalid webhook signature."}), 401

    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except Exception:
        return jsonify({"error": "Invalid JSON payload."}), 400

    video = payload.get("video") if isinstance(payload, dict) else None
    if not isinstance(video, dict) or not video.get("id"):
        return jsonify({"error": "Missing video payload."}), 400

    source_url = str(video.get("originalLinkUrl") or video.get("linkUrl") or "")
    if not is_metadata_sync_job(video) and not extract_streamable_code(source_url):
        return jsonify({"ignored": True, "reason": "Not a Streamable or YouTube-sync video."}), 200

    queued = enqueue_video(config, video)
    _spawn_runner()
    return jsonify({"accepted": True, "videoId": video["id"], "queueSize": queued}), 202


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5050)
