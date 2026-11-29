/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { LiveDrawer } from './components/LiveDrawer';
import { LiveForeignTapeView } from './components/LiveForeignTapeView';
import { MacroEconometricsView } from './components/MacroEconometricsView';
import { MarketPulseView } from './components/MarketPulseView';
import { ResearchDocsView } from './components/ResearchDocsView';
import { StockLabView } from './components/StockLabView';
import { TopNav } from './components/TopNav';
import { UILang } from './i18n';
import type { ExchangeFilter } from '../finance/marketTypes';
import type { MacroSubTab, PrimaryTab } from './navigation';
import { useDashboardData } from './hooks/useDashboardData';
import { useResearchData } from './hooks/useResearchData';
import { useUxLive } from './hooks/useUxLive';
import { createUxHistory } from '../finance/uxHistory';
import { periodLabel } from './display';

const VALID_TABS: PrimaryTab[] = ['market-pulse', 'stock-lab', 'macro', 'live-tape', 'research'];
const DEFAULT_TAB = 'market-pulse';

function getTabFromHash(): PrimaryTab {
  const hash = window.location.hash.replace(/^#\/?/, '') as PrimaryTab;
  return VALID_TABS.includes(hash) ? hash : DEFAULT_TAB;
}

export default function App() {
  const [assessmentTicker] = useState(() => new URLSearchParams(window.location.search).get('assessment')?.trim().toUpperCase());
  const [activeTab, setActiveTab] = useState<PrimaryTab>(() => getTabFromHash());
  const [lastMainTab, setLastMainTab] = useState<Exclude<PrimaryTab, 'live-tape'>>(() =>
    activeTab === 'live-tape' ? DEFAULT_TAB : activeTab);
  const [macroSubTab, setMacroSubTab] = useState<MacroSubTab>(() =>
    new URLSearchParams(window.location.search).get('macro') === 'out-of-sample' ? 'out-of-sample' : 'comparison');
  const [exchangeFilter, setExchangeFilter] = useState<ExchangeFilter>('ALL');
  const [selectedTicker, setSelectedTicker] = useState(() => assessmentTicker || 'FPT');

  // Default Language: VI highlighted by default; Default Theme: Light Mode
  const [lang, setLang] = useState<UILang>('vi');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  const [isLive, setIsLive] = useState<boolean>(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [isDrawerPinned, setIsDrawerPinned] = useState<boolean>(true);

  const [bookTicker, setBookTicker] = useState<string | null>(null);
  const { result, reload } = useDashboardData(activeTab !== 'live-tape');
  const data = result && 'data' in result ? result.data : null;
  const history = useMemo(() => data ? createUxHistory(data) : null, [data]);
  const research = useResearchData(data?.identity ?? null);
  const live = useUxLive(isLive && (activeTab === 'live-tape' || isDrawerOpen), bookTicker, history);
  const { exchanges, tickers: liveTickers, prints } = live;
  const liveTime = live.time;
  const streaming = isLive && !live.outsideSession && ['connected', 'reconnected'].includes(live.state);

  useEffect(() => {
    if (activeTab !== 'stock-lab' || !history || !assessmentTicker) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById('price-flow-assessment')?.scrollIntoView({ block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeTab, assessmentTicker, history]);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Sync URL hash for direct page navigation
  useEffect(() => {
    const onHashChange = () => {
      const tab = getTabFromHash();
      setActiveTab(tab);
      if (tab !== 'live-tape') setLastMainTab(tab);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleSelectTab = (tab: PrimaryTab) => {
    setActiveTab(tab);
    if (tab !== 'live-tape') setLastMainTab(tab);
    window.location.hash = `#/${tab}`;
  };

  // Persistent Live Trigger (● LIVE) opens/maximizes or toggles Live Monitor
  const handleTriggerLiveMonitor = () => {
    if (activeTab === 'live-tape') {
      handleSelectTab(lastMainTab);
    } else {
      handleSelectTab('live-tape');
      setIsDrawerOpen(false);
    }
  };

  const handleOpenTickerFromFeed = (ticker: string) => {
    setSelectedTicker(ticker);
    handleSelectTab('stock-lab');
  };

  const handleSelectExchangeFromFeed = (exchange: ExchangeFilter) => {
    setExchangeFilter(exchange);
    handleSelectTab('market-pulse');
  };

  const handleDockAsDrawer = () => {
    setIsDrawerOpen(true);
    setIsDrawerPinned(true);
    handleSelectTab(lastMainTab);
  };

  return (
    <div className="min-h-screen max-w-full max-lg:overflow-x-clip flex flex-col bg-surface text-on-surface transition-colors">
      <TopNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        lang={lang}
        onChangeLang={setLang}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        isLive={streaming}
        isLiveMonitorOpen={activeTab === 'live-tape' || isDrawerOpen}
        onTriggerLiveMonitor={handleTriggerLiveMonitor}
        hoseNetB={history?.market.at(-1)?.hoseNetB ?? NaN}
        lastUpdatedDate={periodLabel(data?.sessions.at(-1))}
      />

      <div className="flex-1 flex flex-col lg:flex-row">
        <main id="panel-workspace" role="tabpanel" className="flex-1 flex flex-col min-w-0">
          {activeTab !== 'live-tape' && !history && (
            <div role="status" className="p-4 text-[12px] text-on-surface-variant">
              {result && 'error' in result ? (
                <button type="button" onClick={reload}>{lang === 'vi' ? 'Không tải được dữ liệu SSI · Tải lại' : 'SSI data unavailable · Retry'}</button>
              ) : lang === 'vi' ? 'Đang tải dữ liệu SSI…' : 'Loading SSI data?'}
            </div>
          )}
          {activeTab === 'macro' && history && (
            <MacroEconometricsView
              lang={lang}
              activeSubTab={macroSubTab}
              onSelectSubTab={setMacroSubTab}
              manifest={research.manifest}
              history={history}
              research={research}
              selectedTicker={selectedTicker}
            />
          )}

          {activeTab === 'market-pulse' && history && (
            <MarketPulseView
              lang={lang}
              exchangeFilter={exchangeFilter}
              onSelectExchange={setExchangeFilter}
              history={history}
              onOpenTicker={handleOpenTickerFromFeed}
            />
          )}

          {activeTab === 'stock-lab' && history && history.tickers.length > 0 && (
            <StockLabView
              lang={lang}
              theme={theme}
              selectedTicker={selectedTicker}
              onSelectTicker={setSelectedTicker}
              history={history}
              identity={data?.identity ?? null}
            />
          )}

          {activeTab === 'live-tape' && (
            <LiveForeignTapeView
              lang={lang}
              isLive={streaming}
              onToggleLive={() => setIsLive((v) => !v)}
              liveTime={liveTime}
              exchanges={exchanges}
              tickers={liveTickers}
              prints={prints}
              depth={live.depth}
              quotes={live.quotes}
              selectedBookTicker={bookTicker}
              onSelectBookTicker={setBookTicker}
              streamState={isLive ? live.state : 'paused'}
              outsideSession={live.outsideSession}
              onOpenTicker={handleOpenTickerFromFeed}
              onSelectExchangePulse={handleSelectExchangeFromFeed}
              onDockAsDrawer={handleDockAsDrawer}
            />
          )}

          {activeTab === 'research' && (
            <ResearchDocsView lang={lang} data={data} research={research} />
          )}
        </main>

        {activeTab !== 'live-tape' && (
          <LiveDrawer
            lang={lang}
            isOpen={isDrawerOpen}
            isPinned={isDrawerPinned}
            isLive={streaming}
            outsideSession={live.outsideSession}
            liveTime={liveTime}
            exchanges={exchanges}
            tickers={liveTickers}
            onTogglePin={() => setIsDrawerPinned((p) => !p)}
            onMaximize={() => {
              setIsDrawerOpen(false);
              handleSelectTab('live-tape');
            }}
            onClose={() => setIsDrawerOpen(false)}
            onSelectTicker={handleOpenTickerFromFeed}
            onSelectExchange={handleSelectExchangeFromFeed}
          />
        )}
      </div>
    </div>
  );
}
