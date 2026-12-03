import {
  DEFAULT_COLUMN_FILTERS,
  DEFAULT_SETTINGS,
  type ColumnConfig,
  type DeckSettings,
  type DraftTweet,
  type LegacyOTDState,
  type OpenDeckExportState,
} from '../types/deck';

export interface ParsedImportResult {
  source: 'opendeck' | 'legacy-otd';
  columns: ColumnConfig[];
  settings?: Partial<DeckSettings>;
  drafts?: DraftTweet[];
}

function makeId(prefix = 'col'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function parseImportedDeckState(jsonText: string, defaultWidth = 370, defaultRefresh = 45): ParsedImportResult {
  const raw = JSON.parse(jsonText) as Record<string, unknown>;

  // Format 1: Native OpenDeck JSON
  if (Array.isArray(raw.columns)) {
    const od = raw as Partial<OpenDeckExportState>;
    const columns: ColumnConfig[] = (od.columns ?? [])
      .filter((c): c is ColumnConfig => Boolean(c && typeof c === 'object' && c.type))
      .map((c) => ({
        id: c.id || makeId(),
        type: c.type,
        title: c.title || c.type,
        width: Math.min(680, Math.max(280, Number(c.width) || defaultWidth)),
        refreshIntervalSec: Number(c.refreshIntervalSec ?? defaultRefresh),
        paused: Boolean(c.paused),
        autoScroll: Boolean(c.autoScroll),
        filters: { ...DEFAULT_COLUMN_FILTERS, ...(c.filters || {}) },
        searchQuery: c.searchQuery,
        searchProduct: c.searchProduct,
        listId: c.listId,
        listName: c.listName,
        userId: c.userId,
        username: c.username,
        topicId: c.topicId,
        topicName: c.topicName,
      }));

    if (columns.length === 0) throw new Error('No valid columns found in OpenDeck export');

    return {
      source: 'opendeck',
      columns,
      settings: od.settings ? { ...DEFAULT_SETTINGS, ...(od.settings as Partial<DeckSettings>) } : undefined,
      drafts: Array.isArray(od.drafts) ? od.drafts : undefined,
    };
  }

  // Format 2: Legacy OldTweetDeck OTDState.json
  const legacy = raw as LegacyOTDState;
  if (legacy.feeds && legacy.columns && !Array.isArray(legacy.columns)) {
    const colOrder =
      Array.isArray(legacy.columnIds) && legacy.columnIds.length > 0
        ? legacy.columnIds
        : Object.keys(legacy.columns);
    const converted: ColumnConfig[] = [];

    for (const colKey of colOrder) {
      const legacyCol = legacy.columns[colKey];
      if (!legacyCol) continue;
      const feedKey = Array.isArray(legacyCol.feeds) ? legacyCol.feeds[0] : undefined;
      const feed = feedKey ? legacy.feeds[feedKey] : undefined;
      const feedType = String(feed?.type ?? '').toLowerCase();
      const meta = feed?.metadata ?? {};

      const base = {
        id: makeId('otd'),
        width: defaultWidth,
        refreshIntervalSec: defaultRefresh,
        paused: false,
        autoScroll: false,
        filters: { ...DEFAULT_COLUMN_FILTERS },
      };

      if (feedType.includes('home')) {
        converted.push({ ...base, type: 'home-following', title: 'Home (Following)' });
      } else if (feedType.includes('mention')) {
        converted.push({ ...base, type: 'mentions', title: 'Mentions' });
      } else if (feedType.includes('interaction') || feedType.includes('notification')) {
        converted.push({ ...base, type: 'notifications', title: 'Notifications' });
      } else if (feedType.includes('bookmark')) {
        converted.push({ ...base, type: 'bookmarks', title: 'Bookmarks' });
      } else if (feedType.includes('search')) {
        const q = meta.query || meta.search || '';
        if (q) {
          converted.push({
            ...base,
            type: 'search',
            title: `Busca: ${q}`,
            searchQuery: q,
            searchProduct: 'Latest',
          });
        }
      } else if (feedType.includes('list')) {
        const listId = meta.listId || meta.id;
        if (listId) {
          converted.push({
            ...base,
            type: 'list',
            title: meta.name || `List ${listId}`,
            listId: String(listId),
            listName: meta.name,
          });
        }
      } else if (feedType.includes('user')) {
        const username = meta.screenName || meta.username;
        const userId = meta.userId || meta.id;
        if (username || userId) {
          converted.push({
            ...base,
            type: 'user',
            title: username ? `@${username}` : `User ${userId}`,
            username,
            userId,
          });
        }
      }
    }

    if (converted.length === 0) {
      throw new Error('Could not map any columns from legacy OTDState.json');
    }

    const legacyTheme = (raw.settings as Record<string, unknown> | undefined)?.theme;
    const theme = legacyTheme === 'light' ? 'light' : 'dim';

    return {
      source: 'legacy-otd',
      columns: converted,
      settings: { theme },
    };
  }

  throw new Error('Unrecognized JSON state format');
}
