from __future__ import annotations

import fcntl
import hashlib
import hmac
import json
import logging
import os
import re
import tempfile
import time
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator
from urllib.parse import urlparse

import requests

from config import VILLAGE_LABELS, WorkerConfig

logger = logging.getLogger(__name__)

STREAMABLE_PATH_RE = re.compile(r"^/(?:e/)?([A-Za-z0-9_-]{4,16})$")
YOUTUBE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
YOUTUBE_TITLE_MAX_LEN = 100
YOUTUBE_DESC_MAX_LEN = 5000
QUOTA_ERROR_REASONS = {"quotaExceeded", "uploadLimitExceeded", "dailyLimitExceeded"}
PERMANENT_API_ERROR_REASONS = {"videoNotFound", "forbidden", "insufficientPermissions"}
TOKEN_URI = "https://oauth2.googleapis.com/token"
YOUTUBE_UPLOAD_SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl"
USER_AGENT = "ArtlineMirrorWorker/1.0 (+https://naruto.hkayrad.tr)"


class MirrorError(Exception):
    """Base error during mirroring."""


class PermanentMirrorError(MirrorError):
    """Unrecoverable error (e.g. deleted Streamable video, oversized file)."""


class QuotaExceededError(MirrorError):
    """YouTube daily API or channel upload limit reached."""


