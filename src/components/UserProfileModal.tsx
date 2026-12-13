import React, { useEffect, useState } from 'react';
import { BadgeCheck, Columns3, ExternalLink, Loader2, MapPin, UserX, X } from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';
import { xClient } from '../api/xClient';
import { formatCount } from '../utils/format';
import { getStrings } from '../i18n/strings';

export const UserProfileModal: React.FC = () => {
  const user = useDeckStore((s) => s.activeProfileUser);
  const pendingHandle = useDeckStore((s) => s.activeProfileHandle);
  const openProfile = useDeckStore((s) => s.openProfile);
  const addColumn = useDeckStore((s) => s.addColumn);
  const pushToast = useDeckStore((s) => s.pushToast);
  const settings = useDeckStore((s) => s.settings);
  const t = getStrings(settings.language);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingHandle || user) {
      setLoadError(null);
      return;
    }

    let cancelled = false;
    setLoadError(null);

    xClient
      .fetchUserByScreenName(pendingHandle)
      .then((fetched) => {
        if (cancelled) return;
        // Only populate if the modal is still waiting on this exact handle
        if (useDeckStore.getState().activeProfileHandle === pendingHandle) {
          openProfile(fetched);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(t.profileLoadError);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pendingHandle, user, openProfile, t.profileLoadError]);

  if (!user && !pendingHandle) return null;

  if (!user && pendingHandle) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
        onClick={() => openProfile(null)}
      >
        <div
          className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden"
          style={{ backgroundColor: 'var(--od-bg-column)', borderColor: 'var(--od-border-strong)' }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Banner */}
          <div className="relative h-32 overflow-hidden bg-gradient-to-r from-sky-600/50 to-indigo-600/50">
            <button
              type="button"
              onClick={() => openProfile(null)}
              className="absolute top-3 right-3 z-10 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Loading / Error Body */}
          <div className="px-5 pb-5">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div
                className="relative z-10 -mt-10 w-20 h-20 rounded-full border-4 shrink-0 shadow-md flex items-center justify-center"
                style={{
                  borderColor: 'var(--od-bg-column)',
                  backgroundColor: 'var(--od-bg-elevated)',
                  color: 'var(--od-text-muted)',
                }}
              >
                {loadError ? (
                  <UserX className="w-7 h-7" />
                ) : (
                  <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--od-accent)' }} />
                )}
              </div>
              <div className="flex items-center gap-2 pt-3 shrink-0">
                <a
                  href={`https://x.com/${pendingHandle}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1 hover:bg-white/5 transition-colors"
                  style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  X
                </a>
              </div>
            </div>

            <div className="text-base font-bold" style={{ color: 'var(--od-text)' }}>
              @{pendingHandle}
            </div>
            <div className="text-xs mt-1.5" style={{ color: loadError ? '#f87171' : 'var(--od-text-muted)' }}>
              {loadError || t.loading}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onClick={() => openProfile(null)}
    >
      <div
        className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'var(--od-bg-column)', borderColor: 'var(--od-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Banner */}
        <div className="relative h-32 overflow-hidden bg-gradient-to-r from-sky-600/50 to-indigo-600/50">
          {user.bannerUrl && <img src={user.bannerUrl} alt="Banner" className="w-full h-full object-cover" />}
          <button
            type="button"
            onClick={() => openProfile(null)}
            className="absolute top-3 right-3 z-10 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Profile Body */}
        <div className="px-5 pb-5">
          <div className="flex items-start justify-between gap-3 mb-3">
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="relative z-10 -mt-10 w-20 h-20 rounded-full object-cover border-4 shrink-0 shadow-md"
              style={{
                borderColor: 'var(--od-bg-column)',
                backgroundColor: 'var(--od-bg-column)',
              }}
            />
            <div className="flex items-center gap-2 pt-3 shrink-0">
              <a
                href={`https://x.com/${user.screenName}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1 hover:bg-white/5 transition-colors"
                style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                X
              </a>
              <button
                type="button"
                onClick={() => {
                  addColumn({
                    type: 'user',
                    title: `@${user.screenName}`,
                    userId: user.id,
                    username: user.screenName,
                  });
                  pushToast(`Column @${user.screenName} added`, 'success');
                  openProfile(null);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer hover:brightness-110 transition-all"
                style={{ backgroundColor: 'var(--od-accent)' }}
              >
                <Columns3 className="w-3.5 h-3.5" />
                {t.openAsColumn}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <h3 className="text-base font-bold" style={{ color: 'var(--od-text)' }}>
              {user.name}
            </h3>
            {user.verified && <BadgeCheck className="w-4 h-4" style={{ color: 'var(--od-accent)' }} />}
          </div>
          <div className="text-xs" style={{ color: 'var(--od-text-muted)' }}>
            @{user.screenName}
          </div>

          {user.bio && (
            <p className="text-xs mt-3 whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--od-text-secondary)' }}>
              {user.bio}
            </p>
          )}

          {user.location && (
            <div className="flex items-center gap-1 text-xs mt-2.5" style={{ color: 'var(--od-text-muted)' }}>
              <MapPin className="w-3.5 h-3.5" />
              <span>{user.location}</span>
            </div>
          )}

          <div className="flex gap-4 mt-4 pt-3 border-t text-xs" style={{ borderColor: 'var(--od-border)' }}>
            <div>
              <span className="font-bold" style={{ color: 'var(--od-text)' }}>
                {formatCount(user.followingCount) || '0'}
              </span>{' '}
              <span style={{ color: 'var(--od-text-muted)' }}>Following</span>
            </div>
            <div>
              <span className="font-bold" style={{ color: 'var(--od-text)' }}>
                {formatCount(user.followersCount) || '0'}
              </span>{' '}
              <span style={{ color: 'var(--od-text-muted)' }}>Followers</span>
            </div>
            <div>
              <span className="font-bold" style={{ color: 'var(--od-text)' }}>
                {formatCount(user.tweetsCount) || '0'}
              </span>{' '}
              <span style={{ color: 'var(--od-text-muted)' }}>Posts</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
