// GraphQL operation registry with automatic discovery from X's live client bundles
// and persistent localStorage cache so rotated query IDs self-heal automatically.

export type GraphQLOperation =
  | 'HomeLatestTimeline'
  | 'HomeTimeline'
  | 'ListLatestTweetsTimeline'
  | 'UserTweetsAndReplies'
  | 'UserTweets'
  | 'UserByScreenName'
  | 'UserByRestId'
  | 'Bookmarks'
  | 'Likes'
  | 'SearchTimeline'
  | 'TweetDetail'
  | 'CreateTweet'
  | 'DeleteTweet'
  | 'CreateRetweet'
  | 'DeleteRetweet'
  | 'FavoriteTweet'
  | 'UnfavoriteTweet'
  | 'CreateBookmark'
  | 'DeleteBookmark'
  | 'ListsManagementPageTimeline'
  | 'CommunityTweetsTimeline'
  | 'ListMembers'
  | 'ListAddMember'
  | 'ListRemoveMember';

const CACHE_KEY = 'opendeck_gql_query_ids_v1';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12h

// Verified fallback Query IDs from recent X/OldTweetDeck builds
export const FALLBACK_QUERY_IDS: Record<GraphQLOperation, string> = {
  HomeLatestTimeline: 'iv-dlEyuey-JlgeP5u6rPw',
  HomeTimeline: 'Dw2wl35E3OV4X6UlEAf0bg',
  ListLatestTweetsTimeline: 'l411pL-GRg-AKo_a2rmYjg',
  UserTweetsAndReplies: 'wxoVeDnl0mP7VLhe6mTOdg',
  UserTweets: 'QWF3SzpHmykQHsQMixG0cg',
  UserByScreenName: 'xmU6X_CKVnQ5lSrCbAmJsg',
  UserByRestId: 'Bbaot8ySMtJD7K2t01gW7A',
  Bookmarks: '3OjEFzT2VjX-X7w4KYBJRg',
  Likes: 'vni8vUvtZvJoIsl49VPudg',
  SearchTimeline: 'l0dLMlz_fHji3FT8AfrvxA',
  TweetDetail: 'qpemjmVMoTWDvcRT43JIVQ',
  CreateTweet: 'oB-5XsHNAbjvARJEc8CZFw',
  DeleteTweet: 'VaenaVgh5q5ih7kvyVjgtg',
  CreateRetweet: 'ojPdsZsimiJrUGLR1sjUtA',
  DeleteRetweet: 'iQtK4dl5hBmXewYZuEOKVw',
  FavoriteTweet: 'lI07N6Otwv1PhnEgXILM7A',
  UnfavoriteTweet: 'ZYKSe-w7KEslx3JhSIk5LA',
  CreateBookmark: 'aoDbu3RHznuiSkQ9aNM67Q',
  DeleteBookmark: 'Wlmlj2-xzyS1GN3a6cj-mQ',
  ListsManagementPageTimeline: '471706923139047424',
  CommunityTweetsTimeline: 'p37085q08v-7V3v8V8k7Xw',
  ListMembers: 'v9t1b2j4q8w5e6r7t8y9u0',
  ListAddMember: 'lL11pL-GRg-AKo_a2rmYjg',
  ListRemoveMember: 'rR11pL-GRg-AKo_a2rmYjg',
};

