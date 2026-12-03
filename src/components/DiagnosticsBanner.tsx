import React, { useState } from 'react';
import { AlertCircle, ExternalLink, RefreshCw, ShieldAlert } from 'lucide-react';
import type { ApiErrorDetail } from '../types/twitter';
import { syncExtensionCookies } from '../api/xClient';
import { challengeSolver } from '../api/challenge';
import { useDeckStore } from '../store/useDeckStore';
import { getStrings } from '../i18n/strings';

interface DiagnosticsBannerProps {
  error: ApiErrorDetail;
  onRetry: () => void;
}

export const DiagnosticsBanner: React.FC<DiagnosticsBannerProps> = ({ error, onRetry }) => {
  const settings = useDeckStore((s) => s.settings);
  const setSettingsOpen = useDeckStore((s) => s.setSettingsOpen);
  const t = getStrings(settings.language);
  const [syncing, setSyncing] = useState(false);

  const solverDiag = challengeSolver.getDiagnostics();

  const handleSyncAndRetry = async () => {
    setSyncing(true);
    challengeSolver.reset();
    await syncExtensionCookies();
    setSyncing(false);
    onRetry();
  };

  return (
    <div className="flex-1 h-full flex items-center justify-center p-6">
      <div
        className="w-full max-w-lg rounded-2xl border p-6 shadow-2xl space-y-5"
        style={{ backgroundColor: 'var(--od-bg-column)', borderColor: 'var(--od-border-strong)' }}
      >
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-red-500/15 text-red-400 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold" style={{ color: 'var(--od-text)' }}>
              {t.sessionErrorTitle}
            </h1>
            <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--od-text-secondary)' }}>
              {error.message}
            </p>
          </div>
        </div>

        {/* Technical diagnostic card (replaces cryptic TD.core.defer.XMLHttpRequestError) */}
        <div
          className="rounded-xl border p-3.5 text-xs space-y-1.5 font-mono"
          style={{ borderColor: 'var(--od-border)', backgroundColor: 'var(--od-bg-elevated)', color: 'var(--od-text-secondary)' }}
        >
          <div className="flex items-center gap-1.5 font-sans font-semibold text-[11px]" style={{ color: 'var(--od-text)' }}>
            <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
            Technical diagnostics
          </div>
          <div>Code: {error.code}</div>
          {error.status && <div>HTTP Status: {error.status}</div>}
          {error.endpoint && <div>Endpoint: {error.endpoint}</div>}
          <div>
            Local solver: {solverDiag.state}
            {solverDiag.error ? ` (${solverDiag.error})` : ''}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="https://x.com/i/flow/login"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5"
            style={{ backgroundColor: 'var(--od-accent)' }}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {t.loginOnX}
          </a>

          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncAndRetry()}
            className="px-4 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 hover:bg-white/5 cursor-pointer disabled:opacity-50"
            style={{ borderColor: 'var(--od-border-strong)', color: 'var(--od-text)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {t.retryConnection}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="px-3.5 py-2 rounded-xl border text-xs font-medium hover:bg-white/5 cursor-pointer"
            style={{ borderColor: 'var(--od-border)', color: 'var(--od-text-secondary)' }}
          >
            {t.importExport}
          </button>
        </div>
      </div>
    </div>
  );
};
