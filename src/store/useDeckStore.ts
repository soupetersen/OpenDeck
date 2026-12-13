import { create } from 'zustand';
import {
  DEFAULT_COLUMN_FILTERS,
  DEFAULT_SETTINGS,
  type ColumnConfig,
  type ColumnFilters,
  type DeckSettings,
  type DraftTweet,
  type OpenDeckExportState,
} from '../types/deck';
import type { MediaItem, Tweet, TweetArticle, UpdateCheckInfo, User } from '../types/twitter';

const STORAGE_KEY = 'opendeck_state_v1';

export interface ComposerContext {
  mode: 'new' | 'reply' | 'quote';
  replyTo?: Tweet;
  quoteTweet?: Tweet;
  initialText?: string;
}

export interface LightboxState {
  items: MediaItem[];
  index: number;
}

export interface ListMembersModalState {
  listId: string;
  listName: string;
}

export interface ToastItem {
  id: string;
  message: string;
  variant: 'info' | 'success' | 'error';
}

function makeDefaultColumns(): ColumnConfig[] {
  return [
    {
      id: 'col-home-following',
      type: 'home-following',
      title: 'Following',
      width: 380,
      refreshIntervalSec: -1,
      paused: false,
      autoScroll: false,
      filters: { ...DEFAULT_COLUMN_FILTERS },
    },
    {
      id: 'col-home-foryou',
      type: 'home-foryou',
      title: 'For You',
      width: 380,
      refreshIntervalSec: 60,
      paused: false,
      autoScroll: false,
      filters: { ...DEFAULT_COLUMN_FILTERS },
    },
    {
      id: 'col-notifications',
      type: 'notifications',
      title: 'Notifications',
      width: 350,
      refreshIntervalSec: 45,
      paused: false,
      autoScroll: false,
      filters: { ...DEFAULT_COLUMN_FILTERS },
    },
    {
      id: 'col-explore',
      type: 'explore',
      title: 'Explore',
      width: 330,
      refreshIntervalSec: 180,
      paused: false,
      autoScroll: false,
      filters: { ...DEFAULT_COLUMN_FILTERS },
    },
  ];
}

interface PersistedShape {
  columns: ColumnConfig[];
  settings: DeckSettings;
  drafts: DraftTweet[];
}

function loadPersisted(): PersistedShape {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { columns: makeDefaultColumns(), settings: { ...DEFAULT_SETTINGS }, drafts: [] };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedShape>;
    return {
      columns: Array.isArray(parsed.columns) && parsed.columns.length > 0 ? parsed.columns : makeDefaultColumns(),
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      drafts: Array.isArray(parsed.drafts) ? parsed.drafts : [],
    };
  } catch {
    return { columns: makeDefaultColumns(), settings: { ...DEFAULT_SETTINGS }, drafts: [] };
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function schedulePersist(state: PersistedShape) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const json = JSON.stringify(state);
      localStorage.setItem(STORAGE_KEY, json);
      // Mirror into chrome.storage.local when running inside extension
      window.postMessage(
        {
          channel: 'opendeck-bridge',
          type: 'storageSet',
          items: { [STORAGE_KEY]: json },
        },
        '*'
      );
    } catch {
      // ignore quota errors
    }
  }, 350);
}

interface DeckStoreState {
  currentUser: User | null;
  columns: ColumnConfig[];
  settings: DeckSettings;
  drafts: DraftTweet[];
  // UI modals & drawers
  composer: ComposerContext | null;
  searchOpen: boolean;
  addColumnOpen: boolean;
  settingsOpen: boolean;
  shortcutsOpen: boolean;
  activeThreadTweet: Tweet | null;
  activeProfileUser: User | null;
  activeProfileHandle: string | null;
  activeArticle: TweetArticle | null;
  activeListMembers: ListMembersModalState | null;
  updateInfo: UpdateCheckInfo | null;
  lightbox: LightboxState | null;
  toasts: ToastItem[];
  refreshSignal: number;

