import React, { useRef, useState } from 'react';
import {
  FileText,
  ImagePlus,
  Loader2,
  Plus,
  Send,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';
import { useTimelineStore } from '../store/useTimelineStore';
import { xClient } from '../api/xClient';
import { getStrings } from '../i18n/strings';

interface AttachedMedia {
  id: string;
  file: File;
  previewUrl: string;
  altText: string;
}

interface ThreadDraftItem {
  id: string;
  text: string;
  media: AttachedMedia[];
}

const QUICK_EMOJIS = ['🔥', '🚀', '✨', '👀', '😂', '👏', '❤️', '🙏', '💡', '🧵', '✅', '⚡'];

export const ComposerModal: React.FC = () => {
  const composer = useDeckStore((s) => s.composer);
  const closeComposer = useDeckStore((s) => s.closeComposer);
  const currentUser = useDeckStore((s) => s.currentUser);
  const settings = useDeckStore((s) => s.settings);
  const drafts = useDeckStore((s) => s.drafts);
  const saveDraft = useDeckStore((s) => s.saveDraft);
  const deleteDraft = useDeckStore((s) => s.deleteDraft);
  const pushToast = useDeckStore((s) => s.pushToast);
  const prependPostedTweet = useTimelineStore((s) => s.prependPostedTweet);
  const t = getStrings(settings.language);

  const [items, setItems] = useState<ThreadDraftItem[]>([
    { id: 'item-0', text: composer?.initialText ?? '', media: [] },
  ]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [showDrafts, setShowDrafts] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!composer) return null;

  const canSubmit = items.some((it) => it.text.trim().length > 0 || it.media.length > 0) && !submitting;

  const updateText = (idx: number, text: string) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, text } : it)));
  };

  const handleAttachFiles = (files: FileList | File[] | null, targetIdx = activeIdx) => {
    if (!files) return;
    const selected = Array.from(files).slice(0, 4);
    if (selected.length === 0) return;
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== targetIdx) return it;
        const added: AttachedMedia[] = selected.map((file) => ({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          file,
          previewUrl: URL.createObjectURL(file),
          altText: '',
        }));
        return { ...it, media: [...it.media, ...added].slice(0, 4) };
      })
    );
  };

  const handlePaste = (idx: number, e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedFiles: File[] = [];
    for (const item of Array.from(e.clipboardData?.items ?? [])) {
      if (item.kind === 'file' && (item.type.startsWith('image/') || item.type.startsWith('video/'))) {
        const f = item.getAsFile();
        if (f) pastedFiles.push(f);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      handleAttachFiles(pastedFiles, idx);
      pushToast(`${pastedFiles.length} mídia(s) colada(s) da área de transferência`, 'info');
    }
  };

  const removeAttachment = (itemIdx: number, attId: string) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== itemIdx) return it;
        const target = it.media.find((m) => m.id === attId);
        if (target) URL.revokeObjectURL(target.previewUrl);
        return { ...it, media: it.media.filter((m) => m.id !== attId) };
      })
    );
  };

  const updateAltText = (itemIdx: number, attId: string, altText: string) => {
    setItems((prev) =>
      prev.map((it, i) =>
        i === itemIdx
          ? { ...it, media: it.media.map((m) => (m.id === attId ? { ...m, altText } : m)) }
          : it
      )
    );
  };

  const addThreadItem = () => {
    const nextIdx = items.length;
    setItems((prev) => [...prev, { id: `item-${Date.now()}`, text: '', media: [] }]);
    setActiveIdx(nextIdx);
  };

  const removeThreadItem = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
    setActiveIdx((cur) => Math.max(0, Math.min(cur, items.length - 2)));
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setUploadProgress(null);
    try {
      let prevTweetId: string | undefined =
        composer.mode === 'reply' ? composer.replyTo?.retweetedStatusId ?? composer.replyTo?.id : undefined;

      const quoteUrl =
        composer.mode === 'quote' && composer.quoteTweet
          ? `https://x.com/${composer.quoteTweet.user.screenName}/status/${composer.quoteTweet.retweetedStatusId ?? composer.quoteTweet.id}`
          : undefined;

      const totalMedia = items.reduce((sum, it) => sum + it.media.length, 0);
      let uploadedMediaCount = 0;

      let firstCreated = null;
      for (let i = 0; i < items.length; i++) {
        const entry = items[i];
        if (!entry.text.trim() && entry.media.length === 0) continue;

        const mediaIds: string[] = [];
        for (const att of entry.media) {
          const basePct = totalMedia > 0 ? (uploadedMediaCount / totalMedia) * 100 : 0;
          const stepPct = totalMedia > 0 ? 100 / totalMedia : 100;
          const mediaId = await xClient.uploadMedia(att.file, att.altText, (pct) => {
            setUploadProgress(Math.round(basePct + (pct / 100) * stepPct));
          });
          uploadedMediaCount++;
          mediaIds.push(mediaId);
        }

        const created = await xClient.createTweet({
          text: entry.text,
          replyToId: prevTweetId,
          quoteUrl: i === 0 ? quoteUrl : undefined,
          mediaIds: mediaIds.length > 0 ? mediaIds : undefined,
        });

        if (created) {
          if (!firstCreated) firstCreated = created;
          prevTweetId = created.id;
        }
      }

      if (firstCreated) {
        prependPostedTweet(firstCreated);
      }

      pushToast(items.length > 1 ? 'Thread publicada!' : 'Post publicado!', 'success');
      closeComposer();
    } catch (err) {
      pushToast(`Erro ao publicar: ${err instanceof Error ? err.message : String(err)}`, 'error');
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 backdrop-blur-xs pt-14 px-4"
      onClick={closeComposer}
    >
      <div
        className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
        style={{ backgroundColor: 'var(--od-bg-column)', borderColor: 'var(--od-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold" style={{ color: 'var(--od-text)' }}>
              {composer.mode === 'reply'
                ? `${t.replyingTo} @${composer.replyTo?.user.screenName}`
                : composer.mode === 'quote'
                  ? `${t.quoting} @${composer.quoteTweet?.user.screenName}`
                  : t.compose}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {drafts.length > 0 && (
              <button
                type="button"
                onClick={() => setShowDrafts((d) => !d)}
                className="px-2.5 py-1 rounded-lg text-xs font-medium hover:bg-white/10 cursor-pointer flex items-center gap-1"
                style={{ color: 'var(--od-accent)' }}
              >
                <FileText className="w-3.5 h-3.5" />
                {t.drafts} ({drafts.length})
              </button>
            )}
            <button
              type="button"
              onClick={closeComposer}
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--od-text-secondary)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Drafts drawer */}
        {showDrafts && (
          <div
            className="px-4 py-3 border-b space-y-2 max-h-44 overflow-y-auto"
            style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
          >
            {drafts.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between gap-2 p-2 rounded-lg border text-xs"
                style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-column)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setItems(d.items.map((text, idx) => ({ id: `restored-${idx}`, text, media: [] })));
                    setActiveIdx(0);
                    setShowDrafts(false);
                  }}
                  className="flex-1 text-left truncate cursor-pointer hover:underline"
                  style={{ color: 'var(--od-text)' }}
                >
                  {d.items[0]} {d.items.length > 1 ? `(+${d.items.length - 1} na thread)` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => deleteDraft(d.id)}
                  className="p-1 text-red-400 hover:bg-red-500/10 rounded cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {/* Reply Context */}
          {composer.mode === 'reply' && composer.replyTo && (
            <div
              className="p-3 rounded-xl border text-xs flex gap-2.5"
              style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
            >
              <img
                src={composer.replyTo.user.avatarUrl}
                alt={composer.replyTo.user.name}
                className="w-8 h-8 rounded-full shrink-0"
              />
              <div className="min-w-0">
                <div className="font-semibold" style={{ color: 'var(--od-text)' }}>
                  {composer.replyTo.user.name}{' '}
                  <span className="font-normal" style={{ color: 'var(--od-text-muted)' }}>
                    @{composer.replyTo.user.screenName}
                  </span>
                </div>
                <p className="mt-1 line-clamp-3" style={{ color: 'var(--od-text-secondary)' }}>
                  {composer.replyTo.text}
                </p>
              </div>
            </div>
          )}

          {/* Thread items */}
          {items.map((item, idx) => {
            const len = item.text.length;
            const isOver280 = len > 280;
            const isActive = idx === activeIdx;

            return (
              <div
                key={item.id}
                onClick={() => setActiveIdx(idx)}
                className={`flex gap-3 p-2 rounded-xl transition-colors ${
                  items.length > 1 && isActive ? 'ring-1 ring-sky-500/50 bg-white/[0.02]' : ''
                }`}
              >
                <div className="flex flex-col items-center shrink-0">
                  <img
                    src={
                      currentUser?.avatarUrl ??
                      'https://abs.twimg.com/sticky/default_profile_images/default_profile_bigger.png'
                    }
                    alt="You"
                    className="w-9 h-9 rounded-full object-cover"
                  />
                  {idx < items.length - 1 && (
                    <div className="w-0.5 flex-1 my-1.5 rounded-full" style={{ backgroundColor: 'var(--od-border-strong)' }} />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start gap-2">
                    <textarea
                      autoFocus={idx === 0}
                      rows={items.length > 1 ? 3 : 4}
                      value={item.text}
                      onChange={(e) => updateText(idx, e.target.value)}
                      onPaste={(e) => handlePaste(idx, e)}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                          e.preventDefault();
                          void handleSubmit();
                        }
                      }}
                      placeholder={
                        composer.mode === 'reply'
                          ? t.replyPlaceholder
                          : composer.mode === 'quote'
                            ? t.quotePlaceholder
                            : idx === 0
                              ? t.postPlaceholder
                              : 'Continue a thread...'
                      }
                      className="w-full bg-transparent outline-none resize-none text-sm leading-relaxed"
                      style={{ color: 'var(--od-text)' }}
                    />
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeThreadItem(idx)}
                        className="p-1 rounded hover:bg-white/10 cursor-pointer shrink-0"
                        style={{ color: 'var(--od-text-muted)' }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Attached media previews + alt text */}
                  {item.media.length > 0 && (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {item.media.map((att) => (
                        <div
                          key={att.id}
                          className="relative rounded-xl border overflow-hidden"
                          style={{ borderColor: 'var(--od-border)' }}
                        >
                          {att.file.type.startsWith('video/') ? (
                            <video src={att.previewUrl} className="w-full h-28 object-cover bg-black" muted />
                          ) : (
                            <img src={att.previewUrl} alt="Upload preview" className="w-full h-28 object-cover" />
                          )}
                          <button
                            type="button"
                            onClick={() => removeAttachment(idx, att.id)}
                            className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/75 text-white hover:bg-black cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                          <input
                            value={att.altText}
                            onChange={(e) => updateAltText(idx, att.id, e.target.value)}
                            placeholder={t.altTextPlaceholder}
                            className="w-full px-2 py-1 text-[11px] border-t bg-black/30 outline-none"
                            style={{ borderColor: 'var(--od-border)', color: 'var(--od-text)' }}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-1 flex justify-end text-[11px]" style={{ color: isOver280 ? '#f59e0b' : 'var(--od-text-muted)' }}>
                    {len} / 280{isOver280 ? ' (Post longo)' : ''}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Quote preview */}
          {composer.mode === 'quote' && composer.quoteTweet && (
            <div
              className="p-3 rounded-xl border text-xs ml-12"
              style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
            >
              <div className="font-semibold" style={{ color: 'var(--od-text)' }}>
                {composer.quoteTweet.user.name}{' '}
                <span className="font-normal" style={{ color: 'var(--od-text-muted)' }}>
                  @{composer.quoteTweet.user.screenName}
                </span>
              </div>
              <p className="mt-1 line-clamp-3" style={{ color: 'var(--od-text-secondary)' }}>
                {composer.quoteTweet.text}
              </p>
            </div>
          )}

          {/* Quick emoji bar */}
          {showEmojis && (
            <div
              className="flex flex-wrap gap-1.5 p-2 rounded-xl border"
              style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
            >
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => updateText(activeIdx, items[activeIdx].text + emoji)}
                  className="w-8 h-8 rounded-lg hover:bg-white/10 text-base cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Upload progress indicator (#534) */}
        {uploadProgress !== null && (
          <div className="px-4 py-2 border-t space-y-1" style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}>
            <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--od-text-secondary)' }}>
              <span>{t.uploadingMedia}</span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--od-border)' }}>
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{ width: `${uploadProgress}%`, backgroundColor: 'var(--od-accent)' }}
              />
            </div>
          </div>
        )}

        {/* Footer Toolbar */}
        <div
          className="px-4 py-3 border-t flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
        >
          <div className="flex items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/mp4,video/webm"
              multiple
              className="hidden"
              onChange={(e) => {
                handleAttachFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2 rounded-lg hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--od-accent)' }}
              title="Anexar imagem ou vídeo"
            >
              <ImagePlus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowEmojis((e) => !e)}
              className="p-2 rounded-lg hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--od-accent)' }}
              title="Emojis rápidos"
            >
              <Smile className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={addThreadItem}
              className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-xs font-medium flex items-center gap-1 cursor-pointer"
              style={{ color: 'var(--od-accent)' }}
              title={t.addToThread}
            >
              <Plus className="w-3.5 h-3.5" />
              Thread
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                saveDraft(items.map((i) => i.text));
                pushToast('Rascunho salvo', 'info');
                closeComposer();
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-medium hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--od-text-secondary)' }}
            >
              {t.saveDraft}
            </button>

            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => void handleSubmit()}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-45 hover:brightness-110 transition-all"
              style={{ backgroundColor: 'var(--od-accent)' }}
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {items.length > 1 ? t.postThread : t.post}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
