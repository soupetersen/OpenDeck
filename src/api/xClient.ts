import type {
  ApiErrorDetail,
  NotificationItem,
  ThreadResult,
  TimelinePage,
  TrendItem,
  Tweet,
  TweetPoll,
  TwitterList,
  User,
} from '../types/twitter';
import type { ColumnType, SearchProduct } from '../types/deck';
import { challengeSolver } from './challenge';
import { queryRegistry, TIMELINE_FEATURES, type GraphQLOperation } from './queryRegistry';
import {
  extractThreadFromInstructions,
  extractTimelineFromInstructions,
  parsePoll,
  parseTweet,
  parseUser,
  parseV2Notifications,
} from './parsers';
import { mockClient } from './mockClient';

const PUBLIC_BEARER =
  'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';

export interface BucketQuota {
  limit: number;
  remaining: number;
  resetAtMs: number;
  updatedAt: number;
}

export function columnTypeToBucket(type: ColumnType): string {
  switch (type) {
    case 'home-following':
      return 'HomeLatestTimeline';
    case 'home-foryou':
    case 'topic':
      return 'HomeTimeline';
    case 'notifications':
      return 'notifications';
    case 'mentions':
      return 'mentions';
    case 'search':
      return 'SearchTimeline';
    case 'list':
      return 'ListLatestTweetsTimeline';
    case 'user':
      return 'UserTweets';
    case 'bookmarks':
      return 'Bookmarks';
    case 'community':
      return 'CommunityTweetsTimeline';
    case 'explore':
      return 'trends';
  }
}

/**
 * Computes the fastest safe polling interval (in seconds) for a column in Live (Auto) mode
 * using real X `x-rate-limit-limit`, `x-rate-limit-remaining`, and `x-rate-limit-reset` headers.
 */
export function computeAdaptiveIntervalSec(
  columnType: ColumnType,
  activeColsInBucket: number,
  quota?: BucketQuota,
  nowMs = Date.now()
): number {
  const cols = Math.max(1, activeColsInBucket);

  let minFloor = 15;
  let baseline = 20;
  let maxCeil = 90;

  if (columnType === 'list') {
    minFloor = 5;
    baseline = 8;
    maxCeil = 45;
  } else if (columnType === 'notifications' || columnType === 'mentions') {
    minFloor = 10;
    baseline = 12;
    maxCeil = 60;
  } else if (columnType === 'explore') {
    minFloor = 45;
    baseline = 60;
    maxCeil = 180;
  }

  if (!quota || quota.limit <= 0 || quota.resetAtMs <= nowMs) {
    return Math.min(maxCeil, Math.max(minFloor, baseline * cols));
  }

  const secsLeft = Math.max(10, Math.min(900, Math.ceil((quota.resetAtMs - nowMs) / 1000)));
  // Keep a small safety reserve (~12%, min 3 reqs) so manual clicks/scrolling never trip HTTP 429
  const reserve = Math.max(3, Math.ceil(quota.limit * 0.12));
  const usable = quota.remaining - reserve;

  if (usable <= 0) {
    return Math.min(180, Math.max(30, secsLeft));
  }

  const ideal = Math.ceil((secsLeft / usable) * cols);
  return Math.min(maxCeil, Math.max(minFloor, ideal));
}

export class XApiError extends Error {
  detail: ApiErrorDetail;
  constructor(detail: ApiErrorDetail) {
    super(detail.message);
    this.name = 'XApiError';
    this.detail = detail;
  }
}

export function isRunningOnX(): boolean {
  if (typeof location === 'undefined') return false;
  return location.hostname === 'x.com' || location.hostname === 'twitter.com';
}

function getCsrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)ct0=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export function extractUserIdFromCookieString(cookieStr: string): string {
  const match = cookieStr.match(/(?:^|;\s*)twid=([^;]+)/);
  if (!match) return '';
  try {
    const decoded = decodeURIComponent(match[1]).replace(/^"|"$/g, '');
    const idMatch = decoded.match(/u=(\d+)/);
    return idMatch ? idMatch[1] : '';
  } catch {
    return '';
  }
}

function getCookieUserId(): string {
  if (typeof document === 'undefined') return '';
  return extractUserIdFromCookieString(document.cookie);
}

function getBaseOrigin(): string {
  return `https://${location.hostname}`;
}

function getApiOrigin(): string {
  return `https://api.${location.hostname}`;
}

export function syncExtensionCookies(): Promise<boolean> {
  return new Promise((resolve) => {
    const requestId = `sync-${Date.now()}-${Math.random()}`;
    const timeout = setTimeout(() => {
      window.removeEventListener('message', handler);
      resolve(false);
    }, 3000);
    const handler = (ev: MessageEvent) => {
      if (ev.data?.channel === 'opendeck-bridge' && ev.data?.type === 'syncCookiesResult' && ev.data?.requestId === requestId) {
        clearTimeout(timeout);
        window.removeEventListener('message', handler);
        resolve(Boolean(ev.data.resp?.ok));
      }
    };
    window.addEventListener('message', handler);
    window.postMessage({ channel: 'opendeck-bridge', type: 'syncCookies', requestId }, '*');
  });
}

// Track per-endpoint 429 exponential backoff
interface RateLimitState {
  until: number;
  strikes: number;
}