def extract_streamable_code(raw_url: str) -> str | None:
    url = (raw_url or "").strip()
    if not url:
        return None
    parsed = urlparse(url)
    if parsed.scheme.lower() not in {"http", "https"}:
        return None
    host = (parsed.hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    if host != "streamable.com":
        return None
    match = STREAMABLE_PATH_RE.match(parsed.path or "")
    return match.group(1) if match else None


def verify_webhook_signature(
    secret: str,
    raw_body: bytes,
    timestamp_header: str,
    signature_header: str,
    max_skew_seconds: int = 300,
    now: float | None = None,
) -> bool:
    if not secret or not timestamp_header or not signature_header:
        return False
    try:
        ts = int(timestamp_header.strip())
    except ValueError:
        return False

    current_time = time.time() if now is None else now
    if abs(current_time - ts) > max_skew_seconds:
        return False

    signed_payload = f"{ts}.".encode("utf-8") + raw_body
    expected = "sha256=" + hmac.new(
        secret.encode("utf-8"),
        signed_payload,
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected, signature_header.strip())


def format_youtube_title(title: str, uploader: str) -> str:
    clean_title = " ".join((title or "").split()).strip() or "Artline Video"
    clean_uploader = " ".join((uploader or "").split()).strip()
    combined = f"{clean_title} — {clean_uploader}" if clean_uploader else clean_title
    if len(combined) <= YOUTUBE_TITLE_MAX_LEN:
        return combined
    return combined[: YOUTUBE_TITLE_MAX_LEN - 1].rstrip() + "…"


def format_youtube_description(video: dict[str, Any], site_public_url: str) -> str:
    parts: list[str] = []
    desc = (video.get("description") or "").strip()
    if desc:
        parts.append(desc)

    uploader = " ".join(str(video.get("uploader") or "").split()).strip()
    village_key = str(video.get("village") or "genel").strip().lower()
    village_label = VILLAGE_LABELS.get(village_key, "Genel")

    meta_lines = []
    if uploader:
        meta_lines.append(f"Yükleyen: {uploader}")
    meta_lines.append(f"Köy: {village_label}")
    if site_public_url:
        meta_lines.append(f"Arşiv: {site_public_url}")

    parts.append("\n".join(meta_lines))
    full_text = "\n\n".join(parts)
    if len(full_text) <= YOUTUBE_DESC_MAX_LEN:
        return full_text
    return full_text[: YOUTUBE_DESC_MAX_LEN - 1].rstrip() + "…"


def next_quota_reset_timestamp(now_utc: datetime | None = None) -> float:
    """Compute next YouTube quota reset timestamp (~00:05 America/Los_Angeles)."""
    current = now_utc or datetime.now(timezone.utc)
    try:
        from zoneinfo import ZoneInfo

        pt = ZoneInfo("America/Los_Angeles")
        local = current.astimezone(pt)
        next_midnight = (local + timedelta(days=1)).replace(
            hour=0, minute=5, second=0, microsecond=0
        )
        return next_midnight.astimezone(timezone.utc).timestamp()
    except Exception:
        return (current + timedelta(hours=12)).timestamp()


@contextmanager
def exclusive_lock(lock_path: Path, blocking: bool = True) -> Iterator[bool]:
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    with open(lock_path, "a+") as fp:
        flags = fcntl.LOCK_EX | (0 if blocking else fcntl.LOCK_NB)
        try:
            fcntl.flock(fp.fileno(), flags)
        except BlockingIOError:
            yield False
            return
        try:
            yield True
        finally:
            fcntl.flock(fp.fileno(), fcntl.LOCK_UN)


def _read_json_unlocked(path: Path, default: Any) -> Any:
    if not path.is_file():
        return default
    try:
        raw = path.read_text(encoding="utf-8")
        return json.loads(raw) if raw.strip() else default
    except Exception:
        return default


def _write_json_unlocked(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(".tmp")
    tmp_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    os.replace(tmp_path, path)


def enqueue_video(config: WorkerConfig, video: dict[str, Any]) -> int:
    video_id = str(video.get("id") or "").strip()
    if not video_id:
        return queue_size(config)
    with exclusive_lock(config.queue_lock_path, blocking=True):
        items = _read_json_unlocked(config.queue_path, [])
        if not isinstance(items, list):
            items = []
        items = [it for it in items if isinstance(it, dict) and it.get("id") != video_id]
        items.append(video)
        _write_json_unlocked(config.queue_path, items)
        return len(items)


def drain_local_queue(config: WorkerConfig) -> list[dict[str, Any]]:
    with exclusive_lock(config.queue_lock_path, blocking=True):
        items = _read_json_unlocked(config.queue_path, [])
        _write_json_unlocked(config.queue_path, [])
        return [it for it in items if isinstance(it, dict) and it.get("id")]


def queue_size(config: WorkerConfig) -> int:
    with exclusive_lock(config.queue_lock_path, blocking=True):
        items = _read_json_unlocked(config.queue_path, [])
        return len(items) if isinstance(items, list) else 0


def read_state(config: WorkerConfig) -> dict[str, Any]:
    data = _read_json_unlocked(config.state_path, {})
    return data if isinstance(data, dict) else {}


def write_state(config: WorkerConfig, state: dict[str, Any]) -> None:
    _write_json_unlocked(config.state_path, state)


def is_quota_blocked(config: WorkerConfig, now: float | None = None) -> float | None:
    state = read_state(config)
    blocked_until = state.get("quota_blocked_until")
    if not isinstance(blocked_until, (int, float)):
        return None
    current = time.time() if now is None else now
    if current < blocked_until:
        return float(blocked_until)
    state.pop("quota_blocked_until", None)
    write_state(config, state)
    return None


class WebsiteClient:
    def __init__(self, config: WorkerConfig, session: requests.Session | None = None) -> None:
        self.config = config
        self.session = session or requests.Session()

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.config.mirror_shared_secret}",
            "X-Mirror-Secret": self.config.mirror_shared_secret,
            "Accept": "application/json",
            "User-Agent": USER_AGENT,
        }

    def fetch_pending(self) -> list[dict[str, Any]]:
        if not self.config.website_api_url or not self.config.mirror_shared_secret:
            raise MirrorError("WEBSITE_API_URL or MIRROR_SHARED_SECRET is not configured.")
        resp = self.session.get(
            self.config.website_api_url,
            headers=self._headers(),
            timeout=20,
        )
        resp.raise_for_status()
        payload = resp.json()
        items = payload.get("items", [])
        return [it for it in items if isinstance(it, dict)]

    def report_status(
        self,
        video_id: str,
        status: str,
        *,
        youtube_video_id: str | None = None,
        error: str | None = None,
        permanent: bool = False,
        expected_requested_at: str | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"id": video_id, "status": status}
        if youtube_video_id:
            body["youtubeVideoId"] = youtube_video_id
        if error:
            body["error"] = error[:300]
        if permanent:
            body["permanent"] = True
        if expected_requested_at:
            body["expectedRequestedAt"] = expected_requested_at

        resp = self.session.post(
            self.config.website_api_url,
            headers={**self._headers(), "Content-Type": "application/json"},
            json=body,
            timeout=20,
        )
        resp.raise_for_status()
        return resp.json()


