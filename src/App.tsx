import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Search, KeyRound, AlertCircle } from 'lucide-react';
import { AnalysisPanel } from './components/AnalysisPanel';
import { BillPanel } from './components/BillPanel';
import { BojalHistoryPanel } from './components/BojalHistoryPanel';
import { BojalToast, type BojalAlertItem } from './components/BojalToast';
import { LeagueDirectory } from './components/LeagueDirectory';
import { LiveLeagueFeed } from './components/LiveLeagueFeed';
import { LoginScreen } from './components/LoginScreen';
import { MatchCard } from './components/MatchCard';
import { MobileBottomNav } from './components/MobileBottomNav';
import { SettingsModal } from './components/SettingsModal';
import { TopBar } from './components/TopBar';
import { getPreviewAnalysis, getPreviewFixtures } from './data/previewSamples';
import {
  enrichFixturesStatisticsSequentially,
  fetchBojalFixtures,
  fetchLiveFixtures,
  fetchMatchAnalysisOnDemand,
  fetchScheduleByDate,
  getStoredApiKey,
  getStoredFdApiKey,
  getStoredQuota,
  isApiFootballDailyExhausted,
  setStoredApiKey,
  setStoredFdApiKey,
} from './services/apiFootball';
import type {
  ApiFixtureItem,
  BillPickItem,
  BojalActiveSignal,
  BojalAssessment,
  BojalSignalHistoryItem,
  MatchAnalysisData,
  QuotaInfo,
  TabMenu,
} from './types/football';
import { evaluateBojal } from './utils/bojal';
import {
  createActiveSignalFromAssessment,
  loadActiveBojalSignals,
  loadDailyBojalStats,
  pruneExpiredBojalHistory,
  reconcileBojalSignalsWithFixtures,
  saveActiveBojalSignals,
  type BojalDailyStats,
} from './utils/bojalMonitor';
import {
  formatJakartaKickoff,
  formatJakartaReadableDate,
  getUtcDateString,
  isFixtureLive,
  isStrictlyLiveFixture,
} from './utils/dateJakarta';
import { getQuickDynamicPickLabel } from './utils/predictions';
import { playBojalBeep, playBojalWinAlert } from './utils/sound';

const AUTH_STORAGE = 'vip_ghresya_member_auth';
const BILL_STORAGE = 'vip_ghresya_bill_items';

function loadAuth(): boolean {
  try {
    return localStorage.getItem(AUTH_STORAGE) === '1';
  } catch {
    return false;
  }
}

