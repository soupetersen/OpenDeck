import { useCallback, useEffect, useRef } from 'react';
import type { ColumnConfig } from '../types/deck';
import type { ApiErrorDetail } from '../types/twitter';
import { xClient, XApiError } from '../api/xClient';
import { useDeckStore } from '../store/useDeckStore';
import { useTimelineStore } from '../store/useTimelineStore';

function toErrorDetail(err: unknown): ApiErrorDetail {
  if (err instanceof XApiError) return err.detail;
  return {
    code: 'api_error',
    message: err instanceof Error ? err.message : String(err),
  };
}

export function useColumnFeed(column: ColumnConfig, isScrolledDownRef: React.RefObject<boolean>) {
  const settings = useDeckStore((s) => s.settings);
  const refreshSignal = useDeckStore((s) => s.refreshSignal);
  const data = useTimelineStore((s) => s.byColumn[column.id]);
  const setColumnState = useTimelineStore((s) => s.setColumnState);
  const mergeNewTweets = useTimelineStore((s) => s.mergeNewTweets);
  const appendOlderTweets = useTimelineStore((s) => s.appendOlderTweets);
  const fetchingRef = useRef(false);

  const fetchLatest = useCallback(
    async (isManual = false) => {
      if (fetchingRef.current) return;
      fetchingRef.current = true;
      setColumnState(column.id, { loading: true, error: undefined });

      try {
        if (column.type === 'notifications') {
          const page = await xClient.fetchNotifications();
          setColumnState(column.id, {
            notifications: page.items,
            topCursor: page.topCursor,
            bottomCursor: page.bottomCursor,
            loading: false,
            error: undefined,
            lastUpdatedAt: Date.now(),
          });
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
          const bufferPending = !isManual && Boolean(isScrolledDownRef.current);
          mergeNewTweets(column.id, page.items, bufferPending, page.topCursor, page.bottomCursor);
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
      column.topicId,
      column.searchQuery,
      column.searchProduct,
      column.listId,
      column.userId,
      column.username,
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

  // Smart auto-refresh with background tab throttling (4x slower when hidden)
  useEffect(() => {
    if (column.paused || column.refreshIntervalSec <= 0) return;

    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const hiddenMultiplier = document.hidden && settings.slowInBackground ? 4 : 1;
      const ms = column.refreshIntervalSec * 1000 * hiddenMultiplier;
      timer = setTimeout(async () => {
        if (!column.paused) {
          await fetchLatest(false);
        }
        schedule();
      }, ms);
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
  }, [column.paused, column.refreshIntervalSec, settings.slowInBackground, fetchLatest]);

  return {
    data: data ?? { tweets: [], pendingTweets: [], notifications: [], trends: [], loading: true, loadingMore: false },
    fetchLatest,
    loadMore,
  };
}
