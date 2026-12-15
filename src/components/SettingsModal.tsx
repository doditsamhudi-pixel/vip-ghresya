import { useState, type FormEvent } from 'react';
import { X, Eye, EyeOff, KeyRound, Trash2, LogOut, Check } from 'lucide-react';
import type { QuotaInfo } from '../types/football';
import { clearAllApiCache, getCacheStats } from '../utils/cache';

interface SettingsModalProps {
  isOpen: boolean;
  currentApiKey: string;
  currentFdApiKey: string;
  quota: QuotaInfo | null;
  onClose: () => void;
  onSaveApiKeys: (apiSportsKey: string, fdKey: string) => void;
  onCacheCleared: () => void;
  onLogout: () => void;
}

export function SettingsModal({
  isOpen,
  currentApiKey,
  currentFdApiKey,
  quota,
  onClose,
  onSaveApiKeys,
  onCacheCleared,
  onLogout,
}: SettingsModalProps) {
  const [apiKeyInput, setApiKeyInput] = useState(currentApiKey);
  const [fdKeyInput, setFdKeyInput] = useState(currentFdApiKey);
  const [showKey, setShowKey] = useState(false);
  const [showFdKey, setShowFdKey] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [clearedMsg, setClearedMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const cacheStats = getCacheStats();

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    onSaveApiKeys(apiKeyInput.trim(), fdKeyInput.trim());
    setSavedToast(true);
    setTimeout(() => {
      setSavedToast(false);
      onClose();
    }, 600);
  };

  const handleClearCache = () => {
    const count = clearAllApiCache();
    setClearedMsg(`${count} cache lokal dihapus.`);
    onCacheCleared();
    setTimeout(() => setClearedMsg(null), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan API-Football"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#11161D] border border-[#1E2631]">
        <div className="px-5 py-4 border-b border-[#1E2631] flex items-center justify-between sticky top-0 bg-[#11161D] z-10">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#10B981]" />
            <h2 className="font-display text-base font-bold text-[#F4F5F6]">
              Pengaturan API &amp; Cache
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F6] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-5">
          <div>
            <label
              htmlFor="apisports-key"
              className="block text-xs font-medium text-[#D1D5DB] mb-2"
            >
              API Key API-Football (api-sports.io)
            </label>
            <div className="relative flex items-center">
              <input
                id="apisports-key"
                type={showKey ? 'text' : 'password'}
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="Tempel x-apisports-key Anda"
                spellCheck={false}
                autoComplete="off"
                className="w-full h-11 rounded-xl bg-[#080B0E] border border-[#1E2631] pl-3.5 pr-11 font-mono text-xs text-[#F4F5F6] placeholder:font-sans placeholder:text-[#6B7280] focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
                className="absolute right-1 h-9 w-9 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#F4F5F6] cursor-pointer"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="fd-key"
              className="block text-xs font-medium text-[#D1D5DB] mb-2"
            >
              API Key Football-Data.org <span className="text-[#6B7280]">(Opsional · Cadangan Gratis)</span>
            </label>
            <div className="relative flex items-center">
              <input
                id="fd-key"
                type={showFdKey ? 'text' : 'password'}
                value={fdKeyInput}
                onChange={(e) => setFdKeyInput(e.target.value)}
                placeholder="Opsional untuk cadangan liga top Eropa"
                spellCheck={false}
                autoComplete="off"
                className="w-full h-11 rounded-xl bg-[#080B0E] border border-[#1E2631] pl-3.5 pr-11 font-mono text-xs text-[#F4F5F6] placeholder:font-sans placeholder:text-[#6B7280] focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="button"
                onClick={() => setShowFdKey((v) => !v)}
                aria-label={showFdKey ? 'Sembunyikan API Key Football-Data' : 'Tampilkan API Key Football-Data'}
                className="absolute right-1 h-9 w-9 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#F4F5F6] cursor-pointer"
              >
                {showFdKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-[#6B7280] leading-relaxed">
              Digunakan otomatis sebagai cadangan riwayat 5 laga liga top Eropa (EPL, La Liga,
              Serie A, Bundesliga, Ligue 1, UCL) bila API-Football membatasi data tim.
            </p>
          </div>

          {/* Quota & Cache Info */}
          <div className="rounded-xl bg-[#080B0E] border border-[#1E2631] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9CA3AF]">Sisa Kuota Harian API-Football</span>
              <span className="font-mono font-semibold text-[#F4F5F6] tabular-nums text-right">
                {quota && quota.remaining !== null
                  ? quota.remaining === 0
                    ? `0 / ${quota.limit ?? 100} · Cadangan Aktif`
                    : `${quota.remaining} / ${quota.limit ?? 100}`
                  : 'Mode Cadangan Siap'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#9CA3AF]">Cache Tersimpan (localStorage)</span>
              <span className="font-mono text-[#D1D5DB] tabular-nums">
                {cacheStats.entries} entri
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleClearCache}
              className="h-11 px-3.5 rounded-xl bg-[#171E27] hover:bg-[#1E2631] border border-[#1E2631] text-xs font-medium text-[#D1D5DB] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Hapus Cache</span>
            </button>

            <button
              type="submit"
              className="flex-1 h-11 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#051209] font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              {savedToast ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Tersimpan</span>
                </>
              ) : (
                <span>Simpan Pengaturan</span>
              )}
            </button>
          </div>

          {clearedMsg && (
            <p className="text-xs text-[#10B981] text-center">{clearedMsg}</p>
          )}

          <div className="pt-3 border-t border-[#1E2631] flex justify-end">
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] px-3 rounded-lg text-xs text-[#9CA3AF] hover:text-[#EF4444] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar Sesi Member</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
