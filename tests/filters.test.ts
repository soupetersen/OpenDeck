import { describe, expect, it } from 'vitest';
import { formatCount, matchesColumnFilters, tokenizeTweetText } from '../src/utils/format';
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
