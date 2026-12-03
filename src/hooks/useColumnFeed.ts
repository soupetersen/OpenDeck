import { useCallback, useEffect, useRef, useState } from 'react';
import type { ColumnConfig } from '../types/deck';
import type { ApiErrorDetail } from '../types/twitter';
import { columnTypeToBucket, xClient, XApiError } from '../api/xClient';
import { useDeckStore } from '../store/useDeckStore';
import { useTimelineStore } from '../store/useTimelineStore';
import { playNotificationSound, sendDesktopNotification } from '../utils/alerts';

// Shared idle-activity tracker for Rate Limit Saver (#517, #495, #487)
let lastInteractionAt = Date.now();
let interactionListenersBound = false;

function ensureInteractionTracking() {
  if (interactionListenersBound || typeof window === 'undefined') return;
  interactionListenersBound = true;
  const bump = () => {
    lastInteractionAt = Date.now();
  };
  window.addEventListener('pointerdown', bump, { passive: true });
  window.addEventListener('keydown', bump, { passive: true });
  window.addEventListener('wheel', bump, { passive: true });
}

const IDLE_PAUSE_MS = 3 * 60_000;

function toErrorDetail(err: unknown): ApiErrorDetail {
  if (err instanceof XApiError) return err.detail;
  return {
    code: 'api_error',
    message: err instanceof Error ? err.message : String(err),
  };
}

function countActiveInSameBucket(columnType: ColumnConfig['type']): number {
  const targetBucket = columnTypeToBucket(columnType);
  const cols = useDeckStore.getState().columns;
  const count = cols.filter(
    (c) => !c.paused && c.refreshIntervalSec !== 0 && columnTypeToBucket(c.type) === targetBucket
  ).length;
  return Math.max(1, count);
}