def _select_streamable_mp4_url(payload: dict[str, Any]) -> str | None:
    files = payload.get("files")
    if not isinstance(files, dict):
        return None
    for key in ("mp4", "mp4-mobile"):
        entry = files.get(key)
        if isinstance(entry, dict) and entry.get("url"):
            url = str(entry["url"]).strip()
            return f"https:{url}" if url.startswith("//") else url
    for entry in files.values():
        if isinstance(entry, dict) and entry.get("url"):
            url = str(entry["url"]).strip()
            if ".mp4" in url.lower():
                return f"https:{url}" if url.startswith("//") else url
    return None


def _stream_download_to_temp(
    session: requests.Session,
    media_url: str,
    shortcode: str,
    max_bytes: int,
) -> Path:
    fd, tmp_name = tempfile.mkstemp(prefix=f"streamable-{shortcode}-", suffix=".mp4")
    os.close(fd)
    tmp_path = Path(tmp_name)
    downloaded = 0
    try:
        with session.get(
            media_url,
            headers={"User-Agent": USER_AGENT},
            stream=True,
            timeout=(15, 180),
        ) as resp:
            if resp.status_code in (404, 410):
                raise PermanentMirrorError(
                    f"Streamable medya dosyası silinmiş (HTTP {resp.status_code})."
                )
            resp.raise_for_status()
            content_length = resp.headers.get("Content-Length")
            if content_length and content_length.isdigit() and int(content_length) > max_bytes:
                raise PermanentMirrorError(
                    "Video boyutu yapılandırılmış maksimum indirme sınırını aşıyor."
                )

            with open(tmp_path, "wb") as out:
                for chunk in resp.iter_content(chunk_size=1024 * 1024):
                    if not chunk:
                        continue
                    downloaded += len(chunk)
                    if downloaded > max_bytes:
                        raise PermanentMirrorError(
                            "Video boyutu yapılandırılmış maksimum indirme sınırını aşıyor."
                        )
                    out.write(chunk)
        if downloaded == 0:
            raise MirrorError("İndirilen Streamable dosyası boş.")
        return tmp_path
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise


def _download_with_ytdlp(shortcode: str, max_bytes: int) -> Path:
    import yt_dlp

    tmp_dir = Path(tempfile.mkdtemp(prefix=f"ytdlp-{shortcode}-"))
    out_template = str(tmp_dir / "%(id)s.%(ext)s")
    opts = {
        "format": "best[ext=mp4]/best",
        "outtmpl": out_template,
        "quiet": True,
        "no_warnings": True,
        "max_filesize": max_bytes,
    }
    watch_url = f"https://streamable.com/{shortcode}"
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(watch_url, download=True)
            file_path = Path(ydl.prepare_filename(info))
            if not file_path.is_file():
                candidates = list(tmp_dir.glob("*"))
                if not candidates:
                    raise MirrorError("yt-dlp çıktı dosyası oluşturamadı.")
                file_path = candidates[0]
            fd, final_tmp = tempfile.mkstemp(prefix=f"streamable-{shortcode}-", suffix=".mp4")
            os.close(fd)
            final_path = Path(final_tmp)
            os.replace(file_path, final_path)
            return final_path
    except Exception as exc:
        msg = str(exc)
        lowered = msg.lower()
        if any(tok in lowered for tok in ("404", "not found", "does not exist", "unavailable")):
            raise PermanentMirrorError(f"Streamable videosu bulunamadı: {msg}") from exc
        if "file is larger than max-filesize" in lowered:
            raise PermanentMirrorError("Video maksimum dosya boyutu sınırını aşıyor.") from exc
        raise MirrorError(f"yt-dlp indirme hatası: {msg}") from exc
    finally:
        for child in tmp_dir.glob("*"):
            child.unlink(missing_ok=True)
        tmp_dir.rmdir()


