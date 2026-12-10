import type {
  NotificationItem,
  ThreadResult,
  TimelinePage,
  TrendItem,
  Tweet,
  TwitterList,
  User,
} from '../types/twitter';
import type { SearchProduct } from '../types/deck';

const now = Date.now();
const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();

const USERS: Record<string, User> = {
  me: {
    id: '10001',
    name: 'Thiago Petersen',
    screenName: 'soupetersen',
    avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=soupetersen&backgroundColor=0ea5e9',
    bannerUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=900&q=80',
    bio: 'Building OpenDeck — a fast, modern open-source deck for X.',
    location: 'Brazil',
    verified: true,
    verifiedType: 'Blue',
    protected: false,
    followersCount: 1420,
    followingCount: 318,
    tweetsCount: 4820,
    createdAt: '2016-05-12T10:00:00.000Z',
  },
  dev: {
    id: '10002',
    name: 'Marina Costa',
    screenName: 'marinacosta_dev',
    avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=marina&backgroundColor=6366f1',
    bio: 'Staff Frontend Engineer • React, TypeScript & Web Performance',
    location: 'San Francisco, CA',
    verified: true,
    verifiedType: 'Blue',
    protected: false,
    followersCount: 28400,
    followingCount: 612,
    tweetsCount: 9310,
    following: true,
  },
  design: {
    id: '10003',
    name: 'Lucas Ribeiro',
    screenName: 'lucasui',
    avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=lucasui&backgroundColor=ec4899',
    bio: 'Design Systems, micro-interactions & dark UI craft.',
    verified: false,
    protected: false,
    followersCount: 8910,
    followingCount: 420,
    tweetsCount: 3210,
    following: true,
  },
  ai: {
    id: '10004',
    name: 'AI Pulse Daily',
    screenName: 'aipulsedaily',
    avatarUrl: 'https://api.dicebear.com/9.x/bottts/svg?seed=aipulse&backgroundColor=14b8a6',
    bio: 'Tracking open-source models, dev tooling, and research papers.',
    verified: true,
    verifiedType: 'Business',
    protected: false,
    followersCount: 192000,
    followingCount: 120,
    tweetsCount: 18400,
    following: true,
  },
  news: {
    id: '10005',
    name: 'Tech Radar Daily',
    screenName: 'techradardaily',
    avatarUrl: 'https://api.dicebear.com/9.x/shapes/svg?seed=techradar&backgroundColor=f59e0b',
    bio: 'Real-time tech, hardware, Linux, and web platform news.',
    verified: true,
    verifiedType: 'Blue',
    protected: false,
    followersCount: 64300,
    followingCount: 95,
    tweetsCount: 22100,
    following: true,
  },
};

const QUOTED_TWEET: Tweet = {
  id: '20000',
  text: 'Remember when TweetDeck let you drag columns around, watch 6 timelines at once, and never missed a beat? We need that energy back on the modern web.',
  createdAt: minsAgo(95),
  user: USERS.design,
  media: [],
  entities: { urls: [], hashtags: [], mentions: [], symbols: [] },
  replyCount: 42,
  retweetCount: 128,
  likeCount: 890,
  quoteCount: 19,
  viewsCount: 41200,
  liked: false,
  retweeted: false,
  bookmarked: false,
};

