import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';
import { xClient, XApiError } from '../api/xClient';
import type { ApiErrorDetail } from '../types/twitter';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { Sidebar } from './Sidebar';
import { DeckBoard } from './DeckBoard';
import { ComposerModal } from './ComposerModal';
import { SearchModal } from './SearchModal';
import { AddColumnModal } from './AddColumnModal';
import { ThreadDrawer } from './ThreadDrawer';
import { UserProfileModal } from './UserProfileModal';
import { SettingsModal } from './SettingsModal';
import { MediaLightbox } from './MediaLightbox';
import { DiagnosticsBanner } from './DiagnosticsBanner';
import { ShortcutsModal } from './ShortcutsModal';
import { ArticleModal } from './ArticleModal';
import { ListMembersModal } from './ListMembersModal';
import { UpdatePrompt } from './UpdatePrompt';
import {
  checkForUpdates,
  getCurrentExtensionVersion,
  subscribeToStoreUpdateReady,
} from '../api/updater';

export const App: React.FC = () => {
  const settings = useDeckStore((s) => s.settings);
  const setCurrentUser = useDeckStore((s) => s.setCurrentUser);
  const setUpdateInfo = useDeckStore((s) => s.setUpdateInfo);
  const toasts = useDeckStore((s) => s.toasts);
  const dismissToast = useDeckStore((s) => s.dismissToast);
  const composer = useDeckStore((s) => s.composer);

  const [bootState, setBootState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [bootError, setBootError] = useState<ApiErrorDetail | null>(null);

  useKeyboardShortcuts();

  // Check native store updates + GitHub Releases, and subscribe to live chrome.runtime.onUpdateAvailable pushes
  useEffect(() => {
    void checkForUpdates(false)
      .then((info) => setUpdateInfo(info))
      .catch(() => {});

    return subscribeToStoreUpdateReady((version) => {
      setUpdateInfo({
        currentVersion: getCurrentExtensionVersion(),
        latestVersion: version,
        hasUpdate: true,
        readyToApply: true,
        source: 'store',
        releaseUrl: 'https://github.com/soupetersen/OpenDeck/releases/latest',
        checkedAt: Date.now(),
      });
    });
  }, [setUpdateInfo]);

  // Sync theme & fontSize attributes onto #opendeck-root
  useEffect(() => {
    const root = document.getElementById('opendeck-root');
    if (root) {
      root.setAttribute('data-theme', settings.theme);
      root.setAttribute('data-fontsize', settings.fontSize);
    }
  }, [settings.theme, settings.fontSize]);

  const bootstrap = useCallback(async () => {
    setBootState('loading');
    setBootError(null);
    try {
      const user = await xClient.verifyCredentials();
      setCurrentUser(user);
      setBootState('ready');
    } catch (err) {
      if (err instanceof XApiError) {
        setBootError(err.detail);
      } else {
        setBootError({
          code: 'api_error',
          message: err instanceof Error ? err.message : String(err),
        });
      }
      setBootState('error');
    }
  }, [setCurrentUser]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  return (
    <div className="h-full w-full flex overflow-hidden relative">
      <Sidebar />

      {bootState === 'loading' && (
        <div className="flex-1 h-full flex flex-col items-center justify-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center shadow-lg">
            <Loader2 className="w-5 h-5 text-white animate-spin" />
          </div>
          <div className="text-sm font-semibold" style={{ color: 'var(--od-text)' }}>
            Initializing OpenDeck...
          </div>
          <div className="text-xs" style={{ color: 'var(--od-text-muted)' }}>
            Connecting session and preparing local challenge solver
          </div>
        </div>
      )}

      {bootState === 'error' && bootError && (
        <DiagnosticsBanner error={bootError} onRetry={() => void bootstrap()} />
      )}

      {bootState === 'ready' && <DeckBoard />}

      {/* Modals & Drawers */}
      {composer && <ComposerModal />}
      <SearchModal />
      <AddColumnModal />
      <ThreadDrawer />
      <UserProfileModal />
      <ArticleModal />
      <ListMembersModal />
      <SettingsModal />
      <ShortcutsModal />
      <MediaLightbox />
      <UpdatePrompt />

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-xs">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="px-3.5 py-2.5 rounded-xl border shadow-xl text-xs font-medium flex items-center justify-between gap-3"
              style={{
                backgroundColor:
                  toast.variant === 'error'
                    ? '#7f1d1d'
                    : toast.variant === 'success'
                      ? '#064e3b'
                      : 'var(--od-bg-elevated)',
                borderColor:
                  toast.variant === 'error'
                    ? '#ef4444'
                    : toast.variant === 'success'
                      ? '#10b981'
                      : 'var(--od-border-strong)',
                color: '#ffffff',
              }}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="opacity-75 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
