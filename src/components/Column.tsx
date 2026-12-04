import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  ArrowUp,
  AtSign,
  Bell,
  BellRing,
  Bookmark,
  Compass,
  Copy,
  Flame,
  GripVertical,
  Hash,
  Home,
  Info,
  List,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  User as UserIcon,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type { ColumnConfig, SearchProduct } from '../types/deck';
import type { Tweet } from '../types/twitter';
import { useDeckStore } from '../store/useDeckStore';
import { useTimelineStore } from '../store/useTimelineStore';
import { useColumnFeed } from '../hooks/useColumnFeed';
import { xClient } from '../api/xClient';
import { areTweetsThreaded } from '../api/parsers';
import { formatCount, hasActiveFilters, matchesColumnFilters, matchesGlobalMutes } from '../utils/format';
import { playNotificationSound, requestDesktopNotificationPermission } from '../utils/alerts';
import { getStrings } from '../i18n/strings';
import { TweetCard } from './TweetCard';
import { NotificationCard } from './NotificationCard';
import { ColumnThreadView } from './ColumnThreadView';

export function getColumnIcon(type: ColumnConfig['type']) {
  const cls = 'w-4 h-4 shrink-0';
  switch (type) {
    case 'home-following':
      return <Home className={cls} />;
    case 'home-foryou':
      return <Sparkles className={cls} />;
    case 'notifications':
      return <Bell className={cls} />;
    case 'mentions':
      return <AtSign className={cls} />;
    case 'search':
      return <Search className={cls} />;
    case 'list':
      return <List className={cls} />;
    case 'user':
      return <UserIcon className={cls} />;
    case 'bookmarks':
      return <Bookmark className={cls} />;
    case 'topic':
      return <Hash className={cls} />;
    case 'explore':
      return <Compass className={cls} />;
    case 'community':
      return <Users className={cls} />;
  }
}

interface ColumnProps {
  column: ColumnConfig;
  isOverlay?: boolean;
}