let MOCK_TWEETS: Tweet[] = [
  {
    id: '20001',
    conversationId: '20001',
    text: 'Just tried the new OpenDeck with drag-and-drop columns, edge resizing, and a native HTML5/HLS video player. The speed difference compared to the legacy 2022 bundle is night and day! #OpenDeck #React',
    createdAt: minsAgo(3),
    user: USERS.dev,
    media: [
      {
        id: 'm1',
        type: 'photo',
        url: 'https://t.co/mock1',
        previewUrl: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=900&q=80',
        altText: 'Code editor showing a modern dark interface',
        width: 1200,
        height: 800,
      },
    ],
    entities: { urls: [], hashtags: ['OpenDeck', 'React'], mentions: [], symbols: [] },
    quotedTweet: QUOTED_TWEET,
    community: { id: 'comm-frontend-dev', name: 'Frontend & React Devs' },
    isEdited: true,
    replyCount: 14,
    retweetCount: 38,
    likeCount: 245,
    quoteCount: 6,
    bookmarkCount: 41,
    viewsCount: 12400,
    liked: true,
    retweeted: false,
    bookmarked: true,
    lang: 'en',
  },
  {
    id: '20002',
    conversationId: '20002',
    text: 'Quick UX tips for multi-column dashboards (long Note Tweet to test collapse/expand):\n\n1. Drag any column by its header handle to reorder freely\n2. Drag the right edge to adjust width per column in pixels\n3. Use per-column filters to hide reposts, mute keywords, or show media only\n4. Enable sound alerts or desktop notifications only on critical columns\n5. Use Ctrl+V in the composer to paste images straight from your clipboard\n6. Press "?" to see all keyboard shortcuts ⌨️\n\nEverything runs 100% locally in your browser with zero third-party servers.',
    createdAt: minsAgo(14),
    user: USERS.design,
    media: [],
    entities: { urls: [], hashtags: [], mentions: [], symbols: [] },
    poll: {
      cardUri: 'card://mock-poll-20002',
      cardName: 'poll3choice_text_only',
      choices: [
        { index: 1, label: 'AMOLED (Pure Black)', votes: 612 },
        { index: 2, label: 'Dim (Dark Slate)', votes: 438 },
        { index: 3, label: 'Light', votes: 94 },
      ],
      totalVotes: 1144,
      endsAt: new Date(now + 18 * 3600_000).toISOString(),
      isFinal: false,
    },
    replyCount: 9,
    retweetCount: 54,
    likeCount: 412,
    quoteCount: 11,
    bookmarkCount: 83,
    viewsCount: 19800,
    liked: false,
    retweeted: true,
    bookmarked: false,
    isNoteTweet: true,
    lang: 'en',
  },
  {
    id: '20003',
    conversationId: '20003',
    text: 'Open-source benchmark: virtualized timelines with @tanstack/react-virtual keep 60fps even with 2,000+ posts across 8 live columns. Zero external solver servers, 100% local MV3 sandbox. https://github.com/soupetersen/OpenDeck',
    createdAt: minsAgo(28),
    user: USERS.ai,
    media: [],
    entities: {
      urls: [
        {
          url: 'https://github.com/soupetersen/OpenDeck',
          expandedUrl: 'https://github.com/soupetersen/OpenDeck',
          displayUrl: 'github.com/soupetersen/OpenDeck',
          indices: [173, 212],
        },
      ],
      hashtags: [],
      mentions: [],
      symbols: [],
    },
    article: {
      id: 'article-20003',
      title: 'How we rebuilt TweetDeck from scratch in React 19 + local MV3',
      previewText: 'A technical deep dive into column virtualization, self-healing GraphQL Query IDs, and a 100% offline sandboxed solver.',
      coverImageUrl: 'https://images.unsplash.com/photo-1618401471353-b98afee0b2eb?w=900&q=80',
      paragraphs: [
        'In 2022, the classic TweetDeck web app froze in time as a minified jQuery + Flight.js bundle. As X migrated to GraphQL and introduced the x-client-transaction-id challenge, keeping external patches alive became increasingly fragile.',
        'OpenDeck replaces the entire UI layer with React 19, Tailwind CSS v4, and @tanstack/react-virtual, keeping every column smooth at 60fps even with thousands of loaded posts.',
        'Its dynamic discovery engine extracts fresh Query IDs directly from x.com live bundles, while the challenge solver runs in a local sandboxed extension page — zero dependency on third-party servers.',
      ],
      url: 'https://x.com/i/article/article-20003',
    },
    replyCount: 23,
    retweetCount: 91,
    likeCount: 678,
    quoteCount: 15,
    bookmarkCount: 192,
    viewsCount: 54900,
    liked: false,
    retweeted: false,
    bookmarked: false,
    lang: 'en',
  },
  {
    id: '20004',
    conversationId: '20004',
    text: 'Check out this clean 2-photo side-by-side gallery with click-to-zoom lightbox 👇 #UI #Design',
    createdAt: minsAgo(45),
    user: USERS.news,
    retweetedBy: USERS.dev,
    retweetedStatusId: '20004',
    media: [
      {
        id: 'm2',
        type: 'photo',
        url: 'https://t.co/mock2',
        previewUrl: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=800&q=80',
        altText: 'Minimalist workspace with monitors',
      },
      {
        id: 'm3',
        type: 'photo',
        url: 'https://t.co/mock3',
        previewUrl: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=800&q=80',
        altText: 'Laptop displaying modern code',
      },
    ],
    entities: { urls: [], hashtags: ['UI', 'Design'], mentions: [], symbols: [] },
    replyCount: 5,
    retweetCount: 18,
    likeCount: 134,
    quoteCount: 2,
    viewsCount: 8300,
    liked: false,
    retweeted: false,
    bookmarked: false,
    lang: 'en',
  },
  {
    id: '20005',
    conversationId: '20005',
    text: '@soupetersen Dim / AMOLED / Light theme support and direct OTDState.json import from legacy OldTweetDeck just saved all 7 of my columns! 🙌',
    createdAt: minsAgo(62),
    user: USERS.dev,
    inReplyToTweetId: '19999',
    inReplyToScreenName: 'soupetersen',
    media: [],
    entities: { urls: [], hashtags: [], mentions: ['soupetersen'], symbols: [] },
    communityNote: {
      title: 'Community Note',
      text: 'OpenDeck supports importing OTDState.json files exported from OldTweetDeck v4.x and automatically migrates Home, Lists, Searches, and User columns.',
    },
    replyCount: 3,
    retweetCount: 7,
    likeCount: 89,
    quoteCount: 1,
    viewsCount: 3100,
    liked: true,
    retweeted: false,
    bookmarked: false,
    lang: 'en',
  },
  {
    id: '20006',
    conversationId: '20006',
    text: 'Native HTML5 video playback inside columns — with modern controls, muted by default, and smooth fullscreen support (fixing legacy issue #563).',
    createdAt: minsAgo(80),
    user: USERS.news,
    media: [
      {
        id: 'm4',
        type: 'video',
        url: 'https://t.co/mockvideo',
        previewUrl: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=900&q=80',
        mp4Url: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
        durationMs: 5000,
      },
    ],
    entities: { urls: [], hashtags: [], mentions: [], symbols: [] },
    replyCount: 11,
    retweetCount: 22,
    likeCount: 210,
    quoteCount: 4,
    viewsCount: 15700,
    liked: false,
    retweeted: false,
    bookmarked: false,
    lang: 'en',
  },
];

