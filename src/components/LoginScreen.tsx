import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, ArrowRight } from 'lucide-react';

interface LoginScreenProps {
  onSuccess: () => void;
}

const VALID_ACCESS_CODE = 'GHRESYA2026';

const BIG_SIX_CLUBS = [
  {
    name: 'FC Barcelona',
    logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/83.png',
  },
  {
    name: 'Real Madrid',
    logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/86.png',
  },
  {
    name: 'Manchester City',
    logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/382.png',
  },
  {
    name: 'Inter Milan',
    logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/110.png',
  },
  {
    name: 'Bayern Munich',
    logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/132.png',
  },
  {
    name: 'Paris Saint-Germain',
    logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/160.png',
  },
];

export function LoginScreen({ onSuccess }: LoginScreenProps) {
  const [progress, setProgress] = useState(0);
  const [splashReady, setSplashReady] = useState(false);
  const [logoVisible, setLogoVisible] = useState(false);

  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setLogoVisible(true), 40);
    const totalMs = 2000;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const ratio = Math.min(1, (now - start) / totalMs);
      // Smooth ease-out curve from 0% to 100% over 2 seconds
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      setProgress(Math.round(eased * 100));
      if (ratio < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setProgress(100);
        setSplashReady(true);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.clearTimeout(fadeTimer);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      setError('Masukkan kode akses member terlebih dahulu.');
      return;
    }
    if (trimmed !== VALID_ACCESS_CODE) {
      setError('Kode akses tidak valid. Gunakan kode member VIP GHRESYA.');
      return;
    }
    setError(null);
    onSuccess();
  };

  return (
    <div
      className="relative min-h-dvh w-full text-[#F4F5F6] flex items-center justify-center px-4 py-8 overflow-hidden"
      style={{
        background: 'linear-gradient(180deg, #040D08 0%, #071A10 52%, #0E3321 100%)',
      }}
    >
      {/* Sorot lampu stadion malam dari atas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 42% at 22% 0%, rgba(16,185,129,0.20) 0%, transparent 70%), radial-gradient(ellipse 65% 42% at 78% 0%, rgba(255,255,255,0.12) 0%, transparent 70%), radial-gradient(circle at 50% 85%, rgba(16,185,129,0.18) 0%, transparent 65%)',
        }}
      />

      {/* Garis lapangan & siluet pemain sepak bola beraksi (~20% opacity) */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox="0 0 900 700"
        preserveAspectRatio="xMidYMid slice"
      >
        {/* Stadion & garis lapangan perspektif */}
        <g opacity="0.14" stroke="#10B981" fill="none" strokeWidth="1.4">
          <ellipse cx="450" cy="48" rx="410" ry="70" stroke="rgba(255,255,255,0.45)" />
          <path d="M70 670 L185 370 L715 370 L830 670 Z" />
          <line x1="450" y1="370" x2="450" y2="670" />
          <ellipse cx="450" cy="520" rx="115" ry="42" />
          <circle cx="450" cy="520" r="4" fill="#10B981" />
        </g>

        {/* Siluet pemain menendang & berebut bola (opacity ~0.20) */}
        <g opacity="0.20" fill="#030805">
          {/* Pemain 1 (kiri - posisi menendang bola) */}
          <circle cx="242" cy="462" r="14" />
          <path d="M232 478 L254 476 L266 520 L294 548 L284 558 L250 532 L236 588 L218 588 L228 525 L208 504 L196 522 L185 512 L205 482 Z" />

          {/* Bola di udara */}
          <circle cx="332" cy="512" r="9" fill="#10B981" opacity="0.55" />

          {/* Pemain 2 (kanan - berebut / mengejar bola) */}
          <circle cx="655" cy="468" r="14" />
          <path d="M645 484 L668 486 L685 516 L708 506 L714 518 L680 532 L668 536 L686 588 L668 592 L650 542 L622 574 L610 564 L636 524 Z" />
        </g>
      </svg>

      <main className="relative z-10 w-full max-w-[430px] rounded-3xl bg-[#07120C]/85 backdrop-blur-md border border-[#10B981]/25 p-6 sm:p-8 shadow-2xl shadow-black/80">
        {/* Centered Fade-in Brand Logo */}
        <div
          className={`text-center transition-all duration-700 ${
            logoVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
          }`}
        >
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#040D08] border border-[#10B981]/45 shadow-[0_0_24px_rgba(16,185,129,0.25)] mb-3">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="2">
              <rect x="3" y="5" width="18" height="14" rx="1.5" />
              <line x1="12" y1="5" x2="12" y2="19" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F4F5F6]">
            VIP GHRESYA
          </h1>
          <p className="mt-1 text-xs font-medium text-[#9CA3AF]">
            Terminal Prediksi &amp; Radar Bola Jalan
          </p>
        </div>

        {/* 6 Logo Tim Raksasa Statis & Berwarna Penuh */}
        <div
          className={`mt-5 py-3 px-2 rounded-2xl bg-[#040D08]/80 border border-[#1E2631] transition-opacity duration-700 ${
            logoVisible ? 'opacity-100' : 'opacity-0'
          }`}
          aria-label="Klub unggulan Eropa"
        >
          <div className="grid grid-cols-6 gap-2 items-center justify-items-center">
            {BIG_SIX_CLUBS.map((club) => (
              <div
                key={club.name}
                title={club.name}
                className="h-9 w-9 sm:h-10 sm:w-10 flex items-center justify-center"
              >
                <img
                  src={club.logo}
                  alt={club.name}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 sm:h-9 sm:w-9 object-contain"
                  style={{ filter: 'drop-shadow(0 0 3px rgba(255,255,255,0.35))' }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Loading Progress 0% -> 100% (~2 detik) lalu form login di layar stadion yang sama */}
        {!splashReady ? (
          <div className="mt-7 space-y-2.5" aria-live="polite">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#A7F3D0]">Menyiapkan ruang stadion...</span>
              <span className="font-bold text-[#10B981] tabular-nums">{progress}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#040D08] border border-[#1E2631] overflow-hidden">
              <div
                className="h-full bg-[#10B981] shadow-[0_0_12px_rgba(16,185,129,0.75)] transition-[width] duration-75"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="access-code"
                  className="block text-xs font-medium text-[#D1D5DB] mb-2"
                >
                  Kode Akses Member
                </label>
                <div className="relative flex items-center">
                  <Lock
                    className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#6B7280]"
                    aria-hidden="true"
                  />
                  <input
                    id="access-code"
                    type={showCode ? 'text' : 'password'}
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value);
                      if (error) setError(null);
                    }}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Masukkan kode akses"
                    className="w-full h-12 rounded-xl bg-[#040D08] border border-[#1E2631] pl-10 pr-12 font-mono text-sm tracking-wider text-[#F4F5F6] placeholder:font-sans placeholder:tracking-normal placeholder:text-[#6B7280] focus:outline-none focus:border-[#10B981] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCode((v) => !v)}
                    aria-label={showCode ? 'Sembunyikan kode akses' : 'Lihat kode akses'}
                    className="absolute right-1 flex h-10 w-10 items-center justify-center rounded-lg text-[#6B7280] hover:text-[#F4F5F6] transition-colors cursor-pointer"
                  >
                    {showCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {error && (
                  <p role="alert" className="mt-2 text-xs text-[#EF4444]">
                    {error}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="w-full h-12 rounded-xl bg-[#10B981] hover:bg-[#059669] active:scale-[0.99] text-[#051209] font-display font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_0_18px_rgba(16,185,129,0.28)]"
              >
                <span>Masuk ke VIP GHRESYA</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="pt-4 border-t border-[#1E2631] flex items-center justify-between text-xs text-[#9CA3AF]">
              <span>Zona Waktu: WIB (Asia/Jakarta)</span>
              <span className="font-mono">Default: GHRESYA2026</span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
