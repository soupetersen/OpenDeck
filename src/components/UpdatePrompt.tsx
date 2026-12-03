import React, { useState } from 'react';
import { Download, ExternalLink, RotateCw, Sparkles, X } from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';
import { applyUpdateAndReload } from '../api/updater';

const DISMISSED_KEY = 'opendeck_dismissed_update_v1';

export const UpdatePrompt: React.FC = () => {
  const updateInfo = useDeckStore((s) => s.updateInfo);
  const pushToast = useDeckStore((s) => s.pushToast);
  const [applying, setApplying] = useState(false);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(DISMISSED_KEY);
    } catch {
      return null;
    }
  });

  if (!updateInfo?.hasUpdate) return null;
  if (dismissedVersion === updateInfo.latestVersion) return null;

  const isStoreReady = Boolean(updateInfo.readyToApply);

  const handleDismiss = () => {
    setDismissedVersion(updateInfo.latestVersion);
    try {
      sessionStorage.setItem(DISMISSED_KEY, updateInfo.latestVersion);
    } catch {
      // ignore
    }
  };

  const handleApply = () => {
    setApplying(true);
    const ok = applyUpdateAndReload();
    if (!ok) {
      setApplying(false);
      pushToast('Only available when running as an installed browser extension.', 'info');
      return;
    }
    pushToast(`Applying OpenDeck v${updateInfo.latestVersion} and reloading...`, 'info');
  };

  return (
    <div
      className="fixed bottom-4 right-4 z-50 w-80 rounded-2xl border shadow-2xl p-3.5 od-tweet-enter"
      style={{
        backgroundColor: 'var(--od-bg-elevated)',
        borderColor: 'var(--od-border-strong)',
        color: 'var(--od-text)',
      }}
    >
      <div className="flex items-start gap-2.5">
        <div
          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
          style={{ backgroundColor: 'var(--od-bg-active)', color: 'var(--od-accent)' }}
        >
          <Sparkles className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold truncate">
              OpenDeck v{updateInfo.latestVersion} {isStoreReady ? 'ready' : 'available'}
            </span>
            <button
              type="button"
              onClick={handleDismiss}
              className="p-0.5 rounded-md opacity-60 hover:opacity-100 cursor-pointer"
              aria-label="Dismiss update notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-[11px] leading-snug mt-0.5" style={{ color: 'var(--od-text-secondary)' }}>
            {isStoreReady
              ? 'Update downloaded in the background. Click below to apply and refresh.'
              : 'A new release is available on GitHub.'}
          </p>

          <div className="flex items-center gap-2 mt-2.5">
            {isStoreReady ? (
              <button
                type="button"
                disabled={applying}
                onClick={handleApply}
                className="flex-1 px-3 py-1.5 rounded-xl text-[11.5px] font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 hover:brightness-110 transition-all"
                style={{ backgroundColor: 'var(--od-accent)' }}
              >
                <RotateCw className={`w-3.5 h-3.5 ${applying ? 'animate-spin' : ''}`} />
                {applying ? 'Updating...' : 'Update & Reload'}
              </button>
            ) : (
              <>
                <a
                  href={updateInfo.releaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 px-3 py-1.5 rounded-xl text-[11.5px] font-semibold text-white flex items-center justify-center gap-1.5 no-underline hover:brightness-110 transition-all"
                  style={{ backgroundColor: 'var(--od-accent)' }}
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                  <ExternalLink className="w-3 h-3 opacity-80" />
                </a>
                <button
                  type="button"
                  disabled={applying}
                  onClick={handleApply}
                  className="px-2.5 py-1.5 rounded-xl border text-[11.5px] font-medium flex items-center gap-1 hover:bg-white/5 cursor-pointer disabled:opacity-60"
                  style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
                  title="Reload extension after replacing files"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${applying ? 'animate-spin' : ''}`} />
                  Reload
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
