import React from 'react';
import { Coins } from 'lucide-react';

export default function GoldLoader({
  title = 'MRT GOLD',
  subtitle = 'Verifying MRT Gold Session...',
  fullScreen = false,
}) {
  return (
    <div
      className={`${
        fullScreen ? 'min-h-dvh bg-[#F1F5F9]' : 'py-24'
      } flex flex-col items-center justify-center px-6 font-sans antialiased select-none`}
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center text-center max-w-xs w-full">
        {/* Rotating 24K Gold Halo + Bullion Coin Emblem */}
        <div className="relative w-20 h-20 flex items-center justify-center mb-5">
          {/* Soft ambient gold glow */}
          <div
            className="absolute inset-1 rounded-full blur-md opacity-55 animate-pulse"
            style={{
              background:
                'radial-gradient(circle, rgba(212,175,55,0.55) 0%, rgba(184,147,74,0.12) 70%, transparent 100%)',
            }}
          />

          {/* Outer spinning metallic gold ring */}
          <div
            className="absolute inset-0 rounded-full p-[3px] gold-loader-spin"
            style={{
              background:
                'conic-gradient(from 0deg, #B8934A 0deg, #FDE68A 90deg, #D97706 180deg, rgba(184,147,74,0.12) 270deg, #B8934A 360deg)',
              WebkitMask:
                'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
            }}
          />

          {/* Inner polished gold coin */}
          <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-[#FDE68A] via-[#D4AF37] to-[#9A6B16] shadow-lg shadow-amber-900/15 border border-amber-200/80 flex items-center justify-center overflow-hidden">
            {/* Diagonal metallic sheen */}
            <div className="absolute inset-0 gold-loader-sheen opacity-60 pointer-events-none" />
            <Coins className="w-7 h-7 text-slate-950 relative z-10 drop-shadow-xs" />
          </div>
        </div>

        {/* Brand & Status Copy */}
        <div className="text-sm font-extrabold tracking-tight text-slate-900">
          {title === 'MRT GOLD' ? (
            <>
              PLEDGE<span className="text-amber-600">360</span>
            </>
          ) : (
            title
          )}
        </div>
        <p className="mt-1 text-xs font-semibold text-slate-600">{subtitle}</p>

        {/* Sleek Gold Shimmer Progress Track */}
        <div className="mt-4 w-44 h-1.5 rounded-full bg-slate-200/90 overflow-hidden border border-slate-300/60 shadow-inner">
          <div className="h-full w-1/2 rounded-full gold-loader-bar" />
        </div>
      </div>
    </div>
  );
}
