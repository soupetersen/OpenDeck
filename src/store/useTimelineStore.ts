import { create } from 'zustand';
import type { ApiErrorDetail, NotificationItem, TrendItem, Tweet } from '../types/twitter';

export interface ColumnTimelineData {
  tweets: Tweet[];
  pendingTweets: Tweet[];
  notifications: NotificationItem[];
  trends: TrendItem[];
  topCursor?: string;
  bottomCursor?: string;
  loading: boolean;
  loadingMore: boolean;
  error?: ApiErrorDetail;
  lastUpdatedAt?: number;
}

const EMPTY_DATA: ColumnTimelineData = {
  tweets: [],
  pendingTweets: [],
  notifications: [],
  trends: [],
  loading: false,
  loadingMore: false,
};

export type TweetInteractionOverride = Partial<
  Pick<Tweet, 'liked' | 'likeCount' | 'retweeted' | 'retweetCount' | 'bookmarked' | 'bookmarkCount' | 'poll'>
>;

interface TimelineStoreState {
  byColumn: Record<string, ColumnTimelineData>;
  /** Real-time overrides for interactions (poll votes, likes, reposts, bookmarks) synced across columns, thread views, and modals. */
  tweetOverrides: Record<string, TweetInteractionOverride>;

  getColumnData: (colId: string) => ColumnTimelineData;
  setColumnState: (colId: string, patch: Partial<ColumnTimelineData>) => void;
  mergeNewTweets: (colId: string, incoming: Tweet[], bufferPending: boolean, topCursor?: string, bottomCursor?: string) => void;
  appendOlderTweets: (colId: string, older: Tweet[], bottomCursor?: string) => void;
  flushPendingTweets: (colId: string) => void;
  prependPostedTweet: (tweet: Tweet) => void;
  mutateTweetGlobally: (tweetId: string, updater: (t: Tweet) => Tweet, baseTweet?: Tweet) => void;
  removeTweetGlobally: (tweetId: string) => void;
  clearColumn: (colId: string) => void;
}

