import { X, ArrowRight, Volume2, VolumeX, CheckCircle2 } from 'lucide-react';
import type { ApiFixtureItem, BojalAssessment } from '../types/football';

export interface BojalAlertItem {
  id: string;
  kind?: 'SIGNAL' | 'WIN';
  fixture?: ApiFixtureItem;
  assessment?: BojalAssessment;
  winTeam?: string;
  winMarket?: string;
  winScore?: string;
  winMinute?: string | number;
}

interface BojalToastProps {
  alert: BojalAlertItem | null;
  muted: boolean;
  onToggleMute: () => void;
  onOpenMatch: (fixture: ApiFixtureItem) => void;
  onDismiss: () => void;
}

export function BojalToast({
  alert,
  muted,
  onToggleMute,
  onOpenMatch,
  onDismiss,
}: BojalToastProps) {
  if (!alert) return null;

  if (alert.kind === 'WIN') {
    const teamDisplay = alert.winTeam ?? (alert.fixture ? `${alert.fixture.teams.home.name} vs ${alert.fixture.teams.away.name}` : 'Laga Live');
    const marketDisplay = alert.winMarket ?? 'Sinyal BOJAL';

    return (
      <div
        role="status"
        aria-live="assertive"
        className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-lg"
      >
        <div className="rounded-2xl bg-[#071E14]/95 backdrop-blur-md border border-[#10B981] p-3.5 shadow-[0_0_28px_rgba(16,185,129,0.45)]">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <span className="h-8 w-8 rounded-xl bg-[#10B981]/20 border border-[#10B981]/50 flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-[#10B981]">
                  BOJAL TEMBUS! {alert.winScore ? `· Skor ${alert.winScore}` : ''}
                </p>
                <p className="mt-0.5 font-display text-sm font-bold text-[#F4F5F6] break-words">
                  BOJAL TEMBUS! {teamDisplay} - {marketDisplay} WIN ✅
                </p>
                {alert.winMinute !== undefined && (
                  <p className="mt-0.5 font-mono text-[11px] text-[#A7F3D0]">
                    Tercapai pada menit {alert.winMinute} · Masuk ke History Radar BOJAL
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Tutup notifikasi BOJAL TEMBUS"
              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#A7F3D0] hover:text-white hover:bg-[#10B981]/20 cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!alert.fixture || !alert.assessment) return null;

  const isBig = alert.assessment.tier === 'BIG_BET';
  const elapsed = alert.fixture.fixture.status.elapsed ?? 1;
  const homeGoals = alert.fixture.goals.home ?? 0;
  const awayGoals = alert.fixture.goals.away ?? 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-lg"
    >
      <div
        className={`rounded-2xl bg-[#11161D]/95 backdrop-blur-md border p-3.5 shadow-2xl shadow-black/75 ${
          isBig ? 'border-[#10B981]/70' : 'border-[#F59E0B]/55'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenMatch(alert.fixture!)}
            className="flex-1 min-w-0 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2 text-[11px] font-mono">
              <span
                className={`font-bold ${
                  isBig ? 'text-[#10B981]' : 'text-[#F59E0B]'
                }`}
              >
                {alert.assessment.tierLabel}
              </span>
              <span aria-hidden="true" className="text-[#4B5563]">·</span>
              <span className="text-[#D1D5DB] tabular-nums">
                {elapsed}&apos; ({homeGoals}-{awayGoals})
              </span>
            </div>

            <p className="mt-1 font-display text-sm font-bold text-[#F4F5F6] truncate">
              {alert.fixture.teams.home.name} vs {alert.fixture.teams.away.name}
            </p>

            <div className="mt-1 flex items-center gap-1.5 text-xs">
              <span className="text-[#9CA3AF]">Rekomendasi:</span>
              <span
                className={`font-semibold ${
                  isBig ? 'text-[#10B981]' : 'text-[#F59E0B]'
                }`}
              >
                {alert.assessment.recommendation}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#6B7280] shrink-0" />
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Aktifkan suara notifikasi' : 'Bisukan suara notifikasi'}
              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F6] hover:bg-[#171E27] cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Tutup notifikasi BOJAL"
              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F6] hover:bg-[#171E27] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
