from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

WORKER_DIR = Path(__file__).resolve().parent
DATA_DIR = WORKER_DIR / "data"

VILLAGE_LABELS: dict[str, str] = {
    "konoha": "Konoha",
    "suna": "Suna",
    "genel": "Genel",
}


@dataclass(frozen=True)
class WorkerConfig:
    website_api_url: str
    mirror_shared_secret: str
    site_public_url: str
    google_client_id: str
    google_client_secret: str
    youtube_refresh_token: str
    youtube_privacy_status: str
    youtube_category_id: str
    max_download_mb: int
    webhook_max_skew_seconds: int
    data_dir: Path

    @property
    def max_download_bytes(self) -> int:
        return self.max_download_mb * 1024 * 1024

    @property
    def queue_path(self) -> Path:
        return self.data_dir / "queue.json"

    @property
    def queue_lock_path(self) -> Path:
        return self.data_dir / "queue.lock"

    @property
    def state_path(self) -> Path:
        return self.data_dir / "state.json"

    @property
    def run_lock_path(self) -> Path:
        return self.data_dir / "mirror.lock"


def load_config(env_path: Path | None = None) -> WorkerConfig:
    target_env = env_path or (WORKER_DIR / ".env")
    if target_env.is_file():
        load_dotenv(target_env, override=False)

    data_dir = Path(os.getenv("WORKER_DATA_DIR", str(DATA_DIR))).resolve()
    privacy = os.getenv("YOUTUBE_PRIVACY_STATUS", "unlisted").strip().lower()
    if privacy not in {"unlisted", "public", "private"}:
        privacy = "unlisted"

    return WorkerConfig(
        website_api_url=os.getenv("WEBSITE_API_URL", "").strip(),
        mirror_shared_secret=os.getenv("MIRROR_SHARED_SECRET", "").strip(),
        site_public_url=os.getenv(
            "SITE_PUBLIC_URL", "https://naruto.hkayrad.tr/medya?tab=videolar"
        ).strip(),
        google_client_id=os.getenv("GOOGLE_CLIENT_ID", "").strip(),
        google_client_secret=os.getenv("GOOGLE_CLIENT_SECRET", "").strip(),
        youtube_refresh_token=os.getenv("YOUTUBE_REFRESH_TOKEN", "").strip(),
        youtube_privacy_status=privacy,
        youtube_category_id=os.getenv("YOUTUBE_CATEGORY_ID", "20").strip() or "20",
        max_download_mb=max(10, int(os.getenv("MAX_DOWNLOAD_MB", "512"))),
        webhook_max_skew_seconds=max(30, int(os.getenv("WEBHOOK_MAX_SKEW_SECONDS", "300"))),
        data_dir=data_dir,
    )
