'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Clock,
  Heart,
  Lock,
  MessageCircleHeart,
  ScrollText,
  Sparkles,
} from 'lucide-react';
import { getSupabaseBrowserClient } from '@/lib/supabase-client';
import type {
  Memory,
  Message,
  Petition,
  RoomData,
  Sender,
  StorageMode,
} from '@/types';
import { ChatBoxes } from './ChatBoxes';
import { FloatingHearts, type BurstHeart } from './FloatingHearts';
import { MemoriesSection } from './MemoriesSection';
import { PrivateGate } from './PrivateGate';
import { VacationPetitions } from './VacationPetitions';

interface SupiOmmiAppProps {
  initialAuthenticated: boolean;
  demoHintAvailable: boolean;
  initialData: RoomData | null;
}

interface ToastState {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

const BURST_EMOJIS = ['🩵', '🤍', '💙', '💗', '✨', '💌', '🫶'];

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 10000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function SupiOmmiApp({
  initialAuthenticated,
  demoHintAvailable,
  initialData,
}: SupiOmmiAppProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [loading, setLoading] = useState(initialAuthenticated && !initialData);
  const [messages, setMessages] = useState<Message[]>(initialData?.messages ?? []);
  const [petitions, setPetitions] = useState<Petition[]>(initialData?.petitions ?? []);
  const [memories, setMemories] = useState<Memory[]>(initialData?.memories ?? []);
  const [loveCount, setLoveCount] = useState(initialData?.loveCount ?? 0);
  const [storageMode, setStorageMode] = useState<StorageMode>(
    initialData?.storageMode ?? 'sqlite'
  );
  const [realtimeMode, setRealtimeMode] = useState<'supabase' | 'sse' | 'poll'>(
    initialData?.realtimeMode ?? 'poll'
  );
  const [roomId, setRoomId] = useState(initialData?.roomId ?? 'supi-ommi-main');

  const [clockText, setClockText] = useState('');
  const [dateText, setDateText] = useState('');
  const [bursts, setBursts] = useState<BurstHeart[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [sendingLove, setSendingLove] = useState(false);

  const burstIdRef = useRef(1);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFetchingRef = useRef(false);
  const pollFailuresRef = useRef(0);

  const notify = useCallback((kind: 'success' | 'error', text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

  const triggerHeartBurst = useCallback(() => {
    const batch: BurstHeart[] = Array.from({ length: 14 }, (_, idx) => {
      const id = burstIdRef.current++;
      return {
        id,
        emoji: BURST_EMOJIS[idx % BURST_EMOJIS.length],
        leftPercent: 10 + Math.random() * 80,
        driftX: Math.round((Math.random() - 0.5) * 60),
        driftXEnd: Math.round((Math.random() - 0.5) * 120),
        sizePx: 20 + Math.round(Math.random() * 14),
      };
    });

    setBursts((prev) => [...prev, ...batch]);
    setTimeout(() => {
      const ids = new Set(batch.map((b) => b.id));
      setBursts((prev) => prev.filter((b) => !ids.has(b.id)));
    }, 2400);
  }, []);

  const fetchRoomData = useCallback(
    async (options?: { silent?: boolean }) => {
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      try {
        const res = await fetchWithTimeout('/api/room', { cache: 'no-store' }, 15000);
        if (res.status === 401) {
          setAuthenticated(false);
          return;
        }
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || `Failed to load room (${res.status})`);
        }
        const data = (await res.json()) as RoomData;
        pollFailuresRef.current = 0;
        setMessages((prev) => {
          const pending = prev.filter((m) => m.id.startsWith('temp-'));
          if (pending.length === 0) return data.messages;
          const serverKeys = new Set(
            data.messages.map((m) => `${m.sender}:${m.content}`)
          );
          const stillPending = pending.filter(
            (p) => !serverKeys.has(`${p.sender}:${p.content}`)
          );
          return [...data.messages, ...stillPending];
        });
        setPetitions(data.petitions);
        setMemories(data.memories);
        setLoveCount(data.loveCount);
        setStorageMode(data.storageMode);
        setRealtimeMode(data.realtimeMode);
        setRoomId(data.roomId);
      } catch (err) {
        console.error(err);
        pollFailuresRef.current += 1;
        if (!options?.silent || pollFailuresRef.current >= 3) {
          notify('error', 'Could not refresh our room data.');
        }
      } finally {
        isFetchingRef.current = false;
        setLoading(false);
      }
    },
    [notify]
  );

  const scheduleRoomRefresh = useCallback(() => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => {
      void fetchRoomData({ silent: true });
    }, 150);
  }, [fetchRoomData]);

