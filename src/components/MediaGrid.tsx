import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { Eye, EyeOff, Play, Volume2, VolumeX } from 'lucide-react';
import type { MediaItem } from '../types/twitter';
import { formatDuration } from '../utils/format';
import { useDeckStore } from '../store/useDeckStore';
import { getStrings } from '../i18n/strings';

interface VideoPlayerProps {
  item: MediaItem;
  autoplayGif: boolean;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({ item, autoplayGif }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [started, setStarted] = useState(item.type === 'animated_gif' && autoplayGif);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !started) return;

    // Prefer direct MP4 if available for instant playback; fall back to HLS.js for .m3u8 (fixes issue #563)
    if (item.mp4Url) {
      video.src = item.mp4Url;
      video.play().catch(() => {});
      return;
    }

    if (item.hlsUrl) {
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = item.hlsUrl;
        video.play().catch(() => {});
      } else if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true });
        hls.loadSource(item.hlsUrl);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          video.play().catch(() => {});
        });
        return () => hls.destroy();
      }
    }
  }, [item.mp4Url, item.hlsUrl, started]);

  if (!started) {
    return (
      <div
        className="relative w-full overflow-hidden rounded-xl bg-black/80 cursor-pointer group"
        style={{ aspectRatio: item.width && item.height ? `${item.width}/${item.height}` : '16/9', maxHeight: 340 }}
        onClick={(e) => {
          e.stopPropagation();
          setStarted(true);
        }}
      >
        <img
          src={item.previewUrl}
          alt={item.altText || 'Video thumbnail'}
          loading="lazy"
          className="w-full h-full object-cover opacity-90 group-hover:scale-[1.02] transition-transform duration-200"
        />
        <div className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/35 transition-colors">
          <div className="w-12 h-12 rounded-full bg-sky-500/95 text-white flex items-center justify-center shadow-lg">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </div>
        </div>
        <div className="absolute bottom-2 left-2 flex items-center gap-1.5">
          <span className="px-1.5 py-0.5 text-[11px] font-semibold rounded bg-black/75 text-white">
            {item.type === 'animated_gif' ? 'GIF' : formatDuration(item.durationMs) || 'VIDEO'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative w-full overflow-hidden rounded-xl bg-black"
      onClick={(e) => e.stopPropagation()}
    >
      <video
        ref={videoRef}
        poster={item.previewUrl}
        controls={item.type !== 'animated_gif'}
        loop={item.type === 'animated_gif'}
        muted={muted}
        playsInline
        className="w-full max-h-[360px] object-contain bg-black"
      />
      {item.type === 'animated_gif' && (
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          className="absolute bottom-2 right-2 p-1.5 rounded-full bg-black/70 text-white hover:bg-black/90"
          title="Toggle mute"
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
      )}
    </div>
  );
};

interface MediaGridProps {
  media: MediaItem[];
  possiblySensitive?: boolean;
}

export const MediaGrid: React.FC<MediaGridProps> = ({ media, possiblySensitive }) => {
  const settings = useDeckStore((s) => s.settings);
  const openLightbox = useDeckStore((s) => s.openLightbox);
  const t = getStrings(settings.language);
  const [revealed, setRevealed] = useState(false);

  if (!settings.showMediaPreviews || media.length === 0) return null;

  const isBlurred = !revealed && !settings.showSensitiveMedia && (possiblySensitive || media.some((m) => m.sensitive));

  if (isBlurred) {
    return (
      <div
        className="mt-2.5 rounded-xl border p-4 flex items-center justify-between gap-3"
        style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--od-text-secondary)' }}>
          <EyeOff className="w-4 h-4 shrink-0" />
          <span>{t.sensitiveMedia}</span>
        </div>
        <button
          type="button"
          onClick={() => setRevealed(true)}
          className="px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
          style={{ backgroundColor: 'var(--od-bg-active)', color: 'var(--od-accent)' }}
        >
          <Eye className="w-3.5 h-3.5" />
          {t.revealMedia}
        </button>
      </div>
    );
  }

  // Single video / GIF
  if (media.length === 1 && (media[0].type === 'video' || media[0].type === 'animated_gif')) {
    return (
      <div className="mt-2.5">
        <VideoPlayer item={media[0]} autoplayGif={settings.autoplayGifs} />
      </div>
    );
  }

  // 1-4 photos (or mixed media)
  const gridClass =
    media.length === 1
      ? 'grid-cols-1'
      : media.length === 2
        ? 'grid-cols-2'
        : 'grid-cols-2';

  return (
    <div
      className={`mt-2.5 grid ${gridClass} gap-1 rounded-xl overflow-hidden border`}
      style={{ borderColor: 'var(--od-border)' }}
    >
      {media.slice(0, 4).map((item, idx) => {
        if (item.type === 'video' || item.type === 'animated_gif') {
          return (
            <div key={item.id} className={media.length === 3 && idx === 0 ? 'row-span-2' : ''}>
              <VideoPlayer item={item} autoplayGif={settings.autoplayGifs} />
            </div>
          );
        }

        const spanClass = media.length === 3 && idx === 0 ? 'row-span-2 h-full' : '';
        const heightClass = media.length === 1 ? 'max-h-[340px]' : media.length === 2 ? 'h-[200px]' : 'h-[145px]';

        // Reserve exact aspect ratio on frame 0 for single images so @tanstack/react-virtual
        // never caches an incorrect pre-load height and leaves empty vertical gaps.
        const singleAspectStyle: React.CSSProperties | undefined =
          media.length === 1 && item.width && item.height
            ? {
                aspectRatio: `${Math.max(0.75, Math.min(2.4, item.width / item.height))}`,
                maxHeight: 340,
              }
            : undefined;

        return (
          <button
            key={item.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openLightbox(media, idx);
            }}
            style={singleAspectStyle}
            className={`relative block w-full overflow-hidden bg-black/20 cursor-zoom-in group ${spanClass} ${
              media.length === 3 && idx === 0 ? 'h-[294px]' : heightClass
            }`}
          >
            <img
              src={item.previewUrl}
              alt={item.altText || 'Post image'}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
            />
            {item.altText && (
              <span
                title={item.altText}
                className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-black/75 text-white tracking-wide"
              >
                ALT
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