function loadBill(): BillPickItem[] {
  try {
    const raw = localStorage.getItem(BILL_STORAGE);
    return raw ? (JSON.parse(raw) as BillPickItem[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(loadAuth);

  const [activeTab, setActiveTab] = useState<TabMenu>('today');
  const [selectedLeagueKey, setSelectedLeagueKey] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState<string>(getStoredApiKey);
  const [fdApiKey, setFdApiKey] = useState<string>(getStoredFdApiKey);
  const [quota, setQuota] = useState<QuotaInfo | null>(getStoredQuota);
  const [previewMode, setPreviewMode] = useState(false);
  const [freeBackupActive, setFreeBackupActive] = useState<boolean>(() => !getStoredApiKey());
  const [isBackupMode, setIsBackupMode] = useState<boolean>(
    () => !getStoredApiKey() || isApiFootballDailyExhausted()
  );

  const [fixtures, setFixtures] = useState<ApiFixtureItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [cacheLabel, setCacheLabel] = useState<string | null>(null);
  const [resolvedDate, setResolvedDate] = useState<string | null>(null);
  const [adjustedNotice, setAdjustedNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [bojalFilterHighOnly, setBojalFilterHighOnly] = useState(false);
  const [enrichingBojal, setEnrichingBojal] = useState(false);

  // Floating BOJAL BIG BET / MID BET / WIN alert + mute control
  const [bojalAlert, setBojalAlert] = useState<BojalAlertItem | null>(null);
  const [alertMuted, setAlertMuted] = useState(false);
  const seenBojalSignalsRef = useRef<Set<string>>(new Set());

  // BOJAL signal monitor & 15-min auto-delete history
  const [activeBojalSignals, setActiveBojalSignals] = useState<BojalActiveSignal[]>(
    loadActiveBojalSignals
  );
  const [bojalHistory, setBojalHistory] = useState<BojalSignalHistoryItem[]>(() =>
    pruneExpiredBojalHistory()
  );
  const [bojalDailyStats, setBojalDailyStats] = useState<BojalDailyStats>(loadDailyBojalStats);
  const activeSignalsRef = useRef<BojalActiveSignal[]>(activeBojalSignals);
  const historyRef = useRef<BojalSignalHistoryItem[]>(bojalHistory);

  useEffect(() => {
    activeSignalsRef.current = activeBojalSignals;
  }, [activeBojalSignals]);

  useEffect(() => {
    historyRef.current = bojalHistory;
  }, [bojalHistory]);

  // Selected match for on-demand Analisis Panel
  const [selectedFixture, setSelectedFixture] = useState<ApiFixtureItem | null>(null);
  const [analysisData, setAnalysisData] = useState<MatchAnalysisData | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // Rekap Bill
  const [billItems, setBillItems] = useState<BillPickItem[]>(loadBill);
  const [isBillMobileOpen, setIsBillMobileOpen] = useState(false);

  // API Settings Modal
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(BILL_STORAGE, JSON.stringify(billItems));
    } catch {
      // Ignore
    }
  }, [billItems]);

  const handleChangeTab = (tab: TabMenu) => {
    setActiveTab(tab);
    setSelectedLeagueKey(null);
  };

  const loadTabData = useCallback(
    async (tab: TabMenu, forceRefresh = false) => {
      if (!apiKey && !freeBackupActive) {
        if (previewMode) {
          setFixtures(getPreviewFixtures(tab));
          setCacheLabel('Mode Pratinjau Lokal');
          setResolvedDate(
            tab === 'today'
              ? getUtcDateString(0)
              : tab === 'tomorrow'
                ? getUtcDateString(1)
                : null
          );
          setAdjustedNotice(null);
          setListError(null);
          setIsBackupMode(false);
        } else {
          setFixtures([]);
          setCacheLabel(null);
          setResolvedDate(null);
          setAdjustedNotice(null);
          setListError(null);
          setIsBackupMode(false);
        }
        return;
      }

      setLoadingList(true);
      setListError(null);
      setAdjustedNotice(null);

      try {
        let res;
        if (tab === 'today') {
          const utcToday = getUtcDateString(0);
          res = await fetchScheduleByDate(apiKey, utcToday, forceRefresh);
          setResolvedDate(res.resolvedDate ?? utcToday);
        } else if (tab === 'tomorrow') {
          const utcTomorrow = getUtcDateString(1);
          res = await fetchScheduleByDate(apiKey, utcTomorrow, forceRefresh);
          setResolvedDate(res.resolvedDate ?? utcTomorrow);
        } else if (tab === 'live') {
          res = await fetchLiveFixtures(apiKey, forceRefresh);
          setResolvedDate(null);
        } else {
          res = await fetchBojalFixtures(apiKey, forceRefresh);
          setResolvedDate(null);
        }

        if (res.adjustedDateNotice) {
          setAdjustedNotice(res.adjustedDateNotice);
        }

        const backupActive = Boolean(res.isBackupMode || isApiFootballDailyExhausted());
        setIsBackupMode(backupActive);
        setFixtures(res.fixtures);
        setQuota(getStoredQuota());
        const minsLeft = Math.max(1, Math.ceil(res.expiresInMs / 60000));
        setCacheLabel(
          backupActive
            ? `ESPN Cadangan · segarkan ${minsLeft} mnt`
            : res.fromCache
              ? `Cache lokal · segarkan ${minsLeft} mnt`
              : `Data baru · cache ${tab === 'live' || tab === 'bojal' ? '2' : '30'} mnt`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat jadwal.';
        setListError(msg);
      } finally {
        setLoadingList(false);
      }
    },
    [apiKey, previewMode, freeBackupActive]
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadTabData(activeTab, false);
  }, [activeTab, isAuthenticated, loadTabData]);

  const bojalMap = useMemo(() => {
    const map = new Map<number, BojalAssessment>();
    if (activeTab !== 'bojal') return map;
    for (const f of fixtures) {
      map.set(f.fixture.id, evaluateBojal(f));
    }
    return map;
  }, [activeTab, fixtures]);

  const applyBojalReconcile = useCallback(
    (latestList: ApiFixtureItem[]) => {
      if (activeSignalsRef.current.length === 0 || latestList.length === 0) return;
      const res = reconcileBojalSignalsWithFixtures(
        activeSignalsRef.current,
        historyRef.current,
        latestList
      );
      setActiveBojalSignals(res.activeSignals);
      setBojalHistory(res.historyItems);
      setBojalDailyStats(res.dailyStats);

      if (res.newlyWon.length > 0) {
        const winItem = res.newlyWon[0];
        setBojalAlert({
          id: `win_${winItem.id}_${Date.now()}`,
          kind: 'WIN',
          winTeam: `${winItem.homeTeam} vs ${winItem.awayTeam}`,
          winMarket: winItem.market,
          winScore: winItem.finalScore,
          winMinute: winItem.resolvedMinute,
        });
        if (!alertMuted) {
          playBojalWinAlert();
        }
      }
    },
    [alertMuted]
  );

  // Deteksi peluang baru BIG BET / MID BET di menu BOJAL + daftarkan untuk pantauan WIN/LOSE
  useEffect(() => {
    if (activeTab !== 'bojal' || fixtures.length === 0) return;

    const candidates: { fixture: ApiFixtureItem; assessment: BojalAssessment }[] = [];
    const newTracked: BojalActiveSignal[] = [];
    const existingIds = new Set(activeSignalsRef.current.map((s) => s.id));
    const historyIds = new Set(historyRef.current.map((h) => h.id));

    for (const f of fixtures) {
      const assessment = bojalMap.get(f.fixture.id);
      if (
        assessment &&
        !assessment.isLatePhaseClosed &&
        (assessment.tier === 'BIG_BET' || assessment.tier === 'MID_BET')
      ) {
        const sigKey = `${f.fixture.id}_${assessment.tier}`;
        if (!seenBojalSignalsRef.current.has(sigKey)) {
          candidates.push({ fixture: f, assessment });
        }

        const tracked = createActiveSignalFromAssessment(f, assessment);
        if (tracked && !existingIds.has(tracked.id) && !historyIds.has(tracked.id)) {
          existingIds.add(tracked.id);
          newTracked.push(tracked);
        }
      }
    }

    if (newTracked.length > 0) {
      const merged = [...activeSignalsRef.current, ...newTracked];
      saveActiveBojalSignals(merged);
      setActiveBojalSignals(merged);
      activeSignalsRef.current = merged;
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const aRank = a.assessment.tier === 'BIG_BET' ? 2 : 1;
        const bRank = b.assessment.tier === 'BIG_BET' ? 2 : 1;
        return bRank - aRank || b.assessment.intensityScore - a.assessment.intensityScore;
      });

      const top = candidates[0];
      for (const c of candidates) {
        seenBojalSignalsRef.current.add(`${c.fixture.fixture.id}_${c.assessment.tier}`);
      }

      setBojalAlert({
        id: `${top.fixture.fixture.id}_${Date.now()}`,
        kind: 'SIGNAL',
        fixture: top.fixture,
        assessment: top.assessment,
      });

      if (!alertMuted && (top.assessment.tier === 'BIG_BET' || top.assessment.tier === 'MID_BET')) {
        playBojalBeep(top.assessment.tier);
      }
    }
  }, [activeTab, fixtures, bojalMap, alertMuted]);

  // Reconcile sinyal aktif setiap kali daftar fixture diperbarui
  useEffect(() => {
    if (fixtures.length === 0) return;
    applyBojalReconcile(fixtures);
  }, [fixtures, applyBojalReconcile]);

  // Polling background 30 detik jika ada sinyal BOJAL aktif untuk mendeteksi WIN/LOSE real-time
  useEffect(() => {
    if (!isAuthenticated || activeBojalSignals.length === 0) return;
    if (!apiKey && !freeBackupActive) return;

    const timer = window.setInterval(async () => {
      try {
        const todayRes = await fetchScheduleByDate(apiKey, getUtcDateString(0), true);
        applyBojalReconcile(todayRes.fixtures);
      } catch {
        // Ignore transient polling failure
      }
    }, 30000);

    return () => window.clearInterval(timer);
  }, [isAuthenticated, activeBojalSignals.length, apiKey, freeBackupActive, applyBojalReconcile]);

  // Auto-delete riwayat BOJAL tepat 15 menit setelah selesai (cek setiap 10 detik)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const pruned = pruneExpiredBojalHistory(historyRef.current);
      if (pruned.length !== historyRef.current.length) {
        setBojalHistory(pruned);
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, []);

  const handleLoginSuccess = () => {
    try {
      localStorage.setItem(AUTH_STORAGE, '1');
    } catch {
      // Ignore
    }
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem(AUTH_STORAGE);
    } catch {
      // Ignore
    }
    setIsSettingsOpen(false);
    setIsAuthenticated(false);
  };

  const handleSaveApiKeys = (newApiSportsKey: string, newFdKey: string) => {
    setStoredApiKey(newApiSportsKey);
    setApiKey(newApiSportsKey);
    setStoredFdApiKey(newFdKey);
    setFdApiKey(newFdKey);
    if (newApiSportsKey) {
      setPreviewMode(false);
      setFreeBackupActive(false);
    } else {
      setFreeBackupActive(true);
    }
  };

  const loadMatchAnalysis = useCallback(
    async (fixture: ApiFixtureItem) => {
      setSelectedFixture(fixture);
      setAnalysisError(null);

      if (!apiKey && previewMode && !freeBackupActive) {
        setAnalysisLoading(false);
        setAnalysisData(getPreviewAnalysis(fixture));
        return;
      }

      setAnalysisLoading(true);
      setAnalysisData(null);
      try {
        const result = await fetchMatchAnalysisOnDemand(apiKey, fixture);
        setAnalysisData(result);
        setQuota(getStoredQuota());
        if (isApiFootballDailyExhausted()) {
          setIsBackupMode(true);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal mengambil analisis pertandingan.';
        setAnalysisError(msg);
      } finally {
        setAnalysisLoading(false);
      }
    },
    [apiKey, previewMode, freeBackupActive]
  );

  const handleToggleBill = (fixture: ApiFixtureItem) => {
    setBillItems((prev) => {
      const exists = prev.some((item) => item.fixtureId === fixture.fixture.id);
      if (exists) {
        return prev.filter((item) => item.fixtureId !== fixture.fixture.id);
      }
      const isLive = isFixtureLive(fixture.fixture.status.short);
      const scoreLabel =
        isLive && fixture.goals.home !== null && fixture.goals.away !== null
          ? `${fixture.fixture.status.elapsed ?? 1}' (${fixture.goals.home}-${fixture.goals.away})`
          : undefined;
      const bojalAssessment = bojalMap.get(fixture.fixture.id);
      const dynamicPick = getQuickDynamicPickLabel(fixture, bojalAssessment);

      const newItem: BillPickItem = {
        fixtureId: fixture.fixture.id,
        homeTeam: fixture.teams.home.name,
        awayTeam: fixture.teams.away.name,
        leagueName: fixture.league.name,
        kickoffLabel: `${formatJakartaKickoff(fixture.fixture.date)} WIB`,
        isLive,
        scoreLabel,
        pickLabel: dynamicPick,
        addedAt: Date.now(),
      };
      return [...prev, newItem];
    });
  };

  const handleAddOrUpdateBillFromAnalysis = (fixture: ApiFixtureItem, pickLabel: string) => {
    setBillItems((prev) => {
      const idx = prev.findIndex((i) => i.fixtureId === fixture.fixture.id);
      const isLive = isFixtureLive(fixture.fixture.status.short);
      const scoreLabel =
        isLive && fixture.goals.home !== null && fixture.goals.away !== null
          ? `${fixture.fixture.status.elapsed ?? 1}' (${fixture.goals.home}-${fixture.goals.away})`
          : undefined;

      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], pickLabel };
        return updated;
      }

      return [
        ...prev,
        {
          fixtureId: fixture.fixture.id,
          homeTeam: fixture.teams.home.name,
          awayTeam: fixture.teams.away.name,
          leagueName: fixture.league.name,
          kickoffLabel: `${formatJakartaKickoff(fixture.fixture.date)} WIB`,
          isLive,
          scoreLabel,
          pickLabel,
          addedAt: Date.now(),
        },
      ];
    });
  };

  const filteredFixtures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = fixtures;

    // Filter ketat status LIVE & BOJAL: HANYA 1H, HT, 2H, ET, BT, P, LIVE
    if (activeTab === 'live' || activeTab === 'bojal') {
      list = list.filter(isStrictlyLiveFixture);
    }

    if (q) {
      list = list.filter(
        (f) =>
          f.teams.home.name.toLowerCase().includes(q) ||
          f.teams.away.name.toLowerCase().includes(q) ||
          f.league.name.toLowerCase().includes(q) ||
          f.league.country.toLowerCase().includes(q)
      );
    }

    if (activeTab === 'bojal') {
      list = [...list].sort((a, b) => {
        const assessmentA = bojalMap.get(a.fixture.id);
        const assessmentB = bojalMap.get(b.fixture.id);
        const rankOf = (ass?: BojalAssessment) => {
          if (!ass) return 1;
          if (ass.isLatePhaseClosed) return 0;
          if (ass.tier === 'BIG_BET') return 3;
          if (ass.tier === 'MID_BET') return 2;
          return 1;
        };
        const diffRank = rankOf(assessmentB) - rankOf(assessmentA);
        if (diffRank !== 0) return diffRank;
        return (assessmentB?.intensityScore ?? 0) - (assessmentA?.intensityScore ?? 0);
      });
      if (bojalFilterHighOnly) {
        list = list.filter((f) => {
          const ass = bojalMap.get(f.fixture.id);
          return (
            Boolean(ass) &&
            !ass!.isLatePhaseClosed &&
            (ass!.tier === 'BIG_BET' || ass!.tier === 'MID_BET')
          );
        });
      }
    } else if (activeTab === 'today' || activeTab === 'tomorrow') {
      list = [...list].sort((a, b) => a.fixture.timestamp - b.fixture.timestamp);
    }

    return list;
  }, [fixtures, searchQuery, activeTab, bojalMap, bojalFilterHighOnly]);

  const strictLiveCount = useMemo(
    () => (activeTab === 'live' || activeTab === 'bojal' ? fixtures.filter(isStrictlyLiveFixture).length : undefined),
    [activeTab, fixtures]
  );

  const billIdSet = useMemo(() => new Set(billItems.map((b) => b.fixtureId)), [billItems]);

  if (!isAuthenticated) {
    return <LoginScreen onSuccess={handleLoginSuccess} />;
  }

  const pageTitleMap: Record<TabMenu, string> = {
    today: 'Jadwal Hari Ini',
    tomorrow: 'Jadwal Besok',
    live: 'Pertandingan Live',
    bojal: 'Radar BOJAL',
  };

  const activeUtcDate =
    resolvedDate ??
    (activeTab === 'today' ? getUtcDateString(0) : getUtcDateString(1));

  const pageSubMap: Record<TabMenu, string> = {
    today: `${formatJakartaReadableDate(activeUtcDate)} (UTC ${activeUtcDate}) · Jam WIB`,
    tomorrow: `${formatJakartaReadableDate(activeUtcDate)} (UTC ${activeUtcDate}) · Jam WIB`,
    live: 'Skor berjalan real-time · cache 2 menit',
    bojal: 'Radar bola jalan · sinyal BIG BET & MID BET otomatis',
  };

  return (
    <div className="min-h-dvh bg-[#080B0E] text-[#F4F5F6] pb-20 md:pb-10">
      <TopBar
        activeTab={activeTab}
        onChangeTab={handleChangeTab}
        billCount={billItems.length}
        hasApiKey={Boolean(apiKey)}
        isBackupMode={isBackupMode}
        onOpenBill={() => setIsBillMobileOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <BojalToast
        alert={bojalAlert}
        muted={alertMuted}
        onToggleMute={() => setAlertMuted((v) => !v)}
        onOpenMatch={(item) => {
          setBojalAlert(null);
          void loadMatchAnalysis(item);
        }}
        onDismiss={() => setBojalAlert(null)}
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-5 sm:pt-7">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
          <main className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#F4F5F6]">
                  {pageTitleMap[activeTab]}
                </h1>
                <p className="mt-0.5 text-xs text-[#9CA3AF]">
                  {pageSubMap[activeTab]}
                  {cacheLabel && (
                    <>
                      <span aria-hidden="true" className="mx-1.5 text-[#374151]">·</span>
                      <span className="font-mono text-[#6B7280]">{cacheLabel}</span>
                    </>
                  )}
                </p>
              </div>

              {(apiKey || previewMode || freeBackupActive) && (
                <button
                  type="button"
                  disabled={loadingList}
                  onClick={() => void loadTabData(activeTab, true)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#11161D] hover:bg-[#171E27] border border-[#1E2631] text-xs font-medium text-[#D1D5DB] flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                  <span>Segarkan</span>
                </button>
              )}
            </div>

            {adjustedNotice && (
              <div className="rounded-xl bg-[#11161D] border border-[#1E2631] px-3.5 py-2.5 text-xs text-[#9CA3AF]">
                {adjustedNotice}
              </div>
            )}

            {/* Search & BOJAL Filter Toolbar */}
            {(apiKey || previewMode || freeBackupActive) && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B7280]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari tim, liga, atau negara..."
                    className="w-full h-11 rounded-xl bg-[#11161D] border border-[#1E2631] pl-10 pr-3.5 text-sm text-[#F4F5F6] placeholder:text-[#6B7280] focus:outline-none focus:border-[#10B981]"
                  />
                </div>

                {activeTab === 'bojal' && (
                  <button
                    type="button"
                    onClick={() => setBojalFilterHighOnly((v) => !v)}
                    className={`h-11 px-3.5 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      bojalFilterHighOnly
                        ? 'bg-[#10B981] text-[#051209] border-[#10B981]'
                        : 'bg-[#11161D] text-[#D1D5DB] border-[#1E2631] hover:border-[#2C3746]'
                    }`}
                  >
                    {bojalFilterHighOnly ? 'Filter: BIG & MID BET' : 'Semua Laga Live'}
                  </button>
                )}
              </div>
            )}

            {!apiKey && previewMode && !freeBackupActive && (
              <div className="rounded-xl bg-[#11161D] border border-[#1E2631] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-[#9CA3AF]">
                  Menampilkan data pratinjau lokal. Hubungkan API Key{' '}
                  <span className="font-mono text-[#D1D5DB]">api-sports.io</span> atau aktifkan
                  Mode Cadangan ESPN.
                </span>
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(true)}
                  className="font-medium text-[#10B981] hover:underline cursor-pointer"
                >
                  Masukkan API Key
                </button>
              </div>
            )}

            {!apiKey && !previewMode && !freeBackupActive && (
              <div className="rounded-2xl bg-[#11161D] border border-[#1E2631] p-6 sm:p-8 text-center space-y-4">
                <div className="mx-auto h-11 w-11 rounded-xl bg-[#080B0E] border border-[#1E2631] flex items-center justify-center">
                  <KeyRound className="h-5 w-5 text-[#10B981]" />
                </div>
                <div className="max-w-md mx-auto">
                  <h2 className="font-display text-lg font-bold text-[#F4F5F6]">
                    Hubungkan API-Football atau Mode Cadangan Gratis
                  </h2>
                  <p className="mt-1.5 text-sm text-[#9CA3AF] leading-relaxed">
                    Masukkan API Key Anda atau langsung aktifkan Mode Cadangan Gratis (ESPN
                    Soccer &amp; TheSportsDB tanpa limit harian) untuk jadwal, live score, radar
                    BOJAL, serta analisis 5 laga terakhir.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#051209] font-display font-bold text-sm cursor-pointer transition-colors"
                  >
                    Masukkan API Key
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewMode(false);
                      setFreeBackupActive(true);
                    }}
                    className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[#080B0E] hover:bg-[#171E27] border border-[#10B981]/40 text-sm font-medium text-[#10B981] cursor-pointer transition-colors"
                  >
                    Aktifkan Mode Cadangan ESPN
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode(true)}
                    className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[#080B0E] hover:bg-[#171E27] border border-[#1E2631] text-sm font-medium text-[#D1D5DB] cursor-pointer transition-colors"
                  >
                    Lihat Pratinjau
                  </button>
                </div>
              </div>
            )}

            {listError && !loadingList && (
              <div className="rounded-2xl bg-red-950/20 border border-[#EF4444]/35 p-4 flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-[#EF4444] shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-red-200">Gagal memuat data pertandingan</p>
                  <p className="mt-1 text-xs text-red-300/80">{listError}</p>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void loadTabData(activeTab, true)}
                      className="px-3 py-2 rounded-lg bg-[#080B0E] border border-[#1E2631] text-xs font-medium text-[#F4F5F6] cursor-pointer"
                    >
                      Coba Lagi
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsSettingsOpen(true)}
                      className="px-3 py-2 rounded-lg text-xs font-medium text-[#9CA3AF] hover:text-[#F4F5F6] cursor-pointer"
                    >
                      Periksa API Key
                    </button>
                  </div>
                </div>
              </div>
            )}

            {loadingList && (
              <div className="space-y-2.5" aria-busy="true">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div
                    key={n}
                    className="h-20 rounded-xl bg-[#11161D] border border-[#1E2631] animate-pulse"
                  />
                ))}
              </div>
            )}

            {activeTab === 'bojal' && !loadingList && (
              <BojalHistoryPanel
                activeSignals={activeBojalSignals}
                historyItems={bojalHistory}
                dailyStats={bojalDailyStats}
              />
            )}

            {(apiKey || previewMode || freeBackupActive) &&
              !loadingList &&
              !listError &&
              filteredFixtures.length === 0 && (
                <div className="rounded-2xl bg-[#11161D] border border-[#1E2631] p-8 text-center">
                  <p className="text-sm font-medium text-[#D1D5DB]">
                    {activeTab === 'bojal' && !searchQuery
                      ? 'Belum ada pertandingan yang sedang berjalan saat ini.'
                      : 'Tidak ada pertandingan ditemukan'}
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    {searchQuery
                      ? 'Coba ubah kata kunci pencarian tim atau liga.'
                      : activeTab === 'live'
                        ? 'Belum ada pertandingan yang sedang berjalan saat ini.'
                        : activeTab === 'bojal'
                          ? 'Radar BOJAL hanya memantau pertandingan live yang sedang berlangsung.'
                          : 'Tidak ada jadwal pertandingan pada tanggal ini.'}
                  </p>
                </div>
              )}

            {!loadingList && filteredFixtures.length > 0 && (
              <>
                {activeTab === 'today' || activeTab === 'tomorrow' ? (
                  <LeagueDirectory
                    fixtures={filteredFixtures}
                    billIdSet={billIdSet}
                    isSearching={searchQuery.trim().length > 0}
                    selectedLeagueKey={selectedLeagueKey}
                    onSelectLeague={setSelectedLeagueKey}
                    onSelectMatch={(item) => void loadMatchAnalysis(item)}
                    onToggleBill={handleToggleBill}
                  />
                ) : activeTab === 'live' ? (
                  <LiveLeagueFeed
                    fixtures={filteredFixtures}
                    billIdSet={billIdSet}
                    onSelectMatch={(item) => void loadMatchAnalysis(item)}
                    onToggleBill={handleToggleBill}
                  />
                ) : (
                  <div className="space-y-2.5">
                    {apiKey &&
                      !isBackupMode &&
                      filteredFixtures.some((f) => !f.statistics || f.statistics.length === 0) && (
                        <div className="rounded-xl bg-[#11161D] border border-[#1E2631] px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                          <span className="text-[#9CA3AF]">
                            Statistik tembakan dimuat bertahap per laga agar hemat kuota.
                          </span>
                          <button
                            type="button"
                            disabled={enrichingBojal}
                            onClick={async () => {
                              setEnrichingBojal(true);
                              try {
                                const updated = await enrichFixturesStatisticsSequentially(
                                  apiKey,
                                  fixtures,
                                  5,
                                  280
                                );
                                setFixtures(updated);
                                setQuota(getStoredQuota());
                              } finally {
                                setEnrichingBojal(false);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#080B0E] hover:bg-[#171E27] border border-[#1E2631] text-[#10B981] font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            {enrichingBojal ? 'Memuat...' : 'Muat +5 Statistik'}
                          </button>
                        </div>
                      )}

                    {filteredFixtures.map((fixture) => (
                      <MatchCard
                        key={fixture.fixture.id}
                        fixture={fixture}
                        isInBill={billIdSet.has(fixture.fixture.id)}
                        bojal={bojalMap.get(fixture.fixture.id)}
                        onSelect={(item) => void loadMatchAnalysis(item)}
                        onToggleBill={handleToggleBill}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </main>

          {/* Desktop Right Sticky Rekap Bill Panel */}
          <div className="hidden lg:block">
            <BillPanel
              items={billItems}
              onUpdatePick={(id, label) =>
                setBillItems((prev) =>
                  prev.map((i) => (i.fixtureId === id ? { ...i, pickLabel: label } : i))
                )
              }
              onRemoveItem={(id) =>
                setBillItems((prev) => prev.filter((i) => i.fixtureId !== id))
              }
              onClearAll={() => setBillItems([])}
            />
          </div>
        </div>
      </div>

      <MobileBottomNav
        activeTab={activeTab}
        onChangeTab={handleChangeTab}
        liveCount={strictLiveCount}
      />

      {isBillMobileOpen && (
        <BillPanel
          isMobileModal
          items={billItems}
          onUpdatePick={(id, label) =>
            setBillItems((prev) =>
              prev.map((i) => (i.fixtureId === id ? { ...i, pickLabel: label } : i))
            )
          }
          onRemoveItem={(id) =>
            setBillItems((prev) => prev.filter((i) => i.fixtureId !== id))
          }
          onClearAll={() => setBillItems([])}
          onCloseMobile={() => setIsBillMobileOpen(false)}
        />
      )}

      <AnalysisPanel
        fixture={selectedFixture}
        analysis={analysisData}
        loading={analysisLoading}
        error={analysisError}
        isInBill={selectedFixture ? billIdSet.has(selectedFixture.fixture.id) : false}
        onClose={() => setSelectedFixture(null)}
        onRetry={() => {
          if (selectedFixture) void loadMatchAnalysis(selectedFixture);
        }}
        onAddToBill={handleAddOrUpdateBillFromAnalysis}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        currentApiKey={apiKey}
        currentFdApiKey={fdApiKey}
        quota={quota}
        onClose={() => setIsSettingsOpen(false)}
        onSaveApiKeys={handleSaveApiKeys}
        onCacheCleared={() => void loadTabData(activeTab, true)}
        onLogout={handleLogout}
      />
    </div>
  );
}
