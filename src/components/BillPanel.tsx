import { useState } from 'react';
import { Copy, Check, Trash2, X, ClipboardList } from 'lucide-react';
import type { BillPickItem } from '../types/football';
import { formatJakartaReadableDate, getJakartaDateString } from '../utils/dateJakarta';

interface BillPanelProps {
  items: BillPickItem[];
  onUpdatePick: (fixtureId: number, pickLabel: string) => void;
  onRemoveItem: (fixtureId: number) => void;
  onClearAll: () => void;
  onCloseMobile?: () => void;
  isMobileModal?: boolean;
}

export function buildBillCopyText(items: BillPickItem[]): string {
  const dateLabel = formatJakartaReadableDate(getJakartaDateString(0));
  const lines: string[] = [
    'VIP GHRESYA — REKAP BILL',
    `Tanggal: ${dateLabel} (WIB)`,
    '--------------------------------',
  ];

  items.forEach((item, index) => {
    const statusPart = item.isLive
      ? `LIVE ${item.scoreLabel ?? ''}`.trim()
      : item.kickoffLabel;
    lines.push(`${index + 1}. ${item.homeTeam} vs ${item.awayTeam}`);
    lines.push(`   ${item.leagueName} · ${statusPart}`);
    lines.push(`   Pilihan: ${item.pickLabel || 'Pantau'}`);
    if (index < items.length - 1) lines.push('');
  });

  lines.push('--------------------------------');
  lines.push(`Total Pilihan: ${items.length} Pertandingan`);
  return lines.join('\n');
}

export function BillPanel({
  items,
  onUpdatePick,
  onRemoveItem,
  onClearAll,
  onCloseMobile,
  isMobileModal = false,
}: BillPanelProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (items.length === 0) return;
    const text = buildBillCopyText(items);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const content = (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3.5 border-b border-[#1E2631] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-[#10B981]" />
          <h2 className="font-display text-sm font-bold text-[#F4F5F6]">
            Rekap Bill
          </h2>
          <span className="font-mono text-xs text-[#9CA3AF] tabular-nums">
            ({items.length})
          </span>
        </div>

        <div className="flex items-center gap-1">
          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="min-h-[36px] px-2.5 rounded-lg text-xs text-[#9CA3AF] hover:text-[#EF4444] hover:bg-[#171E27] transition-colors cursor-pointer"
            >
              Kosongkan
            </button>
          )}
          {isMobileModal && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Tutup Rekap Bill"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F6] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {items.length === 0 ? (
          <div className="py-10 px-4 text-center">
            <p className="text-sm font-medium text-[#D1D5DB]">Belum ada pilihan</p>
            <p className="mt-1 text-xs text-[#6B7280] leading-relaxed">
              Tekan tombol <span className="font-mono text-[#F4F5F6]">+</span> pada daftar
              pertandingan untuk mengumpulkan pilihan dan menyalinnya ke format teks.
            </p>
          </div>
        ) : (
          items.map((item, idx) => (
            <div
              key={item.fixtureId}
              className="rounded-xl bg-[#080B0E] border border-[#1E2631] p-3 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-[#6B7280] truncate">
                    <span className="font-mono mr-1.5">{idx + 1}.</span>
                    {item.leagueName} ·{' '}
                    <span className="font-mono tabular-nums">
                      {item.isLive ? `LIVE ${item.scoreLabel ?? ''}` : item.kickoffLabel}
                    </span>
                  </p>
                  <p className="text-xs font-semibold text-[#F4F5F6] mt-0.5 truncate">
                    {item.homeTeam} vs {item.awayTeam}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveItem(item.fixtureId)}
                  aria-label={`Hapus ${item.homeTeam} vs ${item.awayTeam}`}
                  className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#EF4444] hover:bg-[#11161D] transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <input
                type="text"
                value={item.pickLabel}
                onChange={(e) => onUpdatePick(item.fixtureId, e.target.value)}
                placeholder="Catatan pilihan (mis. Over 2.5 FT)"
                aria-label={`Pilihan untuk ${item.homeTeam} vs ${item.awayTeam}`}
                className="w-full h-9 rounded-lg bg-[#11161D] border border-[#1E2631] px-2.5 text-xs text-[#10B981] placeholder:text-[#6B7280] focus:outline-none focus:border-[#10B981]"
              />
            </div>
          ))
        )}
      </div>

      <div className="p-4 border-t border-[#1E2631] bg-[#080B0E]/70 shrink-0">
        <button
          type="button"
          disabled={items.length === 0}
          onClick={handleCopy}
          className={`w-full h-11 rounded-xl font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            items.length === 0
              ? 'bg-[#171E27] text-[#4B5563] cursor-not-allowed'
              : copied
                ? 'bg-[#059669] text-[#051209]'
                : 'bg-[#10B981] hover:bg-[#059669] text-[#051209]'
          }`}
        >
          {copied ? (
            <>
              <Check className="h-4 w-4" />
              <span>Tersalin Format Teks</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" />
              <span>Salin Format Teks</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  if (isMobileModal) {
    return (
      <div
        className="fixed inset-0 z-50 lg:hidden flex items-end justify-center bg-black/75 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label="Rekap Bill"
      >
        <div className="absolute inset-0" onClick={onCloseMobile} aria-hidden="true" />
        <div className="relative z-10 w-full max-w-lg max-h-[85dvh] rounded-t-3xl bg-[#11161D] border-t border-[#1E2631] overflow-hidden flex flex-col">
          <div className="pt-3 pb-1 flex justify-center shrink-0">
            <div className="w-10 h-1 rounded-full bg-white/20" />
          </div>
          {content}
        </div>
      </div>
    );
  }

  return (
    <aside className="rounded-2xl bg-[#11161D] border border-[#1E2631] overflow-hidden sticky top-20 max-h-[calc(100dvh-6rem)] flex flex-col">
      {content}
    </aside>
  );
}
