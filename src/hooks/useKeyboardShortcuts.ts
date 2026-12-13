import { useEffect } from 'react';
import { useDeckStore } from '../store/useDeckStore';

export function useKeyboardShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      const state = useDeckStore.getState();

      if (e.key === 'Escape') {
        if (state.lightbox) return state.closeLightbox();
        if (state.composer) return state.closeComposer();
        if (state.activeThreadTweet) return state.openThread(null);
        if (state.activeProfileUser || state.activeProfileHandle) return state.openProfile(null);
        if (state.searchOpen) return state.setSearchOpen(false);
        if (state.addColumnOpen) return state.setAddColumnOpen(false);
        if (state.settingsOpen) return state.setSettingsOpen(false);
        if (state.shortcutsOpen) return state.setShortcutsOpen(false);
        return;
      }

      if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        state.setSearchOpen(true);
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        state.openComposer({ mode: 'new' });
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        state.setAddColumnOpen(true);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        state.triggerRefreshAll();
        state.pushToast('Refreshing all columns...', 'info');
      } else if (e.key === '?') {
        e.preventDefault();
        state.setShortcutsOpen(!state.shortcutsOpen);
      } else if (e.key === ',') {
        e.preventDefault();
        state.setSettingsOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
