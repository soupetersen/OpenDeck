export interface User {
  id: string;
  name: string;
  screenName: string;
  avatarUrl: string;
  bannerUrl?: string;
  bio?: string;
  location?: string;
  website?: string;
  verified: boolean;
  verifiedType?: 'Blue' | 'Business' | 'Government' | string;
  protected: boolean;
  followersCount: number;
  followingCount: number;
  tweetsCount: number;
  createdAt?: string;
  following?: boolean;
  followedBy?: boolean;
  muting?: boolean;
  blocking?: boolean;
}

export interface MediaVariant {
  bitrate?: number;
  contentType: string;
  url: string;
}

export interface MediaItem {
  id: string;
  type: 'photo' | 'video' | 'animated_gif';
  url: string;
  previewUrl: string;
  altText?: string;
  width?: number;
  height?: number;
  durationMs?: number;
  hlsUrl?: string;
  mp4Url?: string;
  variants?: MediaVariant[];
  sensitive?: boolean;
}

export interface UrlEntity {
  url: string;
  expandedUrl: string;
  displayUrl: string;
  indices: [number, number];
}

export interface TweetEntities {
  urls: UrlEntity[];
  hashtags: string[];
  mentions: string[];
  symbols: string[];
}

export interface TweetCard {
  url: string;
  title: string;
  description?: string;
  domain: string;
  imageUrl?: string;
}

export interface PollChoice {
  index: number; // 1-based (X API uses 1..4)
  label: string;
  votes: number;
}

export interface TweetPoll {
  cardUri: string;
  cardName: string;
  choices: PollChoice[];
  totalVotes: number;
  endsAt?: string;
  isFinal: boolean;
  selectedChoice?: number;
}

export interface TweetArticle {
  id: string;
  title: string;
  previewText?: string;
  coverImageUrl?: string;
  paragraphs?: string[];
  url: string;
}

export interface TweetCommunity {
  id: string;
  name: string;
  memberCount?: number;
}

export interface CommunityNote {
  title: string;
  text: string;
}

export interface Tweet {
  id: string;
  conversationId?: string;
  threadModuleId?: string;
  text: string;
  createdAt: string; // ISO string
  user: User;
  media: MediaItem[];
  entities: TweetEntities;
  card?: TweetCard;
  poll?: TweetPoll;
  article?: TweetArticle;
  community?: TweetCommunity;
  communityNote?: CommunityNote;
  retweetedBy?: User;
  retweetedStatusId?: string;
  quotedTweet?: Tweet;
  inReplyToTweetId?: string;
  inReplyToScreenName?: string;
  replyCount: number;
  retweetCount: number;
  likeCount: number;
  quoteCount: number;
  bookmarkCount?: number;
  viewsCount?: number;
  liked: boolean;
  retweeted: boolean;
  bookmarked: boolean;
  lang?: string;
  source?: string;
  isNoteTweet?: boolean;
  isEdited?: boolean;
  possiblySensitive?: boolean;
  limitedReplyText?: string;
}

export type NotificationKind = 'like' | 'retweet' | 'reply' | 'mention' | 'follow' | 'quote' | 'generic';

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  timestampMs: number;
  message: string;
  actors: User[];
  tweet?: Tweet;
}

export interface TwitterList {
  id: string;
  name: string;
  description?: string;
  memberCount?: number;
  subscriberCount?: number;
  isPrivate?: boolean;
  ownerScreenName?: string;
}

export interface TrendItem {
  name: string;
  query: string;
  tweetVolume?: number;
  category?: string;
}

export interface TimelinePage<T = Tweet> {
  items: T[];
  topCursor?: string;
  bottomCursor?: string;
}

export interface ThreadResult {
  ancestors: Tweet[];
  focalTweet?: Tweet;
  replies: Tweet[];
  bottomCursor?: string;
}

export type ApiErrorCode =
  | 'no_session'
  | 'csrf_missing'
  | 'solver_failed'
  | 'rate_limited'
  | 'query_outdated'
  | 'network_error'
  | 'api_error';

export interface ApiErrorDetail {
  code: ApiErrorCode;
  message: string;
  status?: number;
  endpoint?: string;
  retryAfterMs?: number;
  raw?: string;
}

export interface SolverDiagnostics {
  state: 'idle' | 'initializing' | 'ready' | 'error' | 'mock';
  mode?: 'pure-ts' | 'vite' | 'webpack' | 'mock';
  error?: string;
  solvedCount: number;
}

export interface UpdateCheckInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  readyToApply?: boolean;
  source?: 'store' | 'github';
  releaseUrl: string;
  releaseNotes?: string;
  checkedAt: number;
}