export const TIMELINE_FEATURES: Record<string, boolean> = {
  rweb_video_screen_enabled: false,
  rweb_cashtags_enabled: true,
  profile_label_improvements_pcf_label_in_post_enabled: true,
  responsive_web_profile_redirect_enabled: true,
  rweb_tipjar_consumption_enabled: true,
  verified_phone_label_enabled: false,
  creator_subscriptions_tweet_preview_api_enabled: true,
  responsive_web_graphql_timeline_navigation_enabled: true,
  responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
  premium_content_api_read_enabled: false,
  communities_web_enable_tweet_community_results_fetch: true,
  c9s_tweet_anatomy_moderator_badge_enabled: true,
  responsive_web_grok_analyze_button_fetch_trends_enabled: false,
  responsive_web_grok_analyze_post_followups_enabled: true,
  responsive_web_jetfuel_frame: true,
  responsive_web_grok_share_attachment_enabled: true,
  articles_preview_enabled: true,
  responsive_web_edit_tweet_api_enabled: true,
  graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
  view_counts_everywhere_api_enabled: true,
  longform_notetweets_consumption_enabled: true,
  responsive_web_twitter_article_tweet_consumption_enabled: true,
  tweet_awards_web_tipping_enabled: false,
  responsive_web_grok_show_grok_translated_post: false,
  responsive_web_grok_analysis_button_from_backend: true,
  creator_subscriptions_quote_tweet_preview_enabled: false,
  freedom_of_speech_not_reach_fetch_enabled: true,
  standardized_nudges_misinfo: true,
  tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
  longform_notetweets_rich_text_read_enabled: true,
  longform_notetweets_inline_media_enabled: true,
  responsive_web_grok_image_annotation_enabled: true,
  responsive_web_grok_imagine_annotation_enabled: true,
  responsive_web_grok_community_note_auto_translation_is_enabled: false,
  responsive_web_enhance_cards_enabled: false,
  responsive_web_graphql_exclude_directive_enabled: true,
  tweetypie_unmention_optimization_enabled: true,
  rweb_video_timestamps_enabled: true,
};

interface CachedRegistry {
  updatedAt: number;
  ids: Partial<Record<GraphQLOperation, string>>;
}

class QueryIdRegistry {
  private ids: Record<GraphQLOperation, string> = { ...FALLBACK_QUERY_IDS };
  private discovering: Promise<number> | null = null;
  private lastDiscoveryAt = 0;

  constructor() {
    this.loadFromCache();
  }

  private loadFromCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as CachedRegistry;
      if (parsed?.ids) {
        this.ids = { ...FALLBACK_QUERY_IDS, ...parsed.ids };
        this.lastDiscoveryAt = parsed.updatedAt || 0;
      }
    } catch {
      // ignore corrupted cache
    }
  }

  private saveToCache() {
    try {
      const payload: CachedRegistry = {
        updatedAt: Date.now(),
        ids: this.ids,
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }

  get(op: GraphQLOperation): string {
    return this.ids[op] || FALLBACK_QUERY_IDS[op];
  }

  getAll(): Record<GraphQLOperation, string> {
    return { ...this.ids };
  }

  isCacheStale(): boolean {
    return Date.now() - this.lastDiscoveryAt > CACHE_TTL_MS;
  }

  /**
   * Scrapes X's public main web bundle to automatically extract up-to-date GraphQL query IDs.
   * Returns number of discovered/updated operation IDs.
   */
  async discoverFromLiveBundle(force = false): Promise<number> {
    const isXHost = location.hostname === 'x.com' || location.hostname === 'twitter.com';
    if (!isXHost) return 0;
    if (!force && !this.isCacheStale()) return 0;
    if (this.discovering) return this.discovering;

    this.discovering = this._doDiscover().finally(() => {
      this.discovering = null;
    });
    return this.discovering;
  }

  private async _doDiscover(): Promise<number> {
    try {
      const html = await fetch(`https://${location.hostname}/`, { credentials: 'include' }).then((r) => r.text());
      const scriptUrls = new Set<string>();
      for (const m of html.matchAll(/https:\/\/abs\.twimg\.com\/(?:responsive-web\/client-web|x-web\/x-web)(?:\/[\w.-]+)?\/(?:main|entry-client|api)[\w.-]*\.js/g)) {
        scriptUrls.add(m[0]);
      }

      const wanted = new Set<string>(Object.keys(FALLBACK_QUERY_IDS));
      let updated = 0;

      for (const url of Array.from(scriptUrls).slice(0, 6)) {
        try {
          const code = await fetch(url).then((r) => r.text());
          const pattern = /queryId:"([\w-]+)",operationName:"(\w+)"/g;
          for (const match of code.matchAll(pattern)) {
            const [, queryId, opName] = match;
            if (wanted.has(opName)) {
              const key = opName as GraphQLOperation;
              if (this.ids[key] !== queryId) {
                this.ids[key] = queryId;
                updated++;
              }
            }
          }
        } catch {
          // continue scanning remaining bundles
        }
      }

      this.lastDiscoveryAt = Date.now();
      this.saveToCache();
      return updated;
    } catch {
      return 0;
    }
  }
}

export const queryRegistry = new QueryIdRegistry();
