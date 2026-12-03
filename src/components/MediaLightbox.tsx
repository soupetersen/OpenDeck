import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';

export const MediaLightbox: React.FC = () => {
  const lightbox = useDeckStore((s) => s.lightbox);
  const closeLightbox = useDeckStore((s) => s.closeLightbox);
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (lightbox) {
      setIndex(lightbox.index);
      setZoomed(false);
    }
  }, [lightbox]);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setIndex((i) => (i + 1) % lightbox.items.length);
        setZoomed(false);
      } else if (e.key === 'ArrowLeft') {
        setIndex((i) => (i - 1 + lightbox.items.length) % lightbox.items.length);
        setZoomed(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  if (!lightbox) return null;
  const item = lightbox.items[index];
  if (!item) return null;

  const fullUrl = item.previewUrl.includes('twimg.com')
    ? item.previewUrl.replace(/([?&]name=)\w+/, '$1orig')
    : item.previewUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 backdrop-blur-sm p-6"
      onClick={closeLightbox}
    >
      <div
        className="absolute top-4 right-4 flex items-center gap-2 z-10"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setZoomed((z) => !z)}
          className="p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          title="Zoom"
        >
          {zoomed ? <ZoomOut className="w-5 h-5" /> : <ZoomIn className="w-5 h-5" />}
        </button>
        <a
          href={fullUrl}
          target="_blank"
          rel="noopener noreferrer"
          download
          className="p-2 rounded-full bg-white/10 text-white hover:bg-white/20"
          title="Abrir original"
        >
          <Download className="w-5 h-5" />
        </a>
        <button
          type="button"
          onClick={closeLightbox}
          className="p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          title="Fechar (Esc)"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {lightbox.items.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIndex((i) => (i - 1 + lightbox.items.length) % lightbox.items.length);
              setZoomed(false);
            }}
            className="absolute left-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIndex((i) => (i + 1) % lightbox.items.length);
              setZoomed(false);
            }}
            className="absolute right-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </>
      )}

      <div
        className={`max-w-[92vw] max-h-[84vh] overflow-auto flex items-center justify-center ${
          zoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
        }`}
        onClick={(e) => {
          e.stopPropagation();
          setZoomed((z) => !z);
        }}
      >
        <img
          src={fullUrl}
          alt={item.altText || 'Image'}
          className={`rounded-lg transition-transform duration-200 ${
            zoomed ? 'scale-150 origin-center' : 'max-w-[88vw] max-h-[80vh] object-contain'
          }`}
        />
      </div>

      {item.altText && (
        <div
          className="mt-3 max-w-2xl px-4 py-2 rounded-lg bg-black/70 text-white/90 text-xs text-center"
          onClick={(e) => e.stopPropagation()}
        >
          {item.altText}
        </div>
      )}

      {lightbox.items.length > 1 && (
        <div className="mt-2 text-xs text-white/60">
          {index + 1} / {lightbox.items.length}
        </div>
      )}
    </div>
  );
};
