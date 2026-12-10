from __future__ import annotations

import hashlib
import hmac
import json
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

WORKER_ROOT = Path(__file__).resolve().parents[1]
if str(WORKER_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKER_ROOT))

from config import WorkerConfig  # noqa: E402
import mirror  # noqa: E402


def make_config(tmp_dir: Path) -> WorkerConfig:
    return WorkerConfig(
        website_api_url="https://example.com/api/video-mirror.php",
        mirror_shared_secret="0123456789abcdef0123456789abcdef",
        site_public_url="https://example.com/medya?tab=videolar",
        google_client_id="client-id",
        google_client_secret="client-secret",
        youtube_refresh_token="refresh-token",
        youtube_privacy_status="public",
        youtube_category_id="20",
        max_download_mb=50,
        webhook_max_skew_seconds=300,
        data_dir=tmp_dir,
    )


class TestMirrorHelpers(unittest.TestCase):
    def test_extract_streamable_code(self):
        self.assertEqual(mirror.extract_streamable_code("https://streamable.com/xajhi6"), "xajhi6")
        self.assertEqual(
            mirror.extract_streamable_code("https://www.streamable.com/e/abc_123"), "abc_123"
        )
        self.assertIsNone(mirror.extract_streamable_code("https://youtube.com/watch?v=dQw4w9WgXcQ"))
        self.assertIsNone(mirror.extract_streamable_code("https://streamable.com/ab"))

    def test_verify_webhook_signature_and_replay_window(self):
        secret = "super-secret-value"
        body = b'{"event":"video.approved","video":{"id":"vd-1"}}'
        now = 1_700_000_000.0
        ts = str(int(now))
        sig = "sha256=" + hmac.new(
            secret.encode("utf-8"),
            f"{ts}.".encode("utf-8") + body,
            hashlib.sha256,
        ).hexdigest()

        self.assertTrue(mirror.verify_webhook_signature(secret, body, ts, sig, now=now))
        self.assertFalse(
            mirror.verify_webhook_signature(secret, body, ts, "sha256=bad", now=now)
        )
        self.assertFalse(
            mirror.verify_webhook_signature(secret, body, str(int(now - 600)), sig, now=now)
        )

    def test_format_youtube_title_and_description(self):
        title = mirror.format_youtube_title("Konoha Düellosu", "HKD")
        self.assertEqual(title, "Konoha Düellosu — HKD")

        long_title = mirror.format_youtube_title("A" * 120, "Uploader")
        self.assertLessEqual(len(long_title), 100)
        self.assertTrue(long_title.endswith("…"))

        desc = mirror.format_youtube_description(
            {
                "uploader": "HKD",
                "village": "konoha",
                "description": "Harika sahne",
            },
            "https://naruto.hkayrad.tr/medya?tab=videolar",
        )
        self.assertIn("Harika sahne", desc)
        self.assertIn("Yükleyen: HKD", desc)
        self.assertIn("Köy: Konoha", desc)
        self.assertIn("Arşiv: https://naruto.hkayrad.tr/medya?tab=videolar", desc)


class TestDownloadAndQueue(unittest.TestCase):
    def test_download_streamable_404_is_permanent(self):
        session = MagicMock()
        resp = MagicMock()
        resp.status_code = 404
        session.get.return_value = resp

        with self.assertRaises(mirror.PermanentMirrorError):
            mirror.download_streamable(
                {"linkUrl": "https://streamable.com/xajhi6"},
                max_bytes=10 * 1024 * 1024,
                session=session,
            )

    def test_download_streamable_protocol_relative_mp4(self):
        session = MagicMock()
        meta_resp = MagicMock()
        meta_resp.status_code = 200
        meta_resp.json.return_value = {
            "status": 2,
            "files": {"mp4": {"url": "//cdn.streamable.com/video/mp4/xajhi6.mp4"}},
        }

        media_resp = MagicMock()
        media_resp.status_code = 200
        media_resp.headers = {"Content-Length": "5"}
        media_resp.iter_content.return_value = [b"hello"]
        media_resp.__enter__.return_value = media_resp
        media_resp.__exit__.return_value = False

        session.get.side_effect = [meta_resp, media_resp]

        out_path = mirror.download_streamable(
            {"linkUrl": "https://streamable.com/xajhi6"},
            max_bytes=10 * 1024 * 1024,
            session=session,
        )
        try:
            self.assertEqual(out_path.read_bytes(), b"hello")
            self.assertEqual(
                session.get.call_args_list[1].args[0],
                "https://cdn.streamable.com/video/mp4/xajhi6.mp4",
            )
        finally:
            out_path.unlink(missing_ok=True)

    def test_run_pending_jobs_completes_and_cleans_temp_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = make_config(Path(tmp))
            video = {
                "id": "vd-1",
                "title": "Test Klip",
                "uploader": "Oyuncu",
                "village": "konoha",
                "linkUrl": "https://streamable.com/xajhi6",
            }
            mirror.enqueue_video(cfg, video)

            fake_client = MagicMock()
            fake_client.fetch_pending.return_value = [video]

            fd, tmp_mp4 = tempfile.mkstemp(suffix=".mp4")
            os.close(fd)
            tmp_mp4_path = Path(tmp_mp4)
            tmp_mp4_path.write_bytes(b"mp4data")

            with patch.object(mirror, "download_streamable", return_value=tmp_mp4_path), patch.object(
                mirror, "upload_to_youtube", return_value="dQw4w9WgXcQ"
            ) as mock_upload:
                summary = mirror.run_pending_jobs(cfg, website_client=fake_client)

            self.assertEqual(summary["completed"], 1)
            self.assertEqual(summary["failed"], 0)
            self.assertFalse(tmp_mp4_path.exists())
            mock_upload.assert_called_once()
            statuses = [call.args[1] for call in fake_client.report_status.call_args_list]
            self.assertEqual(statuses, ["processing", "completed"])
            self.assertEqual(
                fake_client.report_status.call_args_list[1].kwargs["youtube_video_id"],
                "dQw4w9WgXcQ",
            )

    def test_run_pending_jobs_pauses_and_requeues_on_quota(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = make_config(Path(tmp))
            video = {
                "id": "vd-2",
                "title": "Quota Test",
                "uploader": "Oyuncu",
                "village": "suna",
                "linkUrl": "https://streamable.com/xajhi6",
            }
            fake_client = MagicMock()
            fake_client.fetch_pending.return_value = [video]

            fd, tmp_mp4 = tempfile.mkstemp(suffix=".mp4")
            os.close(fd)
            tmp_mp4_path = Path(tmp_mp4)
            tmp_mp4_path.write_bytes(b"mp4data")

            with patch.object(mirror, "download_streamable", return_value=tmp_mp4_path), patch.object(
                mirror,
                "upload_to_youtube",
                side_effect=mirror.QuotaExceededError("quotaExceeded"),
            ):
                summary = mirror.run_pending_jobs(cfg, website_client=fake_client)

            self.assertTrue(summary["quota_paused"])
            self.assertFalse(tmp_mp4_path.exists())
            self.assertIsNotNone(mirror.is_quota_blocked(cfg, now=time.time()))
            self.assertEqual(cfg.youtube_privacy_status, "public")
            self.assertEqual(fake_client.report_status.call_args_list[-1].args[1], "requeue")


if __name__ == "__main__":
    unittest.main()
