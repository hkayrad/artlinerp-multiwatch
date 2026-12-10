# Artline Streamable → YouTube Mirror Worker

Python WSGI + Cron worker designed for a separate cPanel server (`Setup Python App`).
When an approved Streamable video is received (via webhook from `api/videos.php` or
via 5-minute cron polling `api/video-mirror.php`), it downloads the MP4, uploads it
to YouTube as `unlisted`, and reports the permanent YouTube ID back to the website.

## 1. Google Cloud & YouTube OAuth Setup (One-Time, Local Machine)

1. In Google Cloud Console, enable **YouTube Data API v3**.
2. Create an **OAuth 2.0 Client ID** (Application type: **Desktop app**).
3. In YouTube Studio → Settings → Channel → Feature eligibility, ensure phone/advanced
   verification is enabled so your channel isn't capped at low daily uploads.
4. For `unlisted` (or `public`) API uploads on Google Cloud projects created after
   July 28, 2020, submit the **YouTube API Services – Audit and Quota Extension**
   form; until audited, YouTube forces API uploads to `private`.
5. Run locally:
   ```bash
   cd worker
   python3 -m venv .venv && source .venv/bin/activate
   pip install -r requirements.txt
   python auth_setup.py
   ```
   Sign in with the YouTube channel owner account and copy the printed
   `YOUTUBE_REFRESH_TOKEN`.

## 2. Deploy Worker on Separate cPanel Server

1. Upload the `worker/` directory contents to your Python app root on the cPanel server.
2. In cPanel → **Setup Python App**:
   - Python version: `3.10+`
   - Application root: path to `worker`
   - Application startup file: `passenger_wsgi.py`
   - Application Entry point: `application`
3. Install dependencies via the virtual environment command shown by cPanel:
   ```bash
   pip install -r requirements.txt
   ```
4. Copy `.env.example` to `.env` and fill in `WEBSITE_API_URL`, `MIRROR_SHARED_SECRET`,
   `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `YOUTUBE_REFRESH_TOKEN`.
5. Verify health endpoint: `GET https://<worker-domain>/health`.

## 3. Configure Cron Fallback (Retries & Backfill)

Add a cPanel **Cron Job** running every 5 minutes (`*/5 * * * *`):

```bash
/home/<cpanel-user>/virtualenv/<app-dir>/<py-ver>/bin/python /home/<cpanel-user>/<app-dir>/cli.py sync-and-run >/dev/null 2>&1
```

## 4. Configure Website `api/config.php`

On the website server, add to `api/config.php`:

```php
'mirror_worker_url' => 'https://<worker-domain>/webhook',
'mirror_shared_secret' => '<same-64-char-hex-secret>',
'site_public_url' => 'https://naruto.hkayrad.tr/medya?tab=videolar',
```
