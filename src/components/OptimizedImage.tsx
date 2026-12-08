import React, { useEffect, useRef, useState } from 'react';

interface OptimizedImageProps {
  src: string;
  fallbackSrc?: string | null;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
  decoding?: 'async' | 'sync' | 'auto';
  fetchPriority?: 'high' | 'low' | 'auto';
  width?: number;
  height?: number;
  fallbackNode?: React.ReactNode;
}

/**
 * Image component with skeleton loading state, smooth fade-in,
 * cached-image instant display, and optional fallback source/node on error.
 */
export const OptimizedImage: React.FC<OptimizedImageProps> = ({
  src,
  fallbackSrc,
  alt,
  className = '',
  loading = 'lazy',
  decoding = 'async',
  fetchPriority,
  width,
  height,
  fallbackNode,
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [activeSrc, setActiveSrc] = useState(src);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  useEffect(() => {
    setActiveSrc(src);
    setStatus('loading');
  }, [src]);

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setStatus('loaded');
    }
  }, [activeSrc]);

  const handleError = () => {
    if (fallbackSrc && activeSrc !== fallbackSrc) {
      setActiveSrc(fallbackSrc);
      setStatus('loading');
      return;
    }
    setStatus('error');
  };

  if (status === 'error') {
    return fallbackNode ? <>{fallbackNode}</> : null;
  }

  return (
    <>
      {status === 'loading' && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-surface animate-pulse pointer-events-none"
        />
      )}
      {/* React 18 runtime only recognizes the lowercase attribute name; the
          camelCase fetchPriority prop triggers a dev-mode DOM warning. */}
      <img
        ref={imgRef}
        src={activeSrc}
        alt={alt}
        width={width}
        height={height}
        loading={loading}
        decoding={decoding}
        {...(fetchPriority ? { fetchpriority: fetchPriority } : {})}
        onLoad={() => setStatus('loaded')}
        onError={handleError}
        className={`${className} transition-opacity duration-200 ${
          status === 'loaded' ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </>
  );
};
