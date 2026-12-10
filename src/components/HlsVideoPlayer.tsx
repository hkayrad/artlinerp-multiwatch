import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { ExternalLink } from 'lucide-react';

interface HlsVideoPlayerProps {
  src: string;
  fallbackUrl: string;
  title: string;
  poster?: string;
}

function isHlsSource(url: string): boolean {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    return pathname.endsWith('.m3u8');
  } catch {
    return url.toLowerCase().includes('.m3u8');
  }
}

/**
 * Plays progressive videos (.mp4/.webm/.ogg) directly via <video> and HLS
 * manifests (.m3u8, such as Kick clips) via hls.js or native Safari HLS.
 */
export const HlsVideoPlayer: React.FC<HlsVideoPlayerProps> = ({
  src,
  fallbackUrl,
  title,
  poster,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hasPlaybackError, setHasPlaybackError] = useState(false);
  const hlsNeeded = isHlsSource(src);

  useEffect(() => {
    setHasPlaybackError(false);
    const video = videoRef.current;
    if (!video || !hlsNeeded) return;

    if (Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          setHasPlaybackError(true);
          hls.destroy();
        }
      });
      return () => {
        hls.destroy();
      };
    }

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
      return;
    }

    setHasPlaybackError(true);
  }, [src, hlsNeeded]);

  if (hasPlaybackError) {
    return (
      <div className="p-6 rounded-xl bg-surface border border-line text-center space-y-3 max-w-md">
        <p className="text-sm text-slate-300">
          Video oynatıcıda açılamadı. Doğrudan kaynak bağlantısından izleyebilirsiniz.
        </p>
        <a
          href={fallbackUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Kaynakta Aç</span>
        </a>
      </div>
    );
  }

  return (
    <video
      ref={videoRef}
      controls
      preload="metadata"
      poster={poster}
      src={hlsNeeded ? undefined : src}
      aria-label={title}
      onError={() => setHasPlaybackError(true)}
      className="w-full h-full max-h-full max-w-full object-contain rounded-xl border border-line/80 bg-black"
    />
  );
};