def download_streamable(
    video: dict[str, Any],
    max_bytes: int,
    session: requests.Session | None = None,
) -> Path:
    source_url = str(video.get("originalLinkUrl") or video.get("linkUrl") or "")
    shortcode = extract_streamable_code(source_url)
    if not shortcode:
        raise PermanentMirrorError("Geçerli bir Streamable bağlantısı bulunamadı.")

    http = session or requests.Session()
    api_url = f"https://api.streamable.com/videos/{shortcode}"
    resp = http.get(api_url, headers={"User-Agent": USER_AGENT}, timeout=(10, 30))

    if resp.status_code in (404, 410):
        raise PermanentMirrorError(f"Streamable videosu silinmiş veya bulunamadı ({shortcode}).")

    if resp.status_code == 200:
        data = resp.json()
        if data.get("status") == 3:
            raise PermanentMirrorError("Streamable videosu hatalı veya kaldırılmış.")
        media_url = _select_streamable_mp4_url(data)
        if media_url:
            return _stream_download_to_temp(http, media_url, shortcode, max_bytes)

    logger.info("Falling back to yt-dlp for Streamable shortcode %s", shortcode)
    return _download_with_ytdlp(shortcode, max_bytes)


def _extract_http_error_reasons(err: Exception) -> set[str]:
    reasons: set[str] = set()
    try:
        content = getattr(err, "content", b"")
        payload = json.loads(content.decode("utf-8"))
        for item in payload.get("error", {}).get("errors", []):
            reason = item.get("reason")
            if reason:
                reasons.add(str(reason))
    except Exception:
        pass
    return reasons


def build_youtube_client(config: WorkerConfig) -> Any:
    if not (config.google_client_id and config.google_client_secret and config.youtube_refresh_token):
        raise MirrorError("YouTube OAuth kimlik bilgileri (.env) eksik.")
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build

    # Omit `scopes` on refresh-token credentials so Google grants the scopes
    # already bound to the refresh token instead of failing with `invalid_scope`
    # when an older `youtube.upload` token is refreshed in an environment that
    # also supports `youtube.force-ssl`.
    creds = Credentials(
        token=None,
        refresh_token=config.youtube_refresh_token,
        token_uri=TOKEN_URI,
        client_id=config.google_client_id,
        client_secret=config.google_client_secret,
    )
    return build("youtube", "v3", credentials=creds, cache_discovery=False)


def upload_to_youtube(
    config: WorkerConfig,
    video: dict[str, Any],
    file_path: Path,
    youtube_client: Any | None = None,
) -> str:
    from googleapiclient.errors import HttpError
    from googleapiclient.http import MediaFileUpload

    youtube = youtube_client or build_youtube_client(config)
    body = {
        "snippet": {
            "title": format_youtube_title(
                str(video.get("title") or ""),
                str(video.get("uploader") or ""),
            ),
            "description": format_youtube_description(video, config.site_public_url),
            "categoryId": config.youtube_category_id,
        },
        "status": {
            "privacyStatus": config.youtube_privacy_status,
            "selfDeclaredMadeForKids": False,
        },
    }
    media = MediaFileUpload(
        str(file_path),
        mimetype="video/mp4",
        chunksize=8 * 1024 * 1024,
        resumable=True,
    )
    request = youtube.videos().insert(part="snippet,status", body=body, media_body=media)

    response = None
    transient_retries = 0
    while response is None:
        try:
            _, response = request.next_chunk()
        except HttpError as exc:
            reasons = _extract_http_error_reasons(exc)
            if exc.resp.status == 403 and reasons & QUOTA_ERROR_REASONS:
                raise QuotaExceededError(
                    f"YouTube günlük yükleme limiti aşıldı ({', '.join(sorted(reasons))})."
                ) from exc
            if exc.resp.status in {500, 502, 503, 504} and transient_retries < 4:
                transient_retries += 1
                time.sleep(2 ** transient_retries)
                continue
            raise MirrorError(f"YouTube API hatası ({exc.resp.status}): {exc}") from exc
        except (OSError, TimeoutError) as exc:
            if transient_retries < 4:
                transient_retries += 1
                time.sleep(2 ** transient_retries)
                continue
            raise MirrorError(f"YouTube yükleme bağlantı hatası: {exc}") from exc

    yt_id = (response or {}).get("id")
    if not yt_id:
        raise MirrorError("YouTube API yanıtında video kimliği (id) bulunamadı.")
    return str(yt_id)


