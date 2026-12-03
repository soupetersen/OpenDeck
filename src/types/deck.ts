export type ColumnType =
  | 'home-following'
  | 'home-foryou'
  | 'notifications'
  | 'mentions'
  | 'search'
  | 'list'
  | 'user'
  | 'bookmarks'
  | 'topic'
  | 'community'
  | 'explore';

export type SearchProduct = 'Latest' | 'Top' | 'Media' | 'People';

export interface ColumnFilters {
  hideRetweets: boolean;
  hideReplies: boolean;
  mediaOnly: boolean;
  verifiedOnly: boolean;
  mutedWords: string[]; // lowercase substrings
  minLikes: number;
}

export interface ColumnConfig {
  id: string;
  type: ColumnType;
  title: string;
  width: number; // px (280 - 680)
  refreshIntervalSec: number; // -1 = Live (Auto), 0 = manual only, >0 = fixed seconds
  paused: boolean;
  autoScroll: boolean;
  soundAlert?: boolean;
  desktopNotify?: boolean;
  filters: ColumnFilters;
  // Type-specific parameters
  searchQuery?: string;
  searchProduct?: SearchProduct;
  listId?: string;
  listName?: string;
  userId?: string;
  username?: string;
  topicId?: string;
  topicName?: string;
  communityId?: string;
  communityName?: string;
}

export type ThemeMode = 'dim' | 'amoled' | 'light';
export type DensityMode = 'compact' | 'comfortable' | 'spacious';
export type Language = 'pt-BR' | 'en';
export type LinkCopyDomain = 'x.com' | 'fixupx.com' | 'fxtwitter.com' | 'vxtwitter.com';
export type SoundPreset = 'chime' | 'pop' | 'ping';

export interface DeckSettings {
  theme: ThemeMode;
  density: DensityMode;
  fontSize: 'sm' | 'md' | 'lg';
  language: Language;
  defaultColumnWidth: number;
  defaultRefreshSec: number;
  slowInBackground: boolean;
  rateLimitSaver: boolean;
  autoplayGifs: boolean;
  showMediaPreviews: boolean;
  showSensitiveMedia: boolean;
  showViewsCount: boolean;
  collapseLongTweets: boolean;
  autoTranslate: boolean;
  relativeTimestamps: boolean;
  sidebarCollapsed: boolean;
  linkCopyDomain: LinkCopyDomain;
  soundPreset: SoundPreset;
  globalMutedWords: string[];
  globalMutedUsers: string[];
}

export interface DraftTweet {
  id: string;
  items: string[];
  updatedAt: number;
}

export interface OpenDeckExportState {
  version: number;
  exportedAt: string;
  columns: ColumnConfig[];
  settings: DeckSettings;
  drafts?: DraftTweet[];
}

export interface LegacyOTDState {
  feeds?: Record<string, { type?: string; metadata?: Record<string, string> }>;
  columns?: Record<string, { feeds?: string[]; settings?: Record<string, unknown> }>;
  columnIds?: string[];
  settings?: Record<string, unknown>;
}

export const DEFAULT_COLUMN_FILTERS: ColumnFilters = {
  hideRetweets: false,
  hideReplies: false,
  mediaOnly: false,
  verifiedOnly: false,
  mutedWords: [],
  minLikes: 0,
};

export const DEFAULT_SETTINGS: DeckSettings = {
  theme: 'dim',
  density: 'comfortable',
  fontSize: 'md',
  language: 'en',
  defaultColumnWidth: 370,
  defaultRefreshSec: 60,
  slowInBackground: true,
  rateLimitSaver: true,
  autoplayGifs: true,
  showMediaPreviews: true,
  showSensitiveMedia: false,
  showViewsCount: true,
  collapseLongTweets: true,
  autoTranslate: false,
  relativeTimestamps: true,
  sidebarCollapsed: false,
  linkCopyDomain: 'x.com',
  soundPreset: 'chime',
  globalMutedWords: [],
  globalMutedUsers: [],
};
