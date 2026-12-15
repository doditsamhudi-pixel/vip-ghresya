import { Settings, ClipboardList } from 'lucide-react';
import type { TabMenu } from '../types/football';

interface TopBarProps {
  activeTab: TabMenu;
  onChangeTab: (tab: TabMenu) => void;
  billCount: number;
  hasApiKey: boolean;
  isBackupMode?: boolean;
  onOpenBill: () => void;
  onOpenSettings: () => void;
}

const TABS: { id: TabMenu; label: string }[] = [
  { id: 'today', label: 'Hari Ini' },
  { id: 'tomorrow', label: 'Besok' },
  { id: 'live', label: 'Live' },
  { id: 'bojal', label: 'BOJAL' },
];

export function TopBar({
  activeTab,
  onChangeTab,
  billCount,
  hasApiKey,
  isBackupMode = false,
  onOpenBill,
  onOpenSettings,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#080B0E]/92 backdrop-blur-md border-b border-[#1E2631]">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 sm:gap-4 px-4 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <div className="flex items-center gap-2.5 min-w-0">
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#10B981"
            strokeWidth="2"
            className="shrink-0"
          >
            <rect x="2.5" y="4.5" width="19" height="15" rx="1.5" />
            <line x1="12" y1="4.5" x2="12" y2="19.5" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#F4F5F6] whitespace-nowrap shrink-0">
            VIP GHRESYA
          </span>
          {isBackupMode && (
            <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#11161D] border border-[#10B981]/35 text-[11px] font-medium text-[#10B981] whitespace-nowrap shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
              Sumber Data: Mode Multi-Source Aktif
            </span>
          )}
        </div>

        {/* Zone 2: Desktop Navigation Links */}
        <nav aria-label="Menu utama" className="hidden md:flex items-center gap-1">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`px-3.5 py-2 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#11161D] text-[#10B981] border border-[#1E2631]'
                    : 'text-[#9CA3AF] hover:text-[#F4F5F6]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Actions (Rekap Bill on mobile/tablet + API Settings) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenBill}
            className="lg:hidden min-h-[44px] px-3 rounded-xl bg-[#11161D] hover:bg-[#171E27] border border-[#1E2631] text-xs font-medium text-[#F4F5F6] flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <ClipboardList className="h-4 w-4 text-[#10B981]" />
            <span>Bill</span>
            {billCount > 0 && (
              <span className="font-mono font-bold text-[#10B981] tabular-nums">
                {billCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Pengaturan API Key & Sesi"
            className="relative min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-[#11161D] hover:bg-[#171E27] border border-[#1E2631] text-[#D1D5DB] hover:text-[#F4F5F6] flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Settings className="h-4 w-4" />
            <span className="hidden sm:inline text-xs font-medium">
              {isBackupMode ? 'Multi-Source' : hasApiKey ? 'API Aktif' : 'Atur API'}
            </span>
          </button>
        </div>
      </div>

      {/* Compact mobile/tablet status strip when Multi-Source Mode is active */}
      {isBackupMode && (
        <div className="lg:hidden border-t border-[#1E2631] bg-[#0B0F14] px-4 py-1.5 flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#10B981]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
          <span className="truncate">Sumber Data: Mode Multi-Source Aktif</span>
        </div>
      )}
    </header>
  );
}
