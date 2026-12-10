import { describe, expect, it } from 'vitest';
import {
  areTweetsThreaded,
  extractTimelineFromInstructions,
  parsePoll,
  parseTweet,
  parseTweetCard,
  parseUser,
  parseV2Notifications,
} from '../src/api/parsers';
import { useTimelineStore } from '../src/store/useTimelineStore';
import { extractUserIdFromCookieString } from '../src/api/xClient';

describe('GraphQL & Notification Parsers', () => {
  it('parses modern 2026 X user schema with core/avatar/counts', () => {
    const user = parseUser({
      rest_id: '12345',
      is_blue_verified: true,
      core: { name: 'Ana Silva', screen_name: 'anasilva' },
      avatar: { image_url: 'http://pbs.twimg.com/profile_images/1/pic_normal.jpg' },
      relationship_counts: { followers: 5200, following: 310 },
      tweet_counts: { tweets: 980 },
      profile_bio: { description: 'Frontend dev' },
    });

    expect(user.id).toBe('12345');
    expect(user.name).toBe('Ana Silva');
    expect(user.screenName).toBe('anasilva');
    expect(user.avatarUrl).toBe('https://pbs.twimg.com/profile_images/1/pic_bigger.jpg');
    expect(user.verified).toBe(true);
    expect(user.followersCount).toBe(5200);
    expect(user.followingCount).toBe(310);
    expect(user.bio).toBe('Frontend dev');
  });

  it('unwraps TweetWithVisibilityResults, expands Note Tweets, and extracts video MP4 + HLS', () => {
    const tweet = parseTweet({
      __typename: 'TweetWithVisibilityResults',
      tweet: {
        rest_id: '999',
        core: {
          user_results: {
            result: {
              rest_id: '42',
              legacy: { name: 'Dev', screen_name: 'devuser' },
            },
          },
        },
        note_tweet: {
          note_tweet_results: {
            result: {
              text: 'This is a long note tweet with full text beyond 280 chars https://t.co/vid',
              entity_set: { urls: [], hashtags: [{ text: 'OpenDeck' }], user_mentions: [] },
            },
          },
        },
        legacy: {
          id_str: '999',
          full_text: 'Truncated...',
          created_at: 'Thu Dec 03 18:00:00 +0000 2026',
          favorite_count: 150,
          retweet_count: 20,
          reply_count: 5,
          quote_count: 2,
          extended_entities: {
            media: [
              {
                id_str: 'm1',
                type: 'video',
                url: 'https://t.co/vid',
                media_url_https: 'https://pbs.twimg.com/ext_tw_video_thumb/1.jpg',
                video_info: {
                  duration_millis: 12000,
                  variants: [
                    { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/stream.m3u8' },
                    { bitrate: 832000, content_type: 'video/mp4', url: 'https://video.twimg.com/low.mp4' },
                    { bitrate: 2176000, content_type: 'video/mp4', url: 'https://video.twimg.com/high.mp4' },
                  ],
                },
              },
            ],
          },
        },
      },
    });

    expect(tweet).not.toBeNull();
    expect(tweet?.isNoteTweet).toBe(true);
    expect(tweet?.text).toBe('This is a long note tweet with full text beyond 280 chars');
    expect(tweet?.media[0].hlsUrl).toBe('https://video.twimg.com/stream.m3u8');
    expect(tweet?.media[0].mp4Url).toBe('https://video.twimg.com/high.mp4');
    expect(tweet?.likeCount).toBe(150);
  });

  it('extracts unified_card link previews cleanly', () => {
    const card = parseTweetCard({
      legacy: {
        name: 'unified_card',
        binding_values: [
          {
            key: 'unified_card',
            value: {
              string_value: JSON.stringify({
                type: 'image_website',
                components: ['media1', 'details1'],
                component_objects: {
                  media1: { type: 'media', data: { id: 'img1', destination: 'dest1' } },
                  details1: { type: 'details', data: { title: { content: 'OpenDeck Release' }, subtitle: { content: 'Modern UI' }, destination: 'dest1' } },
                },
                media_entities: { img1: { type: 'photo', media_url_https: 'https://pbs.twimg.com/card.jpg' } },
                destination_objects: { dest1: { type: 'browser', data: { url_data: { url: 'https://github.com/soupetersen/OpenDeck', vanity: 'github.com' } } } },
              }),
            },
          },
        ],
      },
    });

    expect(card?.title).toBe('OpenDeck Release');
    expect(card?.domain).toBe('github.com');
    expect(card?.imageUrl).toBe('https://pbs.twimg.com/card.jpg');
  });

  it('skips promoted entries and reads top/bottom cursors from timeline instructions', () => {
    const page = extractTimelineFromInstructions([
      {
        type: 'TimelineAddEntries',
        entries: [
          { entryId: 'cursor-top-1', content: { value: 'TOP_CUR' } },
          { entryId: 'promoted-tweet-1', content: { itemContent: { tweet_results: { result: { rest_id: 'ad' } } } } },
          {
            entryId: 'tweet-100',
            content: {
              itemContent: {
                tweet_results: {
                  result: {
                    rest_id: '100',
                    core: { user_results: { result: { rest_id: '1', legacy: { name: 'U', screen_name: 'u' } } } },
                    legacy: { id_str: '100', full_text: 'Hello OpenDeck', created_at: 'Thu Dec 03 18:00:00 +0000 2026' },
                  },
                },
              },
            },
          },
          { entryId: 'cursor-bottom-1', content: { value: 'BOT_CUR' } },
        ],
      },
    ]);

    expect(page.items).toHaveLength(1);
    expect(page.items[0].id).toBe('100');
    expect(page.topCursor).toBe('TOP_CUR');
    expect(page.bottomCursor).toBe('BOT_CUR');
  });

  it('parses v2 notifications payload', () => {
    const res = parseV2Notifications({
      globalObjects: {
        users: { '1': { name: 'Maria', screen_name: 'maria' } },
        tweets: { '50': { id_str: '50', user_id_str: '1', full_text: 'Nice deck!', created_at: 'Thu Dec 03 18:00:00 +0000 2026' } },
        notifications: {
          'n-1': {
            id: 'n-1',
            timestampMs: '1764790000000',
            icon: { id: 'heart_icon' },
            message: { text: 'Maria liked your post' },
            template: {
              aggregateUserActionsV1: {
                fromUsers: [{ user: { id: '1' } }],
                targetObjects: [{ tweet: { id: '50' } }],
              },
            },
          },
        },
      },
      timeline: {
        instructions: [
          {
            addEntries: {
              entries: [{ entryId: 'notification-n-1', content: { item: { content: { notification: { id: 'n-1' } } } } }],
            },
          },
        ],
      },
    });

    expect(res.items).toHaveLength(1);
    expect(res.items[0].kind).toBe('like');
    expect(res.items[0].actors[0].screenName).toBe('maria');
    expect(res.items[0].tweet?.text).toBe('Nice deck!');
  });

  it('parses interactive Polls, X Articles, Communities, and Edited tweet flags', () => {
    const tweet = parseTweet({
      rest_id: '777',
      core: {
        user_results: {
          result: { rest_id: '9', legacy: { name: 'Editor', screen_name: 'editor' } },
        },
      },
      edit_control: {
        edit_tweet_ids: ['776', '777'],
      },
      community_results: {
        result: {
          id_str: 'comm-42',
          name: 'TypeScript BR',
          member_count: 1500,
        },
      },
      article: {
        article_results: {
          result: {
            rest_id: 'art-1',
            title: 'Deep Dive OpenDeck',
            preview_text: 'Resumo do artigo',
            cover_media: { media_info: { original_img_url: 'https://pbs.twimg.com/art.jpg' } },
            content_state: {
              blocks: [{ text: 'Primeiro parágrafo.' }, { text: 'Segundo parágrafo.' }],
            },
          },
        },
      },
      card: {
        rest_id: 'card://poll-777',
        legacy: {
          name: 'poll2choice_text_only',
          binding_values: [
            { key: 'choice1_label', value: { string_value: 'Sim' } },
            { key: 'choice1_count', value: { string_value: '40' } },
            { key: 'choice2_label', value: { string_value: 'Não' } },
            { key: 'choice2_count', value: { string_value: '10' } },
            { key: 'counts_are_final', value: { boolean_value: false } },
          ],
        },
      },
      legacy: {
        id_str: '777',
        full_text: 'Confira enquete e artigo!',
        created_at: 'Thu Dec 03 18:00:00 +0000 2026',
        bookmark_count: 12,
      },
    });

    expect(tweet).not.toBeNull();
    expect(tweet?.isEdited).toBe(true);
    expect(tweet?.bookmarkCount).toBe(12);
    expect(tweet?.community).toEqual({ id: 'comm-42', name: 'TypeScript BR', memberCount: 1500 });
    expect(tweet?.article?.title).toBe('Deep Dive OpenDeck');
    expect(tweet?.article?.paragraphs).toEqual(['Primeiro parágrafo.', 'Segundo parágrafo.']);
    expect(tweet?.poll?.choices).toHaveLength(2);
    expect(tweet?.poll?.totalVotes).toBe(50);
    expect(tweet?.poll?.isFinal).toBe(false);
  });

  it('groups multi-tweet conversation modules and detects threaded replies (direct and skipped)', () => {
    const page = extractTimelineFromInstructions([
      {
        type: 'TimelineAddEntries',
        entries: [
          {
            entryId: 'home-conversation-100',
            content: {
              displayType: 'VerticalConversation',
              items: [
                {
                  item: {
                    itemContent: {
                      tweet_results: {
                        result: {
                          rest_id: '100',
                          core: { user_results: { result: { rest_id: '1', legacy: { name: 'Danzinho', screen_name: 'eudanzinho' } } } },
                          legacy: {
                            id_str: '100',
                            conversation_id_str: '100',
                            full_text: 'Pé quente.',
                            created_at: 'Thu Dec 03 10:00:00 +0000 2026',
                          },
                        },
                      },
                    },
                  },
                },
                {
                  item: {
                    itemContent: {
                      tweet_results: {
                        result: {
                          rest_id: '200',
                          core: { user_results: { result: { rest_id: '2', legacy: { name: 'Rodri', screen_name: 'rodri_ecb' } } } },
                          legacy: {
                            id_str: '200',
                            conversation_id_str: '100',
                            in_reply_to_status_id_str: '150',
                            in_reply_to_screen_name: '_ecbruno',
                            full_text: '@_ecbruno @eudanzinho reply text',
                            created_at: 'Thu Dec 03 20:00:00 +0000 2026',
                          },
                        },
                      },
                    },
                  },
                },
              ],
            },
          },
          {
            entryId: 'tweet-300',
            content: {
              itemContent: {
                tweet_results: {
                  result: {
                    rest_id: '300',
                    core: { user_results: { result: { rest_id: '3', legacy: { name: 'Other', screen_name: 'other' } } } },
                    legacy: {
                      id_str: '300',
                      conversation_id_str: '300',
                      full_text: 'Unrelated post',
                      created_at: 'Thu Dec 03 20:05:00 +0000 2026',
                    },
                  },
                },
              },
            },
          },
        ],
      },
    ]);

    expect(page.items).toHaveLength(3);
    expect(page.items[0].threadModuleId).toBe('home-conversation-100');
    expect(page.items[1].threadModuleId).toBe('home-conversation-100');
    expect(page.items[2].threadModuleId).toBeUndefined();

    // Parent + reply from same module (even with omitted middle reply 150) are threaded
    expect(areTweetsThreaded(page.items[0], page.items[1])).toBe(true);
    // Reply + unrelated next tweet are NOT threaded
    expect(areTweetsThreaded(page.items[1], page.items[2])).toBe(false);
  });

  it('parses caps.x.com CAPI poll vote responses and persists off-column poll overrides', () => {
    const capiPoll = parsePoll({
      name: 'poll4choice_text_only',
      url: 'card://12345',
      binding_values: {
        choice1_label: { string_value: 'Sim, como titular' },
        choice1_count: { string_value: '25' },
        choice2_label: { string_value: 'Sim, como reserva' },
        choice2_count: { string_value: '12' },
        selected_choice: { string_value: '1' },
        counts_are_final: { boolean_value: false },
      },
    });

    expect(capiPoll).toBeDefined();
    expect(capiPoll?.selectedChoice).toBe(1);
    expect(capiPoll?.totalVotes).toBe(37);

    // Simulate voting on a poll inside a thread reply not present in byColumn
    const replyTweet = parseTweet({
      rest_id: 'reply-poll-1',
      core: { user_results: { result: { rest_id: '7', legacy: { name: 'Pollster', screen_name: 'pollster' } } } },
      legacy: { id_str: 'reply-poll-1', full_text: 'Vote now', created_at: 'Thu Dec 03 20:00:00 +0000 2026' },
    })!;

    useTimelineStore.getState().mutateTweetGlobally(
      replyTweet.id,
      (item) => ({ ...item, poll: capiPoll }),
      replyTweet
    );

    const override = useTimelineStore.getState().tweetOverrides[replyTweet.id];
    expect(override?.poll?.selectedChoice).toBe(1);
    expect(override?.poll?.totalVotes).toBe(37);
  });

  it('extracts logged-in user ID from X twid cookie formats', () => {
    expect(extractUserIdFromCookieString('ct0=abc; twid=u%3D1234567890; lang=pt')).toBe('1234567890');
    expect(extractUserIdFromCookieString('twid="u=987654321"')).toBe('987654321');
    expect(extractUserIdFromCookieString('ct0=abc; lang=en')).toBe('');
  });
});
