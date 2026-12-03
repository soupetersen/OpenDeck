import type { ColumnFilters, Language, LinkCopyDomain } from '../types/deck';
import type { Tweet } from '../types/twitter';

export function buildTweetShareUrl(screenName: string, tweetId: string, domain: LinkCopyDomain = 'x.com'): string {
  const cleanHandle = screenName.replace(/^@/, '') || 'i';
  return `https://${domain}/${cleanHandle}/status/${tweetId}`;
}

export function formatCount(n: number | undefined): string {
  if (!n || n <= 0) return '';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

export function formatTimestamp(iso: string, relative: boolean, lang: Language): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  if (!relative) {
    return date.toLocaleString(lang === 'pt-BR' ? 'pt-BR' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: 'short',
    });
  }

  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}d`;

  return date.toLocaleDateString(lang === 'pt-BR' ? 'pt-BR' : 'en-US', {
    day: '2-digit',
    month: 'short',
  });
}

export function formatDuration(ms?: number): string {
  if (!ms || ms <= 0) return '';
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function matchesColumnFilters(tweet: Tweet, filters: ColumnFilters): boolean {
  if (filters.hideRetweets && tweet.retweetedBy) return false;
  if (filters.hideReplies && tweet.inReplyToTweetId) return false;
  if (filters.mediaOnly && tweet.media.length === 0) return false;
  if (filters.verifiedOnly && !tweet.user.verified) return false;
  if (filters.minLikes > 0 && tweet.likeCount < filters.minLikes) return false;

  if (filters.mutedWords.length > 0) {
    const haystack = `${tweet.text} ${tweet.user.name} ${tweet.user.screenName} ${tweet.quotedTweet?.text ?? ''} ${tweet.quotedTweet?.user.screenName ?? ''}`.toLowerCase();
    for (const rawWord of filters.mutedWords) {
      const word = rawWord.trim().toLowerCase();
      if (word && haystack.includes(word)) return false;
    }
  }
  return true;
}

/**
 * Global mute filter (fixes OldTweetDeck #131, #197, #387, #427):
 * Filters muted/blocked users and words across main tweets, retweets, replies, AND quote tweets.
 */
export function matchesGlobalMutes(
  tweet: Tweet,
  globalMutedWords: string[],
  globalMutedUsers: string[]
): boolean {
  // Respect native X mute/block flags even inside quote tweets
  if (tweet.user.muting || tweet.user.blocking) return false;
  if (tweet.quotedTweet?.user.muting || tweet.quotedTweet?.user.blocking) return false;

  if (globalMutedUsers.length > 0) {
    const mutedSet = new Set(
      globalMutedUsers
        .map((u) => u.trim().replace(/^@/, '').toLowerCase())
        .filter(Boolean)
    );
    const handles = [
      tweet.user.screenName,
      tweet.retweetedBy?.screenName,
      tweet.quotedTweet?.user.screenName,
      tweet.inReplyToScreenName,
    ]
      .filter((h): h is string => Boolean(h))
      .map((h) => h.toLowerCase());

    for (const h of handles) {
      if (mutedSet.has(h)) return false;
    }
  }

  if (globalMutedWords.length > 0) {
    const haystack = `${tweet.text} ${tweet.user.name} ${tweet.user.screenName} ${tweet.quotedTweet?.text ?? ''} ${tweet.quotedTweet?.user.name ?? ''} ${tweet.article?.title ?? ''}`.toLowerCase();
    for (const rawWord of globalMutedWords) {
      const word = rawWord.trim().toLowerCase();
      if (word && haystack.includes(word)) return false;
    }
  }

  return true;
}

export function hasActiveFilters(filters: ColumnFilters): boolean {
  return (
    filters.hideRetweets ||
    filters.hideReplies ||
    filters.mediaOnly ||
    filters.verifiedOnly ||
    filters.minLikes > 0 ||
    filters.mutedWords.some((w) => w.trim().length > 0)
  );
}

export interface TextSegment {
  type: 'text' | 'url' | 'mention' | 'hashtag' | 'cashtag';
  value: string;
  href?: string;
  display?: string;
}

export function tokenizeTweetText(tweet: Tweet): TextSegment[] {
  const urlMap = new Map(tweet.entities.urls.map((u) => [u.url, u]));
  const regex = /(https?:\/\/[^\s]+)|(@[A-Za-z0-9_]{1,15})|(#[A-Za-z0-9_\u00C0-\u024F]+)|(\$[A-Za-z]{1,6}\b)/g;

  const segments: TextSegment[] = [];
  let lastIndex = 0;

  for (const match of tweet.text.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      segments.push({ type: 'text', value: tweet.text.slice(lastIndex, idx) });
    }
    const token = match[0];
    if (match[1]) {
      const ent = urlMap.get(token);
      segments.push({
        type: 'url',
        value: token,
        href: ent?.expandedUrl ?? token,
        display: ent?.displayUrl ?? token.replace(/^https?:\/\//, '').slice(0, 38),
      });
    } else if (match[2]) {
      segments.push({
        type: 'mention',
        value: token,
        display: token,
      });
    } else if (match[3]) {
      segments.push({
        type: 'hashtag',
        value: token,
        display: token,
      });
    } else if (match[4]) {
      segments.push({
        type: 'cashtag',
        value: token,
        display: token,
      });
    }
    lastIndex = idx + token.length;
  }

  if (lastIndex < tweet.text.length) {
    segments.push({ type: 'text', value: tweet.text.slice(lastIndex) });
  }

  return segments;
}