const MOCK_LISTS: TwitterList[] = [
  { id: 'list-1', name: 'Frontend & React', description: 'Web engineers, React, TypeScript & CSS', memberCount: 48, subscriberCount: 120, ownerScreenName: 'soupetersen' },
  { id: 'list-2', name: 'AI & Open Source', description: 'Open models, dev tools, and research', memberCount: 72, subscriberCount: 340, ownerScreenName: 'soupetersen' },
  { id: 'list-3', name: 'Tech News', description: 'Real-time industry tracking', memberCount: 31, subscriberCount: 85, ownerScreenName: 'soupetersen' },
];

const MOCK_LIST_MEMBERS: Record<string, User[]> = {
  'list-1': [USERS.dev, USERS.design],
  'list-2': [USERS.ai, USERS.dev],
  'list-3': [USERS.news, USERS.ai],
};

const MOCK_TRENDS: TrendItem[] = [
  { name: '#OpenDeck', query: '#OpenDeck', tweetVolume: 18400, category: 'Technology' },
  { name: 'React 19', query: 'React 19', tweetVolume: 42100, category: 'Programming' },
  { name: 'Tailwind CSS v4', query: 'Tailwind CSS', tweetVolume: 15900, category: 'Web Dev' },
  { name: 'TypeScript 5.8', query: 'TypeScript', tweetVolume: 27300, category: 'Technology' },
  { name: 'Artificial Intelligence', query: 'Artificial Intelligence', tweetVolume: 96500, category: 'Trending Worldwide' },
  { name: 'Open Source', query: 'Open Source', tweetVolume: 33200, category: 'Technology' },
];

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const mockClient = {
  async verifyCredentials(): Promise<User> {
    await delay(120);
    return USERS.me;
  },

  async fetchHomeFollowing(): Promise<TimelinePage<Tweet>> {
    await delay(180);
    return { items: [...MOCK_TWEETS], topCursor: 'mock-top', bottomCursor: 'mock-bottom' };
  },

  async fetchHomeForYou(): Promise<TimelinePage<Tweet>> {
    await delay(180);
    return { items: [...MOCK_TWEETS].reverse(), topCursor: 'mock-top', bottomCursor: 'mock-bottom' };
  },

  async fetchTopicTimeline(topicId: string): Promise<TimelinePage<Tweet>> {
    await delay(180);
    return { items: MOCK_TWEETS.filter((_, idx) => (idx + topicId.length) % 2 === 0), bottomCursor: 'mock-bottom' };
  },

  async fetchNotifications(): Promise<TimelinePage<NotificationItem>> {
    await delay(160);
    return {
      items: [
        {
          id: 'n1',
          kind: 'like',
          timestampMs: now - 5 * 60_000,
          message: 'Marina Costa and 12 others liked your post',
          actors: [USERS.dev, USERS.design],
          tweet: MOCK_TWEETS[0],
        },
        {
          id: 'n2',
          kind: 'reply',
          timestampMs: now - 25 * 60_000,
          message: 'Marina Costa replied to your post',
          actors: [USERS.dev],
          tweet: MOCK_TWEETS[4],
        },
        {
          id: 'n3',
          kind: 'retweet',
          timestampMs: now - 55 * 60_000,
          message: 'Lucas Ribeiro reposted your post',
          actors: [USERS.design],
          tweet: MOCK_TWEETS[2],
        },
        {
          id: 'n4',
          kind: 'follow',
          timestampMs: now - 120 * 60_000,
          message: 'AI Pulse Daily followed you',
          actors: [USERS.ai],
        },
      ],
    };
  },

  async fetchMentions(): Promise<TimelinePage<Tweet>> {
    await delay(160);
    return { items: MOCK_TWEETS.filter((t) => t.entities.mentions.includes('soupetersen') || t.id === '20001') };
  },

  async fetchSearch(query: string, _product: SearchProduct): Promise<TimelinePage<Tweet>> {
    await delay(180);
    const q = query.trim().toLowerCase();
    const matched = q
      ? MOCK_TWEETS.filter(
          (t) =>
            t.text.toLowerCase().includes(q) ||
            t.user.name.toLowerCase().includes(q) ||
            t.user.screenName.toLowerCase().includes(q)
        )
      : MOCK_TWEETS;
    return { items: matched.length ? matched : MOCK_TWEETS.slice(0, 3) };
  },

  async searchTypeahead(query: string): Promise<{ users: User[]; topics: string[] }> {
    await delay(100);
    const q = query.replace(/^@/, '').trim().toLowerCase();
    const users = Object.values(USERS).filter(
      (u) => u.name.toLowerCase().includes(q) || u.screenName.toLowerCase().includes(q)
    );
    const topics = ['#OpenDeck', 'React 19', 'TypeScript', 'AI Tools'].filter((tp) =>
      tp.toLowerCase().includes(q)
    );
    return { users, topics };
  },

  async fetchUserLists(): Promise<TwitterList[]> {
    await delay(120);
    return MOCK_LISTS;
  },

  async fetchListTimeline(): Promise<TimelinePage<Tweet>> {
    await delay(160);
    return { items: MOCK_TWEETS.slice(0, 4) };
  },

  async fetchUserByScreenName(screenName: string): Promise<User> {
    await delay(120);
    const clean = screenName.replace(/^@/, '').toLowerCase();
    const found = Object.values(USERS).find((u) => u.screenName.toLowerCase() === clean);
    return (
      found ?? {
        ...USERS.dev,
        id: String(Date.now()),
        name: clean,
        screenName: clean,
      }
    );
  },

  async fetchUserTimeline(userId: string): Promise<TimelinePage<Tweet>> {
    await delay(160);
    const items = MOCK_TWEETS.filter((t) => t.user.id === userId);
    return { items: items.length ? items : MOCK_TWEETS.slice(0, 3) };
  },

  async fetchBookmarks(): Promise<TimelinePage<Tweet>> {
    await delay(160);
    const saved = MOCK_TWEETS.filter((t) => t.bookmarked);
    return { items: saved.length ? saved : [MOCK_TWEETS[0]] };
  },

  async fetchTrends(): Promise<TrendItem[]> {
    await delay(120);
    return MOCK_TRENDS;
  },

  async fetchThread(tweetId: string): Promise<ThreadResult> {
    await delay(160);
    const focal = MOCK_TWEETS.find((t) => t.id === tweetId) ?? MOCK_TWEETS[0];
    return {
      ancestors: focal.inReplyToTweetId ? [QUOTED_TWEET] : [],
      focalTweet: focal,
      replies: [
        {
          id: `${tweetId}-r1`,
          text: 'Super smooth! Drag-and-drop column reordering works effortlessly even with tons of columns open.',
          createdAt: minsAgo(2),
          user: USERS.design,
          inReplyToTweetId: focal.id,
          inReplyToScreenName: focal.user.screenName,
          media: [],
          entities: { urls: [], hashtags: [], mentions: [focal.user.screenName], symbols: [] },
          replyCount: 1,
          retweetCount: 2,
          likeCount: 18,
          quoteCount: 0,
          liked: false,
          retweeted: false,
          bookmarked: false,
        },
        {
          id: `${tweetId}-r2`,
          text: 'Love that it no longer depends on any external solver server and ships with pure AMOLED dark mode!',
          createdAt: minsAgo(1),
          user: USERS.me,
          inReplyToTweetId: focal.id,
          inReplyToScreenName: focal.user.screenName,
          media: [],
          entities: { urls: [], hashtags: [], mentions: [focal.user.screenName], symbols: [] },
          replyCount: 0,
          retweetCount: 0,
          likeCount: 7,
          quoteCount: 0,
          liked: true,
          retweeted: false,
          bookmarked: false,
        },
      ],
    };
  },

  async createTweet(params: {
    text: string;
    replyToId?: string;
    quoteUrl?: string;
    mediaIds?: string[];
  }): Promise<Tweet> {
    await delay(220);
    const newTweet: Tweet = {
      id: String(Date.now()),
      text: params.text,
      createdAt: new Date().toISOString(),
      user: USERS.me,
      inReplyToTweetId: params.replyToId,
      media: [],
      entities: { urls: [], hashtags: [], mentions: [], symbols: [] },
      replyCount: 0,
      retweetCount: 0,
      likeCount: 0,
      quoteCount: 0,
      viewsCount: 1,
      liked: false,
      retweeted: false,
      bookmarked: false,
      lang: 'en',
    };
    MOCK_TWEETS = [newTweet, ...MOCK_TWEETS];
    return newTweet;
  },

  async uploadMedia(_file: File, _altText?: string, onProgress?: (pct: number) => void): Promise<string> {
    onProgress?.(35);
    await delay(140);
    onProgress?.(80);
    await delay(140);
    onProgress?.(100);
    return `mock-media-${Date.now()}`;
  },

  async fetchCommunityTimeline(_communityId: string): Promise<TimelinePage<Tweet>> {
    await delay(180);
    return { items: [...MOCK_TWEETS.slice(0, 4)], bottomCursor: 'mock-bottom' };
  },

  async votePoll(tweetId: string, choiceIndex: number): Promise<Tweet['poll'] | null> {
    await delay(150);
    let updatedPoll: Tweet['poll'] | null = null;
    MOCK_TWEETS = MOCK_TWEETS.map((t) => {
      if (t.id !== tweetId || !t.poll) return t;
      const choices = t.poll.choices.map((c) =>
        c.index === choiceIndex ? { ...c, votes: c.votes + 1 } : c
      );
      updatedPoll = {
        ...t.poll,
        choices,
        totalVotes: choices.reduce((s, c) => s + c.votes, 0),
        selectedChoice: choiceIndex,
      };
      return {
        ...t,
        poll: updatedPoll,
      };
    });
    return updatedPoll;
  },

  async fetchListMembers(listId: string): Promise<User[]> {
    await delay(140);
    return [...(MOCK_LIST_MEMBERS[listId] ?? [USERS.dev, USERS.design])];
  },

  async addListMember(listId: string, screenName: string): Promise<User> {
    await delay(160);
    const user = await this.fetchUserByScreenName(screenName);
    const list = MOCK_LIST_MEMBERS[listId] ?? [];
    if (!list.some((u) => u.id === user.id)) {
      MOCK_LIST_MEMBERS[listId] = [user, ...list];
    }
    return user;
  },

  async removeListMember(listId: string, userId: string): Promise<void> {
    await delay(140);
    MOCK_LIST_MEMBERS[listId] = (MOCK_LIST_MEMBERS[listId] ?? []).filter((u) => u.id !== userId);
  },

  async likeTweet(id: string) {
    MOCK_TWEETS = MOCK_TWEETS.map((t) => (t.id === id ? { ...t, liked: true, likeCount: t.likeCount + 1 } : t));
  },
  async unlikeTweet(id: string) {
    MOCK_TWEETS = MOCK_TWEETS.map((t) => (t.id === id ? { ...t, liked: false, likeCount: Math.max(0, t.likeCount - 1) } : t));
  },
  async retweet(id: string) {
    MOCK_TWEETS = MOCK_TWEETS.map((t) => (t.id === id ? { ...t, retweeted: true, retweetCount: t.retweetCount + 1 } : t));
  },
  async unretweet(id: string) {
    MOCK_TWEETS = MOCK_TWEETS.map((t) => (t.id === id ? { ...t, retweeted: false, retweetCount: Math.max(0, t.retweetCount - 1) } : t));
  },
  async bookmarkTweet(id: string) {
    MOCK_TWEETS = MOCK_TWEETS.map((t) => (t.id === id ? { ...t, bookmarked: true } : t));
  },
  async unbookmarkTweet(id: string) {
    MOCK_TWEETS = MOCK_TWEETS.map((t) => (t.id === id ? { ...t, bookmarked: false } : t));
  },
  async deleteTweet(id: string) {
    MOCK_TWEETS = MOCK_TWEETS.filter((t) => t.id !== id);
  },
  async translateTweet(tweetId: string): Promise<{ text: string; sourceLang: string }> {
    await delay(200);
    const t = MOCK_TWEETS.find((x) => x.id === tweetId);
    return {
      text: `[Preview Translation] ${t?.text ?? ''}`,
      sourceLang: t?.lang ?? 'en',
    };
  },
};
