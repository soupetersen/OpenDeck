import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';
import { getStrings } from '../i18n/strings';

const SHORTCUTS = [
  ['/', 'Quick search profiles & posts'],
  ['N', 'Open composer (New Post)'],
  ['A', 'Add new column'],
  ['R', 'Refresh all columns'],
  [',', 'Open settings'],
  ['?', 'Show / hide shortcuts'],
  ['Ctrl + Enter', 'Publish post in composer'],
  ['Esc', 'Close modal / lightbox / thread'],
  ['← / →', 'Navigate images in lightbox'],
];

export const ShortcutsModal: React.FC = () => {
  const open = useDeckStore((s) => s.shortcutsOpen);
  const setOpen = useDeckStore((s) => s.setShortcutsOpen);
  const settings = useDeckStore((s) => s.settings);
  const t = getStrings(settings.language);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'var(--od-bg-column)', borderColor: 'var(--od-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <header
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
        >
          <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--od-text)' }}>
            <Keyboard className="w-4 h-4" style={{ color: 'var(--od-accent)' }} />
            {t.shortcuts}
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            style={{ color: 'var(--od-text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-4 divide-y text-xs" style={{ borderColor: 'var(--od-border)' }}>
          {SHORTCUTS.map(([keys, desc]) => (
            <div key={keys} className="py-2.5 flex items-center justify-between gap-4" style={{ borderColor: 'var(--od-border)' }}>
              <span style={{ color: 'var(--od-text-secondary)' }}>{desc}</span>
              <kbd
                className="px-2 py-1 rounded-md border font-mono text-[11px] font-semibold shrink-0"
                style={{
                  borderColor: 'var(--od-border-strong)',
                  backgroundColor: 'var(--od-bg-elevated)',
                  color: 'var(--od-text)',
                }}
              >
                {keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
