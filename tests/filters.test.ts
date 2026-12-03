import { describe, expect, it } from 'vitest';
import {
  buildTweetShareUrl,
  formatCount,
  matchesColumnFilters,
  matchesGlobalMutes,
  tokenizeTweetText,
} from '../src/utils/format';
import { compareSemver } from '../src/api/updater';
import { DEFAULT_COLUMN_FILTERS } from '../src/types/deck';
import type { Tweet } from '../src/types/twitter';

const baseTweet: Tweet = {
  id: '1',
  text: 'Check out @opendeck #React $TSLA https://t.co/abc',
  createdAt: new Date().toISOString(),
  user: {
    id: 'u1',
    name: 'Tester',
    screenName: 'tester',
    avatarUrl: '',
    verified: true,
    protected: false,
    followersCount: 100,
    followingCount: 50,
    tweetsCount: 10,
  },
  media: [],
  entities: {
    urls: [
      {
        url: 'https://t.co/abc',
        expandedUrl: 'https://github.com/soupetersen/OpenDeck',
        displayUrl: 'github.com/soupetersen/OpenDeck',
        indices: [33, 49],
      },
    ],
    hashtags: ['React'],
    mentions: ['opendeck'],
    symbols: ['TSLA'],
  },
  replyCount: 1,
  retweetCount: 2,
  likeCount: 25,
  quoteCount: 0,
  liked: false,
  retweeted: false,
  bookmarked: false,
};

describe('Tweet Filtering & Formatting', () => {
  it('filters tweets by retweets, replies, media, minLikes and mutedWords', () => {
    expect(matchesColumnFilters(baseTweet, DEFAULT_COLUMN_FILTERS)).toBe(true);
    expect(matchesColumnFilters(baseTweet, { ...DEFAULT_COLUMN_FILTERS, mediaOnly: true })).toBe(false);
    expect(matchesColumnFilters(baseTweet, { ...DEFAULT_COLUMN_FILTERS, minLikes: 50 })).toBe(false);
    expect(matchesColumnFilters(baseTweet, { ...DEFAULT_COLUMN_FILTERS, mutedWords: ['react'] })).toBe(false);
    expect(
      matchesColumnFilters(
        { ...baseTweet, retweetedBy: baseTweet.user },
        { ...DEFAULT_COLUMN_FILTERS, hideRetweets: true }
      )
    ).toBe(false);
  });

  it('filters global muted words and users across tweets and quote tweets', () => {
    expect(matchesGlobalMutes(baseTweet, ['spoiler'], [])).toBe(true);
    expect(matchesGlobalMutes(baseTweet, ['opendeck'], [])).toBe(false);
    expect(matchesGlobalMutes(baseTweet, [], ['@tester'])).toBe(false);

    const quoteWithMutedUser: Tweet = {
      ...baseTweet,
      quotedTweet: {
        ...baseTweet,
        id: 'q1',
        text: 'Secret spoiler inside quote',
        user: { ...baseTweet.user, screenName: 'spammer', muting: false },
      },
    };
    expect(matchesGlobalMutes(quoteWithMutedUser, ['spoiler'], [])).toBe(false);
    expect(matchesGlobalMutes(quoteWithMutedUser, [], ['spammer'])).toBe(false);
    expect(
      matchesGlobalMutes(
        {
          ...baseTweet,
          quotedTweet: { ...baseTweet, user: { ...baseTweet.user, muting: true } },
        },
        [],
        []
      )
    ).toBe(false);
  });

  it('builds share URLs with configurable domains (x.com, fixupx, fxtwitter, vxtwitter)', () => {
    expect(buildTweetShareUrl('@soupetersen', '12345', 'x.com')).toBe('https://x.com/soupetersen/status/12345');
    expect(buildTweetShareUrl('soupetersen', '12345', 'fixupx.com')).toBe('https://fixupx.com/soupetersen/status/12345');
    expect(buildTweetShareUrl('soupetersen', '12345', 'fxtwitter.com')).toBe('https://fxtwitter.com/soupetersen/status/12345');
    expect(buildTweetShareUrl('soupetersen', '12345', 'vxtwitter.com')).toBe('https://vxtwitter.com/soupetersen/status/12345');
  });

  it('compares semver versions accurately for update checks', () => {
    expect(compareSemver('1.1.0', '1.0.0')).toBeGreaterThan(0);
    expect(compareSemver('v1.2.3', '1.2.3')).toBe(0);
    expect(compareSemver('1.0.9', '1.1.0')).toBeLessThan(0);
    expect(compareSemver('2.0.0', '1.9.9')).toBeGreaterThan(0);
  });

  it('tokenizes mentions, hashtags, cashtags and expanded URLs', () => {
    const segs = tokenizeTweetText(baseTweet);
    expect(segs.some((s) => s.type === 'mention' && s.value === '@opendeck')).toBe(true);
    expect(segs.some((s) => s.type === 'hashtag' && s.value === '#React')).toBe(true);
    expect(segs.some((s) => s.type === 'cashtag' && s.value === '$TSLA')).toBe(true);
    expect(segs.some((s) => s.type === 'url' && s.href === 'https://github.com/soupetersen/OpenDeck')).toBe(true);
  });

  it('formats large counts compactly', () => {
    expect(formatCount(0)).toBe('');
    expect(formatCount(950)).toBe('950');
    expect(formatCount(1500)).toBe('1.5K');
    expect(formatCount(2_000_000)).toBe('2M');
  });
});
