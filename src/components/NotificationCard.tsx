import React from 'react';
import { Bell, Heart, MessageCircle, Quote, Repeat2, UserPlus } from 'lucide-react';
import type { NotificationItem, Tweet } from '../types/twitter';
import { formatTimestamp } from '../utils/format';
import { useDeckStore } from '../store/useDeckStore';

interface NotificationCardProps {
  item: NotificationItem;
  onOpenThread?: (tweet: Tweet) => void;
}

export const NotificationCard: React.FC<NotificationCardProps> = ({ item, onOpenThread }) => {
  const settings = useDeckStore((s) => s.settings);
  const openThread = useDeckStore((s) => s.openThread);
  const openProfile = useDeckStore((s) => s.openProfile);

  const icon = (() => {
    switch (item.kind) {
      case 'like':
        return <Heart className="w-4 h-4 fill-current" style={{ color: 'var(--od-like)' }} />;
      case 'retweet':
        return <Repeat2 className="w-4 h-4" style={{ color: 'var(--od-retweet)' }} />;
      case 'follow':
        return <UserPlus className="w-4 h-4" style={{ color: 'var(--od-accent)' }} />;
      case 'reply':
      case 'mention':
        return <MessageCircle className="w-4 h-4" style={{ color: 'var(--od-accent)' }} />;
      case 'quote':
        return <Quote className="w-4 h-4" style={{ color: 'var(--od-accent)' }} />;
      default:
        return <Bell className="w-4 h-4" style={{ color: 'var(--od-text-secondary)' }} />;
    }
  })();

  return (
    <div
      className="px-3.5 py-3 border-b transition-colors cursor-pointer"
      style={{ borderColor: 'var(--od-border)' }}
      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--od-bg-hover)')}
      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '')}
      onClick={() => {
        if (item.tweet) {
          if (onOpenThread) onOpenThread(item.tweet);
          else openThread(item.tweet);
        } else if (item.actors[0]) {
          openProfile(item.actors[0]);
        }
      }}
    >
      <div className="flex gap-2.5 items-start">
        <div className="mt-1 shrink-0">{icon}</div>
        <div className="min-w-0 flex-1">
          {item.actors.length > 0 && (
            <div className="flex items-center gap-1.5 mb-1.5">
              {item.actors.slice(0, 5).map((actor) => (
                <button
                  key={actor.id}
                  type="button"
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    openProfile(actor);
                  }}
                >
                  <img
                    src={actor.avatarUrl}
                    alt={actor.name}
                    className="w-7 h-7 rounded-full object-cover ring-1 ring-white/10"
                  />
                </button>
              ))}
              <span className="ml-auto text-[11px]" style={{ color: 'var(--od-text-muted)' }}>
                {formatTimestamp(new Date(item.timestampMs).toISOString(), settings.relativeTimestamps, settings.language)}
              </span>
            </div>
          )}

          <p className="text-xs font-medium" style={{ color: 'var(--od-text)' }}>
            {item.message}
          </p>

          {item.tweet && (
            <p className="text-xs mt-1.5 line-clamp-3" style={{ color: 'var(--od-text-secondary)' }}>
              {item.tweet.text}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
