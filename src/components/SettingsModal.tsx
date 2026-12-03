import React, { useRef, useState } from 'react';
import {
  Activity,
  Download,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';
import type { DensityMode, Language, ThemeMode } from '../types/deck';
import { parseImportedDeckState } from '../utils/otdImport';
import { challengeSolver } from '../api/challenge';
import { queryRegistry } from '../api/queryRegistry';
import { syncExtensionCookies, xClient } from '../api/xClient';
import { getStrings } from '../i18n/strings';

export const SettingsModal: React.FC = () => {
  const open = useDeckStore((s) => s.settingsOpen);
  const setOpen = useDeckStore((s) => s.setSettingsOpen);
  const settings = useDeckStore((s) => s.settings);
  const updateSettings = useDeckStore((s) => s.updateSettings);
  const replaceColumns = useDeckStore((s) => s.replaceColumns);
  const exportState = useDeckStore((s) => s.exportState);
  const pushToast = useDeckStore((s) => s.pushToast);
  const t = getStrings(settings.language);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const [refreshingQueries, setRefreshingQueries] = useState(false);
  const [syncingCookies, setSyncingCookies] = useState(false);

  if (!open) return null;

  const solverDiag = challengeSolver.getDiagnostics();

  const handleExport = () => {
    const data = exportState();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OpenDeckState-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Estado exportado!', 'success');
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedDeckState(text, settings.defaultColumnWidth, settings.defaultRefreshSec);
      replaceColumns(parsed.columns);
      if (parsed.settings) updateSettings(parsed.settings);
      pushToast(
        parsed.source === 'legacy-otd'
          ? `OTDState.json migrado com sucesso (${parsed.columns.length} colunas)!`
          : `${t.importSuccess} (${parsed.columns.length} colunas)`,
        'success'
      );
      setOpen(false);
    } catch (err) {
      pushToast(`${t.importError} (${err instanceof Error ? err.message : ''})`, 'error');
    }
  };

  const handleDiscoverQueries = async () => {
    setRefreshingQueries(true);
    try {
      const count = await queryRegistry.discoverFromLiveBundle(true);
      pushToast(
        count > 0 ? `${count} GraphQL Query IDs atualizados!` : 'Query IDs já estão atualizados.',
        'success'
      );
    } catch {
      pushToast('Não foi possível atualizar Query IDs.', 'error');
    } finally {
      setRefreshingQueries(false);
    }
  };

  const handleSyncCookies = async () => {
    setSyncingCookies(true);
    const ok = await syncExtensionCookies();
    setSyncingCookies(false);
    pushToast(ok ? 'Cookies sincronizados com sucesso!' : 'Sincronização disponível apenas na extensão.', ok ? 'success' : 'info');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        style={{ backgroundColor: 'var(--od-bg-column)', borderColor: 'var(--od-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <header
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
        >
          <h2 className="text-sm font-semibold" style={{ color: 'var(--od-text)' }}>
            {t.settings}
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            style={{ color: 'var(--od-text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-5 overflow-y-auto space-y-6 text-xs">
          {/* Theme */}
          <section className="space-y-2">
            <h3 className="font-semibold" style={{ color: 'var(--od-text)' }}>
              {t.theme}
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['dim', t.themeDim, '#131c2e', '#f1f5f9'],
                  ['amoled', t.themeAmoled, '#000000', '#ffffff'],
                  ['light', t.themeLight, '#ffffff', '#0f172a'],
                ] as [ThemeMode, string, string, string][]
              ).map(([id, label, bg, fg]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateSettings({ theme: id })}
                  className="p-3 rounded-xl border text-left cursor-pointer transition-all"
                  style={{
                    borderColor: settings.theme === id ? 'var(--od-accent)' : 'var(--od-border-strong)',
                    boxShadow: settings.theme === id ? '0 0 0 1px var(--od-accent)' : undefined,
                    backgroundColor: bg,
                    color: fg,
                  }}
                >
                  <div className="font-semibold text-xs">{label}</div>
                </button>
              ))}
            </div>
          </section>

          {/* Density, Font Size, Language */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1.5" style={{ color: 'var(--od-text)' }}>
                {t.density}
              </label>
              <select
                value={settings.density}
                onChange={(e) => updateSettings({ density: e.target.value as DensityMode })}
                className="w-full px-2.5 py-2 rounded-xl border outline-none cursor-pointer"
                style={{
                  borderColor: 'var(--od-border-strong)',
                  backgroundColor: 'var(--od-bg-elevated)',
                  color: 'var(--od-text)',
                }}
              >
                <option value="compact">{t.densityCompact}</option>
                <option value="comfortable">{t.densityComfortable}</option>
                <option value="spacious">{t.densitySpacious}</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1.5" style={{ color: 'var(--od-text)' }}>
                {t.fontSize}
              </label>
              <select
                value={settings.fontSize}
                onChange={(e) => updateSettings({ fontSize: e.target.value as 'sm' | 'md' | 'lg' })}
                className="w-full px-2.5 py-2 rounded-xl border outline-none cursor-pointer"
                style={{
                  borderColor: 'var(--od-border-strong)',
                  backgroundColor: 'var(--od-bg-elevated)',
                  color: 'var(--od-text)',
                }}
              >
                <option value="sm">Pequena</option>
                <option value="md">Média</option>
                <option value="lg">Grande</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1.5" style={{ color: 'var(--od-text)' }}>
                {t.language}
              </label>
              <select
                value={settings.language}
                onChange={(e) => updateSettings({ language: e.target.value as Language })}
                className="w-full px-2.5 py-2 rounded-xl border outline-none cursor-pointer"
                style={{
                  borderColor: 'var(--od-border-strong)',
                  backgroundColor: 'var(--od-bg-elevated)',
                  color: 'var(--od-text)',
                }}
              >
                <option value="pt-BR">Português (BR)</option>
                <option value="en">English</option>
              </select>
            </div>
          </section>

          {/* Preferences */}
          <section className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--od-border)' }}>
            {(
              [
                ['slowInBackground', 'Desacelerar polling em abas em segundo plano (4x menos rate limit)'],
                ['showMediaPreviews', 'Exibir previews de imagens e vídeos nas colunas'],
                ['autoplayGifs', 'Reproduzir GIFs automaticamente'],
                ['showSensitiveMedia', 'Mostrar mídia sensível sem borramento'],
                ['relativeTimestamps', 'Usar horários relativos (ex.: 5m, 2h)'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between gap-3 py-1.5 cursor-pointer"
                style={{ color: 'var(--od-text-secondary)' }}
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={settings[key]}
                  onChange={(e) => updateSettings({ [key]: e.target.checked })}
                  className="accent-sky-500 w-4 h-4 rounded"
                />
              </label>
            ))}
          </section>

          {/* Import / Export */}
          <section className="space-y-2.5 pt-3 border-t" style={{ borderColor: 'var(--od-border)' }}>
            <h3 className="font-semibold" style={{ color: 'var(--od-text)' }}>
              {t.importExport}
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="px-3.5 py-2 rounded-xl border flex items-center gap-1.5 font-medium hover:bg-white/5 cursor-pointer"
                style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
              >
                <Download className="w-3.5 h-3.5" />
                {t.exportState}
              </button>

              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  void handleImportFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-3.5 py-2 rounded-xl border flex items-center gap-1.5 font-medium hover:bg-white/5 cursor-pointer"
                style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
              >
                <Upload className="w-3.5 h-3.5" />
                {t.importState}
              </button>
            </div>
          </section>

          {/* Diagnostics */}
          <section
            className="p-3.5 rounded-xl border space-y-2.5"
            style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--od-text)' }}>
                <Activity className="w-4 h-4" style={{ color: 'var(--od-accent)' }} />
                {t.diagnostics}
              </div>
              <span className="text-[11px] flex items-center gap-1 text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                100% local (sem servidores externos)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]" style={{ color: 'var(--od-text-secondary)' }}>
              <div>Modo: {xClient.isMockMode() ? 'Preview (Mock)' : 'X Live Session'}</div>
              <div>
                Solver: {solverDiag.state} ({solverDiag.mode ?? 'n/a'}) · {solverDiag.solvedCount} reqs
              </div>
            </div>

            {solverDiag.error && (
              <div className="text-[11px] text-red-400 break-words">Erro do solver: {solverDiag.error}</div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={refreshingQueries}
                onClick={() => void handleDiscoverQueries()}
                className="px-3 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 hover:bg-white/5 cursor-pointer disabled:opacity-50"
                style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
              >
                <RefreshCw className={`w-3 h-3 ${refreshingQueries ? 'animate-spin' : ''}`} />
                Atualizar GraphQL Query IDs
              </button>

              <button
                type="button"
                disabled={syncingCookies}
                onClick={() => void handleSyncCookies()}
                className="px-3 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 hover:bg-white/5 cursor-pointer disabled:opacity-50"
                style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
              >
                {t.syncCookies}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