export function useColumnFeed(column: ColumnConfig, isScrolledDownRef: React.RefObject<boolean>) {
  const settings = useDeckStore((s) => s.settings);
  const refreshSignal = useDeckStore((s) => s.refreshSignal);
  const data = useTimelineStore((s) => s.byColumn[column.id]);
  const setColumnState = useTimelineStore((s) => s.setColumnState);
  const mergeNewTweets = useTimelineStore((s) => s.mergeNewTweets);
  const appendOlderTweets = useTimelineStore((s) => s.appendOlderTweets);
  const fetchingRef = useRef(false);
  const [recentTweetIds, setRecentTweetIds] = useState<Set<string>>(() => new Set());
  const [effectiveIntervalSec, setEffectiveIntervalSec] = useState<number>(() =>
    column.refreshIntervalSec === -1
      ? xClient.getAdaptiveIntervalSec(column.type, countActiveInSameBucket(column.type))
      : column.refreshIntervalSec
  );

  useEffect(() => {
    ensureInteractionTracking();
  }, []);

  const fetchLatest = useCallback(
    async (isManual = false) => {
      if (fetchingRef.current) return;
      fetchingRef.current = true;
      setColumnState(column.id, { loading: true, error: undefined });

      try {
        if (column.type === 'notifications') {
          const prevNotifs = useTimelineStore.getState().getColumnData(column.id).notifications;
          const prevIds = new Set(prevNotifs.map((n) => n.id));
          const page = await xClient.fetchNotifications();
          const freshNotifs = prevNotifs.length > 0 ? page.items.filter((n) => !prevIds.has(n.id)) : [];
          setColumnState(column.id, {
            notifications: page.items,
            topCursor: page.topCursor,
            bottomCursor: page.bottomCursor,
            loading: false,
            error: undefined,
            lastUpdatedAt: Date.now(),
          });
          if (!isManual && freshNotifs.length > 0) {
            const currentSettings = useDeckStore.getState().settings;
            if (column.soundAlert) playNotificationSound(currentSettings.soundPreset);
            if (column.desktopNotify) {
              sendDesktopNotification(`OpenDeck • ${column.title}`, freshNotifs[0].message);
            }
          }
          return;
        }

        if (column.type === 'explore') {
          const trends = await xClient.fetchTrends();
          setColumnState(column.id, {
            trends,
            loading: false,
            error: undefined,
            lastUpdatedAt: Date.now(),
          });
          return;
        }

        let page;
        switch (column.type) {
          case 'home-following':
            page = await xClient.fetchHomeFollowing();
            break;
          case 'home-foryou':
            page = await xClient.fetchHomeForYou();
            break;
          case 'topic':
            page = await xClient.fetchTopicTimeline(column.topicId || '1925949722688126976');
            break;
          case 'community':
            page = await xClient.fetchCommunityTimeline(column.communityId || '');
            break;
          case 'mentions':
            page = await xClient.fetchMentions();
            break;
          case 'search':
            page = await xClient.fetchSearch(column.searchQuery || '', column.searchProduct || 'Latest');
            break;
          case 'list':
            page = await xClient.fetchListTimeline(column.listId || '');
            break;
          case 'user': {
            let uid = column.userId;
            if (!uid && column.username) {
              const user = await xClient.fetchUserByScreenName(column.username);
              uid = user.id;
              useDeckStore.getState().updateColumn(column.id, { userId: user.id, title: `@${user.screenName}` });
            }
            page = await xClient.fetchUserTimeline(uid || '');
            break;
          }
          case 'bookmarks':
            page = await xClient.fetchBookmarks();
            break;
        }

        if (page) {
          const prevData = useTimelineStore.getState().getColumnData(column.id);
          const hadInitial = prevData.tweets.length > 0;
          const prevIds = new Set([...prevData.tweets.map((t) => t.id), ...prevData.pendingTweets.map((t) => t.id)]);
          const fresh = hadInitial ? page.items.filter((t) => !prevIds.has(t.id)) : [];

          const bufferPending = !isManual && Boolean(isScrolledDownRef.current);
          mergeNewTweets(column.id, page.items, bufferPending, page.topCursor, page.bottomCursor);

          if (!bufferPending && fresh.length > 0) {
            setRecentTweetIds(new Set(fresh.map((f) => f.id)));
            window.setTimeout(() => setRecentTweetIds(new Set()), 1200);
          }

          if (!isManual && fresh.length > 0) {
            const currentSettings = useDeckStore.getState().settings;
            if (column.soundAlert) {
              playNotificationSound(currentSettings.soundPreset);
            }
            if (column.desktopNotify) {
              const newest = fresh[0];
              sendDesktopNotification(
                `${column.title} • @${newest.user.screenName}`,
                newest.text.slice(0, 140),
                newest.user.avatarUrl
              );
            }
          }
        }
      } catch (err) {
        setColumnState(column.id, { loading: false, error: toErrorDetail(err) });
      } finally {
        fetchingRef.current = false;
      }
    },
    [
      column.id,
      column.type,
      column.title,
      column.topicId,
      column.communityId,
      column.searchQuery,
      column.searchProduct,
      column.listId,
      column.userId,
      column.username,
      column.soundAlert,
      column.desktopNotify,
      isScrolledDownRef,
      mergeNewTweets,
      setColumnState,
    ]
  );

  const loadMore = useCallback(async () => {
    const current = useTimelineStore.getState().getColumnData(column.id);
    if (fetchingRef.current || current.loadingMore || !current.bottomCursor) return;
    if (column.type === 'explore') return;

    fetchingRef.current = true;
    setColumnState(column.id, { loadingMore: true });

    try {
      if (column.type === 'notifications') {
        const page = await xClient.fetchNotifications(current.bottomCursor);
        setColumnState(column.id, {
          notifications: [...current.notifications, ...page.items],
          bottomCursor: page.bottomCursor,
          loadingMore: false,
        });
        return;
      }

      let page;
      const cursor = current.bottomCursor;
      switch (column.type) {
        case 'home-following':
          page = await xClient.fetchHomeFollowing(cursor);
          break;
        case 'home-foryou':
          page = await xClient.fetchHomeForYou(cursor);
          break;
        case 'topic':
          page = await xClient.fetchTopicTimeline(column.topicId || '', cursor);
          break;
        case 'community':
          page = await xClient.fetchCommunityTimeline(column.communityId || '', cursor);
          break;
        case 'mentions':
          page = await xClient.fetchMentions(cursor);
          break;
        case 'search':
          page = await xClient.fetchSearch(column.searchQuery || '', column.searchProduct || 'Latest', cursor);
          break;
        case 'list':
          page = await xClient.fetchListTimeline(column.listId || '', cursor);
          break;
        case 'user':
          page = await xClient.fetchUserTimeline(column.userId || '', cursor);
          break;
        case 'bookmarks':
          page = await xClient.fetchBookmarks(cursor);
          break;
      }
      if (page) {
        appendOlderTweets(column.id, page.items, page.bottomCursor);
      }
    } catch (err) {
      setColumnState(column.id, { loadingMore: false, error: toErrorDetail(err) });
    } finally {
      fetchingRef.current = false;
    }
  }, [column, appendOlderTweets, setColumnState]);

  // Initial load & manual Refresh All signal
  useEffect(() => {
    void fetchLatest(true);
  }, [fetchLatest, refreshSignal]);

  // Smart auto-refresh with Live (Auto) rate-limit adaptation, background throttling & idle pause
  useEffect(() => {
    if (column.paused || column.refreshIntervalSec === 0) {
      setEffectiveIntervalSec(0);
      return;
    }

    let timer: ReturnType<typeof setTimeout>;
    const computeNextSec = () => {
      const isLiveAuto = column.refreshIntervalSec === -1;
      const baseSec = isLiveAuto
        ? xClient.getAdaptiveIntervalSec(column.type, countActiveInSameBucket(column.type))
        : column.refreshIntervalSec;
      const hiddenMultiplier = document.hidden && settings.slowInBackground ? 4 : 1;
      // Live (Auto) already dynamically protects against 429; fixed polling applies 1.5x saver multiplier
      const saverMultiplier = !isLiveAuto && settings.rateLimitSaver ? 1.5 : 1;
      return Math.max(5, Math.round(baseSec * hiddenMultiplier * saverMultiplier));
    };

    const schedule = () => {
      const nextSec = computeNextSec();
      setEffectiveIntervalSec(nextSec);
      timer = setTimeout(async () => {
        const isIdle = settings.rateLimitSaver && Date.now() - lastInteractionAt > IDLE_PAUSE_MS;
        if (!column.paused && !isIdle) {
          await fetchLatest(false);
        }
        schedule();
      }, nextSec * 1000);
    };

    schedule();
    const onVisibility = () => {
      clearTimeout(timer);
      schedule();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    column.paused,
    column.refreshIntervalSec,
    column.type,
    settings.slowInBackground,
    settings.rateLimitSaver,
    fetchLatest,
  ]);

  return {
    data: data ?? { tweets: [], pendingTweets: [], notifications: [], trends: [], loading: true, loadingMore: false },
    fetchLatest,
    loadMore,
    effectiveIntervalSec,
    recentTweetIds,
  };
}
