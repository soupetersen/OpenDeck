import React, { useEffect, useState } from 'react';
import { Loader2, Send, X } from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';
import { xClient } from '../api/xClient';
import type { ThreadResult } from '../types/twitter';
import { getStrings } from '../i18n/strings';
import { TweetCard } from './TweetCard';

export const ThreadDrawer: React.FC = () => {
  const activeTweet = useDeckStore((s) => s.activeThreadTweet);
  const openThread = useDeckStore((s) => s.openThread);
  const settings = useDeckStore((s) => s.settings);
  const pushToast = useDeckStore((s) => s.pushToast);
  const t = getStrings(settings.language);

  const [thread, setThread] = useState<ThreadResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const targetId = activeTweet?.retweetedStatusId ?? activeTweet?.id;

  useEffect(() => {
    if (!targetId) {
      setThread(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setReplyText('');
    xClient
      .fetchThread(targetId)
      .then((res) => {
        if (!cancelled) setThread(res);
      })
      .catch(() => {
        if (!cancelled && activeTweet) {
          setThread({ ancestors: [], focalTweet: activeTweet, replies: [] });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [targetId, activeTweet]);

  if (!activeTweet) return null;

  const handleQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !targetId || sending) return;
    setSending(true);
    try {
      const created = await xClient.createTweet({
        text: replyText.trim(),
        replyToId: targetId,
      });
      setReplyText('');
      if (created && thread) {
        setThread({ ...thread, replies: [created, ...thread.replies] });
      }
      pushToast('Resposta enviada!', 'success');
    } catch {
      pushToast('Falha ao enviar resposta', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-[1px]" onClick={() => openThread(null)}>
      <aside
        className="w-full max-w-lg h-full border-l shadow-2xl flex flex-col"
        style={{ backgroundColor: 'var(--od-bg-column)', borderColor: 'var(--od-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <header
          className="px-4 py-3 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
        >
          <h3 className="text-sm font-semibold" style={{ color: 'var(--od-text)' }}>
            {t.threadTitle}
          </h3>
          <button
            type="button"
            onClick={() => openThread(null)}
            className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            style={{ color: 'var(--od-text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--od-accent)' }} />
            </div>
          ) : (
            <>
              {thread?.ancestors.map((tw) => (
                <TweetCard key={tw.id} tweet={tw} onClickTweet={(next) => openThread(next)} />
              ))}
              {thread?.focalTweet && <TweetCard tweet={thread.focalTweet} isFocal />}
              {thread?.replies && thread.replies.length > 0 && (
                <div
                  className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wider border-b"
                  style={{ borderColor: 'var(--od-border)', color: 'var(--od-text-muted)' }}
                >
                  Respostas ({thread.replies.length})
                </div>
              )}
              {thread?.replies.map((tw) => (
                <TweetCard key={tw.id} tweet={tw} onClickTweet={(next) => openThread(next)} />
              ))}
            </>
          )}
        </div>

        {/* Inline quick reply */}
        <form
          onSubmit={(e) => void handleQuickReply(e)}
          className="p-3 border-t flex gap-2 items-center shrink-0"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
        >
          <input
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder={`${t.replyPlaceholder} (@${activeTweet.user.screenName})`}
            className="flex-1 px-3 py-2 rounded-xl border bg-transparent outline-none text-xs"
            style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
          />
          <button
            type="submit"
            disabled={!replyText.trim() || sending}
            className="p-2 rounded-xl text-white cursor-pointer disabled:opacity-45"
            style={{ backgroundColor: 'var(--od-accent)' }}
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      </aside>
    </div>
  );
};
