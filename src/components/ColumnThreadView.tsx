import React, { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, Loader2, Send } from 'lucide-react';
import type { ThreadResult, Tweet } from '../types/twitter';
import { xClient } from '../api/xClient';
import { useDeckStore } from '../store/useDeckStore';
import { useTimelineStore } from '../store/useTimelineStore';
import { formatCount } from '../utils/format';
import { getStrings } from '../i18n/strings';
import { TweetCard } from './TweetCard';

interface ColumnThreadViewProps {
  tweet: Tweet;
  depth: number;
  onBack: () => void;
  onSelectTweet: (tweet: Tweet) => void;
}

export const ColumnThreadView: React.FC<ColumnThreadViewProps> = ({
  tweet,
  depth,
  onBack,
  onSelectTweet,
}) => {
  const settings = useDeckStore((s) => s.settings);
  const currentUser = useDeckStore((s) => s.currentUser);
  const pushToast = useDeckStore((s) => s.pushToast);
  const byColumn = useTimelineStore((s) => s.byColumn);
  const t = getStrings(settings.language);

  const [thread, setThread] = useState<ThreadResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const targetId = tweet.retweetedStatusId ?? tweet.id;
  const tweetUrl = `https://x.com/${tweet.user.screenName}/status/${targetId}`;

  // Sync live mutations (like/repost/bookmark) from timeline store onto focal tweet
  const liveFocalFromStore = (() => {
    for (const col of Object.values(byColumn)) {
      const found = col.tweets.find((x) => x.id === targetId || x.retweetedStatusId === targetId);
      if (found) return found;
    }
    return null;
  })();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setReplyText('');
    xClient
      .fetchThread(targetId)
      .then((res) => {
        if (!cancelled) setThread(res);
      })
      .catch(() => {
        if (!cancelled) {
          setThread({ ancestors: [], focalTweet: tweet, replies: [] });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [targetId, tweet]);

  const baseFocal = thread?.focalTweet ?? tweet;
  const focalTweet: Tweet = liveFocalFromStore
    ? {
        ...baseFocal,
        liked: liveFocalFromStore.liked,
        likeCount: liveFocalFromStore.likeCount,
        retweeted: liveFocalFromStore.retweeted,
        retweetCount: liveFocalFromStore.retweetCount,
        bookmarked: liveFocalFromStore.bookmarked,
        bookmarkCount: liveFocalFromStore.bookmarkCount ?? baseFocal.bookmarkCount,
      }
    : baseFocal;

  const handleQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || sending) return;
    setSending(true);
    try {
      const created = await xClient.createTweet({
        text: replyText.trim(),
        replyToId: targetId,
      });
      setReplyText('');
      if (created) {
        setThread((prev) =>
          prev
            ? { ...prev, replies: [created, ...prev.replies] }
            : { ancestors: [], focalTweet, replies: [created] }
        );
      }
      pushToast('Reply sent!', 'success');
    } catch {
      pushToast('Failed to send reply', 'error');
    } finally {
      setSending(false);
    }
  };

  const fullDate = (() => {
    const d = new Date(focalTweet.createdAt);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString(settings.language === 'pt-BR' ? 'pt-BR' : 'en-US', {
      hour: 'numeric',
      minute: '2-digit',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  })();

  return (
    <div className="flex flex-col flex-1 min-h-0 od-slide-in-right">
      {/* In-column Thread Navigation Header */}
      <div
        className="px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
      >
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 px-2 py-1 -ml-1 rounded-lg text-xs font-semibold hover:bg-white/10 transition-colors cursor-pointer"
          style={{ color: 'var(--od-text)' }}
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{depth > 1 ? t.backToTimeline : t.postDetail}</span>
        </button>

        <a
          href={tweetUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
          style={{ color: 'var(--od-text-secondary)' }}
          title={t.openOnX}
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Scrollable Thread Content */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {/* Ancestors with X-style thread line */}
        {thread?.ancestors.map((anc) => (
          <TweetCard
            key={anc.id}
            tweet={anc}
            compact
            showThreadLine
            onClickTweet={onSelectTweet}
          />
        ))}

        {/* Focal Tweet */}
        <div
          className="border-b"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-active)' }}
        >
          <TweetCard tweet={focalTweet} isFocal onClickTweet={onSelectTweet} />

          {/* Detailed Timestamp & X-style Metrics Strip */}
          <div className="px-3.5 pb-3 -mt-1 space-y-2">
            <div className="flex items-center gap-1.5 text-[11.5px]" style={{ color: 'var(--od-text-muted)' }}>
              <span>{fullDate}</span>
              {focalTweet.viewsCount != null && focalTweet.viewsCount > 0 && (
                <>
                  <span>·</span>
                  <span>
                    <strong style={{ color: 'var(--od-text)' }}>{formatCount(focalTweet.viewsCount)}</strong>{' '}
                    {t.views}
                  </span>
                </>
              )}
            </div>

            {(focalTweet.retweetCount > 0 ||
              focalTweet.quoteCount > 0 ||
              focalTweet.likeCount > 0 ||
              (focalTweet.bookmarkCount ?? 0) > 0) && (
              <div
                className="flex flex-wrap items-center gap-x-3.5 gap-y-1 pt-2 border-t text-[11.5px]"
                style={{ borderColor: 'var(--od-border)', color: 'var(--od-text-muted)' }}
              >
                {focalTweet.retweetCount > 0 && (
                  <span>
                    <strong style={{ color: 'var(--od-text)' }}>{formatCount(focalTweet.retweetCount)}</strong>{' '}
                    Reposts
                  </span>
                )}
                {focalTweet.quoteCount > 0 && (
                  <span>
                    <strong style={{ color: 'var(--od-text)' }}>{formatCount(focalTweet.quoteCount)}</strong>{' '}
                    Quotes
                  </span>
                )}
                {focalTweet.likeCount > 0 && (
                  <span>
                    <strong style={{ color: 'var(--od-text)' }}>{formatCount(focalTweet.likeCount)}</strong>{' '}
                    Likes
                  </span>
                )}
                {focalTweet.bookmarkCount != null && focalTweet.bookmarkCount > 0 && (
                  <span>
                    <strong style={{ color: 'var(--od-text)' }}>{formatCount(focalTweet.bookmarkCount)}</strong>{' '}
                    Bookmarks
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Inline Quick Reply (X style) */}
        <form
          onSubmit={(e) => void handleQuickReply(e)}
          className="px-3.5 py-3 border-b flex items-start gap-2.5"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
        >
          {currentUser?.avatarUrl && (
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.name}
              className="w-8 h-8 rounded-full object-cover shrink-0 mt-0.5 ring-1 ring-white/10"
            />
          )}
          <div className="flex-1 min-w-0 space-y-2">
            <textarea
              rows={2}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleQuickReply(e);
                }
              }}
              placeholder={`${t.replyingTo} @${focalTweet.user.screenName}...`}
              className="w-full px-2.5 py-1.5 rounded-xl border bg-transparent outline-none text-xs resize-none focus:border-sky-500/70 transition-colors"
              style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!replyText.trim() || sending}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-45 hover:brightness-110 transition-all"
                style={{ backgroundColor: 'var(--od-accent)' }}
              >
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                {t.replyAction}
              </button>
            </div>
          </div>
        </form>

        {/* Replies Section */}
        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--od-accent)' }} />
          </div>
        ) : thread && thread.replies.length > 0 ? (
          <div>
            <div
              className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider border-b"
              style={{ color: 'var(--od-text-muted)', borderColor: 'var(--od-border)' }}
            >
              {t.repliesHeading(thread.replies.length)}
            </div>
            {thread.replies.map((reply) => (
              <TweetCard key={reply.id} tweet={reply} onClickTweet={onSelectTweet} />
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-xs" style={{ color: 'var(--od-text-muted)' }}>
            {t.noRepliesYet}
          </div>
        )}
      </div>
    </div>
  );
};