def _get_http_error_class() -> type[Exception]:
    try:
        from googleapiclient.errors import HttpError

        return HttpError
    except ImportError:
        class _MissingHttpError(Exception):
            pass

        return _MissingHttpError


def _raise_for_youtube_http_error(
    exc: Exception,
    *,
    permanent_statuses: set[int] | frozenset[int] = frozenset(),
) -> None:
    reasons = _extract_http_error_reasons(exc)
    resp = getattr(exc, "resp", None)
    status = int(getattr(resp, "status", 0) or 0)
    if status == 403 and reasons & QUOTA_ERROR_REASONS:
        raise QuotaExceededError(
            f"YouTube günlük yükleme limiti aşıldı ({', '.join(sorted(reasons))})."
        ) from exc
    if status in permanent_statuses or (reasons & PERMANENT_API_ERROR_REASONS):
        raise PermanentMirrorError(f"YouTube kalıcı API hatası ({status}): {exc}") from exc
    raise MirrorError(f"YouTube API hatası ({status}): {exc}") from exc


def _execute_youtube_request(
    request: Any,
    *,
    permanent_statuses: set[int] | frozenset[int] = frozenset(),
) -> Any:
    http_error_cls = _get_http_error_class()
    transient_retries = 0
    while True:
        try:
            return request.execute()
        except http_error_cls as exc:
            resp = getattr(exc, "resp", None)
            status = int(getattr(resp, "status", 0) or 0)
            if status in {500, 502, 503, 504} and transient_retries < 4:
                transient_retries += 1
                time.sleep(2 ** transient_retries)
                continue
            _raise_for_youtube_http_error(exc, permanent_statuses=permanent_statuses)
        except (OSError, TimeoutError) as exc:
            if transient_retries < 4:
                transient_retries += 1
                time.sleep(2 ** transient_retries)
                continue
            raise MirrorError(f"YouTube bağlantı hatası: {exc}") from exc


def is_metadata_sync_job(video: dict[str, Any]) -> bool:
    yt_id = str(video.get("youtubeVideoId") or "").strip()
    return (
        video.get("mirrorStatus") == "completed"
        and bool(YOUTUBE_ID_RE.match(yt_id))
        and video.get("youtubeSyncStatus") in {"pending", "failed"}
        and not video.get("youtubeSyncPermanent")
    )


def update_youtube_metadata(
    config: WorkerConfig,
    video: dict[str, Any],
    youtube_client: Any | None = None,
) -> bool:
    yt_id = str(video.get("youtubeVideoId") or "").strip()
    if not YOUTUBE_ID_RE.match(yt_id):
        raise PermanentMirrorError("Geçersiz YouTube video kimliği.")

    youtube = youtube_client or build_youtube_client(config)
    list_resp = _execute_youtube_request(
        youtube.videos().list(part="snippet", id=yt_id),
        permanent_statuses={400, 403, 404},
    )
    items = (list_resp or {}).get("items") or []
    if not items or not isinstance(items[0], dict):
        raise PermanentMirrorError(f"YouTube videosu bulunamadı ({yt_id}).")

    existing_snippet = items[0].get("snippet") or {}
    if not isinstance(existing_snippet, dict):
        existing_snippet = {}

    new_title = format_youtube_title(
        str(video.get("title") or ""),
        str(video.get("uploader") or ""),
    )
    new_description = format_youtube_description(video, config.site_public_url)

    if (
        existing_snippet.get("title") == new_title
        and existing_snippet.get("description") == new_description
    ):
        return False

    updated_snippet: dict[str, Any] = {
        "title": new_title,
        "description": new_description,
        "categoryId": str(existing_snippet.get("categoryId") or config.youtube_category_id),
    }
    if existing_snippet.get("tags"):
        updated_snippet["tags"] = existing_snippet["tags"]
    if existing_snippet.get("defaultLanguage"):
        updated_snippet["defaultLanguage"] = existing_snippet["defaultLanguage"]

    _execute_youtube_request(
        youtube.videos().update(
            part="snippet",
            body={"id": yt_id, "snippet": updated_snippet},
        ),
        permanent_statuses={400, 403, 404},
    )
    return True


