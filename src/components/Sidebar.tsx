import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpCircle,
  ChevronLeft,
  ChevronRight,
  Feather,
  Keyboard,
  MessageSquare,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Zap,
} from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';
import { getStrings } from '../i18n/strings';
import { xClient } from '../api/xClient';
import { challengeSolver } from '../api/challenge';
import type { SolverDiagnostics } from '../types/twitter';
import type { ThemeMode } from '../types/deck';

export const Sidebar: React.FC = () => {
  const currentUser = useDeckStore((s) => s.currentUser);
  const settings = useDeckStore((s) => s.settings);
  const columns = useDeckStore((s) => s.columns);
  const updateInfo = useDeckStore((s) => s.updateInfo);
  const updateSettings = useDeckStore((s) => s.updateSettings);
  const openComposer = useDeckStore((s) => s.openComposer);
  const setSearchOpen = useDeckStore((s) => s.setSearchOpen);
  const setAddColumnOpen = useDeckStore((s) => s.setAddColumnOpen);
  const setSettingsOpen = useDeckStore((s) => s.setSettingsOpen);
  const setShortcutsOpen = useDeckStore((s) => s.setShortcutsOpen);
  const openProfile = useDeckStore((s) => s.openProfile);
  const triggerRefreshAll = useDeckStore((s) => s.triggerRefreshAll);
  const pushToast = useDeckStore((s) => s.pushToast);
  const t = getStrings(settings.language);

  const [solverDiag, setSolverDiag] = useState<SolverDiagnostics>(() => challengeSolver.getDiagnostics());
  const [rateLimitSec, setRateLimitSec] = useState(0);
  const [reqPerMin, setReqPerMin] = useState(0);

  useEffect(() => {
    const unsubSolver = challengeSolver.subscribe(setSolverDiag);
    const updateRl = () => {
      setRateLimitSec(Math.ceil(xClient.getGlobalRateLimitRemainingMs() / 1000));
      setReqPerMin(xClient.getRequestsPerMinute());
    };
    const unsubApi = xClient.subscribeTelemetry(updateRl);
    const interval = setInterval(updateRl, 2500);
    return () => {
      unsubSolver();
      unsubApi();
      clearInterval(interval);
    };
  }, []);

  const collapsed = settings.sidebarCollapsed;

  const cycleTheme = () => {
    const order: ThemeMode[] = ['dim', 'amoled', 'light'];
    const next = order[(order.indexOf(settings.theme) + 1) % order.length];
    updateSettings({ theme: next });
  };

  const themeIcon =
    settings.theme === 'light' ? (
      <Sun className="w-4 h-4" />
    ) : settings.theme === 'amoled' ? (
      <Zap className="w-4 h-4" />
    ) : (
      <Moon className="w-4 h-4" />
    );

  const themeLabel =
    settings.theme === 'light'
      ? t.themeLight
      : settings.theme === 'amoled'
        ? t.themeAmoled
        : t.themeDim;

  return (
    <aside
      className={`h-full shrink-0 border-r flex flex-col justify-between transition-all duration-200 select-none ${
        collapsed ? 'w-[66px]' : 'w-[220px]'
      }`}
      style={{
        backgroundColor: 'var(--od-bg-rail)',
        borderColor: 'var(--od-border)',
      }}
    >
      {/* Top Section */}
      <div className="p-3 space-y-3">
        {/* Brand + collapse toggle */}
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between'} px-1`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center shadow-md shrink-0">
              <div className="flex gap-0.5 items-start">
                <span className="w-1 h-4 bg-white rounded-full" />
                <span className="w-1 h-2.5 bg-white/85 rounded-full" />
                <span className="w-1 h-4 bg-white rounded-full" />
              </div>
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-bold text-sm tracking-tight" style={{ color: 'var(--od-text)' }}>
                  OpenDeck
                </div>
                <div className="text-[10px]" style={{ color: 'var(--od-text-muted)' }}>
                  {columns.length} {columns.length === 1 ? 'column' : 'columns'}
                </div>
              </div>
            )}
          </div>

          {!collapsed && (
            <button
              type="button"
              onClick={() => updateSettings({ sidebarCollapsed: true })}
              className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--od-text-muted)' }}
              title="Collapse sidebar"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <button
            type="button"
            onClick={() => updateSettings({ sidebarCollapsed: false })}
            className="w-full py-1 flex justify-center rounded-lg hover:bg-white/10 cursor-pointer"
            style={{ color: 'var(--od-text-muted)' }}
            title="Expand sidebar"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}

        {/* Primary Compose Button */}
        <button
          type="button"
          onClick={() => openComposer({ mode: 'new' })}
          className={`w-full py-2.5 rounded-xl font-semibold text-xs text-white flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer hover:brightness-110 active:scale-[0.98] ${
            collapsed ? 'px-0' : 'px-3'
          }`}
          style={{ backgroundColor: 'var(--od-accent)' }}
          title={`${t.compose} (N)`}
        >
          <Feather className="w-4 h-4 shrink-0" />
          {!collapsed && <span>{t.compose}</span>}
        </button>

        {/* Main Actions */}
        <nav className="space-y-1 pt-1">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className={`w-full py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer hover:bg-white/5 ${
              collapsed ? 'justify-center px-0' : 'px-2.5'
            }`}
            style={{ color: 'var(--od-text)' }}
            title={`${t.search} (/)`}
          >
            <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--od-accent)' }} />
            {!collapsed && <span>{t.search}</span>}
          </button>

          <button
            type="button"
            onClick={() => setAddColumnOpen(true)}
            className={`w-full py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer hover:bg-white/5 ${
              collapsed ? 'justify-center px-0' : 'px-2.5'
            }`}
            style={{ color: 'var(--od-text)' }}
            title={`${t.addColumn} (A)`}
          >
            <Plus className="w-4 h-4 shrink-0" style={{ color: 'var(--od-accent)' }} />
            {!collapsed && <span>{t.addColumn}</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              triggerRefreshAll();
              pushToast('Refreshing all columns...', 'info');
            }}
            className={`w-full py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer hover:bg-white/5 ${
              collapsed ? 'justify-center px-0' : 'px-2.5'
            }`}
            style={{ color: 'var(--od-text-secondary)' }}
            title={`${t.refreshAll} (R)`}
          >
            <RefreshCw className="w-4 h-4 shrink-0" />
            {!collapsed && <span>{t.refreshAll}</span>}
          </button>

          <a
            href="https://x.com/messages"
            target="_blank"
            rel="noopener noreferrer"
            className={`w-full py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-colors hover:bg-white/5 ${
              collapsed ? 'justify-center px-0' : 'px-2.5'
            }`}
            style={{ color: 'var(--od-text-secondary)' }}
            title={t.openXChat}
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            {!collapsed && <span>{t.openXChat}</span>}
          </a>
        </nav>
      </div>

      {/* Bottom Section */}
      <div className="p-3 space-y-2 border-t" style={{ borderColor: 'var(--od-border)' }}>
        {/* Update available notification pill */}
        {updateInfo?.hasUpdate && (
          <a
            href={updateInfo.releaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`w-full py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-2 border transition-colors hover:brightness-110 ${
              collapsed ? 'justify-center px-0' : 'px-2.5'
            }`}
            style={{
              borderColor: 'rgba(14, 165, 233, 0.45)',
              backgroundColor: 'rgba(14, 165, 233, 0.14)',
              color: 'var(--od-accent)',
            }}
            title={`${t.updateAvailable}: v${updateInfo.latestVersion}`}
          >
            <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span className="truncate">v{updateInfo.latestVersion} available</span>}
          </a>
        )}

        {/* Live Connection / Rate Limit Indicator */}
        {!collapsed && (
          <div
            className="px-2.5 py-2 rounded-xl text-[11px] flex items-center justify-between gap-2 border"
            style={{
              borderColor: rateLimitSec > 0 ? 'rgba(245, 158, 11, 0.35)' : 'var(--od-border)',
              backgroundColor: rateLimitSec > 0 ? 'rgba(245, 158, 11, 0.08)' : 'var(--od-bg-elevated)',
              color: rateLimitSec > 0 ? '#fbbf24' : 'var(--od-text-secondary)',
            }}
            title={`${reqPerMin} ${t.requestsPerMin}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Activity
                className="w-3.5 h-3.5 shrink-0"
                style={{
                  color:
                    rateLimitSec > 0
                      ? '#f59e0b'
                      : xClient.isMockMode()
                        ? '#38bdf8'
                        : solverDiag.state === 'error'
                          ? '#ef4444'
                          : '#10b981',
                }}
              />
              <span className="truncate">
                {rateLimitSec > 0
                  ? `429 (${rateLimitSec}s)`
                  : xClient.isMockMode()
                    ? t.mockMode
                    : solverDiag.state === 'error'
                      ? t.solverError
                      : t.liveMode}
              </span>
            </div>
            {reqPerMin > 0 && (
              <span className="text-[10px] shrink-0 tabular-nums opacity-75">
                {reqPerMin}/m
              </span>
            )}
          </div>
        )}

        <div className="space-y-1">
          <button
            type="button"
            onClick={cycleTheme}
            className={`w-full py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer hover:bg-white/5 ${
              collapsed ? 'justify-center px-0' : 'px-2.5'
            }`}
            style={{ color: 'var(--od-text-secondary)' }}
            title={`${t.theme}: ${themeLabel}`}
          >
            {themeIcon}
            {!collapsed && <span className="truncate">{themeLabel}</span>}
          </button>

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className={`w-full py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer hover:bg-white/5 ${
              collapsed ? 'justify-center px-0' : 'px-2.5'
            }`}
            style={{ color: 'var(--od-text-secondary)' }}
            title={`${t.shortcuts} (?)`}
          >
            <Keyboard className="w-4 h-4 shrink-0" />
            {!collapsed && <span>{t.shortcuts}</span>}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className={`w-full py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer hover:bg-white/5 ${
              collapsed ? 'justify-center px-0' : 'px-2.5'
            }`}
            style={{ color: 'var(--od-text-secondary)' }}
            title={`${t.settings} (,)`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            {!collapsed && <span>{t.settings}</span>}
          </button>
        </div>

        {/* User badge */}
        {currentUser && (
          <button
            type="button"
            onClick={() => openProfile(currentUser)}
            className={`w-full pt-2 border-t flex items-center gap-2.5 cursor-pointer hover:opacity-90 ${
              collapsed ? 'justify-center' : 'px-1'
            }`}
            style={{ borderColor: 'var(--od-border)' }}
            title={`@${currentUser.screenName}`}
          >
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.name}
              className="w-8 h-8 rounded-full object-cover ring-1 ring-white/15 shrink-0"
            />
            {!collapsed && (
              <div className="min-w-0 text-left">
                <div className="text-xs font-semibold truncate" style={{ color: 'var(--od-text)' }}>
                  {currentUser.name}
                </div>
                <div className="text-[11px] truncate" style={{ color: 'var(--od-text-muted)' }}>
                  @{currentUser.screenName}
                </div>
              </div>
            )}
          </button>
        )}
      </div>
    </aside>
  );
};