  setCurrentUser: (user: User | null) => void;
  addColumn: (col: Omit<ColumnConfig, 'id' | 'width' | 'refreshIntervalSec' | 'paused' | 'autoScroll' | 'filters'> & Partial<ColumnConfig>) => string;
  removeColumn: (id: string) => void;
  duplicateColumn: (id: string) => void;
  reorderColumns: (activeId: string, overId: string) => void;
  resizeColumn: (id: string, width: number) => void;
  updateColumn: (id: string, patch: Partial<ColumnConfig>) => void;
  updateColumnFilters: (id: string, patch: Partial<ColumnFilters>) => void;
  resetColumnFilters: (id: string) => void;
  replaceColumns: (columns: ColumnConfig[]) => void;

  updateSettings: (patch: Partial<DeckSettings>) => void;
  muteUserGlobally: (screenName: string) => void;
  unmuteUserGlobally: (screenName: string) => void;
  saveDraft: (items: string[]) => void;
  deleteDraft: (id: string) => void;
  exportState: () => OpenDeckExportState;

  openComposer: (ctx?: ComposerContext) => void;
  closeComposer: () => void;
  setSearchOpen: (open: boolean) => void;
  setAddColumnOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
  openThread: (tweet: Tweet | null) => void;
  openProfile: (user: User | null) => void;
  openProfileByHandle: (handle: string) => void;
  openArticle: (article: TweetArticle | null) => void;
  openListMembers: (info: ListMembersModalState | null) => void;
  setUpdateInfo: (info: UpdateCheckInfo | null) => void;
  openLightbox: (items: MediaItem[], index: number) => void;
  closeLightbox: () => void;
  pushToast: (message: string, variant?: ToastItem['variant']) => void;
  dismissToast: (id: string) => void;
  triggerRefreshAll: () => void;
}

const initial = loadPersisted();