  // Live digital clock & date display
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClockText(
        now.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      setDateText(
        now.toLocaleDateString([], {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  // Load initial data when unlocked on client (skip redundant fetch when SSR already passed initialData)
  useEffect(() => {
    if (authenticated && !initialData) {
      setLoading(true);
      void fetchRoomData();
    }
  }, [authenticated, initialData, fetchRoomData]);

  // Real-time sync: Supabase Realtime when configured, local SSE in dev, or lightweight polling on serverless
  useEffect(() => {
    if (!authenticated) return;

    let eventSource: EventSource | null = null;
    if (realtimeMode === 'sse') {
      eventSource = new EventSource('/api/events');
      eventSource.addEventListener('room', (evt) => {
        try {
          const parsed = JSON.parse((evt as MessageEvent).data) as {
            type?: string;
          };
          if (parsed.type === 'love_burst') {
            triggerHeartBurst();
          }
          scheduleRoomRefresh();
        } catch {
          scheduleRoomRefresh();
        }
      });
    }

    let pollTimer: ReturnType<typeof setInterval> | null = null;
    if (realtimeMode === 'poll') {
      pollTimer = setInterval(() => {
        if (document.visibilityState === 'visible') {
          void fetchRoomData({ silent: true });
        }
      }, 2500);
    }

    const supabase = getSupabaseBrowserClient();
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

    if (supabase && storageMode === 'supabase') {
      channel = supabase
        .channel(`room-${roomId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'messages', filter: `room_id=eq.${roomId}` },
          () => scheduleRoomRefresh()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'petitions', filter: `room_id=eq.${roomId}` },
          () => scheduleRoomRefresh()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'memories', filter: `room_id=eq.${roomId}` },
          () => scheduleRoomRefresh()
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'love_pings', filter: `room_id=eq.${roomId}` },
          () => {
            triggerHeartBurst();
            scheduleRoomRefresh();
          }
        )
        .subscribe();
    }

    return () => {
      if (eventSource) eventSource.close();
      if (pollTimer) clearInterval(pollTimer);
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [authenticated, storageMode, realtimeMode, roomId, fetchRoomData, scheduleRoomRefresh, triggerHeartBurst]);

  const handleSendMessage = async (
    sender: Sender,
    content: string,
    mood: string
  ): Promise<boolean> => {
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const optimisticMsg: Message = {
      id: tempId,
      room_id: roomId,
      sender,
      content,
      mood,
      created_at: new Date().toISOString(),
    };

    // Show immediately in both the corner box and OUR LITTLE CONVERSATION
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const res = await fetchWithTimeout(
        '/api/messages',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sender, content, mood }),
        },
        10000
      );
      const data = (await res.json()) as { message?: Message; error?: string };
      if (!res.ok || !data.message) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        notify('error', data.error ?? 'Failed to send message.');
        return false;
      }
      setMessages((prev) => {
        const alreadyHasReal = prev.some((m) => m.id === data.message!.id);
        if (alreadyHasReal) {
          return prev.filter((m) => m.id !== tempId);
        }
        return prev.map((m) => (m.id === tempId ? data.message! : m));
      });
      return true;
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      notify('error', 'Could not send message right now. Please try again.');
      return false;
    }
  };

  const handleDeleteMessage = async (id: string) => {
    try {
      const res = await fetch(`/api/messages?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        notify('error', 'Could not delete message.');
        return;
      }
      setMessages((prev) => prev.filter((m) => m.id !== id));
      notify('success', 'Message removed.');
    } catch {
      notify('error', 'Network error while deleting message.');
    }
  };

  const handleAddPetition = async (
    content: string,
    emoji: string
  ): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout('/api/petitions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, emoji, createdBy: 'supi' }),
      });
      const data = (await res.json()) as { petition?: Petition; error?: string };
      if (!res.ok || !data.petition) {
        notify('error', data.error ?? 'Could not add petition.');
        return false;
      }
      setPetitions((prev) =>
        prev.some((p) => p.id === data.petition!.id)
          ? prev
          : [...prev, data.petition!]
      );
      notify('success', 'Relationship petition added to our list! 💌🌷');
      return true;
    } catch {
      notify('error', 'Network error while adding petition.');
      return false;
    }
  };

  const handleUpdatePetition = async (
    id: string,
    content: string,
    emoji: string
  ): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout('/api/petitions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, content, emoji }),
      });
      const data = (await res.json()) as { petition?: Petition; error?: string };
      if (!res.ok || !data.petition) {
        notify('error', data.error ?? 'Could not update petition.');
        return false;
      }
      setPetitions((prev) =>
        prev.map((p) => (p.id === id ? data.petition! : p))
      );
      notify('success', 'Petition updated! ✨');
      return true;
    } catch {
      notify('error', 'Network error while updating petition.');
      return false;
    }
  };

  const handleDeletePetition = async (id: string): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout(`/api/petitions?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        notify('error', 'Could not delete petition.');
        return false;
      }
      setPetitions((prev) => prev.filter((p) => p.id !== id));
      notify('success', 'Petition removed from list.');
      return true;
    } catch {
      notify('error', 'Network error while deleting petition.');
      return false;
    }
  };

  const handleAddMemory = async (input: {
    title: string;
    note: string;
    memoryDate: string;
    emoji: string;
  }): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout('/api/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = (await res.json()) as { memory?: Memory; error?: string };
      if (!res.ok || !data.memory) {
        notify('error', data.error ?? 'Could not save memory.');
        return false;
      }
      setMemories((prev) =>
        prev.some((m) => m.id === data.memory!.id)
          ? prev
          : [data.memory!, ...prev]
      );
      notify('success', 'Saved to Our Little Memories! 🌷');
      return true;
    } catch {
      notify('error', 'Network error while saving memory.');
      return false;
    }
  };

  const handleDeleteMemory = async (id: string): Promise<boolean> => {
    try {
      const res = await fetchWithTimeout(`/api/memories?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        notify('error', 'Could not delete memory.');
        return false;
      }
      setMemories((prev) => prev.filter((m) => m.id !== id));
      notify('success', 'Memory removed.');
      return true;
    } catch {
      notify('error', 'Network error while deleting memory.');
      return false;
    }
  };

  const handleSendLove = async () => {
    if (sendingLove) return;
    triggerHeartBurst();
    setSendingLove(true);
    try {
      const res = await fetch('/api/love', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: 'us' }),
      });
      if (res.ok) {
        const data = (await res.json()) as { loveCount: number };
        setLoveCount(data.loveCount);
        notify('success', 'A little love shower sent across our world! 💗');
      }
    } catch {
      // Heart animation already played smoothly
    } finally {
      setSendingLove(false);
    }
  };

  const handleLockRoom = async () => {
    await fetch('/api/auth', { method: 'DELETE' });
    setAuthenticated(false);
  };

  if (!authenticated) {
    return (
      <>
        <FloatingHearts bursts={bursts} />
        <PrivateGate
          demoHintAvailable={demoHintAvailable}
          onUnlocked={() => setAuthenticated(true)}
        />
      </>
    );
  }

  return (
    <div className="relative min-h-screen">
      <FloatingHearts bursts={bursts} />

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          className={`animate-fade-in fixed right-4 bottom-5 z-50 rounded-2xl px-4 py-3 text-xs font-semibold shadow-xl backdrop-blur-md sm:right-6 sm:text-sm ${
            toast.kind === 'success'
              ? 'border border-sky-200 bg-white/95 text-[#1b2d4b]'
              : 'border border-rose-300 bg-rose-50/95 text-rose-700'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Top Navigation & Live Clock Bar */}
      <nav className="relative z-10 mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 pt-5 sm:px-6 lg:px-8">
        <div className="glass-card flex items-center gap-3 rounded-2xl px-4 py-2 text-xs font-medium text-[#355075]">
          <Clock className="h-4 w-4 text-blue-500" />
          <span className="font-semibold tabular-nums" data-testid="live-clock">
            {clockText || '--:--:--'}
          </span>
          <span className="hidden text-sky-300 sm:inline">•</span>
          <span className="hidden sm:inline">{dateText}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="#chat-section"
            className="rounded-2xl bg-white/80 px-3.5 py-2 text-xs font-semibold text-[#355075] shadow-sm transition hover:bg-white"
          >
            <MessageCircleHeart className="mr-1 inline h-3.5 w-3.5 text-blue-500" />
            Chat
          </a>
          <a
            href="#petitions-section"
            className="rounded-2xl bg-white/80 px-3.5 py-2 text-xs font-semibold text-[#355075] shadow-sm transition hover:bg-white"
          >
            <ScrollText className="mr-1 inline h-3.5 w-3.5 text-indigo-500" />
            Petitions ({petitions.length})
          </a>
          <button
            type="button"
            onClick={handleSendLove}
            disabled={sendingLove}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-sky-200 transition hover:scale-105 active:scale-95"
          >
            <Heart className="h-3.5 w-3.5 fill-white" />
            Send a little love 💗
          </button>
          <button
            type="button"
            onClick={() => void handleLockRoom()}
            title="Lock private room"
            aria-label="Lock room"
            className="inline-flex cursor-pointer items-center gap-1 rounded-2xl border border-sky-200/80 bg-white/80 px-3 py-2 text-xs font-semibold text-[#4f6a8c] transition hover:bg-sky-50"
          >
            <Lock className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Lock</span>
          </button>
        </div>
      </nav>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-7xl space-y-16 px-4 pt-8 pb-16 sm:px-6 lg:px-8">
        {storageMode === 'ephemeral' && (
          <div
            role="alert"
            className="glass-card rounded-2xl border-amber-200 bg-amber-50/90 px-5 py-3.5 text-center text-xs font-medium text-amber-900 sm:text-sm"
          >
            Cloud database is not connected yet on Vercel — connect{' '}
            <strong>Upstash Redis</strong>, <strong>Neon Postgres</strong>, or{' '}
            <strong>Supabase</strong> in <strong>Vercel → Storage</strong> and
            redeploy so all chats &amp; petitions stay permanently saved across
            reloads and devices.
          </div>
        )}
        {/* Hero Welcome Banner */}
        <header className="glass-card animate-fade-in relative overflow-hidden rounded-[32px] px-6 py-10 text-center sm:px-10 sm:py-12">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-100 via-blue-100 to-indigo-100 px-4 py-1.5 text-xs font-bold tracking-wider text-blue-800 uppercase">
            <Sparkles className="h-3.5 w-3.5" />
            Our Private Sanctuary
          </div>

          <h1 className="font-display text-5xl font-bold tracking-tight text-[#1b2d4b] sm:text-6xl">
            SUPI-OMMI 💗
          </h1>
          <p className="mt-2 text-base font-semibold text-blue-600 sm:text-lg">
            A little world made just for us.
          </p>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#4f6a8c] sm:text-base">
            Two hearts, two perspectives, endless memories. Welcome to our little
            world! 💕
          </p>

          {/* Dynamic Counter Pills */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <div className="rounded-2xl bg-sky-50/90 px-4 py-2 text-xs font-semibold text-sky-800 ring-1 ring-sky-200/80">
              💌 {messages.length} Shared Messages
            </div>
            <div className="rounded-2xl bg-blue-50/90 px-4 py-2 text-xs font-semibold text-blue-800 ring-1 ring-blue-200/80">
              🤍 {petitions.length} Relationship Petitions
            </div>
            <div className="rounded-2xl bg-indigo-50/90 px-4 py-2 text-xs font-semibold text-indigo-800 ring-1 ring-indigo-200/80">
              🩵 {loveCount} Little Loves Sent
            </div>
          </div>
        </header>

        {loading ? (
          <div className="glass-card rounded-3xl py-20 text-center text-sm font-medium text-blue-700">
            Loading our little world... ✨🤍
          </div>
        ) : (
          <>
            {/* Three Side-by-Side Chat Boxes */}
            <ChatBoxes
              messages={messages}
              onSendMessage={handleSendMessage}
              onDeleteMessage={handleDeleteMessage}
              onNotify={notify}
            />

            {/* Relationship Petition Section */}
            <VacationPetitions
              petitions={petitions}
              onAddPetition={handleAddPetition}
              onUpdatePetition={handleUpdatePetition}
              onDeletePetition={handleDeletePetition}
              onNotify={notify}
            />

            {/* Extra Touch: Our Little Memories */}
            <MemoriesSection
              memories={memories}
              onAddMemory={handleAddMemory}
              onDeleteMemory={handleDeleteMemory}
            />
          </>
        )}
      </main>

      {/* Romantic Footer */}
      <footer className="relative z-10 border-t border-sky-200/70 bg-white/50 py-8 text-center backdrop-blur-sm">
        <p className="text-sm font-medium text-[#355075]">
          Made with love, for SUPI &amp; OMMI. Forever our little world. 💗
        </p>
      </footer>
    </div>
  );
}
