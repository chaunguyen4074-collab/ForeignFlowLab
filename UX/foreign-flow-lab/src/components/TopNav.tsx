import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { UILang, UI_COPY } from '../data/i18n';
import type { PrimaryTab } from '../data/marketData';

interface TopNavProps {
  activeTab: PrimaryTab;
  onSelectTab: (tab: PrimaryTab) => void;
  lang: UILang;
  onChangeLang: (lang: UILang) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  isLive: boolean;
  isLiveMonitorOpen: boolean;
  onTriggerLiveMonitor: () => void;
  hoseNetB: number;
  lastUpdatedDate: string;
}

const MAIN_TABS: Exclude<PrimaryTab, 'live-tape'>[] = [
  'market-pulse',
  'stock-lab',
  'macro',
  'research',
];

export const TopNav: React.FC<TopNavProps> = ({
  activeTab,
  onSelectTab,
  lang,
  onChangeLang,
  theme,
  onToggleTheme,
  isLive,
  isLiveMonitorOpen,
  onTriggerLiveMonitor,
  hoseNetB,
  lastUpdatedDate,
}) => {
  const copy = UI_COPY[lang];
  const isPositive = hoseNetB >= 0;

  return (
    <header className="sticky top-0 z-30 bg-surface-card border-b border-outline-variant transition-colors">
      <div className="h-[56px] px-4 max-[380px]:px-2 lg:px-6 flex items-center justify-between gap-3 max-[380px]:gap-1">
        {/* Left: Brand Logo */}
        <button
          type="button"
          onClick={() => onSelectTab('macro')}
          className="flex items-center gap-2.5 shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inflow rounded-sm"
        >
          <div
            className="w-7 h-7 rounded-sm bg-slate-900 dark:bg-slate-800 text-white border border-outline-variant flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="2" y="9" width="2.5" height="5" rx="0.5" fill="currentColor" opacity="0.6" />
              <rect x="6.75" y="5" width="2.5" height="9" rx="0.5" fill="var(--color-inflow)" />
              <rect x="11.5" y="2" width="2.5" height="12" rx="0.5" fill="currentColor" />
            </svg>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-headline text-[14px] max-[380px]:text-[12px] font-semibold tracking-tight text-on-surface whitespace-nowrap">
              Foreign Flow Lab
            </span>
            <span className="hidden 2xl:inline font-mono text-[11px] font-medium text-on-surface-variant whitespace-nowrap">
              VN-EQUITY
            </span>
          </div>
        </button>

        {/* Center: 4 Main Navigation Tabs */}
        <nav aria-label="Primary analytics sections" className="hidden lg:flex items-center min-w-0">
          <div
            role="tablist"
            aria-label="Primary analytics sections"
            className="inline-flex items-center gap-1 bg-surface-subtle p-1 rounded-sm border border-outline-variant"
          >
            {MAIN_TABS.map((tabId) => {
              const selected = activeTab === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onSelectTab(tabId)}
                  className={`px-2.5 xl:px-3 py-1 rounded-[4px] text-[12px] xl:text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inflow ${
                    selected
                      ? 'bg-surface-card text-on-surface border border-outline-variant shadow-[0_1px_2px_rgba(15,23,42,0.05)]'
                      : 'text-on-surface-variant hover:text-on-surface border border-transparent'
                  }`}
                >
                  {copy.nav[tabId]}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Right Utility Cluster (Exact Order):
            1. Last updated badge
            2. Language Switcher Pill (VI | EN)
            3. Theme Toggle Icon Button
            4. Persistent Live Trigger (● LIVE)
        */}
        <div className="flex items-center gap-2 shrink-0">
          {/* 1. Last updated status badge */}
          <span
            role="status"
            className="hidden xl:inline-flex items-center px-2.5 py-1 rounded-[4px] bg-surface-subtle border border-outline-variant text-on-surface-variant font-mono text-[11px] font-medium tabular-nums whitespace-nowrap shrink-0"
          >
            {copy.lastUpdated}: {lastUpdatedDate}
          </span>

          {/* 2. Language Switcher Pill (VI | EN) */}
          <div
            role="group"
            aria-label="Language switcher"
            className="inline-flex items-center p-0.5 rounded-full bg-surface-subtle border border-outline-variant shrink-0"
          >
            <button
              type="button"
              aria-pressed={lang === 'vi'}
              onClick={() => onChangeLang('vi')}
              className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inflow ${
                lang === 'vi'
                  ? 'bg-surface-card text-on-surface border border-outline-variant shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface border border-transparent'
              }`}
            >
              VI
            </button>
            <button
              type="button"
              aria-pressed={lang === 'en'}
              onClick={() => onChangeLang('en')}
              className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inflow ${
                lang === 'en'
                  ? 'bg-surface-card text-on-surface border border-outline-variant shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface border border-transparent'
              }`}
            >
              EN
            </button>
          </div>

          {/* 3. Theme Toggle Icon Button */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? copy.switchToDark : copy.switchToLight}
            title={theme === 'light' ? copy.switchToDark : copy.switchToLight}
            className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-outline-variant bg-surface-card text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inflow transition-colors shrink-0"
          >
            {theme === 'light' ? (
              <Moon className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Sun className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          {/* 4. Persistent Live Trigger (● LIVE) */}
          <button
            type="button"
            aria-pressed={isLiveMonitorOpen}
            onClick={onTriggerLiveMonitor}
            title={copy.openLiveMonitor}
            className={`inline-flex items-center gap-2 pl-2.5 pr-1 py-1 rounded-full border transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inflow ${
              isLiveMonitorOpen
                ? 'border-inflow bg-inflow-surface/50 text-on-surface'
                : 'border-outline-variant bg-surface-card text-on-surface hover:bg-surface-subtle'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${isLive ? 'bg-inflow' : 'bg-outline'}`}
                aria-hidden="true"
              />
              <span className="font-mono text-[11px] font-semibold text-on-surface tracking-wide">
                {copy.liveMonitorLabel}
              </span>
            </span>
            <span
              className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-full font-mono text-[11px] font-medium tabular-nums ${
                isPositive
                  ? 'bg-inflow-surface text-on-inflow-surface'
                  : 'bg-outflow-surface text-on-outflow-surface'
              }`}
            >
              HOSE {hoseNetB >= 0 ? '+' : ''}
              {Number.isFinite(hoseNetB) ? `${hoseNetB.toFixed(1)}B` : '—'}
            </span>
          </button>
        </div>
      </div>

      {/* Tablet/Mobile Navigation Strip */}
      <nav
        aria-label="Responsive analytics sections"
        className="flex lg:hidden border-t border-outline-variant bg-surface-subtle px-3 py-1.5 overflow-x-auto gap-1"
      >
        {MAIN_TABS.map((tabId) => {
          const selected = activeTab === tabId;
          return (
            <button
              key={tabId}
              type="button"
              onClick={() => onSelectTab(tabId)}
              className={`px-3 py-1.5 rounded-[4px] text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                selected
                  ? 'bg-surface-card text-on-surface border border-outline-variant'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {copy.nav[tabId]}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
