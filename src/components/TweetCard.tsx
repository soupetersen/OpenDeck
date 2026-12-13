import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  BarChart2,
  Bookmark,
  Check,
  ExternalLink,
  FileText,
  Heart,
  Info,
  Languages,
  Link2,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Quote,
  Repeat2,
  Search,
  Trash2,
  Users,
  VolumeX,
} from 'lucide-react';
import type { Tweet, User } from '../types/twitter';
import { buildTweetShareUrl, formatCount, formatTimestamp, tokenizeTweetText } from '../utils/format';
import { useDeckStore } from '../store/useDeckStore';
import { useTimelineStore } from '../store/useTimelineStore';
import { xClient } from '../api/xClient';
import { getStrings } from '../i18n/strings';
import { MediaGrid } from './MediaGrid';

interface TweetCardProps {
  tweet: Tweet;
  compact?: boolean;
  isFocal?: boolean;
  isNew?: boolean;
  showThreadLine?: boolean;
  connectedAbove?: boolean;
  hasSkippedReplies?: boolean;
  replyContextUser?: User;
  onClickTweet?: (tweet: Tweet) => void;
  onClickThreadBreak?: () => void;
}

const COLLAPSE_CHAR_LIMIT = 320;
const COLLAPSE_LINE_LIMIT = 6;
const LIKE_BURST_DOTS = [
  { angle: '0deg', color: '#f43f5e' },
  { angle: '60deg', color: '#fb7185' },
  { angle: '120deg', color: '#f59e0b' },
  { angle: '180deg', color: '#ec4899' },
  { angle: '240deg', color: '#38bdf8' },
  { angle: '300deg', color: '#a855f7' },
];

