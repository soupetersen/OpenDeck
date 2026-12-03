import { useEffect, useState } from 'react';
import { Loader2, Trash2, UserPlus, Users, X } from 'lucide-react';
import type { User } from '../types/twitter';
import { xClient } from '../api/xClient';
import { useDeckStore } from '../store/useDeckStore';
import { getStrings } from '../i18n/strings';

export function ListMembersModal() {
  const activeList = useDeckStore((s) => s.activeListMembers);
  const openListMembers = useDeckStore((s) => s.openListMembers);
  const openProfile = useDeckStore((s) => s.openProfile);
  const pushToast = useDeckStore((s) => s.pushToast);
  const settings = useDeckStore((s) => s.settings);
  const t = getStrings(settings.language);

  const [members, setMembers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [handleInput, setHandleInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeList) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    xClient
      .fetchListMembers(activeList.listId)
      .then((users) => {
        if (!cancelled) setMembers(users);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeList]);

  if (!activeList) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = handleInput.trim().replace(/^@/, '');
    if (!clean || adding) return;
    setAdding(true);
    setError(null);
    try {
      const user = await xClient.addListMember(activeList.listId, clean);
      setMembers((prev) => (prev.some((u) => u.id === user.id) ? prev : [user, ...prev]));
      setHandleInput('');
      pushToast(`@${user.screenName} adicionado à lista`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (user: User) => {
    setRemovingId(user.id);
    try {
      await xClient.removeListMember(activeList.listId, user.id);
      setMembers((prev) => prev.filter((u) => u.id !== user.id));
      pushToast(`@${user.screenName} removido da lista`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={() => openListMembers(null)}
    >
      <div
        className="flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ backgroundColor: 'var(--od-bg-column)', borderColor: 'var(--od-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 shrink-0" style={{ color: 'var(--od-accent)' }} />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold" style={{ color: 'var(--od-text)' }}>
                {activeList.listName}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--od-text-muted)' }}>
                {t.listMembers} ({members.length})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openListMembers(null)}
            className="rounded-lg p-1.5 hover:bg-white/10 cursor-pointer"
            style={{ color: 'var(--od-text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleAdd}
          className="flex items-center gap-2 border-b px-4 py-3"
          style={{ borderColor: 'var(--od-border)' }}
        >
          <input
            type="text"
            value={handleInput}
            onChange={(e) => setHandleInput(e.target.value)}
            placeholder={t.addMemberPlaceholder}
            className="flex-1 rounded-xl border bg-transparent px-3 py-1.5 text-sm outline-none"
            style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
          />
          <button
            type="submit"
            disabled={!handleInput.trim() || adding}
            className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--od-accent)' }}
          >
            {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
            Adicionar
          </button>
        </form>

        {error && (
          <div
            className="mx-4 mt-3 rounded-lg border px-3 py-2 text-xs text-red-300"
            style={{ borderColor: 'rgba(239, 68, 68, 0.35)', backgroundColor: 'rgba(239, 68, 68, 0.1)' }}
          >
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: 'var(--od-border)' }}>
          {loading ? (
            <div className="flex items-center justify-center py-10" style={{ color: 'var(--od-accent)' }}>
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          ) : members.length === 0 ? (
            <p className="py-10 text-center text-xs" style={{ color: 'var(--od-text-muted)' }}>
              Nenhum membro encontrado nesta lista.
            </p>
          ) : (
            members.map((user) => (
              <div
                key={user.id}
                className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-white/5"
                style={{ borderColor: 'var(--od-border)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    openListMembers(null);
                    openProfile(user);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                >
                  <img
                    src={user.avatarUrl}
                    alt={user.name}
                    className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/10"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold" style={{ color: 'var(--od-text)' }}>
                      {user.name}
                    </div>
                    <div className="truncate text-xs" style={{ color: 'var(--od-text-muted)' }}>
                      @{user.screenName}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRemove(user)}
                  disabled={removingId === user.id}
                  className="rounded-lg p-1.5 text-red-400/80 hover:bg-red-500/10 hover:text-red-400 cursor-pointer disabled:opacity-40"
                  title="Remover da lista"
                >
                  {removingId === user.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
