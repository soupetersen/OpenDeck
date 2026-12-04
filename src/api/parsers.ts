import type {
  CommunityNote,
  MediaItem,
  MediaVariant,
  NotificationItem,
  NotificationKind,
  PollChoice,
  TimelinePage,
  ThreadResult,
  Tweet,
  TweetArticle,
  TweetCard,
  TweetCommunity,
  TweetEntities,
  TweetPoll,
  User,
} from '../types/twitter';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;

export function parseUser(result: Raw | undefined, fallbackId?: string): User {
  const legacy: Raw = result?.legacy ?? {};
  const id = String(result?.rest_id ?? legacy.id_str ?? fallbackId ?? '0');

  const rawAvatar: string =
    result?.avatar?.image_url ??
    legacy.profile_image_url_https ??
    legacy.profile_image_url ??
    '';

  const avatarUrl = rawAvatar
    ? rawAvatar.replace(/^http:\/\//, 'https://').replace('_normal.', '_bigger.')
    : `https://abs.twimg.com/sticky/default_profile_images/default_profile_bigger.png`;

  const verifiedType = result?.is_blue_verified
    ? 'Blue'
    : result?.verification?.verified_type ?? legacy.verified_type;

  const rel: Raw = result?.relationship_perspectives ?? {};

  return {
    id,
    name: String(result?.core?.name ?? legacy.name ?? 'Unknown'),
    screenName: String(result?.core?.screen_name ?? legacy.screen_name ?? 'unknown'),
    avatarUrl,
    bannerUrl: result?.banner?.image_url ?? legacy.profile_banner_url,
    bio: result?.profile_bio?.description ?? legacy.description,
    location: result?.location?.location ?? legacy.location,
    website: result?.website?.url ?? legacy.url,
    verified: Boolean(result?.is_blue_verified || result?.verification?.verified || legacy.verified),
    verifiedType,
    protected: Boolean(result?.privacy?.protected ?? legacy.protected),
    followersCount: Number(result?.relationship_counts?.followers ?? legacy.followers_count ?? 0),
    followingCount: Number(result?.relationship_counts?.following ?? legacy.friends_count ?? 0),
    tweetsCount: Number(result?.tweet_counts?.tweets ?? legacy.statuses_count ?? 0),
    createdAt: result?.core?.created_at ?? legacy.created_at,
    following: Boolean(rel.following ?? legacy.following),
    followedBy: Boolean(rel.followed_by ?? legacy.followed_by),
    muting: Boolean(rel.muting ?? legacy.muting),
    blocking: Boolean(rel.blocking ?? legacy.blocking),
  };
}

function parseMediaList(rawMedia: Raw[] | undefined, sensitive?: boolean): MediaItem[] {
  if (!Array.isArray(rawMedia)) return [];
  return rawMedia
    .map((m): MediaItem | null => {
      const id = String(m.id_str ?? m.media_key ?? m.id ?? Math.random());
      const type = (m.type === 'video' || m.type === 'animated_gif' ? m.type : 'photo') as MediaItem['type'];
      const previewUrl = String(m.media_url_https ?? m.media_url ?? '').replace(/^http:\/\//, 'https://');
      if (!previewUrl) return null;

      const variants: MediaVariant[] = Array.isArray(m.video_info?.variants)
        ? m.video_info.variants
            .filter((v: Raw) => typeof v?.url === 'string')
            .map((v: Raw) => ({
              bitrate: typeof v.bitrate === 'number' ? v.bitrate : undefined,
              contentType: String(v.content_type ?? ''),
              url: String(v.url),
            }))
        : [];

      const hlsVariant = variants.find((v) => v.contentType.includes('mpegURL'));
      const mp4Variants = variants
        .filter((v) => v.contentType === 'video/mp4')
        .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));

      return {
        id,
        type,
        url: String(m.url ?? previewUrl),
        previewUrl,
        altText: m.ext_alt_text ?? m.alt_text,
        width: m.original_info?.width ?? m.sizes?.large?.w,
        height: m.original_info?.height ?? m.sizes?.large?.h,
        durationMs: m.video_info?.duration_millis,
        hlsUrl: hlsVariant?.url,
        mp4Url: mp4Variants[0]?.url,
        variants,
        sensitive: Boolean(sensitive || m.ext_sensitive_media_warning),
      };
    })
    .filter((item): item is MediaItem => item !== null);
}

