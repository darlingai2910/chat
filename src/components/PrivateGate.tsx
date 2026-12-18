'use client';

import React, { useState } from 'react';
import { Heart, Lock, Sparkles } from 'lucide-react';

interface PrivateGateProps {
  demoHintAvailable: boolean;
  onUnlocked: () => void;
}

export function PrivateGate({
  demoHintAvailable,
  onUnlocked,
}: PrivateGateProps) {
  const [passcode, setPasscode] = useState('');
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
            <input
              id="room-passcode"
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter our secret word..."
              autoFocus
              className="w-full rounded-2xl border border-pink-200/80 bg-white/85 px-4 py-3 text-sm text-[#3b2338] placeholder:text-pink-300 focus:border-pink-400 focus:ring-4 focus:ring-pink-200/50 focus:outline-none"
            />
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

        {demoHintAvailable && (
          <p className="mt-5 rounded-2xl bg-purple-50/80 px-3.5 py-2.5 text-xs text-purple-700">
            Default local passcode: <code className="font-bold">supiommi</code>{' '}
            (set <code className="font-semibold">ROOM_PASSCODE</code> in{' '}
            <code>.env.local</code> for your own secret code).
          </p>
        )}
      </div>
    </div>
  );
}
