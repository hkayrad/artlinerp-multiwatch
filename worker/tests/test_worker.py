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


class TestYouTubeMetadataSync(unittest.TestCase):
    def test_is_metadata_sync_job(self):
        self.assertTrue(
            mirror.is_metadata_sync_job(
                {
                    "mirrorStatus": "completed",
                    "youtubeVideoId": "dQw4w9WgXcQ",
                    "youtubeSyncStatus": "pending",
                }
            )
        )
        self.assertFalse(
            mirror.is_metadata_sync_job(
                {
                    "mirrorStatus": "completed",
                    "youtubeVideoId": "dQw4w9WgXcQ",
                    "youtubeSyncStatus": "synced",
                }
            )
        )
        self.assertFalse(
            mirror.is_metadata_sync_job(
                {
                    "mirrorStatus": "completed",
                    "youtubeVideoId": "dQw4w9WgXcQ",
                    "youtubeSyncStatus": "failed",
                    "youtubeSyncPermanent": True,
                }
            )
        )
        self.assertFalse(
            mirror.is_metadata_sync_job(
                {
                    "mirrorStatus": "pending",
                    "youtubeVideoId": "dQw4w9WgXcQ",
                    "youtubeSyncStatus": "pending",
                }
            )
        )

    def test_update_youtube_metadata_updates_title_and_description_preserving_fields(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = make_config(Path(tmp))
            youtube = MagicMock()
            youtube.videos.return_value.list.return_value.execute.return_value = {
                "items": [
                    {
                        "id": "dQw4w9WgXcQ",
                        "snippet": {
                            "title": "Eski Başlık — Eski Kişi",
                            "description": "Eski açıklama",
                            "categoryId": "22",
                            "tags": ["artline", "naruto"],
                            "defaultLanguage": "tr",
                        },
                    }
                ]
            }

            updated = mirror.update_youtube_metadata(
                cfg,
                {
                    "id": "vd-1",
                    "title": "Yeni Başlık",
                    "uploader": "Yeni Kişi",
                    "village": "konoha",
                    "description": "Yeni açıklama",
                    "youtubeVideoId": "dQw4w9WgXcQ",
                },
                youtube_client=youtube,
            )

            self.assertTrue(updated)
            youtube.videos.return_value.list.assert_called_once_with(
                part="snippet", id="dQw4w9WgXcQ"
            )
            update_kwargs = youtube.videos.return_value.update.call_args.kwargs
            self.assertEqual(update_kwargs["part"], "snippet")
            self.assertEqual(update_kwargs["body"]["id"], "dQw4w9WgXcQ")
            snippet = update_kwargs["body"]["snippet"]
            self.assertEqual(snippet["title"], "Yeni Başlık — Yeni Kişi")
            self.assertIn("Yeni açıklama", snippet["description"])
            self.assertIn("Yükleyen: Yeni Kişi", snippet["description"])
            self.assertIn("Köy: Konoha", snippet["description"])
            self.assertEqual(snippet["categoryId"], "22")
            self.assertEqual(snippet["tags"], ["artline", "naruto"])
            self.assertEqual(snippet["defaultLanguage"], "tr")

    def test_update_youtube_metadata_skips_update_when_unchanged(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = make_config(Path(tmp))
            video = {
                "id": "vd-1",
                "title": "Aynı Başlık",
                "uploader": "HKD",
                "village": "suna",
                "description": "Detay",
                "youtubeVideoId": "dQw4w9WgXcQ",
            }
            youtube = MagicMock()
            youtube.videos.return_value.list.return_value.execute.return_value = {
                "items": [
                    {
                        "id": "dQw4w9WgXcQ",
                        "snippet": {
                            "title": mirror.format_youtube_title("Aynı Başlık", "HKD"),
                            "description": mirror.format_youtube_description(
                                video, cfg.site_public_url
                            ),
                            "categoryId": "20",
                        },
                    }
                ]
            }

            updated = mirror.update_youtube_metadata(cfg, video, youtube_client=youtube)
            self.assertFalse(updated)
            youtube.videos.return_value.update.assert_not_called()

    def test_update_youtube_metadata_raises_permanent_when_video_missing(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = make_config(Path(tmp))
            youtube = MagicMock()
            youtube.videos.return_value.list.return_value.execute.return_value = {"items": []}

            with self.assertRaises(mirror.PermanentMirrorError):
                mirror.update_youtube_metadata(
                    cfg,
                    {
                        "id": "vd-1",
                        "title": "Başlık",
                        "uploader": "HKD",
                        "youtubeVideoId": "dQw4w9WgXcQ",
                    },
                    youtube_client=youtube,
                )

    def test_run_pending_jobs_syncs_completed_video_metadata(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = make_config(Path(tmp))
            video = {
                "id": "vd-9",
                "title": "Güncel Başlık",
                "uploader": "Yeni Oyuncu",
                "village": "konoha",
                "mirrorStatus": "completed",
                "youtubeVideoId": "dQw4w9WgXcQ",
                "youtubeSyncStatus": "pending",
                "youtubeSyncRequestedAt": "2026-12-11T00:00:00+00:00",
            }
            fake_client = MagicMock()
            fake_client.fetch_pending.return_value = [video]

            with patch.object(mirror, "update_youtube_metadata", return_value=True) as mock_sync:
                summary = mirror.run_pending_jobs(cfg, website_client=fake_client)

            self.assertEqual(summary["processed"], 1)
            self.assertEqual(summary["synced"], 1)
            self.assertEqual(summary["completed"], 0)
            self.assertEqual(summary["failed"], 0)
            mock_sync.assert_called_once()
            fake_client.report_status.assert_called_once_with(
                "vd-9",
                "sync_completed",
                expected_requested_at="2026-12-11T00:00:00+00:00",
            )

    def test_run_pending_jobs_sync_quota_pause_requeues(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = make_config(Path(tmp))
            video = {
                "id": "vd-10",
                "title": "Kota Test",
                "uploader": "HKD",
                "mirrorStatus": "completed",
                "youtubeVideoId": "dQw4w9WgXcQ",
                "youtubeSyncStatus": "pending",
            }
            fake_client = MagicMock()
            fake_client.fetch_pending.return_value = [video]

            with patch.object(
                mirror,
                "update_youtube_metadata",
                side_effect=mirror.QuotaExceededError("quotaExceeded"),
            ):
                summary = mirror.run_pending_jobs(cfg, website_client=fake_client)

            self.assertTrue(summary["quota_paused"])
            self.assertEqual(summary["synced"], 0)
            self.assertEqual(fake_client.report_status.call_args.args[1], "sync_requeue")

    def test_build_youtube_client_omits_scopes_for_token_refresh_compat(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = make_config(Path(tmp))
            fake_creds_cls = MagicMock()
            fake_build = MagicMock()

            fake_google = MagicMock()
            fake_google.oauth2.credentials.Credentials = fake_creds_cls
            fake_discovery = MagicMock()
            fake_discovery.build = fake_build

            with patch.dict(
                sys.modules,
                {
                    "google": fake_google,
                    "google.oauth2": fake_google.oauth2,
                    "google.oauth2.credentials": fake_google.oauth2.credentials,
                    "googleapiclient": MagicMock(discovery=fake_discovery),
                    "googleapiclient.discovery": fake_discovery,
                },
            ):
                mirror.build_youtube_client(cfg)

            fake_creds_cls.assert_called_once()
            _, kwargs = fake_creds_cls.call_args
            self.assertNotIn("scopes", kwargs)
            fake_build.assert_called_once()


if __name__ == "__main__":
    unittest.main()
