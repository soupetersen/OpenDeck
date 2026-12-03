import React, { useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  ExternalLink,
  Heart,
  Info,
  Languages,
  Link2,
  MessageCircle,
  MoreHorizontal,
  Quote,
  Repeat2,
  Trash2,
} from 'lucide-react';
import type { Tweet } from '../types/twitter';
import { formatCount, formatTimestamp, tokenizeTweetText } from '../utils/format';
import { useDeckStore } from '../store/useDeckStore';
import { useTimelineStore } from '../store/useTimelineStore';
import { xClient } from '../api/xClient';
import { getStrings } from '../i18n/strings';
import { MediaGrid } from './MediaGrid';

interface TweetCardProps {
  tweet: Tweet;
  compact?: boolean;
  isFocal?: boolean;
  onClickTweet?: (tweet: Tweet) => void;
}

export const TweetCard: React.FC<TweetCardProps> = ({ tweet, compact = false, isFocal = false, onClickTweet }) => {
  const settings = useDeckStore((s) => s.settings);
  const currentUser = useDeckStore((s) => s.currentUser);
  const openComposer = useDeckStore((s) => s.openComposer);
  const openThread = useDeckStore((s) => s.openThread);
  const openProfile = useDeckStore((s) => s.openProfile);
  const addColumn = useDeckStore((s) => s.addColumn);
  const pushToast = useDeckStore((s) => s.pushToast);
  const mutateTweetGlobally = useTimelineStore((s) => s.mutateTweetGlobally);
  const removeTweetGlobally = useTimelineStore((s) => s.removeTweetGlobally);
  const t = getStrings(settings.language);

  const [menuOpen, setMenuOpen] = useState(false);
  const [translation, setTranslation] = useState<{ text: string; lang: string } | null>(null);
  const [translating, setTranslating] = useState(false);

  const targetId = tweet.retweetedStatusId ?? tweet.id;
  const tweetUrl = `https://x.com/${tweet.user.screenName}/status/${targetId}`;
  const isOwn = currentUser?.id === tweet.user.id;

  const padClass =
    compact || settings.density === 'compact'
      ? 'px-3 py-2.5'
      : settings.density === 'spacious'
        ? 'px-4 py-4'
        : 'px-3.5 py-3';

  const handleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextLiked = !tweet.liked;
    mutateTweetGlobally(targetId, (item) => ({
      ...item,
      liked: nextLiked,
      likeCount: Math.max(0, item.likeCount + (nextLiked ? 1 : -1)),
    }));
    try {
      if (nextLiked) await xClient.likeTweet(targetId);
      else await xClient.unlikeTweet(targetId);
    } catch {
      mutateTweetGlobally(targetId, (item) => ({
        ...item,
        liked: !nextLiked,
        likeCount: Math.max(0, item.likeCount + (nextLiked ? -1 : 1)),
      }));
      pushToast('Falha ao atualizar curtida', 'error');
    }
  };

  const handleRetweet = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextRt = !tweet.retweeted;
    mutateTweetGlobally(targetId, (item) => ({
      ...item,
      retweeted: nextRt,
      retweetCount: Math.max(0, item.retweetCount + (nextRt ? 1 : -1)),
    }));
    try {
      if (nextRt) await xClient.retweet(targetId);
      else await xClient.unretweet(targetId);
    } catch {
      mutateTweetGlobally(targetId, (item) => ({
        ...item,
        retweeted: !nextRt,
        retweetCount: Math.max(0, item.retweetCount + (nextRt ? -1 : 1)),
      }));
      pushToast('Falha ao atualizar repost', 'error');
    }
  };

  const handleBookmark = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextBm = !tweet.bookmarked;
    mutateTweetGlobally(targetId, (item) => ({ ...item, bookmarked: nextBm }));
    try {
      if (nextBm) await xClient.bookmarkTweet(targetId);
      else await xClient.unbookmarkTweet(targetId);
    } catch {
      mutateTweetGlobally(targetId, (item) => ({ ...item, bookmarked: !nextBm }));
      pushToast('Falha ao salvar item', 'error');
    }
  };

  const handleDelete = async () => {
    setMenuOpen(false);
    try {
      await xClient.deleteTweet(targetId);
      removeTweetGlobally(targetId);
      pushToast('Post excluído', 'success');
    } catch {
      pushToast('Falha ao excluir post', 'error');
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
      pushToast('Não foi possível traduzir este post', 'error');
    } finally {
      setTranslating(false);
    }
  };

  const segments = tokenizeTweetText(tweet);

  return (
    <article
      className={`relative border-b transition-colors cursor-pointer select-text ${padClass}`}
      style={{
        borderColor: 'var(--od-border)',
        backgroundColor: isFocal ? 'var(--od-bg-active)' : undefined,
      }}
      onMouseEnter={(e) => {
        if (!isFocal) e.currentTarget.style.backgroundColor = 'var(--od-bg-hover)';
      }}
      onMouseLeave={(e) => {
        if (!isFocal) e.currentTarget.style.backgroundColor = '';
      }}
      onClick={() => (onClickTweet ? onClickTweet(tweet) : openThread(tweet))}
    >
      {/* Retweet indicator */}
      {tweet.retweetedBy && (
        <div
          className="flex items-center gap-1.5 text-[11px] font-medium mb-1.5 ml-7"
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

      <div className="flex gap-2.5 items-start">
        {/* Avatar */}
        <button
          type="button"
          className="shrink-0 mt-0.5 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            openProfile(tweet.user);
          }}
        >
          <img
            src={tweet.user.avatarUrl}
            alt={tweet.user.name}
            loading="lazy"
            className="w-9 h-9 rounded-full object-cover ring-1 ring-white/10"
          />
        </button>

        {/* Main body */}
        <div className="min-w-0 flex-1">
          {/* Author row */}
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
            </div>

            {/* Overflow menu */}
            <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="p-1 rounded-md opacity-60 hover:opacity-100 cursor-pointer"
                style={{ color: 'var(--od-text-secondary)' }}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              {menuOpen && (
                <div
                  className="absolute right-0 top-7 z-30 w-48 rounded-xl border shadow-xl py-1 text-xs"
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
                      navigator.clipboard?.writeText(tweetUrl);
                      pushToast(t.copied, 'success');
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
                    onClick={(e) => {
                      setMenuOpen(false);
                      void handleTranslate(e);
                    }}
                  >
                    <Languages className="w-3.5 h-3.5" />
                    {translation ? t.showOriginal : t.translate}
                  </button>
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
          </div>

          {/* Replying to */}
          {tweet.inReplyToScreenName && (
            <div className="text-[11.5px] mt-0.5 mb-1" style={{ color: 'var(--od-text-muted)' }}>
              {t.replyingTo}{' '}
              <span style={{ color: 'var(--od-accent)' }}>@{tweet.inReplyToScreenName}</span>
            </div>
          )}

          {/* Post text */}
          {tweet.text && (
            <p className="od-tweet-text mt-0.5" style={{ color: 'var(--od-text)' }}>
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
                        addColumn({
                          type: 'user',
                          title: `@${handle}`,
                          username: handle,
                        });
                        pushToast(`Coluna @${handle} adicionada`, 'info');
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
                        pushToast(`Coluna de busca "${seg.value}" adicionada`, 'info');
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

          {/* Media */}
          <MediaGrid media={tweet.media} possiblySensitive={tweet.possiblySensitive} />

          {/* Link Card */}
          {tweet.card && tweet.media.length === 0 && (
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
                openThread(tweet.quotedTweet!);
              }}
            >
              <div className="flex items-center gap-1.5 text-xs mb-1">
                <img
                  src={tweet.quotedTweet.user.avatarUrl}
                  alt={tweet.quotedTweet.user.name}
                  className="w-4 h-4 rounded-full object-cover"
                />
                <span className="font-semibold truncate" style={{ color: 'var(--od-text)' }}>
                  {tweet.quotedTweet.user.name}
                </span>
                <span className="truncate" style={{ color: 'var(--od-text-muted)' }}>
                  @{tweet.quotedTweet.user.screenName}
                </span>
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

          {/* Action bar */}
          <div className="mt-2.5 flex items-center justify-between max-w-[340px]" style={{ color: 'var(--od-text-muted)' }}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openComposer({ mode: 'reply', replyTo: tweet });
              }}
              className="flex items-center gap-1 text-xs hover:text-sky-400 transition-colors cursor-pointer py-0.5 px-1 -ml-1 rounded"
              title="Responder"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{formatCount(tweet.replyCount)}</span>
            </button>

            <button
              type="button"
              onClick={handleRetweet}
              className="flex items-center gap-1 text-xs hover:text-emerald-400 transition-colors cursor-pointer py-0.5 px-1 rounded"
              style={{ color: tweet.retweeted ? 'var(--od-retweet)' : undefined }}
              title="Repostar"
            >
              <Repeat2 className="w-3.5 h-3.5" />
              <span>{formatCount(tweet.retweetCount)}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openComposer({ mode: 'quote', quoteTweet: tweet });
              }}
              className="flex items-center gap-1 text-xs hover:text-sky-400 transition-colors cursor-pointer py-0.5 px-1 rounded"
              title="Citar post"
            >
              <Quote className="w-3.5 h-3.5" />
              <span>{formatCount(tweet.quoteCount)}</span>
            </button>

            <button
              type="button"
              onClick={handleLike}
              className="flex items-center gap-1 text-xs hover:text-rose-400 transition-colors cursor-pointer py-0.5 px-1 rounded"
              style={{ color: tweet.liked ? 'var(--od-like)' : undefined }}
              title="Curtir"
            >
              <Heart className={`w-3.5 h-3.5 ${tweet.liked ? 'fill-current' : ''}`} />
              <span>{formatCount(tweet.likeCount)}</span>
            </button>

            <button
              type="button"
              onClick={handleBookmark}
              className="flex items-center gap-1 text-xs hover:text-amber-400 transition-colors cursor-pointer py-0.5 px-1 rounded"
              style={{ color: tweet.bookmarked ? 'var(--od-bookmark)' : undefined }}
              title="Salvar"
            >
              <Bookmark className={`w-3.5 h-3.5 ${tweet.bookmarked ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
