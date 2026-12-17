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

const AMBIENT_ITEMS = [
  { emoji: '💗', left: '6%', delay: '0s', duration: '18s', size: '18px' },
  { emoji: '✨', left: '16%', delay: '3s', duration: '21s', size: '14px' },
  { emoji: '🌷', left: '28%', delay: '6s', duration: '19s', size: '17px' },
  { emoji: '💌', left: '42%', delay: '1.5s', duration: '23s', size: '16px' },
  { emoji: '🌸', left: '57%', delay: '5s', duration: '17s', size: '18px' },
  { emoji: '🧸', left: '70%', delay: '8s', duration: '24s', size: '16px' },
  { emoji: '❤️', left: '83%', delay: '2s', duration: '20s', size: '15px' },
  { emoji: '✨', left: '93%', delay: '7s', duration: '16s', size: '15px' },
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

      {/* Ambient gently rising romantic icons */}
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