export const Column: React.FC<ColumnProps> = ({ column, isOverlay = false }) => {
  const settings = useDeckStore((s) => s.settings);
  const updateColumn = useDeckStore((s) => s.updateColumn);
  const updateColumnFilters = useDeckStore((s) => s.updateColumnFilters);
  const resetColumnFilters = useDeckStore((s) => s.resetColumnFilters);
  const resizeColumn = useDeckStore((s) => s.resizeColumn);
  const removeColumn = useDeckStore((s) => s.removeColumn);
  const duplicateColumn = useDeckStore((s) => s.duplicateColumn);
  const addColumn = useDeckStore((s) => s.addColumn);
  const openListMembers = useDeckStore((s) => s.openListMembers);
  const pushToast = useDeckStore((s) => s.pushToast);
  const flushPendingTweets = useTimelineStore((s) => s.flushPendingTweets);
  const t = getStrings(settings.language);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isScrolledDownRef = useRef(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [resizing, setResizing] = useState(false);
  const [mutedInput, setMutedInput] = useState(column.filters.mutedWords.join(', '));
  const [searchDraft, setSearchDraft] = useState(column.searchQuery ?? '');
  const [threadStack, setThreadStack] = useState<Tweet[]>([]);

  const activeThread = threadStack.length > 0 ? threadStack[threadStack.length - 1] : null;
  const openInColumnThread = useCallback((tw: Tweet) => {
    setFiltersOpen(false);
    setThreadStack((prev) => [...prev, tw]);
  }, []);
  const popInColumnThread = useCallback(() => {
    setThreadStack((prev) => prev.slice(0, -1));
  }, []);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: column.id,
    disabled: isOverlay,
  });

  const { data, fetchLatest, loadMore, effectiveIntervalSec, recentTweetIds } = useColumnFeed(
    column,
    isScrolledDownRef
  );

  const isLiveAuto = column.refreshIntervalSec === -1;
  const bucketQuota = xClient.getBucketQuota(column.type);

  const filteredTweets = useMemo(() => {
    const globalWords = settings.globalMutedWords ?? [];
    const globalUsers = settings.globalMutedUsers ?? [];
    return data.tweets.filter(
      (tw) => matchesColumnFilters(tw, column.filters) && matchesGlobalMutes(tw, globalWords, globalUsers)
    );
  }, [data.tweets, column.filters, settings.globalMutedWords, settings.globalMutedUsers]);

  const threadMeta = useMemo(() => {
    const n = filteredTweets.length;
    const connectedBelow = new Array<boolean>(n).fill(false);
    const connectedAbove = new Array<boolean>(n).fill(false);
    const hasSkippedReplies = new Array<boolean>(n).fill(false);

    for (let i = 0; i < n - 1; i++) {
      const curr = filteredTweets[i];
      const next = filteredTweets[i + 1];
      if (areTweetsThreaded(curr, next)) {
        connectedBelow[i] = true;
        connectedAbove[i + 1] = true;
        const currId = curr.retweetedStatusId ?? curr.id;
        if (next.inReplyToTweetId && next.inReplyToTweetId !== currId) {
          hasSkippedReplies[i] = true;
        }
      }
    }

    return filteredTweets.map((curr, i) => {
      let replyContextUser: Tweet['user'] | undefined;
      let threadBreakTarget: Tweet | undefined;
      if (hasSkippedReplies[i] && i + 1 < n) {
        threadBreakTarget = filteredTweets[i + 1];
      }
      if (!connectedAbove[i] && connectedBelow[i]) {
        let end = i + 1;
        while (end < n - 1 && connectedBelow[end]) {
          end++;
        }
        const replier = filteredTweets[end]?.user;
        if (replier && replier.id !== curr.user.id) {
          replyContextUser = replier;
        }
      }
      return {
        showThreadLine: connectedBelow[i],
        connectedAbove: connectedAbove[i],
        hasSkippedReplies: hasSkippedReplies[i],
        replyContextUser,
        threadBreakTarget,
      };
    });
  }, [filteredTweets]);

  const filtersActive = hasActiveFilters(column.filters);

  const isTweetColumn = column.type !== 'notifications' && column.type !== 'explore';

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    isScrolledDownRef.current = el.scrollTop > 120;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 360 && data.bottomCursor && !data.loadingMore) {
      void loadMore();
    }
  };

  const handleResizePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = column.width;
    setResizing(true);

    const onMove = (ev: PointerEvent) => {
      resizeColumn(column.id, startWidth + (ev.clientX - startX));
    };
    const onUp = () => {
      setResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const style: React.CSSProperties = {
    width: column.width,
    minWidth: column.width,
    maxWidth: column.width,
    transform: CSS.Translate.toString(transform),
    transition: resizing ? 'none' : transition,
    backgroundColor: 'var(--od-bg-column)',
    borderColor: isDragging || isOverlay ? 'var(--od-accent)' : 'var(--od-border)',
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <section
      ref={setNodeRef}
      style={style}
      className={`relative h-full flex flex-col shrink-0 rounded-2xl border overflow-hidden select-none ${
        isOverlay ? 'shadow-2xl ring-2 ring-sky-500/70 scale-[1.01]' : 'shadow-sm'
      }`}
    >
      {/* Column Header (Drag Handle) */}
      <header
        className="flex items-center gap-1.5 px-3 py-2.5 border-b shrink-0"
        style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
      >
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="p-1 -ml-1 rounded-md cursor-grab active:cursor-grabbing hover:bg-white/10 transition-colors"
          style={{ color: 'var(--od-text-muted)' }}
          title={t.dragToReorder}
          aria-label={t.dragToReorder}
        >
          <GripVertical className="w-4 h-4" />
        </button>

        <div
          {...attributes}
          {...listeners}
          className="flex items-center gap-2 min-w-0 flex-1 cursor-grab active:cursor-grabbing"
          title={t.dragToReorder}
        >
          <span style={{ color: 'var(--od-accent)' }}>{getColumnIcon(column.type)}</span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="text-[13.5px] font-semibold truncate" style={{ color: 'var(--od-text)' }}>
                {column.title}
              </h2>
              {isLiveAuto && !column.paused && (
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold tracking-wide shrink-0"
                  style={{
                    backgroundColor: 'rgba(16, 185, 129, 0.14)',
                    color: '#34d399',
                  }}
                  title={`${t.liveAuto} · ~${effectiveIntervalSec}${t.seconds}${
                    bucketQuota ? ` · ${bucketQuota.remaining}/${bucketQuota.limit} ${t.quotaRemaining}` : ''
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 od-live-dot" />
                  {t.liveAutoBadge}
                </span>
              )}
            </div>
            {column.type === 'search' && column.searchProduct && (
              <div className="text-[10.5px] truncate" style={{ color: 'var(--od-text-muted)' }}>
                {column.searchProduct}
              </div>
            )}
          </div>
        </div>

        {/* Header actions */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => void fetchLatest(true)}
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            style={{ color: 'var(--od-text-secondary)' }}
            title={t.refresh}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${data.loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => updateColumn(column.id, { paused: !column.paused })}
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            style={{ color: column.paused ? '#f59e0b' : 'var(--od-text-secondary)' }}
            title={column.paused ? t.resumeColumn : t.pauseColumn}
          >
            {column.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            className="relative p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            style={{ color: filtersOpen || filtersActive ? 'var(--od-accent)' : 'var(--od-text-secondary)' }}
            title={t.filters}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {filtersActive && (
              <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-sky-400" />
            )}
          </button>
        </div>
      </header>

      {/* Expandable Column Settings & Filters Panel */}
      {filtersOpen && !activeThread && (
        <div
          className="px-3.5 py-3 border-b text-xs space-y-3 shrink-0"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
        >
          {/* Search query editor for search columns */}
          {column.type === 'search' && (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!searchDraft.trim()) return;
                updateColumn(column.id, {
                  searchQuery: searchDraft.trim(),
                  title: searchDraft.trim(),
                });
              }}
            >
              <div className="flex gap-1.5">
                <input
                  value={searchDraft}
                  onChange={(e) => setSearchDraft(e.target.value)}
                  placeholder="Query..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg border bg-transparent outline-none text-xs"
                  style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-lg font-medium text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--od-accent)' }}
                >
                  OK
                </button>
              </div>
              <div className="flex gap-1">
                {(['Latest', 'Top', 'Media', 'People'] as SearchProduct[]).map((prod) => (
                  <button
                    key={prod}
                    type="button"
                    onClick={() => updateColumn(column.id, { searchProduct: prod })}
                    className="flex-1 py-1 rounded-md text-[11px] font-medium cursor-pointer border"
                    style={{
                      borderColor: column.searchProduct === prod ? 'var(--od-accent)' : 'var(--od-border)',
                      backgroundColor: column.searchProduct === prod ? 'var(--od-bg-active)' : 'transparent',
                      color: column.searchProduct === prod ? 'var(--od-accent)' : 'var(--od-text-secondary)',
                    }}
                  >
                    {prod}
                  </button>
                ))}
              </div>
            </form>
          )}

          {/* Tweet Filters */}
          {isTweetColumn && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['hideRetweets', t.hideRetweets],
                    ['hideReplies', t.hideReplies],
                    ['mediaOnly', t.mediaOnly],
                    ['verifiedOnly', t.verifiedOnly],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-1.5 cursor-pointer py-1 px-2 rounded-lg hover:bg-white/5"
                    style={{ color: 'var(--od-text-secondary)' }}
                  >
                    <input
                      type="checkbox"
                      checked={column.filters[key]}
                      onChange={(e) => updateColumnFilters(column.id, { [key]: e.target.checked })}
                      className="accent-sky-500 rounded"
                    />
                    <span className="truncate">{label}</span>
                  </label>
                ))}
              </div>

              <input
                value={mutedInput}
                onChange={(e) => {
                  setMutedInput(e.target.value);
                  const words = e.target.value
                    .split(',')
                    .map((w) => w.trim().toLowerCase())
                    .filter(Boolean);
                  updateColumnFilters(column.id, { mutedWords: words });
                }}
                placeholder={t.mutedWordsPlaceholder}
                className="w-full px-2.5 py-1.5 rounded-lg border bg-transparent outline-none text-xs"
                style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
              />

              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--od-text-secondary)' }}>{t.minLikes}:</span>
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={column.filters.minLikes}
                  onChange={(e) => updateColumnFilters(column.id, { minLikes: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-20 px-2 py-1 rounded-lg border bg-transparent text-right outline-none"
                  style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
                />
              </div>
            </div>
          )}

          {/* Refresh Interval & Width Presets */}
          <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--od-border)' }}>
            <div className="flex items-center justify-between gap-2">
              <span style={{ color: 'var(--od-text-secondary)' }}>{t.refreshInterval}</span>
              <select
                value={column.refreshIntervalSec}
                onChange={(e) => updateColumn(column.id, { refreshIntervalSec: Number(e.target.value) })}
                className="px-2 py-1 rounded-lg border text-xs outline-none cursor-pointer"
                style={{
                  borderColor: isLiveAuto ? 'rgba(16, 185, 129, 0.5)' : 'var(--od-border-strong)',
                  backgroundColor: 'var(--od-bg-column)',
                  color: 'var(--od-text)',
                }}
              >
                <option value={-1}>{t.liveAuto}</option>
                <option value={0}>{t.manualOnly}</option>
                <option value={5}>5{t.seconds}</option>
                <option value={10}>10{t.seconds}</option>
                <option value={15}>15{t.seconds}</option>
                <option value={20}>20{t.seconds}</option>
                <option value={30}>30{t.seconds}</option>
                <option value={45}>45{t.seconds}</option>
                <option value={60}>60{t.seconds}</option>
                <option value={90}>90{t.seconds}</option>
                <option value={180}>180{t.seconds}</option>
              </select>
            </div>

            {isLiveAuto && (
              <div
                className="p-2.5 rounded-xl border text-[11px] leading-relaxed space-y-1"
                style={{
                  borderColor: 'rgba(16, 185, 129, 0.28)',
                  backgroundColor: 'rgba(16, 185, 129, 0.08)',
                  color: 'var(--od-text-secondary)',
                }}
              >
                <div className="flex items-center justify-between gap-2 font-medium text-emerald-400">
                  <span className="flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    {t.activeCadence}: ~{effectiveIntervalSec}
                    {t.seconds}
                  </span>
                  {bucketQuota && (
                    <span className="text-[10.5px] opacity-85 tabular-nums">
                      {bucketQuota.remaining}/{bucketQuota.limit} {t.quotaRemaining}
                    </span>
                  )}
                </div>
                <p className="opacity-90">{t.liveAutoDesc}</p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span style={{ color: 'var(--od-text-secondary)' }}>
              {t.columnWidth} ({column.width}px)
            </span>
            <div className="flex gap-1">
              {[
                ['S', 320],
                ['M', 380],
                ['L', 460],
                ['XL', 560],
              ].map(([label, w]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => resizeColumn(column.id, Number(w))}
                  className="px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer"
                  style={{
                    borderColor: Math.abs(column.width - Number(w)) < 15 ? 'var(--od-accent)' : 'var(--od-border)',
                    color: Math.abs(column.width - Number(w)) < 15 ? 'var(--od-accent)' : 'var(--od-text-secondary)',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Per-column Alerts & List Member Manager (#221, #381, #548, #533) */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--od-border)' }}>
            <button
              type="button"
              onClick={() => {
                const next = !column.soundAlert;
                updateColumn(column.id, { soundAlert: next });
                if (next) playNotificationSound(settings.soundPreset);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer"
              style={{
                borderColor: column.soundAlert ? 'var(--od-accent)' : 'var(--od-border)',
                backgroundColor: column.soundAlert ? 'var(--od-bg-active)' : 'transparent',
                color: column.soundAlert ? 'var(--od-accent)' : 'var(--od-text-secondary)',
              }}
            >
              <Volume2 className="w-3.5 h-3.5" />
              {t.soundAlert}
            </button>

            <button
              type="button"
              onClick={async () => {
                if (column.desktopNotify) {
                  updateColumn(column.id, { desktopNotify: false });
                  return;
                }
                const granted = await requestDesktopNotificationPermission();
                if (granted) {
                  updateColumn(column.id, { desktopNotify: true });
                  pushToast('Desktop notifications enabled for this column', 'success');
                } else {
                  pushToast('Notification permission denied in browser', 'error');
                }
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer"
              style={{
                borderColor: column.desktopNotify ? 'var(--od-accent)' : 'var(--od-border)',
                backgroundColor: column.desktopNotify ? 'var(--od-bg-active)' : 'transparent',
                color: column.desktopNotify ? 'var(--od-accent)' : 'var(--od-text-secondary)',
              }}
            >
              <BellRing className="w-3.5 h-3.5" />
              {t.desktopNotify}
            </button>

            {column.type === 'list' && column.listId && (
              <button
                type="button"
                onClick={() =>
                  openListMembers({
                    listId: column.listId!,
                    listName: column.listName || column.title,
                  })
                }
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer hover:bg-white/5"
                style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
              >
                <Users className="w-3.5 h-3.5" style={{ color: 'var(--od-accent)' }} />
                {t.listMembers}
              </button>
            )}
          </div>

          {/* Column Footer Actions */}
          <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--od-border)' }}>
            <div className="flex items-center gap-1.5">
              {filtersActive && (
                <button
                  type="button"
                  onClick={() => {
                    resetColumnFilters(column.id);
                    setMutedInput('');
                  }}
                  className="px-2 py-1 rounded-lg text-[11px] hover:bg-white/10 cursor-pointer"
                  style={{ color: 'var(--od-accent)' }}
                >
                  {t.clearFilters}
                </button>
              )}
              <button
                type="button"
                onClick={() => duplicateColumn(column.id)}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] hover:bg-white/10 cursor-pointer"
                style={{ color: 'var(--od-text-secondary)' }}
              >
                <Copy className="w-3 h-3" />
                {t.duplicateColumn}
              </button>
            </div>
            <button
              type="button"
              onClick={() => removeColumn(column.id)}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-red-400 hover:bg-red-500/10 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              {t.removeColumn}
            </button>
          </div>
        </div>
      )}

      {/* Pending new tweets pill */}
      {!activeThread && data.pendingTweets.length > 0 && (
        <div className="absolute top-13 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={() => {
              flushPendingTweets(column.id);
              scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-white shadow-lg cursor-pointer transition-transform hover:scale-105"
            style={{ backgroundColor: 'var(--od-accent)' }}
          >
            <ArrowUp className="w-3.5 h-3.5" />
            {t.newPostsBanner(data.pendingTweets.length)}
          </button>
        </div>
      )}

      {/* Inline error notice */}
      {!activeThread && data.error && (
        <div
          className="px-3 py-2.5 border-b flex items-start gap-2 text-xs shrink-0"
          style={{
            borderColor: 'rgba(239, 68, 68, 0.3)',
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            color: '#fca5a5',
          }}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
          <div className="flex-1 min-w-0">
            <div className="font-medium text-red-300">{data.error.message}</div>
            <button
              type="button"
              onClick={() => void fetchLatest(true)}
              className="mt-1 text-[11px] underline text-red-200 cursor-pointer"
            >
              {t.retryConnection}
            </button>
          </div>
          <button
            type="button"
            onClick={() => useTimelineStore.getState().setColumnState(column.id, { error: undefined })}
            className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Column Body Container (keeps timeline scrollTop intact behind in-column thread overlay) */}
      <div className="flex-1 relative min-h-0 overflow-hidden">
        {/* Scrollable Timeline Body */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="h-full overflow-y-auto overflow-x-hidden relative"
        >
          {/* Notifications column */}
          {column.type === 'notifications' && (
            <div>
              {data.notifications.length === 0 && !data.loading ? (
                <div className="p-8 text-center text-xs" style={{ color: 'var(--od-text-muted)' }}>
                  {t.noPosts}
                </div>
              ) : (
                data.notifications.map((item) => (
                  <NotificationCard key={item.id} item={item} onOpenThread={openInColumnThread} />
                ))
              )}
            </div>
          )}

          {/* Explore / Trends column */}
          {column.type === 'explore' && (
            <div className="divide-y" style={{ borderColor: 'var(--od-border)' }}>
              {data.trends.length === 0 && !data.loading ? (
                <div className="p-8 text-center text-xs" style={{ color: 'var(--od-text-muted)' }}>
                  {t.noPosts}
                </div>
              ) : (
                data.trends.map((trend, idx) => (
                  <button
                    key={`${trend.name}-${idx}`}
                    type="button"
                    onClick={() => {
                      addColumn({
                        type: 'search',
                        title: trend.name,
                        searchQuery: trend.name,
                        searchProduct: 'Latest',
                      });
                    }}
                    className="w-full px-4 py-3 text-left transition-colors cursor-pointer flex items-start justify-between gap-2"
                    style={{ borderColor: 'var(--od-border)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--od-bg-hover)')}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '')}
                  >
                    <div className="min-w-0">
                      {trend.category && (
                        <div className="text-[11px]" style={{ color: 'var(--od-text-muted)' }}>
                          {trend.category}
                        </div>
                      )}
                      <div className="text-sm font-semibold truncate mt-0.5" style={{ color: 'var(--od-text)' }}>
                        {trend.name}
                      </div>
                      {trend.tweetVolume && (
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--od-text-muted)' }}>
                          {formatCount(trend.tweetVolume)} posts
                        </div>
                      )}
                    </div>
                    <Flame className="w-4 h-4 shrink-0 mt-1 opacity-60" style={{ color: 'var(--od-accent)' }} />
                  </button>
                ))
              )}
            </div>
          )}

          {/* Tweet Column (native block flow — zero overlap or height gaps) */}
          {isTweetColumn && (
            <>
              {data.loading && data.tweets.length === 0 ? (
                <div className="p-10 flex flex-col items-center justify-center gap-2 text-xs" style={{ color: 'var(--od-text-muted)' }}>
                  <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--od-accent)' }} />
                  <span>{t.loading}</span>
                </div>
              ) : filteredTweets.length === 0 ? (
                <div className="p-8 text-center text-xs space-y-2" style={{ color: 'var(--od-text-muted)' }}>
                  <p>{data.tweets.length > 0 && filtersActive ? t.noFilteredPosts : t.noPosts}</p>
                  {filtersActive && (
                    <button
                      type="button"
                      onClick={() => {
                        resetColumnFilters(column.id);
                        setMutedInput('');
                      }}
                      className="px-3 py-1 rounded-lg font-medium cursor-pointer"
                      style={{ backgroundColor: 'var(--od-bg-active)', color: 'var(--od-accent)' }}
                    >
                      {t.clearFilters}
                    </button>
                  )}
                </div>
              ) : (
                <div>
                  {filteredTweets.map((tweet, idx) => {
                    const meta = threadMeta[idx];
                    return (
                      <TweetCard
                        key={tweet.id}
                        tweet={tweet}
                        onClickTweet={openInColumnThread}
                        isNew={recentTweetIds.has(tweet.id)}
                        showThreadLine={meta?.showThreadLine}
                        connectedAbove={meta?.connectedAbove}
                        hasSkippedReplies={meta?.hasSkippedReplies}
                        replyContextUser={meta?.replyContextUser}
                        onClickThreadBreak={
                          meta?.threadBreakTarget
                            ? () => openInColumnThread(meta.threadBreakTarget!)
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              )}

              {/* Load more button */}
              {data.bottomCursor && filteredTweets.length > 0 && (
                <div className="p-3 flex justify-center">
                  <button
                    type="button"
                    disabled={data.loadingMore}
                    onClick={() => void loadMore()}
                    className="px-4 py-1.5 rounded-xl text-xs font-medium border cursor-pointer transition-colors hover:bg-white/5 disabled:opacity-50 flex items-center gap-1.5"
                    style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text-secondary)' }}
                  >
                    {data.loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {t.loadMore}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Classic TweetDeck In-Column Tweet Detail & Replies Overlay */}
        {activeThread && (
          <div
            className="absolute inset-0 z-20 flex flex-col"
            style={{ backgroundColor: 'var(--od-bg-column)' }}
          >
            <ColumnThreadView
              tweet={activeThread}
              depth={threadStack.length}
              onBack={popInColumnThread}
              onSelectTweet={openInColumnThread}
            />
          </div>
        )}
      </div>

      {/* Right-edge Resize Handle */}
      {!isOverlay && (
        <div
          onPointerDown={handleResizePointerDown}
          title={t.dragToResize}
          className={`absolute top-0 right-0 w-1.5 h-full cursor-col-resize z-20 transition-colors ${
            resizing ? 'bg-sky-500/70' : 'hover:bg-sky-500/40'
          }`}
        />
      )}
    </section>
  );
};
