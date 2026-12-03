import React, { useEffect, useMemo, useState } from 'react';
import {
  AtSign,
  Bell,
  Bookmark,
  Compass,
  Hash,
  Home,
  List,
  Loader2,
  Search,
  Sparkles,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';
import { xClient } from '../api/xClient';
import { ALGO_TOPICS } from '../api/topics';
import type { SearchProduct } from '../types/deck';
import type { TwitterList } from '../types/twitter';
import { getStrings } from '../i18n/strings';

type Tab = 'quick' | 'search' | 'user' | 'lists' | 'topics' | 'community';

export const AddColumnModal: React.FC = () => {
  const open = useDeckStore((s) => s.addColumnOpen);
  const setOpen = useDeckStore((s) => s.setAddColumnOpen);
  const addColumn = useDeckStore((s) => s.addColumn);
  const currentUser = useDeckStore((s) => s.currentUser);
  const settings = useDeckStore((s) => s.settings);
  const pushToast = useDeckStore((s) => s.pushToast);
  const t = getStrings(settings.language);

  const [tab, setTab] = useState<Tab>('quick');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchProduct, setSearchProduct] = useState<SearchProduct>('Latest');
  const [username, setUsername] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [communityInput, setCommunityInput] = useState('');
  const [communityTitle, setCommunityTitle] = useState('');
  const [lists, setLists] = useState<TwitterList[]>([]);
  const [loadingLists, setLoadingLists] = useState(false);

  useEffect(() => {
    if (!open || tab !== 'lists' || lists.length > 0) return;
    if (!currentUser) return;
    setLoadingLists(true);
    xClient
      .fetchUserLists(currentUser.id)
      .then(setLists)
      .finally(() => setLoadingLists(false));
  }, [open, tab, currentUser, lists.length]);

  const filteredTopics = useMemo(() => {
    const q = topicFilter.trim().toLowerCase();
    if (!q) return ALGO_TOPICS;
    return ALGO_TOPICS.filter(
      (tp) => tp.name.toLowerCase().includes(q) || tp.category.toLowerCase().includes(q)
    );
  }, [topicFilter]);

  if (!open) return null;

  const quickItems = [
    {
      type: 'home-following' as const,
      title: t.colHomeFollowing,
      desc: 'Timeline cronológica de quem você segue',
      icon: <Home className="w-5 h-5" />,
    },
    {
      type: 'home-foryou' as const,
      title: t.colHomeForYou,
      desc: 'Feed algorítmico recomendado do X',
      icon: <Sparkles className="w-5 h-5" />,
    },
    {
      type: 'notifications' as const,
      title: t.colNotifications,
      desc: 'Curtidas, reposts, seguidores e respostas',
      icon: <Bell className="w-5 h-5" />,
    },
    {
      type: 'mentions' as const,
      title: t.colMentions,
      desc: 'Todos os posts que mencionam sua conta',
      icon: <AtSign className="w-5 h-5" />,
    },
    {
      type: 'bookmarks' as const,
      title: t.colBookmarks,
      desc: 'Seus posts salvos para ler depois',
      icon: <Bookmark className="w-5 h-5" />,
    },
    {
      type: 'explore' as const,
      title: t.colExplore,
      desc: 'Assuntos do momento em tempo real',
      icon: <Compass className="w-5 h-5" />,
    },
  ];

  const handleAddAndClose = (fn: () => void, label: string) => {
    fn();
    pushToast(`Coluna "${label}" adicionada`, 'success');
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
        style={{ backgroundColor: 'var(--od-bg-column)', borderColor: 'var(--od-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
        >
          <h2 className="text-sm font-semibold" style={{ color: 'var(--od-text)' }}>
            {t.addColumn}
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            style={{ color: 'var(--od-text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 flex gap-1.5 border-b pb-3 overflow-x-auto" style={{ borderColor: 'var(--od-border)' }}>
          {(
            [
              ['quick', 'Principais'],
              ['search', t.colSearch],
              ['user', t.colUser],
              ['lists', 'Listas'],
              ['community', t.colCommunity],
              ['topics', 'Tópicos (For You)'],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className="px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors shrink-0"
              style={{
                backgroundColor: tab === id ? 'var(--od-bg-active)' : 'transparent',
                color: tab === id ? 'var(--od-accent)' : 'var(--od-text-secondary)',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto flex-1">
          {tab === 'quick' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {quickItems.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() =>
                    handleAddAndClose(
                      () => addColumn({ type: item.type, title: item.title }),
                      item.title
                    )
                  }
                  className="p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all cursor-pointer hover:border-sky-500/60"
                  style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
                >
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: 'var(--od-bg-active)', color: 'var(--od-accent)' }}
                  >
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold" style={{ color: 'var(--od-text)' }}>
                      {item.title}
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ color: 'var(--od-text-muted)' }}>
                      {item.desc}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {tab === 'search' && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!searchQuery.trim()) return;
                const q = searchQuery.trim();
                handleAddAndClose(
                  () =>
                    addColumn({
                      type: 'search',
                      title: q,
                      searchQuery: q,
                      searchProduct,
                    }),
                  q
                );
              }}
            >
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--od-text-secondary)' }}>
                  Termo de busca, hashtag ou operador (ex.: `react lang:pt min_faves:20`)
                </label>
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl border" style={{ borderColor: 'var(--od-border-strong)' }}>
                  <Search className="w-4 h-4" style={{ color: 'var(--od-text-muted)' }} />
                  <input
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ex: #OpenDeck, from:elonmusk, AI..."
                    className="flex-1 bg-transparent outline-none text-sm"
                    style={{ color: 'var(--od-text)' }}
                  />
                </div>
              </div>

              <div className="flex gap-2">
                {(['Latest', 'Top', 'Media', 'People'] as SearchProduct[]).map((prod) => (
                  <button
                    key={prod}
                    type="button"
                    onClick={() => setSearchProduct(prod)}
                    className="flex-1 py-2 rounded-xl border text-xs font-medium cursor-pointer"
                    style={{
                      borderColor: searchProduct === prod ? 'var(--od-accent)' : 'var(--od-border)',
                      backgroundColor: searchProduct === prod ? 'var(--od-bg-active)' : 'transparent',
                      color: searchProduct === prod ? 'var(--od-accent)' : 'var(--od-text-secondary)',
                    }}
                  >
                    {prod}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={!searchQuery.trim()}
                className="w-full py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: 'var(--od-accent)' }}
              >
                Adicionar Coluna de Busca
              </button>
            </form>
          )}

          {tab === 'user' && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const clean = username.replace(/^@/, '').trim();
                if (!clean) return;
                handleAddAndClose(
                  () =>
                    addColumn({
                      type: 'user',
                      title: `@${clean}`,
                      username: clean,
                    }),
                  `@${clean}`
                );
              }}
            >
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--od-text-secondary)' }}>
                  Nome de usuário (@handle)
                </label>
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl border" style={{ borderColor: 'var(--od-border-strong)' }}>
                  <UserIcon className="w-4 h-4" style={{ color: 'var(--od-text-muted)' }} />
                  <input
                    autoFocus
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="@usuario"
                    className="flex-1 bg-transparent outline-none text-sm"
                    style={{ color: 'var(--od-text)' }}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={!username.trim()}
                className="w-full py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: 'var(--od-accent)' }}
              >
                Adicionar Coluna de Perfil
              </button>
            </form>
          )}

          {tab === 'lists' && (
            <div className="space-y-2">
              {loadingLists ? (
                <div className="py-10 flex justify-center">
                  <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--od-accent)' }} />
                </div>
              ) : lists.length === 0 ? (
                <div className="py-8 text-center text-xs" style={{ color: 'var(--od-text-muted)' }}>
                  Nenhuma lista encontrada nesta conta.
                </div>
              ) : (
                lists.map((list) => (
                  <button
                    key={list.id}
                    type="button"
                    onClick={() =>
                      handleAddAndClose(
                        () =>
                          addColumn({
                            type: 'list',
                            title: list.name,
                            listId: list.id,
                            listName: list.name,
                          }),
                        list.name
                      )
                    }
                    className="w-full p-3 rounded-xl border text-left flex items-center justify-between gap-3 cursor-pointer hover:border-sky-500/60"
                    style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <List className="w-4 h-4 shrink-0" style={{ color: 'var(--od-accent)' }} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate" style={{ color: 'var(--od-text)' }}>
                          {list.name}
                        </div>
                        {list.description && (
                          <div className="text-[11px] truncate" style={{ color: 'var(--od-text-muted)' }}>
                            {list.description}
                          </div>
                        )}
                      </div>
                    </div>
                    {list.memberCount != null && (
                      <span className="text-[11px] shrink-0" style={{ color: 'var(--od-text-muted)' }}>
                        {list.memberCount} membros
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>
          )}

          {tab === 'community' && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const raw = communityInput.trim();
                if (!raw) return;
                const match = raw.match(/communities\/(\d+)/i);
                const commId = match ? match[1] : raw.replace(/\D/g, '') || raw;
                const title = communityTitle.trim() || `Comunidade ${commId}`;
                handleAddAndClose(
                  () =>
                    addColumn({
                      type: 'community',
                      title,
                      communityId: commId,
                      communityName: title,
                    }),
                  title
                );
              }}
            >
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--od-text-secondary)' }}>
                  URL ou ID da Comunidade do X
                </label>
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl border" style={{ borderColor: 'var(--od-border-strong)' }}>
                  <Users className="w-4 h-4" style={{ color: 'var(--od-text-muted)' }} />
                  <input
                    autoFocus
                    value={communityInput}
                    onChange={(e) => setCommunityInput(e.target.value)}
                    placeholder="https://x.com/i/communities/1493446837214187523 ou ID"
                    className="flex-1 bg-transparent outline-none text-sm"
                    style={{ color: 'var(--od-text)' }}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--od-text-secondary)' }}>
                  Nome da coluna (opcional)
                </label>
                <input
                  value={communityTitle}
                  onChange={(e) => setCommunityTitle(e.target.value)}
                  placeholder="Ex.: Frontend Brasil"
                  className="w-full px-3 py-2 rounded-xl border bg-transparent outline-none text-sm"
                  style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
                />
              </div>
              <button
                type="submit"
                disabled={!communityInput.trim()}
                className="w-full py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: 'var(--od-accent)' }}
              >
                Adicionar Coluna de Comunidade
              </button>
            </form>
          )}

          {tab === 'topics' && (
            <div className="space-y-3">
              <input
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                placeholder="Filtrar tópicos (ex.: AI, Soccer, Tech, Gaming)..."
                className="w-full px-3 py-2 rounded-xl border bg-transparent outline-none text-xs"
                style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
              />
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {filteredTopics.map((topic) => (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() =>
                      handleAddAndClose(
                        () =>
                          addColumn({
                            type: 'topic',
                            title: topic.name,
                            topicId: topic.id,
                            topicName: topic.name,
                          }),
                        topic.name
                      )
                    }
                    className="p-2.5 rounded-xl border text-left cursor-pointer hover:border-sky-500/60 transition-colors"
                    style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--od-text)' }}>
                      <Hash className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--od-accent)' }} />
                      <span className="truncate">{topic.name}</span>
                    </div>
                    <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--od-text-muted)' }}>
                      {topic.category}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
