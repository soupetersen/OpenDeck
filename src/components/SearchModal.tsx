import React, { useEffect, useRef, useState } from 'react';
import {
  AtSign,
  BadgeCheck,
  Columns3,
  Hash,
  Loader2,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';
import { xClient } from '../api/xClient';
import type { SearchProduct } from '../types/deck';
import type { User } from '../types/twitter';
import { getStrings } from '../i18n/strings';

export const SearchModal: React.FC = () => {
  const open = useDeckStore((s) => s.searchOpen);
  const setOpen = useDeckStore((s) => s.setSearchOpen);
  const openProfile = useDeckStore((s) => s.openProfile);
  const addColumn = useDeckStore((s) => s.addColumn);
  const pushToast = useDeckStore((s) => s.pushToast);
  const settings = useDeckStore((s) => s.settings);
  const t = getStrings(settings.language);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [openingProfile, setOpeningProfile] = useState<string | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [topics, setTopics] = useState<string[]>([]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setUsers([]);
      setTopics([]);
      setLoading(false);
      setOpeningProfile(null);
      return;
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setUsers([]);
      setTopics([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      xClient
        .searchTypeahead(trimmed)
        .then((res) => {
          if (cancelled) return;
          setUsers(res.users);
          setTopics(res.topics);
        })
        .catch(() => {
          if (!cancelled) {
            setUsers([]);
            setTopics([]);
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query]);

  if (!open) return null;

  const trimmed = query.trim();
  const cleanHandle = trimmed.replace(/^@/, '');
  const looksLikeHandle = /^[a-zA-Z0-9_]{1,15}$/.test(cleanHandle);

  const handleOpenUserProfile = async (screenName: string, fallbackUser?: User) => {
    setOpeningProfile(screenName);
    try {
      const fullUser = await xClient.fetchUserByScreenName(screenName);
      setOpen(false);
      openProfile(fullUser);
    } catch {
      if (fallbackUser) {
        setOpen(false);
        openProfile(fallbackUser);
      } else {
        pushToast(`Could not find @${screenName}`, 'error');
      }
    } finally {
      setOpeningProfile(null);
    }
  };

  const handleAddUserColumn = (user: Pick<User, 'id' | 'screenName'>) => {
    addColumn({
      type: 'user',
      title: `@${user.screenName}`,
      userId: user.id || undefined,
      username: user.screenName,
    });
    pushToast(`Added "@${user.screenName}" column`, 'success');
    setOpen(false);
  };

  const handleAddSearchColumn = (q: string, product: SearchProduct = 'Latest') => {
    const value = q.trim();
    if (!value) return;
    addColumn({
      type: 'search',
      title: value,
      searchQuery: value,
      searchProduct: product,
    });
    pushToast(`Added "${value}" column`, 'success');
    setOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    if (trimmed.startsWith('@') && looksLikeHandle) {
      void handleOpenUserProfile(cleanHandle);
    } else {
      handleAddSearchColumn(trimmed, 'Latest');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 backdrop-blur-xs px-4 pt-[10vh]"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[76vh]"
        style={{ backgroundColor: 'var(--od-bg-column)', borderColor: 'var(--od-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="px-4 py-3 border-b flex items-center gap-2.5"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
        >
          {loading ? (
            <Loader2 className="w-4 h-4 shrink-0 animate-spin" style={{ color: 'var(--od-accent)' }} />
          ) : (
            <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--od-accent)' }} />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="flex-1 bg-transparent outline-none text-sm"
            style={{ color: 'var(--od-text)' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="p-1 rounded-full hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--od-text-muted)' }}
              aria-label="Clear"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="px-1.5 py-0.5 rounded border text-[10px] font-mono cursor-pointer hover:bg-white/10"
            style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text-muted)' }}
          >
            ESC
          </button>
        </form>

        {/* Results */}
        <div className="overflow-y-auto flex-1 divide-y" style={{ borderColor: 'var(--od-border)' }}>
          {!trimmed ? (
            <div className="p-6 text-center space-y-2">
              <div className="text-xs font-medium" style={{ color: 'var(--od-text-secondary)' }}>
                {t.searchPlaceholder}
              </div>
              <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                <span
                  className="text-[11px] px-2.5 py-1 rounded-full border"
                  style={{ borderColor: 'var(--od-border)', color: 'var(--od-text-muted)' }}
                >
                  @username
                </span>
                <span
                  className="text-[11px] px-2.5 py-1 rounded-full border"
                  style={{ borderColor: 'var(--od-border)', color: 'var(--od-text-muted)' }}
                >
                  #hashtag
                </span>
                <span
                  className="text-[11px] px-2.5 py-1 rounded-full border"
                  style={{ borderColor: 'var(--od-border)', color: 'var(--od-text-muted)' }}
                >
                  from:user
                </span>
              </div>
            </div>
          ) : (
            <>
              {/* Quick Actions: Search posts & direct @handle profile */}
              <div className="p-2 space-y-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAddSearchColumn(trimmed, 'Latest')}
                    className="flex-1 px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-white/5 transition-colors cursor-pointer text-left min-w-0"
                    style={{ color: 'var(--od-text)' }}
                  >
                    <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--od-accent)' }} />
                    <span className="truncate">
                      {t.searchPostsLatest}: <strong style={{ color: 'var(--od-accent)' }}>{trimmed}</strong>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddSearchColumn(trimmed, 'Top')}
                    className="px-2.5 py-1.5 rounded-lg border text-[11px] font-medium hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                    style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text-secondary)' }}
                  >
                    {t.searchPostsTop}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddSearchColumn(trimmed, 'Media')}
                    className="px-2.5 py-1.5 rounded-lg border text-[11px] font-medium hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                    style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text-secondary)' }}
                  >
                    {t.searchPostsMedia}
                  </button>
                </div>

                {looksLikeHandle && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={openingProfile === cleanHandle}
                      onClick={() => void handleOpenUserProfile(cleanHandle)}
                      className="flex-1 px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-white/5 transition-colors cursor-pointer text-left disabled:opacity-60 min-w-0"
                      style={{ color: 'var(--od-text)' }}
                    >
                      {openingProfile === cleanHandle ? (
                        <Loader2 className="w-4 h-4 shrink-0 animate-spin" style={{ color: 'var(--od-accent)' }} />
                      ) : (
                        <AtSign className="w-4 h-4 shrink-0" style={{ color: 'var(--od-accent)' }} />
                      )}
                      <span className="truncate">
                        {t.goToProfile} <strong>@{cleanHandle}</strong>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddUserColumn({ id: '', screenName: cleanHandle })}
                      className="px-2.5 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                      style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text-secondary)' }}
                      title={t.openAsColumn}
                    >
                      <Columns3 className="w-3 h-3" />
                      {t.addColumnShort}
                    </button>
                  </div>
                )}
              </div>

              {/* Matching People */}
              {users.length > 0 && (
                <div className="p-2">
                  <div
                    className="px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                    style={{ color: 'var(--od-text-muted)' }}
                  >
                    <UserIcon className="w-3 h-3" />
                    {t.searchPeople}
                  </div>
                  <div className="space-y-0.5">
                    {users.map((u) => (
                      <div
                        key={u.id || u.screenName}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-white/5 transition-colors"
                      >
                        <button
                          type="button"
                          disabled={openingProfile === u.screenName}
                          onClick={() => void handleOpenUserProfile(u.screenName, u)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer disabled:opacity-60"
                        >
                          <img
                            src={u.avatarUrl}
                            alt={u.name}
                            className="w-9 h-9 rounded-full object-cover shrink-0 ring-1 ring-white/10"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="text-xs font-semibold truncate" style={{ color: 'var(--od-text)' }}>
                                {u.name}
                              </span>
                              {u.verified && (
                                <BadgeCheck
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: u.verifiedType === 'Business' ? '#f59e0b' : 'var(--od-accent)' }}
                                />
                              )}
                            </div>
                            <div className="text-[11px] truncate" style={{ color: 'var(--od-text-muted)' }}>
                              @{u.screenName}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddUserColumn(u)}
                          className="px-2.5 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                          style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text-secondary)' }}
                          title={t.openAsColumn}
                        >
                          <Columns3 className="w-3 h-3" />
                          {t.addColumnShort}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Matching Topics */}
              {topics.length > 0 && (
                <div className="p-2">
                  <div
                    className="px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                    style={{ color: 'var(--od-text-muted)' }}
                  >
                    <Hash className="w-3 h-3" />
                    {t.searchTopics}
                  </div>
                  <div className="space-y-0.5">
                    {topics.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => handleAddSearchColumn(topic, 'Latest')}
                        className="w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-white/5 transition-colors cursor-pointer text-left"
                        style={{ color: 'var(--od-text)' }}
                      >
                        <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--od-text-muted)' }} />
                        <span className="truncate">{topic}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