export const TweetCard: React.FC<TweetCardProps> = React.memo(({
  tweet: tweetProp,
  compact = false,
  isFocal = false,
  isNew = false,
  showThreadLine = false,
  connectedAbove = false,
  hasSkippedReplies = false,
  replyContextUser,
  onClickTweet,
  onClickThreadBreak,
}) => {
  const settings = useDeckStore((s) => s.settings);
  const currentUser = useDeckStore((s) => s.currentUser);
  const openComposer = useDeckStore((s) => s.openComposer);
  const openThread = useDeckStore((s) => s.openThread);
  const openProfile = useDeckStore((s) => s.openProfile);
  const openProfileByHandle = useDeckStore((s) => s.openProfileByHandle);
  const openArticle = useDeckStore((s) => s.openArticle);
  const addColumn = useDeckStore((s) => s.addColumn);
  const muteUserGlobally = useDeckStore((s) => s.muteUserGlobally);
  const pushToast = useDeckStore((s) => s.pushToast);
  const mutateTweetGlobally = useTimelineStore((s) => s.mutateTweetGlobally);
  const removeTweetGlobally = useTimelineStore((s) => s.removeTweetGlobally);
  const targetId = tweetProp.retweetedStatusId ?? tweetProp.id;
  const tweetOverride = useTimelineStore((s) => s.tweetOverrides[targetId]);
  const tweet: Tweet = tweetOverride
    ? {
        ...tweetProp,
        ...tweetOverride,
        poll:
          tweetProp.poll?.selectedChoice != null &&
          tweetOverride.poll &&
          tweetProp.poll.totalVotes > tweetOverride.poll.totalVotes
            ? tweetProp.poll
            : tweetOverride.poll ?? tweetProp.poll,
      }
    : tweetProp;
  const t = getStrings(settings.language);

  const cardRef = useRef<HTMLElement | null>(null);
  const autoTranslatedRef = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [expanded, setExpanded] = useState(isFocal);
  const [votingChoice, setVotingChoice] = useState<number | null>(null);
  const [translation, setTranslation] = useState<{ text: string; lang: string } | null>(null);
  const [translating, setTranslating] = useState(false);
  const [likeBurstKey, setLikeBurstKey] = useState(0);
  const [repostAnimKey, setRepostAnimKey] = useState(0);
  const [bookmarkAnimKey, setBookmarkAnimKey] = useState(0);

  const tweetUrl = `https://x.com/${tweet.user.screenName}/status/${targetId}`;
  const shareUrl = buildTweetShareUrl(tweet.user.screenName, targetId, settings.linkCopyDomain);
  const isOwn = currentUser?.id === tweet.user.id;

  const uiLangPrefix = settings.language === 'pt-BR' ? 'pt' : 'en';
  const isForeign =
    Boolean(tweet.lang) &&
    tweet.lang !== 'und' &&
    tweet.lang !== 'zxx' &&
    tweet.lang !== 'qme' &&
    !tweet.lang!.toLowerCase().startsWith(uiLangPrefix);

  // Viewport auto-translation (#542)
  useEffect(() => {
    if (!settings.autoTranslate || !isForeign || !tweet.text || autoTranslatedRef.current) return;
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          if (autoTranslatedRef.current) return;
          autoTranslatedRef.current = true;
          setTranslating(true);
          xClient
            .translateTweet(targetId)
            .then((res) => {
              if (res.text) setTranslation({ text: res.text, lang: res.sourceLang });
            })
            .catch(() => {})
            .finally(() => setTranslating(false));
        }
      },
      { rootMargin: '120px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [settings.autoTranslate, isForeign, tweet.text, targetId]);

  const padClass =
    compact || settings.density === 'compact'
      ? 'px-3 py-2.5'
      : settings.density === 'spacious'
        ? 'px-4 py-4'
        : 'px-3.5 py-3';

  const isLongPost =
    !isFocal &&
    settings.collapseLongTweets &&
    (tweet.text.length > COLLAPSE_CHAR_LIMIT || tweet.text.split('\n').length > COLLAPSE_LINE_LIMIT);

  const handleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextLiked = !tweet.liked;
    if (nextLiked) setLikeBurstKey((k) => k + 1);
    mutateTweetGlobally(
      targetId,
      (item) => ({
        ...item,
        liked: nextLiked,
        likeCount: Math.max(0, item.likeCount + (nextLiked ? 1 : -1)),
      }),
      tweet
    );
    try {
      if (nextLiked) await xClient.likeTweet(targetId);
      else await xClient.unlikeTweet(targetId);
    } catch {
      mutateTweetGlobally(
        targetId,
        (item) => ({
          ...item,
          liked: !nextLiked,
          likeCount: Math.max(0, item.likeCount + (nextLiked ? -1 : 1)),
        }),
        tweet
      );
      pushToast('Failed to update like', 'error');
    }
  };

  const handleRetweet = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextRt = !tweet.retweeted;
    if (nextRt) setRepostAnimKey((k) => k + 1);
    mutateTweetGlobally(
      targetId,
      (item) => ({
        ...item,
        retweeted: nextRt,
        retweetCount: Math.max(0, item.retweetCount + (nextRt ? 1 : -1)),
      }),
      tweet
    );
    try {
      if (nextRt) await xClient.retweet(targetId);
      else await xClient.unretweet(targetId);
    } catch {
      mutateTweetGlobally(
        targetId,
        (item) => ({
          ...item,
          retweeted: !nextRt,
          retweetCount: Math.max(0, item.retweetCount + (nextRt ? -1 : 1)),
        }),
        tweet
      );
      pushToast('Failed to update repost', 'error');
    }
  };

  const handleBookmark = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextBm = !tweet.bookmarked;
    if (nextBm) setBookmarkAnimKey((k) => k + 1);
    mutateTweetGlobally(
      targetId,
      (item) => ({
        ...item,
        bookmarked: nextBm,
        bookmarkCount: item.bookmarkCount != null ? Math.max(0, item.bookmarkCount + (nextBm ? 1 : -1)) : undefined,
      }),
      tweet
    );
    try {
      if (nextBm) await xClient.bookmarkTweet(targetId);
      else await xClient.unbookmarkTweet(targetId);
    } catch {
      mutateTweetGlobally(
        targetId,
        (item) => ({
          ...item,
          bookmarked: !nextBm,
          bookmarkCount: item.bookmarkCount != null ? Math.max(0, item.bookmarkCount + (nextBm ? -1 : 1)) : undefined,
        }),
        tweet
      );
      pushToast('Failed to update bookmark', 'error');
    }
  };

  const handleVotePoll = async (choiceIndex: number) => {
    const currentPoll = tweet.poll;
    if (!currentPoll || currentPoll.isFinal || currentPoll.selectedChoice != null || votingChoice != null) return;
    setVotingChoice(choiceIndex);

    // Instant optimistic UI feedback across columns, thread views, and modals
    const optimisticChoices = currentPoll.choices.map((c) =>
      c.index === choiceIndex ? { ...c, votes: c.votes + 1 } : c
    );
    const optimisticPoll = {
      ...currentPoll,
      choices: optimisticChoices,
      totalVotes: optimisticChoices.reduce((sum, c) => sum + c.votes, 0),
      selectedChoice: choiceIndex,
    };
    mutateTweetGlobally(targetId, (item) => ({ ...item, poll: optimisticPoll }), tweet);

    try {
      const serverPoll = await xClient.votePoll(targetId, currentPoll.cardUri, currentPoll.cardName, choiceIndex);
      if (serverPoll) {
        mutateTweetGlobally(targetId, (item) => ({ ...item, poll: serverPoll }), tweet);
      }
      pushToast(t.pollVoted, 'success');
    } catch (err) {
      // Revert optimistic vote on failure
      mutateTweetGlobally(targetId, (item) => ({ ...item, poll: currentPoll }), tweet);
      pushToast(err instanceof Error ? err.message : 'Failed to vote in poll', 'error');
    } finally {
      setVotingChoice(null);
    }
  };

  const handleDelete = async () => {
    setMenuOpen(false);
    try {
      await xClient.deleteTweet(targetId);
      removeTweetGlobally(targetId);
      pushToast('Post deleted', 'success');
    } catch {
      pushToast('Failed to delete post', 'error');
    }
  };

  const handleTranslate = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (translation) {
      setTranslation(null);
      return;
    }
    setTranslating(true);
    try {
      const res = await xClient.translateTweet(targetId);
      setTranslation({ text: res.text, lang: res.sourceLang });
    } catch {
      pushToast('Could not translate this post', 'error');
    } finally {
      setTranslating(false);
    }
  };

  const segments = tokenizeTweetText(tweet);
  const showPollResults = Boolean(tweet.poll && (tweet.poll.isFinal || tweet.poll.selectedChoice != null));

  const focalDate = isFocal
    ? (() => {
        const d = new Date(tweet.createdAt);
        if (Number.isNaN(d.getTime())) return '';
        const locale = settings.language === 'pt-BR' ? 'pt-BR' : 'en-US';
        const timeStr = d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
        const dateStr = d.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' });
        return `${timeStr} · ${dateStr}`;
      })()
    : '';

  const overflowMenu = (
    <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setMenuOpen((o) => !o)}
        className="p-1.5 -mr-1 rounded-full opacity-65 hover:opacity-100 hover:bg-white/10 transition-colors cursor-pointer"
        style={{ color: 'var(--od-text-secondary)' }}
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {menuOpen && (
        <div
          className="absolute right-0 top-8 z-30 w-52 rounded-xl border shadow-xl py-1 text-xs"
          style={{
            backgroundColor: 'var(--od-bg-elevated)',
            borderColor: 'var(--od-border-strong)',
            color: 'var(--od-text)',
          }}
        >
          <button
            type="button"
            className="w-full px-3 py-2 flex items-center gap-2 hover:bg-white/5 cursor-pointer text-left"
            onClick={() => {
              navigator.clipboard?.writeText(shareUrl);
              pushToast(`${t.copied} (${settings.linkCopyDomain})`, 'success');
              setMenuOpen(false);
            }}
          >
            <Link2 className="w-3.5 h-3.5" />
            {t.copyLink}
          </button>
          <a
            href={tweetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full px-3 py-2 flex items-center gap-2 hover:bg-white/5"
            onClick={() => setMenuOpen(false)}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {t.openOnX}
          </a>
          <button
            type="button"
            className="w-full px-3 py-2 flex items-center gap-2 hover:bg-white/5 cursor-pointer text-left"
            onClick={() => {
              setMenuOpen(false);
              addColumn({
                type: 'search',
                title: `Quotes · @${tweet.user.screenName}`,
                searchQuery: `quoted_tweet_id:${targetId}`,
                searchProduct: 'Latest',
              });
              pushToast('Quotes column added', 'info');
            }}
          >
            <Search className="w-3.5 h-3.5" />
            {t.viewQuotes}
          </button>
          <button
            type="button"
            className="w-full px-3 py-2 flex items-center gap-2 hover:bg-white/5 cursor-pointer text-left"
            onClick={(e) => {
              setMenuOpen(false);
              void handleTranslate(e);
            }}
          >
            <Languages className="w-3.5 h-3.5" />
            {translation ? t.showOriginal : t.translate}
          </button>
          {!isOwn && (
            <button
              type="button"
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-white/5 cursor-pointer text-left"
              style={{ color: '#f59e0b' }}
              onClick={() => {
                setMenuOpen(false);
                muteUserGlobally(tweet.user.screenName);
                pushToast(`@${tweet.user.screenName} ${t.userMuted}`, 'info');
              }}
            >
              <VolumeX className="w-3.5 h-3.5" />
              <span className="truncate">
                {t.muteUser}
                {tweet.user.screenName}
              </span>
            </button>
          )}
          {isOwn && (
            <button
              type="button"
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-red-500/10 text-red-400 cursor-pointer text-left"
              onClick={() => void handleDelete()}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t.deletePost}
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <article
      ref={cardRef}
      className={`relative border-b transition-colors select-text ${
        isFocal ? 'px-4 pt-3.5 pb-1 cursor-default' : `cursor-pointer ${padClass}`
      } ${isNew ? 'od-tweet-enter' : ''} ${showThreadLine ? 'border-b-0 !pb-0' : ''} ${
        connectedAbove && !isFocal ? '!pt-0' : ''
      }`}
      style={{
        borderColor: 'var(--od-border)',
      }}
      onMouseEnter={(e) => {
        if (!isFocal) e.currentTarget.style.backgroundColor = 'var(--od-bg-hover)';
      }}
      onMouseLeave={(e) => {
        if (!isFocal) e.currentTarget.style.backgroundColor = '';
      }}
      onClick={() => {
        if (isFocal) return;
        if (onClickTweet) onClickTweet(tweet);
        else openThread(tweet);
      }}
    >
      {/* Community badge */}
      {tweet.community && (
        <div
          className={`flex items-center gap-1.5 text-[11px] font-medium mb-1.5 ${isFocal ? '' : 'ml-7'}`}
          style={{ color: 'var(--od-accent)' }}
        >
          <Users className="w-3 h-3 shrink-0" />
          <button
            type="button"
            className="hover:underline cursor-pointer truncate"
            onClick={(e) => {
              e.stopPropagation();
              addColumn({
                type: 'community',
                title: tweet.community!.name,
                communityId: tweet.community!.id,
                communityName: tweet.community!.name,
              });
              pushToast(`Added "${tweet.community!.name}" column`, 'info');
            }}
          >
            {tweet.community.name}
          </button>
        </div>
      )}

      {/* Retweet indicator */}
      {tweet.retweetedBy && (
        <div
          className={`flex items-center gap-1.5 text-[11px] font-medium mb-2 ${isFocal ? '' : 'ml-7'}`}
          style={{ color: 'var(--od-text-muted)' }}
        >
          <Repeat2 className="w-3.5 h-3.5" style={{ color: 'var(--od-retweet)' }} />
          <button
            type="button"
            className="hover:underline cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              openProfile(tweet.retweetedBy!);
            }}
          >
            {tweet.retweetedBy.name} {t.repostedBy}
          </button>
        </div>
      )}

      {/* Reply social context indicator (explains why a parent post appeared in the timeline) */}
      {!isFocal && replyContextUser && !tweet.retweetedBy && (
        <div
          className="flex items-center gap-1.5 text-[11px] font-medium mb-1.5 ml-7"
          style={{ color: 'var(--od-text-muted)' }}
        >
          <MessageCircle className="w-3 h-3 shrink-0" style={{ color: 'var(--od-accent)' }} />
          <button
            type="button"
            className="hover:underline cursor-pointer truncate"
            onClick={(e) => {
              e.stopPropagation();
              openProfile(replyContextUser);
            }}
          >
            {replyContextUser.name} {t.repliedContext}
          </button>
        </div>
      )}

      {/* Focal X-style stacked header (full-width body below) */}
      {isFocal && (
        <div className="flex items-center justify-between gap-2.5 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              className="shrink-0 cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                openProfile(tweet.user);
              }}
            >
              <img
                src={tweet.user.avatarUrl}
                alt={tweet.user.name}
                loading="lazy"
                className="w-10 h-10 rounded-full object-cover ring-1 ring-white/10 transition-transform hover:scale-[1.03]"
              />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  className="font-bold text-[14.5px] leading-tight truncate hover:underline cursor-pointer"
                  style={{ color: 'var(--od-text)' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    openProfile(tweet.user);
                  }}
                >
                  {tweet.user.name}
                </button>
                {tweet.user.verified && (
                  <BadgeCheck
                    className="w-4 h-4 shrink-0"
                    style={{
                      color: tweet.user.verifiedType === 'Business' ? '#f59e0b' : 'var(--od-accent)',
                    }}
                  />
                )}
                {tweet.isEdited && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[10px] px-1 py-0.5 rounded shrink-0"
                    style={{ color: 'var(--od-text-muted)', backgroundColor: 'var(--od-bg-elevated)' }}
                    title={t.edited}
                  >
                    <Pencil className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
              <div className="text-[12.5px] truncate mt-0.5" style={{ color: 'var(--od-text-muted)' }}>
                @{tweet.user.screenName}
              </div>
            </div>
          </div>
          {overflowMenu}
        </div>
      )}

      <div className={isFocal ? 'block' : 'flex gap-2.5 items-stretch'}>
        {/* Avatar + optional X-style thread connector line (non-focal timeline cards) */}
        {!isFocal && (
          <div className="w-9 flex flex-col items-center shrink-0">
            {connectedAbove && (
              <div
                className="w-0.5 h-2.5 mb-1 shrink-0"
                style={{ backgroundColor: 'var(--od-border-strong)' }}
              />
            )}
            <button
              type="button"
              className={`shrink-0 cursor-pointer ${connectedAbove ? '' : 'mt-0.5'}`}
              onClick={(e) => {
                e.stopPropagation();
                openProfile(tweet.user);
              }}
            >
              <img
                src={tweet.user.avatarUrl}
                alt={tweet.user.name}
                loading="lazy"
                className="w-9 h-9 rounded-full object-cover ring-1 ring-white/10 transition-transform hover:scale-[1.03]"
              />
            </button>
            {showThreadLine && (
              <div
                className="w-0.5 flex-1 mt-1 min-h-[14px]"
                style={{ backgroundColor: 'var(--od-border-strong)' }}
              />
            )}
          </div>
        )}

        {/* Main body */}
        <div
          className={`min-w-0 flex-1 ${
            !isFocal && connectedAbove ? 'pt-2.5' : ''
          } ${!isFocal && showThreadLine ? 'pb-2.5' : ''}`}
        >
          {/* Author row (non-focal timeline cards) */}
          {!isFocal && (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  className="font-semibold text-[13.5px] truncate hover:underline cursor-pointer"
                  style={{ color: 'var(--od-text)' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    openProfile(tweet.user);
                  }}
                >
                  {tweet.user.name}
                </button>
                {tweet.user.verified && (
                  <BadgeCheck
                    className="w-3.5 h-3.5 shrink-0"
                    style={{
                      color: tweet.user.verifiedType === 'Business' ? '#f59e0b' : 'var(--od-accent)',
                    }}
                  />
                )}
                <span className="text-xs truncate" style={{ color: 'var(--od-text-muted)' }}>
                  @{tweet.user.screenName}
                </span>
                <span className="text-xs" style={{ color: 'var(--od-text-muted)' }}>·</span>
                <a
                  href={tweetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-xs shrink-0 hover:underline"
                  style={{ color: 'var(--od-text-muted)' }}
                  title={new Date(tweet.createdAt).toLocaleString()}
                >
                  {formatTimestamp(tweet.createdAt, settings.relativeTimestamps, settings.language)}
                </a>
                {tweet.isEdited && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[10px] px-1 py-0.5 rounded shrink-0"
                    style={{ color: 'var(--od-text-muted)', backgroundColor: 'var(--od-bg-elevated)' }}
                    title={t.edited}
                  >
                    <Pencil className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
              {overflowMenu}
            </div>
          )}

          {/* Replying to */}
          {tweet.inReplyToScreenName && (
            <div className="text-[11.5px] mt-0.5 mb-1" style={{ color: 'var(--od-text-muted)' }}>
              {t.replyingTo}{' '}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const handle = tweet.inReplyToScreenName!;
                  const lower = handle.toLowerCase();
                  if (tweet.user.screenName.toLowerCase() === lower) {
                    openProfile(tweet.user);
                  } else if (tweet.retweetedBy?.screenName.toLowerCase() === lower) {
                    openProfile(tweet.retweetedBy);
                  } else if (tweet.quotedTweet?.user.screenName.toLowerCase() === lower) {
                    openProfile(tweet.quotedTweet.user);
                  } else {
                    openProfileByHandle(handle);
                  }
                }}
                className="hover:underline cursor-pointer"
                style={{ color: 'var(--od-accent)' }}
              >
                @{tweet.inReplyToScreenName}
              </button>
            </div>
          )}

          {/* Post text (with collapsible Note Tweet support #497) */}
          {tweet.text && (
            <div>
              <p
                className={`od-tweet-text mt-0.5 ${isLongPost && !expanded ? 'line-clamp-6' : ''}`}
                style={{ color: 'var(--od-text)' }}
              >
                {segments.map((seg, i) => {
                  if (seg.type === 'url') {
                    return (
                      <a
                        key={i}
                        href={seg.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="hover:underline"
                        style={{ color: 'var(--od-accent)' }}
                      >
                        {seg.display}
                      </a>
                    );
                  }
                  if (seg.type === 'mention') {
                    const handle = seg.value.slice(1);
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const lower = handle.toLowerCase();
                          if (tweet.user.screenName.toLowerCase() === lower) {
                            openProfile(tweet.user);
                          } else if (tweet.retweetedBy?.screenName.toLowerCase() === lower) {
                            openProfile(tweet.retweetedBy);
                          } else if (tweet.quotedTweet?.user.screenName.toLowerCase() === lower) {
                            openProfile(tweet.quotedTweet.user);
                          } else {
                            openProfileByHandle(handle);
                          }
                        }}
                        className="hover:underline cursor-pointer"
                        style={{ color: 'var(--od-accent)' }}
                      >
                        {seg.value}
                      </button>
                    );
                  }
                  if (seg.type === 'hashtag' || seg.type === 'cashtag') {
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          addColumn({
                            type: 'search',
                            title: seg.value,
                            searchQuery: seg.value,
                            searchProduct: 'Latest',
                          });
                          pushToast(`Added search column "${seg.value}"`, 'info');
                        }}
                        className="hover:underline cursor-pointer"
                        style={{ color: 'var(--od-accent)' }}
                      >
                        {seg.value}
                      </button>
                    );
                  }
                  return <React.Fragment key={i}>{seg.value}</React.Fragment>;
                })}
              </p>
              {isLongPost && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded((v) => !v);
                  }}
                  className="mt-1 text-xs font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--od-accent)' }}
                >
                  {expanded ? t.showLess : t.showMore}
                </button>
              )}
            </div>
          )}

          {/* Translation block */}
          {translating && (
            <div className="mt-1.5 text-xs" style={{ color: 'var(--od-text-muted)' }}>
              {t.translating}
            </div>
          )}
          {translation && (
            <div
              className="mt-2 p-2.5 rounded-lg border text-xs"
              style={{
                borderColor: 'var(--od-border)',
                backgroundColor: 'var(--od-bg-elevated)',
                color: 'var(--od-text)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-1" style={{ color: 'var(--od-text-muted)' }}>
                <span className="flex items-center gap-1">
                  <Languages className="w-3 h-3" />
                  {t.translatedFrom} {translation.lang}
                </span>
                <button
                  type="button"
                  onClick={() => setTranslation(null)}
                  className="hover:underline cursor-pointer"
                  style={{ color: 'var(--od-accent)' }}
                >
                  {t.showOriginal}
                </button>
              </div>
              <p className="whitespace-pre-wrap">{translation.text}</p>
            </div>
          )}

          {/* Interactive Poll */}
          {tweet.poll && (
            <div
              className="mt-2.5 space-y-1.5 rounded-xl border p-2.5"
              style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
              onClick={(e) => e.stopPropagation()}
            >
              {tweet.poll.choices.map((choice) => {
                const total = Math.max(1, tweet.poll!.totalVotes);
                const pct = Math.round((choice.votes / total) * 100);
                const isSelected = tweet.poll!.selectedChoice === choice.index;

                if (showPollResults) {
                  return (
                    <div
                      key={choice.index}
                      className="relative overflow-hidden rounded-lg border px-2.5 py-1.5 text-xs flex items-center justify-between gap-2"
                      style={{ borderColor: isSelected ? 'var(--od-accent)' : 'var(--od-border)' }}
                    >
                      <div
                        className="absolute inset-y-0 left-0 transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: isSelected ? 'rgba(14, 165, 233, 0.25)' : 'rgba(148, 163, 184, 0.14)',
                        }}
                      />
                      <span className="relative z-10 flex items-center gap-1.5 font-medium" style={{ color: 'var(--od-text)' }}>
                        {isSelected && <Check className="w-3.5 h-3.5" style={{ color: 'var(--od-accent)' }} />}
                        {choice.label}
                      </span>
                      <span className="relative z-10 font-semibold tabular-nums" style={{ color: 'var(--od-text)' }}>
                        {pct}%
                      </span>
                    </div>
                  );
                }

                return (
                  <button
                    key={choice.index}
                    type="button"
                    disabled={votingChoice != null}
                    onClick={() => void handleVotePoll(choice.index)}
                    className="w-full rounded-lg border px-3 py-1.5 text-xs font-medium text-center transition-colors hover:bg-sky-500/10 cursor-pointer disabled:opacity-60"
                    style={{ borderColor: 'var(--od-accent)', color: 'var(--od-accent)' }}
                  >
                    {choice.label}
                  </button>
                );
              })}

              <div className="flex items-center justify-between pt-1 text-[11px]" style={{ color: 'var(--od-text-muted)' }}>
                <span>{t.pollVotes(tweet.poll.totalVotes)}</span>
                {tweet.poll.isFinal && <span>{t.pollFinal}</span>}
              </div>
            </div>
          )}

          {/* X Article Card */}
          {tweet.article && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openArticle(tweet.article!);
              }}
              className="mt-2.5 w-full text-left rounded-xl border overflow-hidden hover:opacity-95 transition-opacity cursor-pointer"
              style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
            >
              {tweet.article.coverImageUrl && (
                <img
                  src={tweet.article.coverImageUrl}
                  alt={tweet.article.title}
                  loading="lazy"
                  className="w-full max-h-44 object-cover border-b"
                  style={{ borderColor: 'var(--od-border)' }}
                />
              )}
              <div className="p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--od-accent)' }}>
                  <FileText className="w-3.5 h-3.5" />
                  {t.articleBadge}
                </div>
                <div className="text-sm font-bold mt-1 leading-snug" style={{ color: 'var(--od-text)' }}>
                  {tweet.article.title}
                </div>
                {tweet.article.previewText && (
                  <div className="text-xs line-clamp-2 mt-1" style={{ color: 'var(--od-text-secondary)' }}>
                    {tweet.article.previewText}
                  </div>
                )}
                <div className="mt-2 text-xs font-medium" style={{ color: 'var(--od-accent)' }}>
                  {t.readArticle} →
                </div>
              </div>
            </button>
          )}

          {/* Media */}
          <MediaGrid media={tweet.media} possiblySensitive={tweet.possiblySensitive} />

          {/* Link Card */}
          {tweet.card && !tweet.article && !tweet.poll && tweet.media.length === 0 && (
            <a
              href={tweet.card.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="mt-2.5 block rounded-xl border overflow-hidden hover:opacity-95 transition-opacity"
              style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
            >
              {tweet.card.imageUrl && (
                <img
                  src={tweet.card.imageUrl}
                  alt={tweet.card.title}
                  loading="lazy"
                  className="w-full max-h-44 object-cover border-b"
                  style={{ borderColor: 'var(--od-border)' }}
                />
              )}
              <div className="p-2.5">
                <div className="text-[11px]" style={{ color: 'var(--od-text-muted)' }}>
                  {tweet.card.domain}
                </div>
                <div className="text-xs font-semibold line-clamp-2 mt-0.5" style={{ color: 'var(--od-text)' }}>
                  {tweet.card.title}
                </div>
                {tweet.card.description && (
                  <div className="text-[11.5px] line-clamp-2 mt-0.5" style={{ color: 'var(--od-text-secondary)' }}>
                    {tweet.card.description}
                  </div>
                )}
              </div>
            </a>
          )}

          {/* Quoted Tweet */}
          {tweet.quotedTweet && (
            <div
              className="mt-2.5 rounded-xl border p-2.5 hover:bg-white/[0.03] transition-colors"
              style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
              onClick={(e) => {
                e.stopPropagation();
                if (onClickTweet) onClickTweet(tweet.quotedTweet!);
                else openThread(tweet.quotedTweet!);
              }}
            >
              <div className="flex items-center gap-1.5 text-xs mb-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openProfile(tweet.quotedTweet!.user);
                  }}
                  className="flex items-center gap-1.5 min-w-0 hover:underline cursor-pointer text-left"
                >
                  <img
                    src={tweet.quotedTweet.user.avatarUrl}
                    alt={tweet.quotedTweet.user.name}
                    className="w-4 h-4 rounded-full object-cover shrink-0"
                  />
                  <span className="font-semibold truncate" style={{ color: 'var(--od-text)' }}>
                    {tweet.quotedTweet.user.name}
                  </span>
                  <span className="truncate" style={{ color: 'var(--od-text-muted)' }}>
                    @{tweet.quotedTweet.user.screenName}
                  </span>
                </button>
              </div>
              <p className="text-xs line-clamp-4 whitespace-pre-wrap" style={{ color: 'var(--od-text-secondary)' }}>
                {tweet.quotedTweet.text}
              </p>
              {tweet.quotedTweet.media.length > 0 && (
                <MediaGrid media={tweet.quotedTweet.media} possiblySensitive={tweet.quotedTweet.possiblySensitive} />
              )}
            </div>
          )}

          {/* Community Note */}
          {tweet.communityNote && (
            <div
              className="mt-2.5 rounded-xl border p-2.5 text-xs"
              style={{
                borderColor: 'rgba(14, 165, 233, 0.35)',
                backgroundColor: 'rgba(14, 165, 233, 0.08)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-1.5 font-semibold mb-1" style={{ color: 'var(--od-accent)' }}>
                <Info className="w-3.5 h-3.5" />
                {tweet.communityNote.title}
              </div>
              <p style={{ color: 'var(--od-text-secondary)' }}>{tweet.communityNote.text}</p>
            </div>
          )}

          {/* Focal Post Timestamp · Views & Metrics Strip (X-native order, cleanly aligned to px-4) */}
          {isFocal && (
            <div className="mt-3.5">
              <div
                className="pb-3 border-b flex items-center flex-wrap gap-1.5 text-[12.5px]"
                style={{ borderColor: 'var(--od-border)', color: 'var(--od-text-muted)' }}
              >
                <a
                  href={tweetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="hover:underline"
                >
                  {focalDate}
                </a>
                {tweet.viewsCount != null && tweet.viewsCount > 0 && (
                  <>
                    <span>·</span>
                    <span>
                      <strong style={{ color: 'var(--od-text)' }}>{formatCount(tweet.viewsCount)}</strong>{' '}
                      {t.views}
                    </span>
                  </>
                )}
              </div>

              {(tweet.retweetCount > 0 ||
                tweet.quoteCount > 0 ||
                tweet.likeCount > 0 ||
                (tweet.bookmarkCount ?? 0) > 0) && (
                <div
                  className="py-2.5 border-b flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]"
                  style={{ borderColor: 'var(--od-border)', color: 'var(--od-text-muted)' }}
                >
                  {tweet.retweetCount > 0 && (
                    <span>
                      <strong style={{ color: 'var(--od-text)' }}>{formatCount(tweet.retweetCount)}</strong>{' '}
                      Reposts
                    </span>
                  )}
                  {tweet.quoteCount > 0 && (
                    <span>
                      <strong style={{ color: 'var(--od-text)' }}>{formatCount(tweet.quoteCount)}</strong>{' '}
                      Quotes
                    </span>
                  )}
                  {tweet.likeCount > 0 && (
                    <span>
                      <strong style={{ color: 'var(--od-text)' }}>{formatCount(tweet.likeCount)}</strong>{' '}
                      Likes
                    </span>
                  )}
                  {tweet.bookmarkCount != null && tweet.bookmarkCount > 0 && (
                    <span>
                      <strong style={{ color: 'var(--od-text)' }}>{formatCount(tweet.bookmarkCount)}</strong>{' '}
                      Bookmarks
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Action bar (X/Twitter tactile halos & burst animations) */}
          <div
            className={
              isFocal
                ? 'py-1.5 flex items-center justify-around'
                : 'mt-2 flex items-center justify-between gap-1 max-w-[390px]'
            }
            style={{ color: 'var(--od-text-muted)' }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openComposer({ mode: 'reply', replyTo: tweet });
              }}
              className={`group/btn flex items-center gap-0.5 text-xs hover:text-sky-400 transition-colors cursor-pointer ${
                isFocal ? '' : '-ml-1.5'
              }`}
              title={t.replyAction}
            >
              <span className={`${isFocal ? 'p-2' : 'p-1.5'} rounded-full group-hover/btn:bg-sky-500/15 transition-colors`}>
                <MessageCircle className={isFocal ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
              </span>
              {!isFocal && <span className="tabular-nums">{formatCount(tweet.replyCount)}</span>}
              {isFocal && tweet.replyCount > 0 && (
                <span className="tabular-nums">{formatCount(tweet.replyCount)}</span>
              )}
            </button>

            <button
              type="button"
              onClick={handleRetweet}
              className="group/btn flex items-center gap-0.5 text-xs hover:text-emerald-400 transition-colors cursor-pointer"
              style={{ color: tweet.retweeted ? 'var(--od-retweet)' : undefined }}
              title={t.repostAction}
            >
              <span className={`relative ${isFocal ? 'p-2' : 'p-1.5'} rounded-full group-hover/btn:bg-emerald-500/15 transition-colors`}>
                <Repeat2
                  key={repostAnimKey}
                  className={`${isFocal ? 'w-4 h-4' : 'w-3.5 h-3.5'} ${
                    repostAnimKey > 0 && tweet.retweeted ? 'od-anim-repost' : ''
                  }`}
                />
              </span>
              {!isFocal && (
                <span
                  key={`rt-${repostAnimKey}`}
                  className={`tabular-nums ${repostAnimKey > 0 ? 'od-anim-count' : ''}`}
                >
                  {formatCount(tweet.retweetCount)}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openComposer({ mode: 'quote', quoteTweet: tweet });
              }}
              className="group/btn flex items-center gap-0.5 text-xs hover:text-sky-400 transition-colors cursor-pointer"
              title={t.quoteAction}
            >
              <span className={`${isFocal ? 'p-2' : 'p-1.5'} rounded-full group-hover/btn:bg-sky-500/15 transition-colors`}>
                <Quote className={isFocal ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
              </span>
              {!isFocal && <span className="tabular-nums">{formatCount(tweet.quoteCount)}</span>}
            </button>

            <button
              type="button"
              onClick={handleLike}
              className="group/btn flex items-center gap-0.5 text-xs hover:text-rose-400 transition-colors cursor-pointer"
              style={{ color: tweet.liked ? 'var(--od-like)' : undefined }}
              title={t.likeAction}
            >
              <span className={`relative ${isFocal ? 'p-2' : 'p-1.5'} rounded-full group-hover/btn:bg-rose-500/15 transition-colors`}>
                {likeBurstKey > 0 && tweet.liked && (
                  <React.Fragment key={likeBurstKey}>
                    <span className="od-like-ring-burst" />
                    {LIKE_BURST_DOTS.map((dot) => (
                      <span
                        key={dot.angle}
                        className="od-like-dot"
                        style={
                          {
                            backgroundColor: dot.color,
                            '--od-angle': dot.angle,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                  </React.Fragment>
                )}
                <Heart
                  key={`h-${likeBurstKey}`}
                  className={`${isFocal ? 'w-4 h-4' : 'w-3.5 h-3.5'} transition-transform ${
                    tweet.liked ? 'fill-current' : ''
                  } ${likeBurstKey > 0 && tweet.liked ? 'od-anim-like' : ''}`}
                />
              </span>
              {!isFocal && (
                <span
                  key={`lk-${likeBurstKey}`}
                  className={`tabular-nums ${likeBurstKey > 0 ? 'od-anim-count' : ''}`}
                >
                  {formatCount(tweet.likeCount)}
                </span>
              )}
            </button>

            {!isFocal && settings.showViewsCount && tweet.viewsCount != null && tweet.viewsCount > 0 && (
              <span
                className="flex items-center gap-1 text-[11px] py-1 px-1 tabular-nums"
                title={t.views}
              >
                <BarChart2 className="w-3.5 h-3.5" />
                <span>{formatCount(tweet.viewsCount)}</span>
              </span>
            )}

            <button
              type="button"
              onClick={handleBookmark}
              className="group/btn flex items-center gap-0.5 text-xs hover:text-amber-400 transition-colors cursor-pointer"
              style={{ color: tweet.bookmarked ? 'var(--od-bookmark)' : undefined }}
              title={t.bookmarkAction}
            >
              <span className={`relative ${isFocal ? 'p-2' : 'p-1.5'} rounded-full group-hover/btn:bg-amber-500/15 transition-colors`}>
                <Bookmark
                  key={bookmarkAnimKey}
                  className={`${isFocal ? 'w-4 h-4' : 'w-3.5 h-3.5'} ${tweet.bookmarked ? 'fill-current' : ''} ${
                    bookmarkAnimKey > 0 && tweet.bookmarked ? 'od-anim-bookmark' : ''
                  }`}
                />
              </span>
              {!isFocal && tweet.bookmarkCount != null && tweet.bookmarkCount > 0 && (
                <span
                  key={`bm-${bookmarkAnimKey}`}
                  className={`tabular-nums ${bookmarkAnimKey > 0 ? 'od-anim-count' : ''}`}
                >
                  {formatCount(tweet.bookmarkCount)}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Dotted thread break when X omits intermediate replies between parent and reply */}
      {!isFocal && showThreadLine && hasSkippedReplies && (
        <div className="flex items-center gap-2.5 py-1">
          <div className="w-9 flex flex-col items-center justify-center gap-1 shrink-0">
            <span className="w-0.5 h-1 rounded-full" style={{ backgroundColor: 'var(--od-border-strong)' }} />
            <span className="w-0.5 h-1 rounded-full" style={{ backgroundColor: 'var(--od-border-strong)' }} />
            <span className="w-0.5 h-1 rounded-full" style={{ backgroundColor: 'var(--od-border-strong)' }} />
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onClickThreadBreak) onClickThreadBreak();
              else if (onClickTweet) onClickTweet(tweet);
              else openThread(tweet);
            }}
            className="text-[11.5px] font-medium hover:underline cursor-pointer"
            style={{ color: 'var(--od-accent)' }}
          >
            {t.viewFullThread}
          </button>
        </div>
      )}
    </article>
  );
});
TweetCard.displayName = 'TweetCard';