def _record_quota_pause(
    config: WorkerConfig,
    client: WebsiteClient,
    video_id: str,
    status: str,
    exc: QuotaExceededError,
) -> None:
    reset_ts = next_quota_reset_timestamp()
    state = read_state(config)
    state["quota_blocked_until"] = reset_ts
    write_state(config, state)
    try:
        client.report_status(video_id, status, error=str(exc))
    except Exception:
        pass


def run_pending_jobs(
    config: WorkerConfig,
    *,
    include_server_sync: bool = True,
    website_client: WebsiteClient | None = None,
    youtube_client: Any | None = None,
    http_session: requests.Session | None = None,
) -> dict[str, Any]:
    summary = {
        "processed": 0,
        "completed": 0,
        "synced": 0,
        "failed": 0,
        "quota_paused": False,
        "skipped_lock": False,
    }

    with exclusive_lock(config.run_lock_path, blocking=False) as acquired:
        if not acquired:
            summary["skipped_lock"] = True
            return summary

        blocked_until = is_quota_blocked(config)
        if blocked_until is not None:
            summary["quota_paused"] = True
            return summary

        client = website_client or WebsiteClient(config, session=http_session)

        jobs_by_id: dict[str, dict[str, Any]] = {}
        for item in drain_local_queue(config):
            jobs_by_id[str(item["id"])] = item

        if include_server_sync:
            for item in client.fetch_pending():
                jobs_by_id[str(item["id"])] = item

        for video_id, video in jobs_by_id.items():
            if is_metadata_sync_job(video):
                summary["processed"] += 1
                expected_requested_at = str(video.get("youtubeSyncRequestedAt") or "").strip() or None
                try:
                    update_youtube_metadata(
                        config,
                        video,
                        youtube_client=youtube_client,
                    )
                    client.report_status(
                        video_id,
                        "sync_completed",
                        expected_requested_at=expected_requested_at,
                    )
                    summary["synced"] += 1
                except QuotaExceededError as exc:
                    _record_quota_pause(config, client, video_id, "sync_requeue", exc)
                    summary["quota_paused"] = True
                    break
                except PermanentMirrorError as exc:
                    summary["failed"] += 1
                    try:
                        client.report_status(video_id, "sync_failed", error=str(exc), permanent=True)
                    except Exception:
                        logger.exception("Failed reporting permanent sync error for %s", video_id)
                except Exception as exc:
                    summary["failed"] += 1
                    try:
                        client.report_status(video_id, "sync_failed", error=str(exc), permanent=False)
                    except Exception:
                        logger.exception("Failed reporting transient sync error for %s", video_id)
                continue

            if video.get("mirrorStatus") == "completed" and video.get("youtubeVideoId"):
                continue

            summary["processed"] += 1
            tmp_file: Path | None = None
            try:
                client.report_status(video_id, "processing")
                tmp_file = download_streamable(
                    video,
                    config.max_download_bytes,
                    session=http_session,
                )
                yt_id = upload_to_youtube(
                    config,
                    video,
                    tmp_file,
                    youtube_client=youtube_client,
                )
                client.report_status(video_id, "completed", youtube_video_id=yt_id)
                summary["completed"] += 1
            except QuotaExceededError as exc:
                _record_quota_pause(config, client, video_id, "requeue", exc)
                summary["quota_paused"] = True
                break
            except PermanentMirrorError as exc:
                summary["failed"] += 1
                try:
                    client.report_status(video_id, "failed", error=str(exc), permanent=True)
                except Exception:
                    logger.exception("Failed reporting permanent error for %s", video_id)
            except Exception as exc:
                summary["failed"] += 1
                try:
                    client.report_status(video_id, "failed", error=str(exc), permanent=False)
                except Exception:
                    logger.exception("Failed reporting transient error for %s", video_id)
            finally:
                if tmp_file is not None:
                    tmp_file.unlink(missing_ok=True)

    return summary