class XApiClient {
  private rateLimits = new Map<string, RateLimitState>();
  private bucketQuotas = new Map<string, BucketQuota>();
  private inFlight = new Map<string, Promise<unknown>>();
  private listeners = new Set<() => void>();
  private globalRateLimitedUntil = 0;
  private requestTimestamps: number[] = [];
  private translationCache = new Map<string, { text: string; sourceLang: string }>();

  isMockMode(): boolean {
    return !isRunningOnX();
  }

  subscribeTelemetry(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emitTelemetry() {
    for (const cb of this.listeners) cb();
  }

  private recordRequest() {
    const now = Date.now();
    this.requestTimestamps.push(now);
    const cutoff = now - 60_000;
    while (this.requestTimestamps.length > 0 && this.requestTimestamps[0] < cutoff) {
      this.requestTimestamps.shift();
    }
    this.emitTelemetry();
  }

  private recordQuotaHeaders(bucket: string, headers: Headers) {
    const limitRaw = headers.get('x-rate-limit-limit');
    const remRaw = headers.get('x-rate-limit-remaining');
    const resetRaw = headers.get('x-rate-limit-reset');
    if (limitRaw == null || remRaw == null || resetRaw == null) return;
    const limit = Number(limitRaw);
    const remaining = Number(remRaw);
    const resetSec = Number(resetRaw);
    if (!Number.isFinite(limit) || !Number.isFinite(remaining) || !Number.isFinite(resetSec)) return;
    this.bucketQuotas.set(bucket, {
      limit,
      remaining,
      resetAtMs: resetSec * 1000,
      updatedAt: Date.now(),
    });
    this.emitTelemetry();
  }

  getBucketQuota(columnType: ColumnType): BucketQuota | undefined {
    return this.bucketQuotas.get(columnTypeToBucket(columnType));
  }

  getAdaptiveIntervalSec(columnType: ColumnType, activeColsInBucket = 1): number {
    const quota = this.getBucketQuota(columnType);
    return computeAdaptiveIntervalSec(columnType, activeColsInBucket, quota);
  }

  getRequestsPerMinute(): number {
    const cutoff = Date.now() - 60_000;
    while (this.requestTimestamps.length > 0 && this.requestTimestamps[0] < cutoff) {
      this.requestTimestamps.shift();
    }
    return this.requestTimestamps.length;
  }

  getGlobalRateLimitRemainingMs(): number {
    return Math.max(0, this.globalRateLimitedUntil - Date.now());
  }

  private checkRateLimit(bucket: string) {
    const state = this.rateLimits.get(bucket);
    if (state && Date.now() < state.until) {
      const waitMs = state.until - Date.now();
      throw new XApiError({
        code: 'rate_limited',
        message: `Rate limit active for ${bucket}. Retrying in ${Math.ceil(waitMs / 1000)}s.`,
        status: 429,
        endpoint: bucket,
        retryAfterMs: waitMs,
      });
    }
  }

  private recordRateLimit(bucket: string, retryAfterHeader: string | null) {
    const prev = this.rateLimits.get(bucket);
    const strikes = Math.min((prev?.strikes ?? 0) + 1, 5);
    const headerSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
    const backoffMs = !Number.isNaN(headerSec) && headerSec > 0 ? headerSec * 1000 : 30_000 * Math.pow(2, strikes - 1);
    const until = Date.now() + Math.min(backoffMs, 5 * 60_000);
    this.rateLimits.set(bucket, { until, strikes });
    this.globalRateLimitedUntil = Math.max(this.globalRateLimitedUntil, until);
    this.emitTelemetry();
  }

  private clearRateLimit(bucket: string) {
    if (this.rateLimits.has(bucket)) {
      this.rateLimits.delete(bucket);
      this.emitTelemetry();
    }
  }

  private async buildHeaders(
    pathname: string,
    method: string,
    options: {
      isJson?: boolean;
      includeClientUuid?: boolean;
      includeTransactionId?: boolean;
    } = {}
  ): Promise<Record<string, string>> {
    const { isJson = true, includeClientUuid = true, includeTransactionId = true } = options;
    const csrf = getCsrfToken();
    if (!csrf) {
      throw new XApiError({
        code: 'csrf_missing',
        message: 'Session cookie (ct0) not found. Please sign in on x.com and retry.',
        endpoint: pathname,
      });
    }

    const headers: Record<string, string> = {
      Authorization: PUBLIC_BEARER,
      'x-csrf-token': csrf,
      'x-twitter-active-user': 'yes',
      'x-twitter-auth-type': 'OAuth2Session',
      'x-twitter-client-language': navigator.language.split('-')[0] || 'en',
    };

    if (isJson) {
      headers['content-type'] = 'application/json';
    }

    if (includeClientUuid) {
      const deviceId = await challengeSolver.getDeviceId();
      if (deviceId) headers['x-client-uuid'] = deviceId;
    }

    if (includeTransactionId) {
      const txId = await challengeSolver.solve(pathname, method);
      if (txId) {
        headers['x-client-transaction-id'] = txId;
      }
    }

    return headers;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async requestJson(url: string, method: 'GET' | 'POST', bucket: string, body?: unknown): Promise<any> {
    this.checkRateLimit(bucket);

    const parsed = new URL(url);
    const headers = await this.buildHeaders(parsed.pathname, method);
    this.recordRequest();

    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers,
        credentials: 'include',
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      throw new XApiError({
        code: 'network_error',
        message: `Network error accessing ${parsed.pathname}: ${String(err)}`,
        endpoint: parsed.pathname,
      });
    }

    this.recordQuotaHeaders(bucket, res.headers);

    if (res.status === 429) {
      this.recordRateLimit(bucket, res.headers.get('retry-after'));
      throw new XApiError({
        code: 'rate_limited',
        message: `Rate limit reached (HTTP 429) on ${bucket}.`,
        status: 429,
        endpoint: parsed.pathname,
        retryAfterMs: (this.rateLimits.get(bucket)?.until ?? Date.now() + 30_000) - Date.now(),
      });
    }

    if (res.status === 401 || res.status === 403) {
      const text = await res.text().catch(() => '');
      throw new XApiError({
        code: 'no_session',
        message: `Session expired or access denied (HTTP ${res.status}). Make sure you are signed in on x.com.`,
        status: res.status,
        endpoint: parsed.pathname,
        raw: text.slice(0, 300),
      });
    }

    if (res.status === 404) {
      const isGraphql = parsed.pathname.includes('/graphql/');
      throw new XApiError({
        code: isGraphql ? 'query_outdated' : 'api_error',
        message: isGraphql
          ? `Rotated GraphQL endpoint (HTTP 404) on ${bucket}.`
          : `Endpoint not found (HTTP 404) on ${bucket}.`,
        status: 404,
        endpoint: parsed.pathname,
      });
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new XApiError({
        code: 'api_error',
        message: `X API error (HTTP ${res.status}) on ${parsed.pathname}`,
        status: res.status,
        endpoint: parsed.pathname,
        raw: text.slice(0, 300),
      });
    }

    this.clearRateLimit(bucket);
    return res.json();
  }

  private async graphqlGet(
    operation: GraphQLOperation,
    variables: Record<string, unknown>,
    features: Record<string, boolean> = TIMELINE_FEATURES,
    fieldToggles?: Record<string, boolean>
  ) {
    const run = async () => {
      const qid = queryRegistry.get(operation);
      const params = new URLSearchParams({
        variables: JSON.stringify(variables),
        features: JSON.stringify(features),
      });
      if (fieldToggles) params.set('fieldToggles', JSON.stringify(fieldToggles));
      const url = `${getBaseOrigin()}/i/api/graphql/${qid}/${operation}?${params.toString()}`;
      return this.requestJson(url, 'GET', operation);
    };

    try {
      return await run();
    } catch (err) {
      // Self-heal rotated query IDs automatically once!
      if (err instanceof XApiError && err.detail.code === 'query_outdated') {
        const updated = await queryRegistry.discoverFromLiveBundle(true);
        if (updated > 0) {
          return await run();
        }
      }
      throw err;
    }
  }

  private async graphqlPost(
    operation: GraphQLOperation,
    variables: Record<string, unknown>,
    features?: Record<string, boolean>
  ) {
    const run = async () => {
      const qid = queryRegistry.get(operation);
      const url = `${getBaseOrigin()}/i/api/graphql/${qid}/${operation}`;
      const payload: Record<string, unknown> = { variables, queryId: qid };
      if (features) payload.features = features;
      return this.requestJson(url, 'POST', operation, payload);
    };

    try {
      return await run();
    } catch (err) {
      if (err instanceof XApiError && err.detail.code === 'query_outdated') {
        const updated = await queryRegistry.discoverFromLiveBundle(true);
        if (updated > 0) {
          return await run();
        }
      }
      throw err;
    }
  }

  private dedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.inFlight.get(key) as Promise<T> | undefined;
    if (existing) return existing;
    const promise = fn().finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, promise);
    return promise;
  }

  // ==================== AUTH ====================

  async verifyCredentials(): Promise<User> {
    if (this.isMockMode()) return mockClient.verifyCredentials();

    // Start query ID discovery in background so hashes stay fresh
    void queryRegistry.discoverFromLiveBundle(false);

    // Initialize local solver first (non-blocking fallback if needed)
    try {
      await challengeSolver.init();
    } catch (err) {
      console.warn('[OpenDeck] Challenge solver warning during boot:', err);
    }

    // If ct0 expired while auth_token is still valid, ping X so Set-Cookie can refresh ct0
    if (!getCsrfToken()) {
      for (const refreshUrl of [
        `${getBaseOrigin()}/home`,
        `${getApiOrigin()}/1.1/account/verify_credentials.json`,
      ]) {
        try {
          await fetch(refreshUrl, { credentials: 'include', cache: 'no-store' });
        } catch {
          // ignore network errors during CSRF cookie refresh attempt
        }
        if (getCsrfToken()) break;
      }
    }

    const errors: unknown[] = [];

    // Strategy 1: api.x.com v1.1 verify_credentials (X deprecated /i/api/1.1/account/verify_credentials.json on x.com)
    try {
      const url = `${getApiOrigin()}/1.1/account/verify_credentials.json?include_entities=false&skip_status=true`;
      const data = await this.requestJson(url, 'GET', 'verify_credentials');
      if (data?.id_str) {
        return parseUser({ rest_id: data.id_str, legacy: data }, data.id_str);
      }
    } catch (err) {
      if (err instanceof XApiError && err.detail.code === 'csrf_missing') throw err;
      errors.push(err);
    }

    // Strategy 2: account/settings.json -> screen_name -> GraphQL UserByScreenName
    for (const settingsUrl of [
      `${getBaseOrigin()}/i/api/1.1/account/settings.json`,
      `${getApiOrigin()}/1.1/account/settings.json`,
    ]) {
      try {
        const settings = await this.requestJson(settingsUrl, 'GET', 'account_settings');
        const screenName = typeof settings?.screen_name === 'string' ? settings.screen_name : '';
        if (screenName) {
          try {
            return await this.fetchUserByScreenName(screenName);
          } catch {
            const cookieUid = getCookieUserId();
            if (cookieUid) {
              return parseUser(
                { rest_id: cookieUid, legacy: { screen_name: screenName, name: screenName } },
                cookieUid
              );
            }
          }
        }
      } catch (err) {
        if (err instanceof XApiError && err.detail.code === 'csrf_missing') throw err;
        errors.push(err);
      }
    }

    // Strategy 3: twid cookie user ID -> GraphQL UserByRestId (100% v1.1-independent)
    const cookieUserId = getCookieUserId();
    if (cookieUserId) {
      try {
        return await this.fetchUserByRestId(cookieUserId);
      } catch (err) {
        errors.push(err);
      }
    }

    // Strategy 4: multi-account switcher list
    try {
      const multiUrl = `${getBaseOrigin()}/i/api/1.1/account/multi/list.json`;
      const multi = await this.requestJson(multiUrl, 'GET', 'account_multi');
      const users = Array.isArray(multi?.users) ? multi.users : [];
      const active =
        (cookieUserId
          ? users.find((u: Record<string, unknown>) => String(u.user_id ?? u.id_str ?? '') === cookieUserId)
          : null) ?? users[0];
      if (active) {
        const uid = String(active.user_id ?? active.id_str ?? cookieUserId ?? '');
        const screenName = typeof active.screen_name === 'string' ? active.screen_name : '';
        if (screenName) {
          try {
            return await this.fetchUserByScreenName(screenName);
          } catch {
            // fall through to minimal parseUser
          }
        }
        if (uid) {
          return parseUser(
            {
              rest_id: uid,
              legacy: {
                screen_name: screenName || 'user',
                name: String(active.name ?? screenName ?? 'User'),
                profile_image_url_https: active.avatar_image_url ?? active.profile_image_url_https,
              },
            },
            uid
          );
        }
      }
    } catch (err) {
      errors.push(err);
    }

    // Prefer surfacing a session/auth error if any strategy returned 401/403
    const authErr = errors.find((e) => e instanceof XApiError && e.detail.code === 'no_session');
    if (authErr) throw authErr;
    throw errors[0] ?? new XApiError({
      code: 'no_session',
      message: 'Could not verify your X session. Please sign in on x.com and retry.',
      endpoint: 'verify_credentials',
    });
  }

  // ==================== TIMELINES ====================

  async fetchHomeFollowing(cursor?: string): Promise<TimelinePage<Tweet>> {
    if (this.isMockMode()) return mockClient.fetchHomeFollowing();
    return this.dedupe(`home-following:${cursor ?? 'top'}`, async () => {
      const vars: Record<string, unknown> = {
        count: 40,
        includePromotedContent: false,
        latestControlAvailable: true,
      };
      if (cursor) vars.cursor = cursor;
      const data = await this.graphqlGet('HomeLatestTimeline', vars);
      return extractTimelineFromInstructions(data?.data?.home?.home_timeline_urt?.instructions);
    });
  }

  async fetchHomeForYou(cursor?: string): Promise<TimelinePage<Tweet>> {
    if (this.isMockMode()) return mockClient.fetchHomeForYou();
    return this.dedupe(`home-foryou:${cursor ?? 'top'}`, async () => {
      const vars: Record<string, unknown> = {
        count: 40,
        includePromotedContent: false,
        latestControlAvailable: true,
      };
      if (cursor) vars.cursor = cursor;
      const data = await this.graphqlGet('HomeTimeline', vars);
      return extractTimelineFromInstructions(data?.data?.home?.home_timeline_urt?.instructions);
    });
  }

  async fetchTopicTimeline(topicId: string, cursor?: string): Promise<TimelinePage<Tweet>> {
    if (this.isMockMode()) return mockClient.fetchTopicTimeline(topicId);
    return this.dedupe(`topic:${topicId}:${cursor ?? 'top'}`, async () => {
      const vars: Record<string, unknown> = {
        count: 40,
        includePromotedContent: false,
        latestControlAvailable: true,
        tag: topicId,
      };
      if (cursor) vars.cursor = cursor;
      const data = await this.graphqlGet('HomeTimeline', vars);
      return extractTimelineFromInstructions(data?.data?.home?.home_timeline_urt?.instructions);
    });
  }

  async fetchNotifications(cursor?: string): Promise<TimelinePage<NotificationItem>> {
    if (this.isMockMode()) return mockClient.fetchNotifications();
    return this.dedupe(`notifications:${cursor ?? 'top'}`, async () => {
      const qs =
        'include_profile_interstitial_type=1&include_blocking=1&include_blocked_by=1&include_followed_by=1&include_want_retweets=1&include_mute_edge=1&include_can_dm=1&include_ext_is_blue_verified=1&include_ext_verified_type=1&skip_status=1&cards_platform=Web-12&include_cards=1&include_ext_alt_text=true&include_quote_count=true&include_reply_count=1&tweet_mode=extended&include_ext_views=true&include_entities=true&include_user_entities=true&simple_quoted_tweet=true&count=30&requestContext=launch' +
        (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '');
      const url = `${getBaseOrigin()}/i/api/2/notifications/all.json?${qs}`;
      const data = await this.requestJson(url, 'GET', 'notifications');
      return parseV2Notifications(data);
    });
  }

  async fetchMentions(cursor?: string): Promise<TimelinePage<Tweet>> {
    if (this.isMockMode()) return mockClient.fetchMentions();
    return this.dedupe(`mentions:${cursor ?? 'top'}`, async () => {
      const qs =
        'include_profile_interstitial_type=1&include_blocking=1&include_blocked_by=1&include_ext_is_blue_verified=1&skip_status=1&cards_platform=Web-12&include_cards=1&include_ext_alt_text=true&include_quote_count=true&include_reply_count=1&tweet_mode=extended&include_ext_views=true&include_entities=true&include_user_entities=true&simple_quoted_tweet=true&count=30' +
        (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '');
      const url = `${getBaseOrigin()}/i/api/2/notifications/mentions.json?${qs}`;
      const data = await this.requestJson(url, 'GET', 'mentions');
      const parsed = parseV2Notifications(data);
      return {
        items: parsed.items.map((n) => n.tweet).filter((t): t is Tweet => Boolean(t)),
        topCursor: parsed.topCursor,
        bottomCursor: parsed.bottomCursor,
      };
    });
  }

  async fetchSearch(query: string, product: SearchProduct = 'Latest', cursor?: string): Promise<TimelinePage<Tweet>> {
    if (this.isMockMode()) return mockClient.fetchSearch(query, product);
    return this.dedupe(`search:${query}:${product}:${cursor ?? 'top'}`, async () => {
      const vars: Record<string, unknown> = {
        rawQuery: query,
        count: 30,
        querySource: 'typed_query',
        product,
      };
      if (cursor) vars.cursor = cursor;
      const data = await this.graphqlGet('SearchTimeline', vars);
      return extractTimelineFromInstructions(data?.data?.search_by_raw_query?.search_timeline?.timeline?.instructions);
    });
  }

  async searchTypeahead(query: string): Promise<{ users: User[]; topics: string[] }> {
    const clean = query.trim();
    if (!clean) return { users: [], topics: [] };
    if (this.isMockMode()) return mockClient.searchTypeahead(clean);
    try {
      const url = `${getBaseOrigin()}/i/api/1.1/search/typeahead.json?include_ext_is_blue_verified=1&include_ext_verified_type=1&q=${encodeURIComponent(
        clean
      )}&src=search_box&result_type=events,users,topics`;
      const data = await this.requestJson(url, 'GET', 'search_typeahead');
      const rawUsers = Array.isArray(data?.users) ? data.users : [];
      const users: User[] = rawUsers.slice(0, 8).map((u: Record<string, unknown>) =>
        parseUser(
          {
            rest_id: String(u.id_str ?? u.id ?? ''),
            is_blue_verified: Boolean(u.ext_is_blue_verified ?? u.verified),
            legacy: {
              name: u.name,
              screen_name: u.screen_name,
              profile_image_url_https: u.profile_image_url_https,
              verified: u.verified,
              verified_type: u.ext_verified_type,
              protected: u.protected,
              following: u.social_context?.toString().includes('following'),
            },
          },
          String(u.id_str ?? u.id ?? '')
        )
      );
      const rawTopics = Array.isArray(data?.topics) ? data.topics : [];
      const topics: string[] = rawTopics
        .slice(0, 5)
        .map((tp: Record<string, unknown>) => String(tp?.topic ?? '').trim())
        .filter(Boolean);
      return { users, topics };
    } catch {
      return { users: [], topics: [] };
    }
  }

  async fetchUserLists(userId: string): Promise<TwitterList[]> {
    if (this.isMockMode()) return mockClient.fetchUserLists();
    try {
      const url = `${getBaseOrigin()}/i/api/1.1/lists/list.json?user_id=${encodeURIComponent(userId)}`;
      const data = (await this.requestJson(url, 'GET', 'lists')) as Array<Record<string, unknown>>;
      if (!Array.isArray(data)) return [];
      return data.map((l) => ({
        id: String(l.id_str ?? l.id),
        name: String(l.name ?? 'List'),
        description: l.description ? String(l.description) : undefined,
        memberCount: l.member_count != null ? Number(l.member_count) : undefined,
        subscriberCount: l.subscriber_count != null ? Number(l.subscriber_count) : undefined,
        isPrivate: l.mode === 'private',
        ownerScreenName: (l.user as Record<string, unknown> | undefined)?.screen_name as string | undefined,
      }));
    } catch {
      return [];
    }
  }

  async fetchListTimeline(listId: string, cursor?: string): Promise<TimelinePage<Tweet>> {
    if (this.isMockMode()) return mockClient.fetchListTimeline();
    return this.dedupe(`list:${listId}:${cursor ?? 'top'}`, async () => {
      const vars: Record<string, unknown> = {
        listId,
        count: 40,
      };
      if (cursor) vars.cursor = cursor;
      const data = await this.graphqlGet('ListLatestTweetsTimeline', vars);
      return extractTimelineFromInstructions(data?.data?.list?.tweets_timeline?.timeline?.instructions);
    });
  }

  async fetchUserByScreenName(screenName: string): Promise<User> {
    if (this.isMockMode()) return mockClient.fetchUserByScreenName(screenName);
    const clean = screenName.replace(/^@/, '').trim();
    const data = await this.graphqlGet('UserByScreenName', {
      screen_name: clean,
      withSafetyModeUserFields: true,
    });
    const res = data?.data?.user?.result;
    if (!res) {
      throw new XApiError({
        code: 'api_error',
        message: `User @${clean} not found.`,
        endpoint: 'UserByScreenName',
      });
    }
    return parseUser(res);
  }

  async fetchUserByRestId(userId: string): Promise<User> {
    if (this.isMockMode()) return mockClient.verifyCredentials();
    const data = await this.graphqlGet('UserByRestId', {
      userId,
      withSafetyModeUserFields: true,
    });
    const res = data?.data?.user?.result;
    if (!res) {
      throw new XApiError({
        code: 'api_error',
        message: `User ${userId} not found.`,
        endpoint: 'UserByRestId',
      });
    }
    return parseUser(res, userId);
  }

  async fetchUserTimeline(userId: string, cursor?: string): Promise<TimelinePage<Tweet>> {
    if (this.isMockMode()) return mockClient.fetchUserTimeline(userId);
    return this.dedupe(`user:${userId}:${cursor ?? 'top'}`, async () => {
      const vars: Record<string, unknown> = {
        userId,
        count: 30,
        includePromotedContent: false,
        withCommunity: true,
        withVoice: true,
        withV2Timeline: true,
      };
      if (cursor) vars.cursor = cursor;
      const data = await this.graphqlGet('UserTweetsAndReplies', vars);
      return extractTimelineFromInstructions(data?.data?.user?.result?.timeline_v2?.timeline?.instructions ?? data?.data?.user?.result?.timeline?.timeline?.instructions);
    });
  }

  async fetchBookmarks(cursor?: string): Promise<TimelinePage<Tweet>> {
    if (this.isMockMode()) return mockClient.fetchBookmarks();
    return this.dedupe(`bookmarks:${cursor ?? 'top'}`, async () => {
      const vars: Record<string, unknown> = {
        count: 30,
        includePromotedContent: false,
      };
      if (cursor) vars.cursor = cursor;
      const data = await this.graphqlGet('Bookmarks', vars);
      return extractTimelineFromInstructions(data?.data?.bookmark_timeline_v2?.timeline?.instructions);
    });
  }

  async fetchTrends(): Promise<TrendItem[]> {
    if (this.isMockMode()) return mockClient.fetchTrends();
    try {
      const url = `${getBaseOrigin()}/i/api/2/guide.json?include_page_configuration=true&initial_tab_id=trending`;
      const data = await this.requestJson(url, 'GET', 'trends');
      const instructions = data?.timeline?.instructions ?? [];
      const trends: TrendItem[] = [];
      for (const inst of instructions) {
        const entries = inst?.addEntries?.entries ?? [];
        for (const entry of entries) {
          const items = entry?.content?.timelineModule?.items ?? [];
          for (const item of items) {
            const trend = item?.item?.content?.trend;
            if (trend?.name) {
              trends.push({
                name: String(trend.name),
                query: String(trend.url?.url ?? trend.name),
                category: trend.trendMetadata?.domainContext ? String(trend.trendMetadata.domainContext) : undefined,
                tweetVolume: trend.trendMetadata?.metaDescription
                  ? parseInt(String(trend.trendMetadata.metaDescription).replace(/\D/g, ''), 10) || undefined
                  : undefined,
              });
            }
          }
        }
      }
      return trends;
    } catch {
      return [];
    }
  }

  async fetchThread(tweetId: string): Promise<ThreadResult> {
    if (this.isMockMode()) return mockClient.fetchThread(tweetId);
    const data = await this.graphqlGet(
      'TweetDetail',
      {
        focalTweetId: tweetId,
        with_rux_injections: false,
        rankingMode: 'Relevance',
        includePromotedContent: false,
        withCommunity: true,
        withQuickPromoteEligibilityTweetFields: true,
        withBirdwatchNotes: true,
        withVoice: true,
      },
      TIMELINE_FEATURES,
      { withArticleRichContentState: true, withArticlePlainText: false }
    );
    return extractThreadFromInstructions(data?.data?.threaded_conversation_with_injections_v2?.instructions, tweetId);
  }

  // ==================== ACTIONS ====================

  async createTweet(params: {
    text: string;
    replyToId?: string;
    quoteUrl?: string;
    mediaIds?: string[];
  }): Promise<Tweet | null> {
    if (this.isMockMode()) return mockClient.createTweet(params);
    const variables: Record<string, unknown> = {
      tweet_text: params.text,
      media: {
        media_entities: (params.mediaIds ?? []).map((id) => ({ media_id: id, tagged_users: [] })),
        possibly_sensitive: false,
      },
      semantic_annotation_ids: [],
      dark_request: false,
    };
    if (params.replyToId) {
      variables.reply = {
        in_reply_to_tweet_id: params.replyToId,
        exclude_reply_user_ids: [],
      };
    }
    if (params.quoteUrl) {
      variables.attachment_url = params.quoteUrl;
    }

    const data = await this.graphqlPost('CreateTweet', variables, TIMELINE_FEATURES);
    const result = data?.data?.create_tweet?.tweet_results?.result;
    return parseTweet(result);
  }

  async uploadMedia(file: File, altText?: string, onProgress?: (pct: number) => void): Promise<string> {
    if (this.isMockMode()) return mockClient.uploadMedia(file, altText, onProgress);

    onProgress?.(5);
    const uploadUrl = `https://upload.${location.hostname}/i/media/upload.json`;
    const isVideo = file.type.startsWith('video/');
    const isGif = file.type === 'image/gif';
    const mediaCategory = isVideo ? 'tweet_video' : isGif ? 'tweet_gif' : 'tweet_image';

    // upload.x.com CORS preflight allows x-client-transaction-id, but rejects x-client-uuid
    const baseHeaders = await this.buildHeaders('/i/media/upload.json', 'POST', {
      isJson: false,
      includeClientUuid: false,
      includeTransactionId: true,
    });

    // 1. INIT
    const initParams = new URLSearchParams({
      command: 'INIT',
      total_bytes: String(file.size),
      media_type: file.type || 'image/jpeg',
      media_category: mediaCategory,
    });
    const initRes = await fetch(`${uploadUrl}?${initParams.toString()}`, {
      method: 'POST',
      headers: baseHeaders,
      credentials: 'include',
    });
    if (!initRes.ok) throw new Error(`Media INIT failed (${initRes.status})`);
    const initData = (await initRes.json()) as { media_id_string: string };
    const mediaId = initData.media_id_string;
    onProgress?.(15);

    // 2. APPEND (chunked 4MB slices)
    const chunkSize = 4 * 1024 * 1024;
    const totalChunks = Math.max(1, Math.ceil(file.size / chunkSize));
    let segmentIndex = 0;
    for (let offset = 0; offset < file.size; offset += chunkSize) {
      const slice = file.slice(offset, offset + chunkSize);
      const form = new FormData();
      form.append('media', slice);
      const appendParams = new URLSearchParams({
        command: 'APPEND',
        media_id: mediaId,
        segment_index: String(segmentIndex++),
      });
      const appendRes = await fetch(`${uploadUrl}?${appendParams.toString()}`, {
        method: 'POST',
        headers: baseHeaders,
        credentials: 'include',
        body: form,
      });
      if (!appendRes.ok) throw new Error(`Media APPEND failed (${appendRes.status})`);
      onProgress?.(Math.min(80, 15 + Math.round((segmentIndex / totalChunks) * 65)));
    }

    // 3. FINALIZE
    const finParams = new URLSearchParams({ command: 'FINALIZE', media_id: mediaId });
    const finRes = await fetch(`${uploadUrl}?${finParams.toString()}`, {
      method: 'POST',
      headers: baseHeaders,
      credentials: 'include',
    });
    if (!finRes.ok) throw new Error(`Media FINALIZE failed (${finRes.status})`);
    const finData = (await finRes.json()) as { processing_info?: { check_after_secs?: number; state?: string } };
    onProgress?.(90);

    // 4. Poll processing status for videos/GIFs
    if (finData.processing_info) {
      let waitSec = finData.processing_info.check_after_secs ?? 2;
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, waitSec * 1000));
        const stRes = await fetch(`${uploadUrl}?command=STATUS&media_id=${mediaId}`, {
          method: 'GET',
          headers: baseHeaders,
          credentials: 'include',
        });
        const stData = (await stRes.json()) as { processing_info?: { state?: string; check_after_secs?: number; error?: { message?: string } } };
        const state = stData.processing_info?.state;
        if (!state || state === 'succeeded') break;
        if (state === 'failed') throw new Error(stData.processing_info?.error?.message || 'Media processing failed');
        waitSec = stData.processing_info?.check_after_secs ?? 2;
      }
    }

    // 5. Optional alt text metadata
    if (altText && altText.trim()) {
      const metaUrl = `${getBaseOrigin()}/i/api/1.1/media/metadata/create.json`;
      await this.requestJson(metaUrl, 'POST', 'media_metadata', {
        media_id: mediaId,
        alt_text: { text: altText.trim().slice(0, 1000) },
      }).catch(() => {});
    }

    onProgress?.(100);
    return mediaId;
  }

  async fetchCommunityTimeline(communityId: string, cursor?: string): Promise<TimelinePage<Tweet>> {
    if (this.isMockMode()) return mockClient.fetchCommunityTimeline(communityId);
    return this.dedupe(`community:${communityId}:${cursor ?? 'top'}`, async () => {
      const vars: Record<string, unknown> = {
        communityId,
        count: 30,
        rankingMode: 'Recency',
        withCommunity: true,
      };
      if (cursor) vars.cursor = cursor;
      const data = await this.graphqlGet('CommunityTweetsTimeline', vars);
      const instructions =
        data?.data?.communityResults?.result?.ranked_community_timeline?.timeline?.instructions ??
        data?.data?.communityResults?.result?.community_timeline?.timeline?.instructions ??
        [];
      return extractTimelineFromInstructions(instructions);
    });
  }

  async votePoll(tweetId: string, cardUri: string, cardName: string, choiceIndex: number): Promise<TweetPoll | null> {
    if (this.isMockMode()) return (await mockClient.votePoll(tweetId, choiceIndex)) ?? null;
    const url = `https://caps.${location.hostname}/v2/capi/passthrough/1`;
    // caps.x.com CORS preflight rejects both x-client-uuid and x-client-transaction-id
    const headers = await this.buildHeaders('/v2/capi/passthrough/1', 'POST', {
      isJson: false,
      includeClientUuid: false,
      includeTransactionId: false,
    });
    headers['content-type'] = 'application/x-www-form-urlencoded';

    const form = new URLSearchParams({
      'twitter:string:card_uri': cardUri,
      'twitter:long:original_tweet_id': tweetId,
      'twitter:string:response_card_name': cardName,
      'twitter:string:selected_choice': String(choiceIndex),
      'twitter:string:cards_platform': 'Web-12',
    });

    this.recordRequest();
    const res = await fetch(url, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: form.toString(),
    });
    if (!res.ok) {
      throw new XApiError({
        code: 'api_error',
        message: `Could not submit poll vote (HTTP ${res.status}).`,
        status: res.status,
        endpoint: '/v2/capi/passthrough/1',
      });
    }

    try {
      const data = (await res.json()) as { card?: Record<string, unknown> };
      const parsed = parsePoll(data?.card);
      if (parsed) {
        return {
          ...parsed,
          cardUri: parsed.cardUri || cardUri,
          selectedChoice: parsed.selectedChoice ?? choiceIndex,
        };
      }
    } catch {
      // Ignore empty/non-JSON response; caller keeps optimistic vote state
    }
    return null;
  }

  async fetchListMembers(listId: string): Promise<User[]> {
    if (this.isMockMode()) return mockClient.fetchListMembers(listId);
    const url = `${getBaseOrigin()}/i/api/1.1/lists/members.json?list_id=${encodeURIComponent(listId)}&count=100&skip_status=true&include_entities=false`;
    const data = await this.requestJson(url, 'GET', 'list_members');
    const users = Array.isArray(data?.users) ? data.users : [];
    return users.map((u: Record<string, unknown>) => parseUser({ rest_id: u.id_str, legacy: u }, String(u.id_str ?? '')));
  }

  async addListMember(listId: string, screenName: string): Promise<User> {
    if (this.isMockMode()) return mockClient.addListMember(listId, screenName);
    const user = await this.fetchUserByScreenName(screenName);
    const url = `${getBaseOrigin()}/i/api/1.1/lists/members/create.json?list_id=${encodeURIComponent(listId)}&user_id=${encodeURIComponent(user.id)}`;
    await this.requestJson(url, 'POST', 'list_add_member');
    return user;
  }

  async removeListMember(listId: string, userId: string): Promise<void> {
    if (this.isMockMode()) return mockClient.removeListMember(listId, userId);
    const url = `${getBaseOrigin()}/i/api/1.1/lists/members/destroy.json?list_id=${encodeURIComponent(listId)}&user_id=${encodeURIComponent(userId)}`;
    await this.requestJson(url, 'POST', 'list_remove_member');
  }

  async likeTweet(tweetId: string): Promise<void> {
    if (this.isMockMode()) return mockClient.likeTweet(tweetId);
    await this.graphqlPost('FavoriteTweet', { tweet_id: tweetId });
  }

  async unlikeTweet(tweetId: string): Promise<void> {
    if (this.isMockMode()) return mockClient.unlikeTweet(tweetId);
    await this.graphqlPost('UnfavoriteTweet', { tweet_id: tweetId });
  }

  async retweet(tweetId: string): Promise<void> {
    if (this.isMockMode()) return mockClient.retweet(tweetId);
    await this.graphqlPost('CreateRetweet', { tweet_id: tweetId, dark_request: false });
  }

  async unretweet(tweetId: string): Promise<void> {
    if (this.isMockMode()) return mockClient.unretweet(tweetId);
    await this.graphqlPost('DeleteRetweet', { source_tweet_id: tweetId, dark_request: false });
  }

  async bookmarkTweet(tweetId: string): Promise<void> {
    if (this.isMockMode()) return mockClient.bookmarkTweet(tweetId);
    await this.graphqlPost('CreateBookmark', { tweet_id: tweetId });
  }

  async unbookmarkTweet(tweetId: string): Promise<void> {
    if (this.isMockMode()) return mockClient.unbookmarkTweet(tweetId);
    await this.graphqlPost('DeleteBookmark', { tweet_id: tweetId });
  }

  async deleteTweet(tweetId: string): Promise<void> {
    if (this.isMockMode()) return mockClient.deleteTweet(tweetId);
    await this.graphqlPost('DeleteTweet', { tweet_id: tweetId, dark_request: false });
  }

  async translateTweet(tweetId: string): Promise<{ text: string; sourceLang: string }> {
    const cached = this.translationCache.get(tweetId);
    if (cached) return cached;

    if (this.isMockMode()) {
      const res = await mockClient.translateTweet(tweetId);
      this.translationCache.set(tweetId, res);
      return res;
    }

    const url = `${getBaseOrigin()}/i/api/1.1/strato/column/None/tweetId=${encodeURIComponent(
      tweetId
    )},destinationLanguage=None,translationSource=Some(Google),feature=None,timeout=None,onlyCached=None/translation/service/translateTweet`;
    const data = await this.requestJson(url, 'GET', 'translate');
    const result = {
      text: String(data?.translation ?? ''),
      sourceLang: String(data?.sourceLanguage ?? 'auto'),
    };
    if (result.text) {
      if (this.translationCache.size > 500) {
        const firstKey = this.translationCache.keys().next().value;
        if (firstKey) this.translationCache.delete(firstKey);
      }
      this.translationCache.set(tweetId, result);
    }
    return result;
  }
}

export const xClient = new XApiClient();
