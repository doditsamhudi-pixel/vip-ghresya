import { useEffect, useState } from 'react';
import { motion } from 'motion/react';

interface PitchLoaderProps {
  onComplete: () => void;
}

const STAGES = [
  'Memverifikasi akses member...',
  'Menyiapkan kalibrasi zona waktu WIB...',
  'Mengaktifkan radar BOJAL & cache lokal...',
  'Membuka ruang analisis...',
];

export function PitchLoader({ onComplete }: PitchLoaderProps) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const duration = 1650;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - ratio, 3);
      const next = Math.round(eased * 100);
      setProgress(next);

      if (ratio < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setTimeout(onComplete, 180);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [onComplete]);

  const stageIndex =
    progress < 30 ? 0 : progress < 65 ? 1 : progress < 92 ? 2 : 3;

  const ballX = 48 + (progress / 100) * 224;
  const ballY = 100 - Math.sin((progress / 100) * Math.PI) * 28;

  return (
    <div className="min-h-dvh w-full bg-[#080B0E] text-[#F4F5F6] flex flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-[380px]">
        <div className="text-center mb-6">
          <p className="font-display text-xl font-extrabold tracking-tight text-[#F4F5F6]">
            VIP GHRESYA
          </p>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            Memuat Ruang Analisis Pertandingan
          </p>
        </div>

        {/* Tactical Football Pitch Animation */}
        <div className="relative rounded-2xl bg-[#11161D] border border-[#1E2631] p-5 overflow-hidden">
          <svg
            viewBox="0 0 320 200"
            className="w-full h-auto block"
            role="img"
            aria-label={`Animasi lapangan bola memuat ${progress}%`}
          >
            <rect x="12" y="12" width="296" height="176" rx="6" fill="#0B1F16" />
            <rect x="42" y="12" width="38" height="176" fill="#0E271C" />
            <rect x="118" y="12" width="38" height="176" fill="#0E271C" />
            <rect x="194" y="12" width="38" height="176" fill="#0E271C" />
            <rect x="270" y="12" width="38" height="176" fill="#0E271C" />

            <motion.rect
              x="16"
              y="16"
              width="288"
              height="168"
              rx="2"
              fill="none"
              stroke="rgba(255,255,255,0.24)"
              strokeWidth="1.5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
            />
            <motion.line
              x1="160"
              y1="16"
              x2="160"
              y2="184"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1.5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.5, delay: 0.15 }}
            />
            <motion.circle
              cx="160"
              cy="100"
              r="28"
              fill="none"
              stroke="#10B981"
              strokeOpacity="0.65"
              strokeWidth="1.5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.6, delay: 0.25 }}
            />
            <circle cx="160" cy="100" r="2.5" fill="#10B981" />

            <rect
              x="16"
              y="54"
              width="44"
              height="92"
              fill="none"
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1.25"
            />
            <rect
              x="260"
              y="54"
              width="44"
              height="92"
              fill="none"
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1.25"
            />
            <rect
              x="16"
              y="76"
              width="16"
              height="48"
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1.25"
            />
            <rect
              x="288"
              y="76"
              width="16"
              height="48"
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1.25"
            />

            <path
              d="M 48 100 Q 160 44 272 100"
              fill="none"
              stroke="#10B981"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              strokeOpacity="0.6"
            />

            <g transform={`translate(${ballX}, ${ballY})`}>
              <circle r="9" fill="#10B981" fillOpacity="0.2" />
              <circle r="5.5" fill="#F4F5F6" stroke="#080B0E" strokeWidth="1" />
              <circle r="1.8" fill="#080B0E" />
            </g>
          </svg>

          <div className="mt-5">
            <div className="flex items-baseline justify-between mb-2">
              <span className="text-xs text-[#9CA3AF]">{STAGES[stageIndex]}</span>
              <span className="font-mono text-lg font-bold text-[#10B981] tabular-nums">
                {progress}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#1E2631] overflow-hidden">
              <div
                className="h-full bg-[#10B981] transition-[width] duration-75 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
