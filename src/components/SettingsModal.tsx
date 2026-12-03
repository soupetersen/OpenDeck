import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Download,
  ExternalLink,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';
import type { DensityMode, Language, LinkCopyDomain, SoundPreset, ThemeMode } from '../types/deck';
import { parseImportedDeckState } from '../utils/otdImport';
import { playNotificationSound } from '../utils/alerts';
import { challengeSolver } from '../api/challenge';
import { queryRegistry } from '../api/queryRegistry';
import { syncExtensionCookies, xClient } from '../api/xClient';
import { checkForUpdates, getCurrentExtensionVersion, triggerExtensionReload } from '../api/updater';
import { getStrings } from '../i18n/strings';

export const SettingsModal: React.FC = () => {
  const open = useDeckStore((s) => s.settingsOpen);
  const setOpen = useDeckStore((s) => s.setSettingsOpen);
  const settings = useDeckStore((s) => s.settings);
  const updateSettings = useDeckStore((s) => s.updateSettings);
  const unmuteUserGlobally = useDeckStore((s) => s.unmuteUserGlobally);
  const replaceColumns = useDeckStore((s) => s.replaceColumns);
  const exportState = useDeckStore((s) => s.exportState);
  const updateInfo = useDeckStore((s) => s.updateInfo);
  const setUpdateInfo = useDeckStore((s) => s.setUpdateInfo);
  const pushToast = useDeckStore((s) => s.pushToast);
  const t = getStrings(settings.language);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const [refreshingQueries, setRefreshingQueries] = useState(false);
  const [syncingCookies, setSyncingCookies] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [reloadingExt, setReloadingExt] = useState(false);
  const [reqPerMin, setReqPerMin] = useState(() => xClient.getRequestsPerMinute());
  const [globalWordsDraft, setGlobalWordsDraft] = useState(() => (settings.globalMutedWords ?? []).join(', '));

  useEffect(() => {
    if (!open) return;
    setGlobalWordsDraft((settings.globalMutedWords ?? []).join(', '));
    setReqPerMin(xClient.getRequestsPerMinute());
    const unsub = xClient.subscribeTelemetry(() => setReqPerMin(xClient.getRequestsPerMinute()));
    return unsub;
  }, [open, settings.globalMutedWords]);

  if (!open) return null;

  const solverDiag = challengeSolver.getDiagnostics();
  const currentVersion = getCurrentExtensionVersion();

  const handleExport = () => {
    const data = exportState();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OpenDeckState-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('State exported!', 'success');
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
          ? `OTDState.json migrated successfully (${parsed.columns.length} columns)!`
          : `${t.importSuccess} (${parsed.columns.length} columns)`,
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
        count > 0 ? `${count} GraphQL Query IDs updated!` : 'Query IDs are already up to date.',
        'success'
      );
    } catch {
      pushToast('Could not refresh Query IDs.', 'error');
    } finally {
      setRefreshingQueries(false);
    }
  };

  const handleSyncCookies = async () => {
    setSyncingCookies(true);
    const ok = await syncExtensionCookies();
    setSyncingCookies(false);
    pushToast(ok ? 'Cookies synced successfully!' : 'Cookie sync is only available inside the extension.', ok ? 'success' : 'info');
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const info = await checkForUpdates(true);
      setUpdateInfo(info);
      pushToast(
        info.hasUpdate
          ? `${t.updateAvailable}: v${info.latestVersion}`
          : `${t.upToDate} (v${info.currentVersion})`,
        info.hasUpdate ? 'info' : 'success'
      );
    } catch {
      pushToast('Could not check for updates right now.', 'error');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleReloadExtension = async () => {
    setReloadingExt(true);
    const ok = triggerExtensionReload();
    if (!ok) {
      setReloadingExt(false);
      pushToast('Only available when running as an installed browser extension.', 'info');
      return;
    }
    pushToast('Reloading OpenDeck extension and refreshing tab...', 'info');
    window.setTimeout(() => {
      window.location.reload();
    }, 700);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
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
                <option value="sm">Small</option>
                <option value="md">Medium</option>
                <option value="lg">Large</option>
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
                <option value="en">English</option>
                <option value="pt-BR">Português (BR)</option>
              </select>
            </div>
          </section>

          {/* Link Copy Domain & Sound Preset */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t" style={{ borderColor: 'var(--od-border)' }}>
            <div>
              <label className="block font-semibold mb-1.5" style={{ color: 'var(--od-text)' }}>
                {t.linkCopyDomain}
              </label>
              <select
                value={settings.linkCopyDomain}
                onChange={(e) => updateSettings({ linkCopyDomain: e.target.value as LinkCopyDomain })}
                className="w-full px-2.5 py-2 rounded-xl border outline-none cursor-pointer"
                style={{
                  borderColor: 'var(--od-border-strong)',
                  backgroundColor: 'var(--od-bg-elevated)',
                  color: 'var(--od-text)',
                }}
              >
                <option value="x.com">x.com</option>
                <option value="fixupx.com">fixupx.com (Discord/Telegram embeds)</option>
                <option value="fxtwitter.com">fxtwitter.com</option>
                <option value="vxtwitter.com">vxtwitter.com</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1.5" style={{ color: 'var(--od-text)' }}>
                {t.soundPreset}
              </label>
              <div className="flex gap-1.5">
                <select
                  value={settings.soundPreset}
                  onChange={(e) => updateSettings({ soundPreset: e.target.value as SoundPreset })}
                  className="flex-1 px-2.5 py-2 rounded-xl border outline-none cursor-pointer"
                  style={{
                    borderColor: 'var(--od-border-strong)',
                    backgroundColor: 'var(--od-bg-elevated)',
                    color: 'var(--od-text)',
                  }}
                >
                  <option value="chime">Chime</option>
                  <option value="pop">Pop</option>
                  <option value="ping">Ping</option>
                </select>
                <button
                  type="button"
                  onClick={() => playNotificationSound(settings.soundPreset)}
                  className="px-2.5 py-2 rounded-xl border flex items-center gap-1 hover:bg-white/5 cursor-pointer"
                  style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
                  title={t.testSound}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </section>

          {/* Preferences */}
          <section className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--od-border)' }}>
            {(
              [
                ['rateLimitSaver', `${t.rateLimitSaver} (${t.rateLimitSaverDesc})`],
                ['slowInBackground', 'Slow down polling in background tabs (4x fewer requests)'],
                ['autoTranslate', t.autoTranslate],
                ['collapseLongTweets', t.collapseLongTweets],
                ['showViewsCount', t.showViewsCount],
                ['showMediaPreviews', 'Show image and video previews in columns'],
                ['autoplayGifs', 'Autoplay GIFs'],
                ['showSensitiveMedia', 'Show sensitive media without blur'],
                ['relativeTimestamps', 'Use relative timestamps (e.g., 5m, 2h)'],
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
                  className="accent-sky-500 w-4 h-4 rounded shrink-0"
                />
              </label>
            ))}
          </section>

          {/* Global Mutes (#197, #131, #387, #427) */}
          <section className="space-y-2.5 pt-3 border-t" style={{ borderColor: 'var(--od-border)' }}>
            <h3 className="font-semibold" style={{ color: 'var(--od-text)' }}>
              {t.globalMutes}
            </h3>
            <input
              value={globalWordsDraft}
              onChange={(e) => {
                setGlobalWordsDraft(e.target.value);
                const words = e.target.value
                  .split(',')
                  .map((w) => w.trim().toLowerCase())
                  .filter(Boolean);
                updateSettings({ globalMutedWords: words });
              }}
              placeholder={t.globalMutedWordsPlaceholder}
              className="w-full px-3 py-2 rounded-xl border bg-transparent outline-none text-xs"
              style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
            />

            {(settings.globalMutedUsers ?? []).length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px]" style={{ color: 'var(--od-text-muted)' }}>
                  {t.globalMutedUsersTitle}:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(settings.globalMutedUsers ?? []).map((u) => (
                    <span
                      key={u}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px]"
                      style={{ borderColor: 'var(--od-border-strong)', backgroundColor: 'var(--od-bg-elevated)', color: 'var(--od-text)' }}
                    >
                      @{u}
                      <button
                        type="button"
                        onClick={() => unmuteUserGlobally(u)}
                        className="hover:text-red-400 cursor-pointer"
                        aria-label={`Remove @${u}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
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

          {/* Extension Updates & Reload */}
          <section
            className="p-3.5 rounded-xl border space-y-2.5"
            style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold" style={{ color: 'var(--od-text)' }}>
                {t.updatesTitle}
              </div>
              <span className="text-[11px] font-mono" style={{ color: 'var(--od-text-muted)' }}>
                v{currentVersion}
              </span>
            </div>

            {updateInfo?.hasUpdate ? (
              updateInfo.readyToApply ? (
                <div className="space-y-2">
                  <div className="text-[11.5px] text-emerald-400 flex items-center justify-between gap-2">
                    <span>
                      Ready to install: <strong>v{updateInfo.latestVersion}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={reloadingExt}
                      onClick={() => void handleReloadExtension()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold text-white cursor-pointer disabled:opacity-60 hover:brightness-110"
                      style={{ backgroundColor: 'var(--od-accent)' }}
                    >
                      <RotateCw className={`w-3 h-3 ${reloadingExt ? 'animate-spin' : ''}`} />
                      Update & Reload
                    </button>
                  </div>
                  <div className="text-[10.5px] leading-snug" style={{ color: 'var(--od-text-muted)' }}>
                    Your browser already downloaded v{updateInfo.latestVersion} in the background. Click <strong>Update & Reload</strong> to apply it immediately.
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="text-[11.5px] text-sky-400 flex items-center justify-between gap-2">
                    <span>
                      {t.updateAvailable}: <strong>v{updateInfo.latestVersion}</strong>
                    </span>
                    <a
                      href={updateInfo.releaseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold text-white no-underline"
                      style={{ backgroundColor: 'var(--od-accent)' }}
                    >
                      Download v{updateInfo.latestVersion} <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <div className="text-[10.5px] leading-snug" style={{ color: 'var(--od-text-muted)' }}>
                    For unpacked installs, extract the ZIP over your OpenDeck folder, then click <strong>{t.reloadExtension}</strong> to apply and refresh. Store installs update automatically.
                  </div>
                </div>
              )
            ) : (
              <div className="text-[11px]" style={{ color: 'var(--od-text-muted)' }}>
                X API changes self-heal locally in real time. Store installs download updates automatically and prompt you with a 1-click Update & Reload pop-up.
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={checkingUpdate}
                onClick={() => void handleCheckUpdate()}
                className="px-3 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 hover:bg-white/5 cursor-pointer disabled:opacity-50"
                style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
              >
                <RefreshCw className={`w-3 h-3 ${checkingUpdate ? 'animate-spin' : ''}`} />
                {t.checkUpdates}
              </button>

              <button
                type="button"
                disabled={reloadingExt}
                onClick={() => void handleReloadExtension()}
                className="px-3 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 hover:bg-white/5 cursor-pointer disabled:opacity-50"
                style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
              >
                <RotateCw className={`w-3 h-3 ${reloadingExt ? 'animate-spin' : ''}`} />
                {t.reloadExtension}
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
                100% local (no external servers)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]" style={{ color: 'var(--od-text-secondary)' }}>
              <div>Mode: {xClient.isMockMode() ? 'Preview (Mock)' : 'X Live Session'}</div>
              <div>
                Current rate: <strong>{reqPerMin} {t.requestsPerMin}</strong>
              </div>
              <div className="col-span-2">
                Solver: {solverDiag.state} ({solverDiag.mode ?? 'n/a'}) · {solverDiag.solvedCount} reqs
              </div>
            </div>

            {solverDiag.error && (
              <div className="text-[11px] text-red-400 break-words">Solver error: {solverDiag.error}</div>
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
                Refresh GraphQL Query IDs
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
