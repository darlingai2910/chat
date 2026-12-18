'use client';

import React, { useState } from 'react';
import { Heart, Lock, Sparkles } from 'lucide-react';

interface PrivateGateProps {
  demoHintAvailable: boolean;
  onUnlocked: () => void;
}

export function PrivateGate({ onUnlocked }: PrivateGateProps) {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!passcode.trim()) {
      setError('Please enter our secret passcode. 💌');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode, remember }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not unlock room.');
        return;
      }
      onUnlocked();
    } catch {
      setError('Network error while unlocking. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative z-10 flex min-h-screen items-center justify-center px-4 py-12">
      <div className="glass-card animate-fade-in w-full max-w-md rounded-3xl p-8 text-center">
        <div className="animate-bob mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-400 via-rose-400 to-purple-400 text-white shadow-lg shadow-pink-300/40">
          <Heart className="h-8 w-8 fill-white/90" />
        </div>

        <p className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-pink-100/80 px-3 py-1 text-xs font-semibold tracking-wide text-pink-700">
          <Lock className="h-3.5 w-3.5" />
          PRIVATE COUPLE SPACE
        </p>

        <h1 className="font-display mt-3 text-4xl font-bold tracking-tight text-[#3b2338]">
          SUPI-OMMI 💗
        </h1>
        <p className="mt-1 text-sm font-medium text-pink-700/85">
          A little world made just for us.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-[#6f5067]">
          Enter our secret room passcode to read our messages, add relationship
          petitions, and keep our memories safe. 🧸💌
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4 text-left">
          <div>
            <label
              htmlFor="room-passcode"
              className="mb-1.5 block text-xs font-semibold tracking-wider text-[#6a4a63] uppercase"
            >
              Secret Passcode
            </label>
            <div className="relative">
              <input
                id="room-passcode"
                type={showPasscode ? 'text' : 'password'}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter our secret word..."
                autoComplete="current-password"
                autoFocus
                className="w-full rounded-2xl border border-pink-200/80 bg-white/85 py-3 pr-12 pl-4 text-sm text-[#3b2338] placeholder:text-pink-300 focus:border-pink-400 focus:ring-4 focus:ring-pink-200/50 focus:outline-none"
              />
              <button
                type="button"
                id="togglePassword"
                onClick={() => setShowPasscode((prev) => !prev)}
                aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                aria-pressed={showPasscode}
                className="absolute inset-y-0 right-2 my-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-pink-500 transition hover:bg-pink-50 hover:text-pink-700 focus:ring-2 focus:ring-pink-300 focus:outline-none"
              >
                {showPasscode ? (
                  <svg
                    id="iconEyeOff"
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.85 21.85 0 0 1-2.16 3.19" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg
                    id="iconEye"
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#6f5067]">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 rounded border-pink-300 text-pink-500 focus:ring-pink-400"
            />
            Keep us signed in on this device 🌷
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-2.5 text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 via-rose-500 to-purple-500 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-pink-300/40 transition-all hover:scale-[1.01] hover:shadow-pink-400/50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Unlocking our world...' : 'Enter Our Little World 💗'}
          </button>
        </form>

      </div>
    </div>
  );
}
