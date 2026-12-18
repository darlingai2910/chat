'use client';

import React from 'react';

export interface BurstHeart {
  id: number;
  emoji: string;
  leftPercent: number;
  driftX: number;
  driftXEnd: number;
  sizePx: number;
}

function WhiteLilySvg({
  className = '',
  size = 64,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        <radialGradient id="lilyPetal" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#FFFDF9" />
          <stop offset="65%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#FCEEF5" />
        </radialGradient>
        <radialGradient id="lilyCore" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FEF3C7" />
          <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 6 delicate white lily petals */}
      <g filter="drop-shadow(0px 4px 10px rgba(236, 72, 153, 0.14))">
        {[0, 60, 120, 180, 240, 300].map((angle) => (
          <g key={angle} transform={`rotate(${angle} 60 60)`}>
            <path
              d="M60 58 C51 42, 47 20, 60 8 C73 20, 69 42, 60 58 Z"
              fill="url(#lilyPetal)"
              stroke="#F7DCE8"
              strokeWidth="1.1"
            />
            {/* Soft center petal vein */}
            <path
              d="M60 54 Q60 35 60 17"
              stroke="#FBCFE8"
              strokeWidth="0.9"
              strokeLinecap="round"
              opacity="0.7"
            />
          </g>
        ))}
      </g>

      {/* Warm cream-gold lily center */}
      <circle cx="60" cy="60" r="14" fill="url(#lilyCore)" />

      {/* Delicate golden stamens */}
      {[20, 80, 140, 200, 260, 320].map((angle) => (
        <g key={angle} transform={`rotate(${angle} 60 60)`}>
          <line
            x1="60"
            y1="60"
            x2="60"
            y2="46"
            stroke="#F5D08A"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
          <ellipse cx="60" cy="44.5" rx="2.1" ry="1.2" fill="#FBBF24" />
        </g>
      ))}
      <circle cx="60" cy="60" r="3" fill="#FDE68A" />
    </svg>
  );
}

const AMBIENT_LILIES = [
  { left: '4%', delay: '0s', duration: '22s', size: 42 },
  { left: '22%', delay: '5s', duration: '25s', size: 34 },
  { left: '48%', delay: '2s', duration: '24s', size: 38 },
  { left: '72%', delay: '7s', duration: '21s', size: 44 },
  { left: '90%', delay: '3.5s', duration: '23s', size: 36 },
];

const AMBIENT_ITEMS = [
  { emoji: '🤍', left: '12%', delay: '1s', duration: '19s', size: '16px' },
  { emoji: '✨', left: '34%', delay: '4s', duration: '21s', size: '14px' },
  { emoji: '💗', left: '58%', delay: '6s', duration: '18s', size: '16px' },
  { emoji: '✨', left: '81%', delay: '2.5s', duration: '20s', size: '15px' },
];

export function FloatingHearts({ bursts }: { bursts: BurstHeart[] }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Soft glowing clouds */}
      <div className="absolute -top-24 -left-24 h-80 w-80 rounded-full bg-pink-200/35 blur-3xl" />
      <div className="absolute top-1/3 -right-24 h-96 w-96 rounded-full bg-purple-200/35 blur-3xl" />
      <div className="absolute -bottom-24 left-1/3 h-80 w-80 rounded-full bg-amber-100/45 blur-3xl" />

      {/* Graceful white lily clusters framing the background */}
      <div className="animate-bob absolute top-14 -left-4 opacity-70 sm:left-4">
        <WhiteLilySvg size={118} />
      </div>
      <div
        className="animate-bob absolute top-28 -right-4 opacity-70 sm:right-6"
        style={{ animationDelay: '1.2s' }}
      >
        <WhiteLilySvg size={110} />
      </div>
      <div
        className="animate-bob absolute top-1/2 left-3 hidden opacity-55 lg:block"
        style={{ animationDelay: '2.1s' }}
      >
        <WhiteLilySvg size={88} />
      </div>
      <div
        className="animate-bob absolute bottom-20 right-4 opacity-65 sm:right-10"
        style={{ animationDelay: '0.8s' }}
      >
        <WhiteLilySvg size={126} />
      </div>
      <div
        className="animate-bob absolute bottom-24 left-6 opacity-60"
        style={{ animationDelay: '1.7s' }}
      >
        <WhiteLilySvg size={94} />
      </div>

      {/* Floating white lily blossoms */}
      {AMBIENT_LILIES.map((lily, idx) => (
        <div
          key={`lily-${idx}`}
          className="animate-float-up absolute -bottom-16 opacity-0"
          style={
            {
              left: lily.left,
              animationDelay: lily.delay,
              '--duration': lily.duration,
            } as React.CSSProperties
          }
        >
          <WhiteLilySvg size={lily.size} />
        </div>
      ))}

      {/* Ambient gently rising hearts & sparkles */}
      {AMBIENT_ITEMS.map((item, idx) => (
        <span
          key={idx}
          className="animate-float-up absolute -bottom-10 opacity-0"
          style={
            {
              left: item.left,
              animationDelay: item.delay,
              '--duration': item.duration,
              fontSize: item.size,
            } as React.CSSProperties
          }
        >
          {item.emoji}
        </span>
      ))}

      {/* Interactive love burst hearts */}
      {bursts.map((heart) => (
        <span
          key={heart.id}
          className="animate-love-burst fixed bottom-16 z-40"
          style={
            {
              left: `${heart.leftPercent}%`,
              fontSize: `${heart.sizePx}px`,
              '--drift-x': `${heart.driftX}px`,
              '--drift-x-end': `${heart.driftXEnd}px`,
            } as React.CSSProperties
          }
        >
          {heart.emoji}
        </span>
      ))}
    </div>
  );
}
