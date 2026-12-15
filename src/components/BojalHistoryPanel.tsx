import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, CheckCircle2, XCircle, Activity } from 'lucide-react';
import type { BojalActiveSignal, BojalSignalHistoryItem } from '../types/football';
import { BOJAL_HISTORY_TTL_MS, type BojalDailyStats } from '../utils/bojalMonitor';

interface BojalHistoryPanelProps {
  activeSignals: BojalActiveSignal[];
  historyItems: BojalSignalHistoryItem[];
  dailyStats: BojalDailyStats;
}

function formatRemainingCountdown(resolvedAt: number, now: number): string {
  const remainingMs = Math.max(0, BOJAL_HISTORY_TTL_MS - (now - resolvedAt));
  const totalSec = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function BojalHistoryPanel({
  activeSignals,
  historyItems,
  dailyStats,
}: BojalHistoryPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (historyItems.length === 0) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [historyItems.length]);

  const totalResolvedToday = dailyStats.win + dailyStats.lose;
  const winRate =
    totalResolvedToday > 0 ? Math.round((dailyStats.win / totalResolvedToday) * 100) : 0;

  return (
    <section className="rounded-2xl bg-[#11161D] border border-[#1E2631] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#151C25] transition-colors cursor-pointer"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#10B981] shrink-0" />
            <h2 className="font-display text-sm font-bold text-[#F4F5F6] truncate">
              History Radar BOJAL
            </h2>
            {historyItems.length > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[#080B0E] border border-[#1E2631] font-mono text-[10px] font-bold text-[#10B981] tabular-nums">
                {historyItems.length}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
            Pantauan sinyal tembus/gagal · otomatis terhapus 15 menit setelah selesai
          </p>
        </div>

        <span className="h-8 w-8 rounded-lg bg-[#080B0E] border border-[#1E2631] flex items-center justify-center text-[#9CA3AF] shrink-0">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-1 space-y-3 border-t border-[#1E2631]">
          {/* Daily Stats Summary */}
          <div className="grid grid-cols-4 gap-2 pt-2">
            <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] px-2.5 py-2 text-center">
              <p className="text-[10px] text-[#9CA3AF]">Total Hari Ini</p>
              <p className="mt-0.5 font-mono text-sm font-extrabold text-[#F4F5F6] tabular-nums">
                {totalResolvedToday}
              </p>
            </div>
            <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] px-2.5 py-2 text-center">
              <p className="text-[10px] text-[#9CA3AF]">WIN</p>
              <p className="mt-0.5 font-mono text-sm font-extrabold text-[#10B981] tabular-nums">
                {dailyStats.win}
              </p>
            </div>
            <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] px-2.5 py-2 text-center">
              <p className="text-[10px] text-[#9CA3AF]">LOSE</p>
              <p className="mt-0.5 font-mono text-sm font-extrabold text-[#EF4444] tabular-nums">
                {dailyStats.lose}
              </p>
            </div>
            <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] px-2.5 py-2 text-center">
              <p className="text-[10px] text-[#9CA3AF]">Win Rate</p>
              <p className="mt-0.5 font-mono text-sm font-extrabold text-[#3B82F6] tabular-nums">
                {winRate}%
              </p>
            </div>
          </div>

          {/* Active Tracked Signals Badge */}
          {activeSignals.length > 0 && (
            <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[#9CA3AF]">
                Sedang memantau{' '}
                <span className="font-mono font-bold text-[#10B981]">{activeSignals.length}</span>{' '}
                sinyal aktif berjalan...
              </span>
              <span className="font-mono text-[10px] text-[#6B7280] truncate max-w-[48%]">
                {activeSignals[0].homeTeam} vs {activeSignals[0].awayTeam}
              </span>
            </div>
          )}

          {/* Resolved History Cards (with 15m auto-delete countdown) */}
          {historyItems.length === 0 ? (
            <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] px-3 py-3 text-xs text-[#6B7280] text-center">
              Belum ada sinyal BOJAL yang selesai dalam 15 menit terakhir.
            </div>
          ) : (
            <div className="space-y-2">
              {historyItems.map((item) => {
                const isWin = item.outcome === 'WIN';
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl bg-[#080B0E] border p-3 space-y-1.5 ${
                      isWin ? 'border-[#10B981]/45' : 'border-[#EF4444]/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#9CA3AF]">
                          <span className="truncate">{item.leagueName}</span>
                          <span>·</span>
                          <span className="tabular-nums">
                            Sinyal {item.signalMinute}&apos; → {item.resolvedMinute}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-bold text-[#F4F5F6] truncate">
                          {item.homeTeam} vs {item.awayTeam}{' '}
                          <span className="font-mono text-[#9CA3AF]">({item.finalScore})</span>
                        </p>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-extrabold shrink-0 ${
                          isWin
                            ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/40'
                            : 'bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/40'
                        }`}
                      >
                        {isWin ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {item.outcome}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`font-medium ${
                          isWin ? 'text-[#10B981]' : 'text-[#D1D5DB]'
                        }`}
                      >
                        Pasaran: {item.market}
                      </span>

                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#6B7280] tabular-nums">
                        <Clock className="h-3 w-3" />
                        Hapus dlm {formatRemainingCountdown(item.resolvedAt, now)}
                      </span>
                    </div>

                    {!isWin && item.failReason && (
                      <p className="rounded-lg bg-[#11161D] border border-[#1E2631] px-2.5 py-1.5 text-[11px] text-[#FCA5A5] leading-relaxed">
                        {item.failReason}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