export const useDeckStore = create<DeckStoreState>((set, get) => {
  const persist = () => {
    const s = get();
    schedulePersist({ columns: s.columns, settings: s.settings, drafts: s.drafts });
  };

  return {
    currentUser: null,
    columns: initial.columns,
    settings: initial.settings,
    drafts: initial.drafts,
    composer: null,
    searchOpen: false,
    addColumnOpen: false,
    settingsOpen: false,
    shortcutsOpen: false,
    activeThreadTweet: null,
    activeProfileUser: null,
    activeProfileHandle: null,
    activeArticle: null,
    activeListMembers: null,
    updateInfo: null,
    lightbox: null,
    toasts: [],
    refreshSignal: 0,

    setCurrentUser: (user) => set({ currentUser: user }),

    addColumn: (partial) => {
      const s = get();
      const id = `col-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const defaultRefresh =
        partial.type === 'home-following' ? -1 : s.settings.defaultRefreshSec;
      const col: ColumnConfig = {
        id,
        type: partial.type,
        title: partial.title,
        width: partial.width ?? s.settings.defaultColumnWidth,
        refreshIntervalSec: partial.refreshIntervalSec ?? defaultRefresh,
        paused: partial.paused ?? false,
        autoScroll: partial.autoScroll ?? false,
        filters: { ...DEFAULT_COLUMN_FILTERS, ...(partial.filters || {}) },
        searchQuery: partial.searchQuery,
        searchProduct: partial.searchProduct,
        listId: partial.listId,
        listName: partial.listName,
        userId: partial.userId,
        username: partial.username,
        topicId: partial.topicId,
        topicName: partial.topicName,
        communityId: partial.communityId,
        communityName: partial.communityName,
        soundAlert: partial.soundAlert ?? false,
        desktopNotify: partial.desktopNotify ?? false,
      };
      set({ columns: [...s.columns, col] });
      persist();
      return id;
    },

    removeColumn: (id) => {
      set((s) => ({ columns: s.columns.filter((c) => c.id !== id) }));
      persist();
    },

    duplicateColumn: (id) => {
      const s = get();
      const idx = s.columns.findIndex((c) => c.id === id);
      if (idx === -1) return;
      const orig = s.columns[idx];
      const copy: ColumnConfig = {
        ...orig,
        id: `col-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        filters: { ...orig.filters, mutedWords: [...orig.filters.mutedWords] },
      };
      const next = [...s.columns];
      next.splice(idx + 1, 0, copy);
      set({ columns: next });
      persist();
    },

    reorderColumns: (activeId, overId) => {
      if (activeId === overId) return;
      set((s) => {
        const oldIdx = s.columns.findIndex((c) => c.id === activeId);
        const newIdx = s.columns.findIndex((c) => c.id === overId);
        if (oldIdx === -1 || newIdx === -1) return s;
        const next = [...s.columns];
        const [moved] = next.splice(oldIdx, 1);
        next.splice(newIdx, 0, moved);
        return { columns: next };
      });
      persist();
    },

    resizeColumn: (id, width) => {
      const clamped = Math.min(680, Math.max(280, Math.round(width)));
      set((s) => ({
        columns: s.columns.map((c) => (c.id === id ? { ...c, width: clamped } : c)),
      }));
      persist();
    },

    updateColumn: (id, patch) => {
      set((s) => ({
        columns: s.columns.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
      persist();
    },

    updateColumnFilters: (id, patch) => {
      set((s) => ({
        columns: s.columns.map((c) =>
          c.id === id ? { ...c, filters: { ...c.filters, ...patch } } : c
        ),
      }));
      persist();
    },

    resetColumnFilters: (id) => {
      set((s) => ({
        columns: s.columns.map((c) =>
          c.id === id ? { ...c, filters: { ...DEFAULT_COLUMN_FILTERS } } : c
        ),
      }));
      persist();
    },

    replaceColumns: (columns) => {
      set({ columns });
      persist();
    },

    updateSettings: (patch) => {
      set((s) => ({ settings: { ...s.settings, ...patch } }));
      persist();
    },

    muteUserGlobally: (screenName) => {
      const clean = screenName.trim().replace(/^@/, '').toLowerCase();
      if (!clean) return;
      set((s) => {
        const existing = s.settings.globalMutedUsers ?? [];
        if (existing.some((u) => u.toLowerCase() === clean)) return s;
        return {
          settings: {
            ...s.settings,
            globalMutedUsers: [...existing, clean],
          },
        };
      });
      persist();
    },

    unmuteUserGlobally: (screenName) => {
      const clean = screenName.trim().replace(/^@/, '').toLowerCase();
      set((s) => ({
        settings: {
          ...s.settings,
          globalMutedUsers: (s.settings.globalMutedUsers ?? []).filter((u) => u.toLowerCase() !== clean),
        },
      }));
      persist();
    },

    saveDraft: (items) => {
      const clean = items.map((x) => x.trim()).filter(Boolean);
      if (clean.length === 0) return;
      const draft: DraftTweet = {
        id: `draft-${Date.now().toString(36)}`,
        items: clean,
        updatedAt: Date.now(),
      };
      set((s) => ({ drafts: [draft, ...s.drafts].slice(0, 20) }));
      persist();
    },

    deleteDraft: (id) => {
      set((s) => ({ drafts: s.drafts.filter((d) => d.id !== id) }));
      persist();
    },

    exportState: () => {
      const s = get();
      return {
        version: 1,
        exportedAt: new Date().toISOString(),
        columns: s.columns,
        settings: s.settings,
        drafts: s.drafts,
      };
    },

    openComposer: (ctx) => set({ composer: ctx ?? { mode: 'new' } }),
    closeComposer: () => set({ composer: null }),
    setSearchOpen: (open) => set({ searchOpen: open }),
    setAddColumnOpen: (open) => set({ addColumnOpen: open }),
    setSettingsOpen: (open) => set({ settingsOpen: open }),
    setShortcutsOpen: (open) => set({ shortcutsOpen: open }),
    openThread: (tweet) => set({ activeThreadTweet: tweet }),
    openProfile: (user) => set({ activeProfileUser: user, activeProfileHandle: null }),
    openProfileByHandle: (handle) => {
      const clean = handle.trim().replace(/^@/, '');
      if (!clean) return;
      set({ activeProfileUser: null, activeProfileHandle: clean });
    },
    openArticle: (article) => set({ activeArticle: article }),
    openListMembers: (info) => set({ activeListMembers: info }),
    setUpdateInfo: (info) => set({ updateInfo: info }),
    openLightbox: (items, index) => set({ lightbox: { items, index } }),
    closeLightbox: () => set({ lightbox: null }),

    pushToast: (message, variant = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, variant }] }));
      setTimeout(() => {
        get().dismissToast(id);
      }, 3600);
    },

    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    triggerRefreshAll: () => set((s) => ({ refreshSignal: s.refreshSignal + 1 })),
  };
});
