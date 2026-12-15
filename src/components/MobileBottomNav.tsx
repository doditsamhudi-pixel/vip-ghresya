import { Calendar, CalendarClock, Radio, Activity } from 'lucide-react';
import type { TabMenu } from '../types/football';

interface MobileBottomNavProps {
  activeTab: TabMenu;
  onChangeTab: (tab: TabMenu) => void;
  liveCount?: number;
}

const ITEMS: { id: TabMenu; label: string; icon: typeof Calendar }[] = [
  { id: 'today', label: 'Hari Ini', icon: Calendar },
  { id: 'tomorrow', label: 'Besok', icon: CalendarClock },
  { id: 'live', label: 'Live', icon: Radio },
  { id: 'bojal', label: 'BOJAL', icon: Activity },
];

export function MobileBottomNav({
  activeTab,
  onChangeTab,
  liveCount,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Navigasi bawah"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#080B0E]/95 backdrop-blur-md border-t border-[#1E2631]"
    >
      <div className="grid grid-cols-4 h-full max-w-lg mx-auto">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className={`relative flex flex-col items-center justify-center min-h-[44px] gap-1 transition-colors cursor-pointer ${
                isActive ? 'text-[#10B981]' : 'text-[#9CA3AF] hover:text-[#F4F5F6]'
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.3 : 1.8} />
                {item.id === 'live' && typeof liveCount === 'number' && liveCount > 0 && (
                  <span className="absolute -top-1 -right-2.5 font-mono text-[9px] font-bold text-[#EF4444] tabular-nums">
                    {liveCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