export const useTimelineStore = create<TimelineStoreState>((set, get) => ({
  byColumn: {},
  tweetOverrides: {},

  getColumnData: (colId) => get().byColumn[colId] ?? EMPTY_DATA,

  setColumnState: (colId, patch) =>
    set((s) => ({
      byColumn: {
        ...s.byColumn,
        [colId]: { ...(s.byColumn[colId] ?? EMPTY_DATA), ...patch },
      },
    })),

  mergeNewTweets: (colId, incoming, bufferPending, topCursor, bottomCursor) =>
    set((s) => {
      const prev = s.byColumn[colId] ?? EMPTY_DATA;
      if (prev.tweets.length === 0) {
        return {
          byColumn: {
            ...s.byColumn,
            [colId]: {
              ...prev,
              tweets: incoming,
              pendingTweets: [],
              topCursor: topCursor ?? prev.topCursor,
              bottomCursor: bottomCursor ?? prev.bottomCursor,
              loading: false,
              error: undefined,
              lastUpdatedAt: Date.now(),
            },
          },
        };
      }

      const existingIds = new Set([...prev.tweets.map((t) => t.id), ...prev.pendingTweets.map((t) => t.id)]);
      const fresh = incoming.filter((t) => !existingIds.has(t.id));

      if (fresh.length === 0) {
        return {
          byColumn: {
            ...s.byColumn,
            [colId]: {
              ...prev,
              topCursor: topCursor ?? prev.topCursor,
              loading: false,
              error: undefined,
              lastUpdatedAt: Date.now(),
            },
          },
        };
      }

      if (bufferPending) {
        return {
          byColumn: {
            ...s.byColumn,
            [colId]: {
              ...prev,
              pendingTweets: [...fresh, ...prev.pendingTweets].slice(0, 100),
              topCursor: topCursor ?? prev.topCursor,
              loading: false,
              error: undefined,
              lastUpdatedAt: Date.now(),
            },
          },
        };
      }

      return {
        byColumn: {
          ...s.byColumn,
          [colId]: {
            ...prev,
            tweets: [...fresh, ...prev.tweets].slice(0, 400),
            topCursor: topCursor ?? prev.topCursor,
            bottomCursor: prev.bottomCursor ?? bottomCursor,
            loading: false,
            error: undefined,
            lastUpdatedAt: Date.now(),
          },
        },
      };
    }),

  appendOlderTweets: (colId, older, bottomCursor) =>
    set((s) => {
      const prev = s.byColumn[colId] ?? EMPTY_DATA;
      const existingIds = new Set(prev.tweets.map((t) => t.id));
      const unique = older.filter((t) => !existingIds.has(t.id));
      return {
        byColumn: {
          ...s.byColumn,
          [colId]: {
            ...prev,
            tweets: [...prev.tweets, ...unique].slice(0, 800),
            bottomCursor,
            loadingMore: false,
          },
        },
      };
    }),

  flushPendingTweets: (colId) =>
    set((s) => {
      const prev = s.byColumn[colId];
      if (!prev || prev.pendingTweets.length === 0) return s;
      return {
        byColumn: {
          ...s.byColumn,
          [colId]: {
            ...prev,
            tweets: [...prev.pendingTweets, ...prev.tweets].slice(0, 400),
            pendingTweets: [],
          },
        },
      };
    }),

  prependPostedTweet: (tweet) =>
    set((s) => {
      const next = { ...s.byColumn };
      for (const [colId, data] of Object.entries(next)) {
        if (colId.includes('home') && !data.tweets.some((t) => t.id === tweet.id)) {
          next[colId] = { ...data, tweets: [tweet, ...data.tweets] };
        }
      }
      return { byColumn: next };
    }),

  mutateTweetGlobally: (tweetId, updater, baseTweet) =>
    set((s) => {
      const next: Record<string, ColumnTimelineData> = {};
      let latestMutated: Tweet | undefined;
      for (const [colId, data] of Object.entries(s.byColumn)) {
        const updateItem = (t: Tweet): Tweet => {
          if (t.id === tweetId || t.retweetedStatusId === tweetId) {
            const updated = updater(t);
            latestMutated = updated;
            return updated;
          }
          return t;
        };
        next[colId] = {
          ...data,
          tweets: data.tweets.map(updateItem),
          pendingTweets: data.pendingTweets.map(updateItem),
        };
      }

      // If tweet only lives outside byColumn (e.g. ColumnThreadView replies, ThreadModal, ProfileModal),
      // compute the updated interaction state from baseTweet merged with any existing override.
      if (!latestMutated && baseTweet) {
        const prevOverride = s.tweetOverrides[tweetId];
        latestMutated = updater(prevOverride ? { ...baseTweet, ...prevOverride } : baseTweet);
      }

      if (!latestMutated) {
        return { byColumn: next };
      }

      const patch: TweetInteractionOverride = {
        liked: latestMutated.liked,
        likeCount: latestMutated.likeCount,
        retweeted: latestMutated.retweeted,
        retweetCount: latestMutated.retweetCount,
        bookmarked: latestMutated.bookmarked,
        bookmarkCount: latestMutated.bookmarkCount,
        poll: latestMutated.poll,
      };

      return {
        byColumn: next,
        tweetOverrides: {
          ...s.tweetOverrides,
          [tweetId]: { ...s.tweetOverrides[tweetId], ...patch },
        },
      };
    }),

  removeTweetGlobally: (tweetId) =>
    set((s) => {
      const next: Record<string, ColumnTimelineData> = {};
      for (const [colId, data] of Object.entries(s.byColumn)) {
        next[colId] = {
          ...data,
          tweets: data.tweets.filter((t) => t.id !== tweetId && t.retweetedStatusId !== tweetId),
          pendingTweets: data.pendingTweets.filter((t) => t.id !== tweetId && t.retweetedStatusId !== tweetId),
        };
      }
      return { byColumn: next };
    }),

  clearColumn: (colId) =>
    set((s) => {
      const next = { ...s.byColumn };
      delete next[colId];
      return { byColumn: next };
    }),
}));