export function parseTweetCard(card: Raw | undefined): TweetCard | undefined {
  const legacy = card?.legacy;
  if (!legacy) return undefined;

  const bindings: Record<string, Raw> = Array.isArray(legacy.binding_values)
    ? Object.fromEntries(
        legacy.binding_values
          .filter((entry: Raw) => entry?.key && entry.value)
          .map((entry: Raw) => [entry.key, entry.value])
      )
    : legacy.binding_values || {};

  // Handle unified_card format (modern X link cards)
  if (legacy.name === 'unified_card' && typeof bindings.unified_card?.string_value === 'string') {
    try {
      const payload = JSON.parse(bindings.unified_card.string_value) as Raw;
      const objects: Record<string, Raw> = payload.component_objects || {};
      const order: string[] = Array.isArray(payload.layout?.data?.slides)
        ? payload.layout.data.slides.flat()
        : Array.isArray(payload.components)
          ? payload.components
          : [];

      const details = order.map((k) => objects[k]).find((v) => v?.type === 'details')?.data;
      const mediaComp = order
        .map((k) => objects[k])
        .find((v) => v?.type === 'media' || v?.type === 'swipeable_media');
      const slot = mediaComp?.type === 'swipeable_media' ? mediaComp.data?.media_list?.[0] : mediaComp?.data;
      const media = slot?.id ? payload.media_entities?.[slot.id] : undefined;

      const destKey = slot?.destination || mediaComp?.data?.destination || details?.destination;
      const dest = destKey ? payload.destination_objects?.[destKey] : undefined;
      const urlStr = dest?.data?.url_data?.url;
      if (typeof urlStr === 'string' && /^https?:\/\//.test(urlStr)) {
        const parsedUrl = new URL(urlStr);
        const domain = dest?.data?.url_data?.vanity || parsedUrl.hostname;
        return {
          url: urlStr,
          title: details?.title?.content || domain,
          description: details?.subtitle?.content,
          domain,
          imageUrl: media?.media_url_https || media?.media_url,
        };
      }
    } catch {
      // fall through
    }
  }

  const cardUrl: string | undefined = bindings.card_url?.string_value ?? legacy.url;
  const title: string | undefined = bindings.title?.string_value;
  if (!cardUrl || !title || !/^https?:\/\//.test(cardUrl)) return undefined;

  const domain =
    bindings.vanity_url?.string_value ??
    bindings.domain?.string_value ??
    (() => {
      try {
        return new URL(cardUrl).hostname;
      } catch {
        return '';
      }
    })();

  const imageUrl =
    bindings.summary_photo_image_large?.image_value?.url ??
    bindings.photo_image_full_size_large?.image_value?.url ??
    bindings.thumbnail_image_large?.image_value?.url ??
    bindings.summary_photo_image?.image_value?.url ??
    bindings.thumbnail_image?.image_value?.url;

  return {
    url: cardUrl,
    title,
    description: bindings.description?.string_value,
    domain,
    imageUrl,
  };
}

function parseNoteTweet(result: Raw): { text: string; entities: Raw } | null {
  const ntr = result?.note_tweet?.note_tweet_results;
  if (!ntr) return null;
  if (ntr.result && typeof ntr.result.text === 'string') {
    return {
      text: ntr.result.text,
      entities: ntr.result.entity_set ?? {},
    };
  }
  if (typeof ntr.text === 'string') {
    return {
      text: ntr.text,
      entities: ntr.entity_set ?? {},
    };
  }
  return null;
}

function normalizeEntities(raw: Raw | undefined): TweetEntities {
  return {
    urls: Array.isArray(raw?.urls)
      ? raw.urls
          .filter((u: Raw) => typeof u?.url === 'string')
          .map((u: Raw) => ({
            url: String(u.url),
            expandedUrl: String(u.expanded_url ?? u.url),
            displayUrl: String(u.display_url ?? u.expanded_url ?? u.url),
            indices: Array.isArray(u.indices) ? [Number(u.indices[0]), Number(u.indices[1])] : [0, 0],
          }))
      : [],
    hashtags: Array.isArray(raw?.hashtags) ? raw.hashtags.map((h: Raw) => String(h.text ?? '')).filter(Boolean) : [],
    mentions: Array.isArray(raw?.user_mentions)
      ? raw.user_mentions.map((m: Raw) => String(m.screen_name ?? '')).filter(Boolean)
      : [],
    symbols: Array.isArray(raw?.symbols) ? raw.symbols.map((s: Raw) => String(s.text ?? '')).filter(Boolean) : [],
  };
}

function parseCommunityNote(pivot: Raw | undefined): CommunityNote | undefined {
  if (!pivot) return undefined;
  const text = pivot.subtitle?.text ?? pivot.shorttitle;
  if (!text) return undefined;
  return {
    title: String(pivot.title ?? 'Context added by readers'),
    text: String(text),
  };
}

function toIsoDate(rawDate: unknown, fallbackMs?: unknown): string {
  if (typeof fallbackMs === 'number' && !Number.isNaN(fallbackMs)) {
    return new Date(fallbackMs).toISOString();
  }
  if (typeof rawDate === 'string' && rawDate) {
    const parsed = new Date(rawDate);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return new Date().toISOString();
}

function stripTrailingMediaUrls(text: string, media: MediaItem[]): string {
  let out = text;
  for (const m of media) {
    if (m.url && out.includes(m.url)) {
      out = out.replace(m.url, '').trim();
    }
  }
  return out;
}

export function parsePoll(card: Raw | undefined): TweetPoll | undefined {
  const legacy = card?.legacy ?? card;
  if (!legacy || typeof legacy.name !== 'string' || !legacy.name.includes('poll')) return undefined;

  const bindings: Record<string, Raw> = Array.isArray(legacy.binding_values)
    ? Object.fromEntries(
        legacy.binding_values
          .filter((entry: Raw) => entry?.key && entry.value)
          .map((entry: Raw) => [entry.key, entry.value])
      )
    : legacy.binding_values || {};

  const choices: PollChoice[] = [];
  for (let i = 1; i <= 4; i++) {
    const label = bindings[`choice${i}_label`]?.string_value;
    if (typeof label === 'string' && label.length > 0) {
      const votes = Number(bindings[`choice${i}_count`]?.string_value ?? 0);
      choices.push({ index: i, label, votes: Number.isNaN(votes) ? 0 : votes });
    }
  }
  if (choices.length < 2) return undefined;

  const totalVotes = choices.reduce((acc, c) => acc + c.votes, 0);
  const selectedRaw = bindings.selected_choice?.string_value;
  const selectedChoice = selectedRaw ? Number(selectedRaw) : undefined;

  return {
    cardUri: String(legacy.url ?? card?.rest_id ?? ''),
    cardName: legacy.name,
    choices,
    totalVotes,
    endsAt: bindings.end_datetime_utc?.string_value,
    isFinal: Boolean(bindings.counts_are_final?.boolean_value),
    selectedChoice: selectedChoice && !Number.isNaN(selectedChoice) ? selectedChoice : undefined,
  };
}

export function parseArticle(result: Raw | undefined, tweetId: string): TweetArticle | undefined {
  const art = result?.article?.article_results?.result;
  if (!art || typeof art.title !== 'string') return undefined;

  const blocks: Raw[] = art.content_state?.blocks ?? [];
  const paragraphs = blocks
    .map((b) => (typeof b?.text === 'string' ? b.text.trim() : ''))
    .filter(Boolean);

  return {
    id: String(art.rest_id ?? art.id ?? tweetId),
    title: art.title,
    previewText: typeof art.preview_text === 'string' ? art.preview_text : paragraphs[0],
    coverImageUrl:
      art.cover_media?.media_info?.original_img_url ??
      art.cover_media?.media_info?.url,
    paragraphs: paragraphs.length > 0 ? paragraphs : undefined,
    url: `https://x.com/i/article/${art.rest_id ?? tweetId}`,
  };
}

function parseCommunity(result: Raw | undefined): TweetCommunity | undefined {
  const comm = result?.community_results?.result;
  if (!comm || !comm.name) return undefined;
  return {
    id: String(comm.id_str ?? comm.rest_id ?? ''),
    name: String(comm.name),
    memberCount: comm.member_count != null ? Number(comm.member_count) : undefined,
  };
}

export function parseTweet(rawResult: Raw | undefined, depth = 0): Tweet | null {
  if (!rawResult || depth > 3) return null;

  // Unwrap TweetWithVisibilityResults wrapper
  const limitation = rawResult.limitedActionResults?.limited_actions?.find((e: Raw) => e.action === 'Reply');
  const result: Raw = rawResult.legacy || rawResult.details ? rawResult : rawResult.tweet;
  if (!result) return null;

  const legacy: Raw = result.legacy ?? {};
  const userRaw: Raw | undefined = result.core?.user_results?.result;
  if (!userRaw) return null;

  const author = parseUser(userRaw, legacy.user_id_str);
  const id = String(result.rest_id ?? legacy.id_str ?? '');
  if (!id) return null;

  // Handle retweet wrapper cleanly: lift inner tweet and attach `retweetedBy`
  const rtResult = legacy.retweeted_status_result?.result ?? result.retweeted_tweet_results?.result;
  if (rtResult && depth === 0) {
    const inner = parseTweet(rtResult, depth + 1);
    if (inner) {
      return {
        ...inner,
        id,
        retweetedStatusId: inner.id,
        retweetedBy: author,
        createdAt: toIsoDate(legacy.created_at, result.details?.created_at_ms),
      };
    }
  }

  const note = parseNoteTweet(result);
  const rawText =
    note?.text ??
    legacy.full_text ??
    result.details?.full_text ??
    legacy.text ??
    '';

  const rawEntities = note?.entities ?? legacy.entities ?? {
    hashtags: result.details?.hashtag_entities,
    user_mentions: result.mention_entities,
    urls: result.url_entities,
  };

  const rawMedia =
    legacy.extended_entities?.media ??
    legacy.entities?.media ??
    result.media_entities2;

  const media = parseMediaList(rawMedia, legacy.possibly_sensitive);
  const entities = normalizeEntities(rawEntities);

  const quoteResult =
    result.quoted_status_result?.result ??
    legacy.quoted_status_result?.result ??
    result.quoted_tweet_results?.result;

  const quotedTweet = quoteResult ? parseTweet(quoteResult, depth + 1) ?? undefined : undefined;

  let cleanText = stripTrailingMediaUrls(String(rawText), media);
  // Strip trailing quoted tweet link if we rendered the quote card
  if (quotedTweet) {
    for (const u of entities.urls) {
      if (u.expandedUrl.includes(`/status/${quotedTweet.id}`)) {
        cleanText = cleanText.replace(u.url, '').trim();
      }
    }
  }

  const counts: Raw = result.counts ?? {};
  const poll = parsePoll(result.card);
  const article = parseArticle(result, id);
  const community = parseCommunity(result);
  const editIds: unknown =
    result.edit_control?.edit_tweet_ids ??
    result.edit_control?.edit_control_initial?.edit_tweet_ids;
  const isEdited = Array.isArray(editIds) && editIds.length > 1;

  return {
    id,
    conversationId: legacy.conversation_id_str ? String(legacy.conversation_id_str) : undefined,
    text: cleanText,
    createdAt: toIsoDate(legacy.created_at, result.details?.created_at_ms),
    user: author,
    media,
    entities,
    card: poll ? undefined : parseTweetCard(result.card),
    poll,
    article,
    community,
    communityNote: parseCommunityNote(result.birdwatch_pivot),
    quotedTweet,
    inReplyToTweetId: legacy.in_reply_to_status_id_str ? String(legacy.in_reply_to_status_id_str) : undefined,
    inReplyToScreenName: legacy.in_reply_to_screen_name ? String(legacy.in_reply_to_screen_name) : undefined,
    replyCount: Number(legacy.reply_count ?? counts.reply_count ?? 0),
    retweetCount: Number(legacy.retweet_count ?? counts.retweet_count ?? 0),
    likeCount: Number(legacy.favorite_count ?? counts.favorite_count ?? 0),
    quoteCount: Number(legacy.quote_count ?? counts.quote_count ?? 0),
    bookmarkCount: legacy.bookmark_count != null ? Number(legacy.bookmark_count) : undefined,
    viewsCount: result.views?.count != null ? Number(result.views.count) : undefined,
    liked: Boolean(legacy.favorited),
    retweeted: Boolean(legacy.retweeted),
    bookmarked: Boolean(legacy.bookmarked),
    lang: legacy.lang,
    source: typeof result.source === 'string' ? result.source.replace(/<[^>]+>/g, '') : undefined,
    isNoteTweet: Boolean(note),
    isEdited,
    possiblySensitive: Boolean(legacy.possibly_sensitive),
    limitedReplyText: limitation?.prompt?.subtext?.text,
  };
}

export function extractTimelineFromInstructions(instructions: Raw[] | undefined): TimelinePage<Tweet> {
  if (!Array.isArray(instructions)) return { items: [] };

  const tweets: Tweet[] = [];
  const seen = new Set<string>();
  let topCursor: string | undefined;
  let bottomCursor: string | undefined;

  const pushTweet = (raw: Raw | undefined, threadModuleId?: string) => {
    const parsed = parseTweet(raw);
    if (!parsed) return;
    if (parsed.user.muting || parsed.user.blocking) return;
    if (seen.has(parsed.id)) return;
    seen.add(parsed.id);
    if (threadModuleId) {
      parsed.threadModuleId = threadModuleId;
    }
    tweets.push(parsed);
  };

  for (const inst of instructions) {
    const entries: Raw[] = [];
    if (inst.type === 'TimelineAddEntries' && Array.isArray(inst.entries)) {
      entries.push(...inst.entries);
    } else if (inst.type === 'TimelineReplaceEntry' && inst.entry) {
      entries.push(inst.entry);
    } else if (inst.type === 'TimelinePinEntry' && inst.entry) {
      entries.push(inst.entry);
    }

    for (const entry of entries) {
      const entryId = String(entry?.entryId ?? '');
      // Skip promoted ads
      if (entryId.startsWith('promoted-tweet-') || entry?.content?.itemContent?.promotedMetadata) {
        continue;
      }

      if (entryId.startsWith('cursor-top-') || entryId.startsWith('sq-cursor-top-')) {
        topCursor = entry.content?.value ?? entry.content?.itemContent?.value;
        continue;
      }
      if (entryId.startsWith('cursor-bottom-') || entryId.startsWith('sq-cursor-bottom-')) {
        bottomCursor = entry.content?.value ?? entry.content?.itemContent?.value;
        continue;
      }

      if (entry.content?.itemContent?.tweet_results?.result) {
        pushTweet(entry.content.itemContent.tweet_results.result);
      } else if (Array.isArray(entry.content?.items)) {
        const tweetSubs = entry.content.items.filter(
          (sub: Raw) => Boolean(sub?.item?.itemContent?.tweet_results?.result)
        );
        const isConversationModule =
          tweetSubs.length > 1 ||
          entry.content?.displayType === 'VerticalConversation' ||
          entryId.includes('conversation');
        const moduleId = isConversationModule && tweetSubs.length > 1
          ? entryId || `module-${tweets.length}`
          : undefined;
        for (const sub of tweetSubs) {
          pushTweet(sub.item.itemContent.tweet_results.result, moduleId);
        }
      }
    }
  }

  return { items: tweets, topCursor, bottomCursor };
}

/**
 * Determines whether two adjacent tweets in a timeline column belong to the
 * same visual conversation thread (parent above, reply below).
 */
export function areTweetsThreaded(parent: Tweet, child: Tweet): boolean {
  if (parent.retweetedBy || child.retweetedBy) return false;
  if (parent.threadModuleId && child.threadModuleId && parent.threadModuleId === child.threadModuleId) {
    return true;
  }
  const parentId = parent.retweetedStatusId ?? parent.id;
  if (child.inReplyToTweetId && child.inReplyToTweetId === parentId) {
    return true;
  }
  if (
    parent.conversationId &&
    child.conversationId &&
    parent.conversationId === child.conversationId &&
    Boolean(child.inReplyToTweetId)
  ) {
    const parentTs = new Date(parent.createdAt).getTime();
    const childTs = new Date(child.createdAt).getTime();
    if (parentId === child.conversationId || (!Number.isNaN(parentTs) && !Number.isNaN(childTs) && childTs >= parentTs)) {
      return true;
    }
  }
  return false;
}

export function extractThreadFromInstructions(instructions: Raw[] | undefined, focalId: string): ThreadResult {
  const page = extractTimelineFromInstructions(instructions);
  const focalIndex = page.items.findIndex((t) => t.id === focalId || t.retweetedStatusId === focalId);
  if (focalIndex === -1) {
    return {
      ancestors: [],
      focalTweet: page.items[0],
      replies: page.items.slice(1),
      bottomCursor: page.bottomCursor,
    };
  }
  return {
    ancestors: page.items.slice(0, focalIndex),
    focalTweet: page.items[focalIndex],
    replies: page.items.slice(focalIndex + 1),
    bottomCursor: page.bottomCursor,
  };
}

export function parseV2Notifications(payload: Raw): TimelinePage<NotificationItem> {
  const globalUsers: Record<string, Raw> = payload?.globalObjects?.users ?? {};
  const globalTweets: Record<string, Raw> = payload?.globalObjects?.tweets ?? {};
  const globalNotifs: Record<string, Raw> = payload?.globalObjects?.notifications ?? {};
  const instructions: Raw[] = payload?.timeline?.instructions ?? [];

  const toUser = (uid: string): User | null => {
    const u = globalUsers[uid];
    if (!u) return null;
    return parseUser({ rest_id: uid, legacy: u }, uid);
  };

  const toTweet = (tid: string): Tweet | undefined => {
    const t = globalTweets[tid];
    if (!t) return undefined;
    const u = globalUsers[t.user_id_str];
    if (!u) return undefined;
    return (
      parseTweet({
        rest_id: tid,
        legacy: t,
        core: { user_results: { result: { rest_id: t.user_id_str, legacy: u } } },
      }) ?? undefined
    );
  };

  const items: NotificationItem[] = [];
  let topCursor: string | undefined;
  let bottomCursor: string | undefined;

  for (const inst of instructions) {
    const entries: Raw[] = inst?.addEntries?.entries ?? [];
    for (const entry of entries) {
      const entryId = String(entry?.entryId ?? '');
      if (entryId.startsWith('cursor-top-')) {
        topCursor = entry?.content?.operation?.cursor?.value;
        continue;
      }
      if (entryId.startsWith('cursor-bottom-')) {
        bottomCursor = entry?.content?.operation?.cursor?.value;
        continue;
      }

      // Direct tweet entry (e.g. mentions)
      const directTweetId = entry?.content?.item?.content?.tweet?.id;
      if (directTweetId) {
        const tweet = toTweet(String(directTweetId));
        if (tweet) {
          items.push({
            id: entryId || `mention-${tweet.id}`,
            kind: tweet.inReplyToTweetId ? 'reply' : 'mention',
            timestampMs: new Date(tweet.createdAt).getTime(),
            message: `${tweet.user.name} mentioned you`,
            actors: [tweet.user],
            tweet,
          });
        }
        continue;
      }

      // Aggregated notification entry
      const notifId = entry?.content?.item?.content?.notification?.id;
      const notif = notifId ? globalNotifs[notifId] : undefined;
      if (!notif) continue;

      const iconId = String(notif.icon?.id ?? '');
      let kind: NotificationKind = 'generic';
      if (iconId.includes('heart')) kind = 'like';
      else if (iconId.includes('retweet')) kind = 'retweet';
      else if (iconId.includes('person')) kind = 'follow';
      else if (iconId.includes('reply')) kind = 'reply';
      else if (iconId.includes('quote')) kind = 'quote';

      const userIds: string[] = notif.template?.aggregateUserActionsV1?.fromUsers?.map((u: Raw) => String(u.user?.id)) ?? [];
      const actors = userIds.map(toUser).filter((u): u is User => u !== null);
      const targetTweetId = notif.template?.aggregateUserActionsV1?.targetObjects?.[0]?.tweet?.id;
      const tweet = targetTweetId ? toTweet(String(targetTweetId)) : undefined;

      items.push({
        id: String(notif.id ?? entryId),
        kind,
        timestampMs: Number(notif.timestampMs ?? Date.now()),
        message: String(notif.message?.text ?? ''),
        actors,
        tweet,
      });
    }
  }

  return { items, topCursor, bottomCursor };
}
