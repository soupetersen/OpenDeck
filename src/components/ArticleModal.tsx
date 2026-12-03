import { ExternalLink, FileText, X } from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';
import { getStrings } from '../i18n/strings';

export function ArticleModal() {
  const article = useDeckStore((s) => s.activeArticle);
  const openArticle = useDeckStore((s) => s.openArticle);
  const settings = useDeckStore((s) => s.settings);
  const t = getStrings(settings.language);

  if (!article) return null;

  const paragraphs =
    article.paragraphs && article.paragraphs.length > 0
      ? article.paragraphs
      : (article.previewText || '')
          .split(/\n{2,}|\n/)
          .map((p) => p.trim())
          .filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={() => openArticle(null)}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ backgroundColor: 'var(--od-bg-column)', borderColor: 'var(--od-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
        >
          <div
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide"
            style={{ color: 'var(--od-accent)' }}
          >
            <FileText className="w-4 h-4" />
            <span>{t.articleBadge}</span>
          </div>
          <div className="flex items-center gap-2">
            {article.url && (
              <a
                href={article.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-white/5"
                style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {t.openOnX}
              </a>
            )}
            <button
              type="button"
              onClick={() => openArticle(null)}
              className="rounded-lg p-1.5 hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--od-text-secondary)' }}
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {article.coverImageUrl && (
            <img
              src={article.coverImageUrl}
              alt={article.title}
              className="mb-5 max-h-72 w-full rounded-xl border object-cover"
              style={{ borderColor: 'var(--od-border)' }}
            />
          )}

          <h2 className="mb-4 text-xl font-bold leading-snug" style={{ color: 'var(--od-text)' }}>
            {article.title}
          </h2>

          {paragraphs.length > 0 ? (
            <div className="space-y-3.5 text-[15px] leading-relaxed" style={{ color: 'var(--od-text)' }}>
              {paragraphs.map((p, idx) => (
                <p key={idx} className="whitespace-pre-wrap">
                  {p}
                </p>
              ))}
            </div>
          ) : (
            <p className="text-sm" style={{ color: 'var(--od-text-muted)' }}>
              Abra este artigo no X para ler o conteúdo completo formatado.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
