'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Download, FileText, Send, Sparkles, Trash2 } from 'lucide-react';
import {
  generateConversationHtml,
  generateConversationPdf,
} from '@/lib/chat-export';
import type { Message, Sender } from '@/types';

interface ChatBoxesProps {
  messages: Message[];
  onSendMessage: (sender: Sender, content: string, mood: string) => Promise<boolean>;
  onDeleteMessage: (id: string) => Promise<void>;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

const OMMI_MOODS = ['💙', '🧸', '✨', '🥹', '💌', '🫶'];
const SUPI_MOODS = ['🌸', '💗', '🌷', '🥹', '🍓', '❤️'];

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatDayLabel(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

function formatDayKey(iso: string): string {
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  } catch {
    return iso;
  }
}

function formatDateBanner(iso: string): string {
  try {
    const target = new Date(iso);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (formatDayKey(target.toISOString()) === formatDayKey(today.toISOString())) {
      return 'Today';
    }
    if (formatDayKey(target.toISOString()) === formatDayKey(yesterday.toISOString())) {
      return 'Yesterday';
    }
    return target.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export function ChatBoxes({
  messages,
  onSendMessage,
  onDeleteMessage,
  onNotify,
}: ChatBoxesProps) {
  const [ommiText, setOmmiText] = useState('');
  const [ommiMood, setOmmiMood] = useState('💙');
  const [ommiSending, setOmmiSending] = useState(false);

  const [supiText, setSupiText] = useState('');
  const [supiMood, setSupiMood] = useState('🌸');
  const [supiSending, setSupiSending] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const sharedScrollRef = useRef<HTMLDivElement | null>(null);
  const ommiScrollRef = useRef<HTMLDivElement | null>(null);
  const supiScrollRef = useRef<HTMLDivElement | null>(null);

  const ommiMessages = messages.filter((m) => m.sender === 'ommi');
  const supiMessages = messages.filter((m) => m.sender === 'supi');

  useEffect(() => {
    [sharedScrollRef, ommiScrollRef, supiScrollRef].forEach((ref) => {
      if (ref.current) {
        ref.current.scrollTo({
          top: ref.current.scrollHeight,
          behavior: 'smooth',
        });
      }
    });
  }, [messages.length]);

  const submitOmmi = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!ommiText.trim() || ommiSending) return;
    setOmmiSending(true);
    const ok = await onSendMessage('ommi', ommiText.trim(), ommiMood);
    if (ok) setOmmiText('');
    setOmmiSending(false);
  };

  const submitSupi = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!supiText.trim() || supiSending) return;
    setSupiSending(true);
    const ok = await onSendMessage('supi', supiText.trim(), supiMood);
    if (ok) setSupiText('');
    setSupiSending(false);
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    await onDeleteMessage(id);
    setDeletingId(null);
  };

  const handleDownloadChatPdf = () => {
    if (!messages.length) {
      onNotify('error', 'Send at least one message before downloading the chat! 💌');
      return;
    }
    setExportingPdf(true);
    try {
      generateConversationPdf(messages);
      onNotify('success', 'Downloaded Our Little Conversation PDF from start to end! 📄💗');
    } catch (err) {
      console.error('Chat PDF export failed:', err);
      onNotify('error', 'Could not export chat PDF. Please try again.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadChatHtml = () => {
    if (!messages.length) {
      onNotify('error', 'Send at least one message before downloading the chat page! 💌');
      return;
    }
    try {
      generateConversationHtml(messages);
      onNotify('success', 'Downloaded Our Little Conversation page! 💌✨');
    } catch (err) {
      console.error('Chat HTML export failed:', err);
      onNotify('error', 'Could not export chat page. Please try again.');
    }
  };

  return (
    <section id="chat-section" className="scroll-mt-8">
      <div className="mb-6 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-1 text-xs font-semibold text-pink-700 shadow-sm">
          <Sparkles className="h-3.5 w-3.5 text-pink-500" />
          TWO CORNERS, ONE HEART
        </span>
        <h2 className="font-display mt-2 text-3xl font-bold text-[#3b2338] sm:text-4xl">
          Our Little Love Exchange 💌
        </h2>
      </div>

      {/* Three Side-by-Side Boxes on Desktop, Stacked on Mobile */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* BOX 1: MY SIDE (OMMI'S CORNER) */}
        <article className="glass-card flex h-[540px] flex-col rounded-3xl p-5 transition-transform duration-300 hover:-translate-y-0.5">
          <header className="flex items-center justify-between border-b border-blue-100/80 pb-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-100 to-indigo-100 text-xl shadow-inner">
                🧸
              </div>
              <div>
                <h3 className="text-sm font-bold tracking-wider text-sky-900 uppercase">
                  OMMI&apos;S CORNER
                </h3>
                <p className="text-xs font-medium text-sky-600">
                  Ommi 💙 • {ommiMessages.length} notes
                </p>
              </div>
            </div>
            <span className="rounded-full bg-sky-100/90 px-2.5 py-1 text-xs font-semibold text-sky-700">
              My Side 💙
            </span>
          </header>

          {/* Ommi's sent messages */}
          <div
            ref={ommiScrollRef}
            className="soft-scroll my-4 flex-1 space-y-2.5 overflow-y-auto pr-1"
          >
            {ommiMessages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-xs text-sky-700/60">
                <span className="mb-1 text-2xl">💙</span>
                No messages from Ommi yet. Write something sweet below!
              </div>
            ) : (
              ommiMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="group animate-fade-in relative rounded-2xl rounded-tl-md border border-sky-100 bg-gradient-to-br from-sky-50/95 to-indigo-50/80 px-3.5 py-2.5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm leading-relaxed whitespace-pre-wrap text-[#27344d]">
                      {msg.content}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleDelete(msg.id)}
                      disabled={deletingId === msg.id}
                      aria-label="Delete Ommi message"
                      className="cursor-pointer rounded-lg p-1 text-sky-400 opacity-0 transition group-hover:opacity-100 hover:bg-sky-100 hover:text-rose-500 focus:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-sky-600/80">
                    <span>{msg.mood} Ommi</span>
                    <span>
                      {formatDayLabel(msg.created_at)} · {formatTime(msg.created_at)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Ommi compose form */}
          <form onSubmit={submitOmmi} className="space-y-2.5 border-t border-blue-100/80 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-sky-700/80">
                Mood:
              </span>
              <div className="flex gap-1">
                {OMMI_MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setOmmiMood(m)}
                    className={`cursor-pointer rounded-full px-2 py-0.5 text-sm transition ${
                      ommiMood === m
                        ? 'scale-110 bg-sky-100 ring-2 ring-sky-300'
                        : 'opacity-70 hover:bg-sky-50 hover:opacity-100'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={2}
              value={ommiText}
              onChange={(e) => setOmmiText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void submitOmmi();
                }
              }}
              placeholder="Write something sweet to Supi..."
              aria-label="Ommi message input"
              className="w-full resize-none rounded-2xl border border-sky-200/80 bg-white/90 px-3.5 py-2.5 text-sm text-[#27344d] placeholder:text-sky-300 focus:border-sky-400 focus:ring-4 focus:ring-sky-100 focus:outline-none"
            />

            <button
              type="submit"
              disabled={ommiSending || !ommiText.trim()}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-sky-200 transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {ommiSending ? 'Sending...' : 'Send from Ommi 💙'}
            </button>
          </form>
        </article>

        {/* BOX 2: OUR CONVERSATION */}
        <article className="glass-card relative flex h-[540px] flex-col rounded-3xl border-pink-200/70 bg-gradient-to-b from-white/85 to-pink-50/70 p-5 shadow-[0_18px_45px_rgba(236,72,153,0.14)]">
          <header className="flex items-center justify-between border-b border-pink-100 pb-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-100 via-rose-100 to-purple-100 text-xl shadow-inner">
                💗
              </div>
              <div>
                <h3 className="text-sm font-bold tracking-wider text-[#5b2849] uppercase">
                  OUR LITTLE CONVERSATION
                </h3>
                <p className="text-xs font-medium text-pink-600">
                  Live together · {messages.length} total messages
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              Synced
            </span>
          </header>

          <div
            ref={sharedScrollRef}
            className="soft-scroll mt-4 flex-1 space-y-3 overflow-y-auto pr-1"
          >
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center text-sm text-pink-700/65">
                <span className="mb-2 text-3xl">💌</span>
                Your shared conversation appears here in real time. Send a
                message from either corner!
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isOmmi = msg.sender === 'ommi';
                const currentDay = formatDayKey(msg.created_at);
                const prevDay =
                  idx > 0 ? formatDayKey(messages[idx - 1].created_at) : '';
                const showDateDivider = idx === 0 || currentDay !== prevDay;

                return (
                  <React.Fragment key={msg.id}>
                    {showDateDivider && (
                      <div className="my-2 flex justify-center">
                        <span className="rounded-full border border-pink-200/70 bg-white/90 px-3 py-0.5 text-[11px] font-semibold text-pink-700 shadow-xs">
                          {formatDateBanner(msg.created_at)}
                        </span>
                      </div>
                    )}
                    <div
                      className={`animate-fade-in flex flex-col ${
                        isOmmi ? 'items-start' : 'items-end'
                      }`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm ${
                          isOmmi
                            ? 'rounded-tl-sm border border-sky-200/70 bg-gradient-to-br from-sky-50 to-indigo-50/90 text-[#25324a]'
                            : 'rounded-tr-sm border border-pink-200/70 bg-gradient-to-br from-pink-50 to-rose-100/80 text-[#4a2239]'
                        }`}
                      >
                        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold">
                          <span className={isOmmi ? 'text-sky-700' : 'text-pink-700'}>
                            {isOmmi ? 'Ommi 💙' : 'Supi 🌸'}
                          </span>
                          <span>{msg.mood}</span>
                        </div>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">
                          {msg.content}
                        </p>
                        <div
                          className={`mt-1 text-[10px] ${
                            isOmmi ? 'text-sky-600/75' : 'text-pink-600/75'
                          }`}
                        >
                          {formatDayLabel(msg.created_at)} · {formatTime(msg.created_at)}
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })
            )}
          </div>

          <div className="mt-3 space-y-2 border-t border-pink-100/80 pt-3">
            <div className="flex items-center justify-between rounded-2xl bg-white/75 px-3.5 py-1.5 text-[11px] font-medium text-[#7b5772]">
              <span>← Ommi on the left</span>
              <span>💗</span>
              <span>Supi on the right →</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownloadChatPdf}
                disabled={exportingPdf || messages.length === 0}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-pink-200 transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Download className="h-3.5 w-3.5" />
                {exportingPdf ? 'Exporting...' : 'Download Chat PDF'}
              </button>
              <button
                type="button"
                onClick={handleDownloadChatHtml}
                disabled={messages.length === 0}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-pink-200 bg-white/90 px-3 py-2 text-xs font-semibold text-pink-700 shadow-xs transition hover:bg-pink-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <FileText className="h-3.5 w-3.5" />
                Download Chat Page
              </button>
            </div>
          </div>
        </article>

        {/* BOX 3: HER SIDE (SUPI'S CORNER) */}
        <article className="glass-card flex h-[540px] flex-col rounded-3xl p-5 transition-transform duration-300 hover:-translate-y-0.5">
          <header className="flex items-center justify-between border-b border-pink-100/80 pb-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-100 to-rose-100 text-xl shadow-inner">
                🌷
              </div>
              <div>
                <h3 className="text-sm font-bold tracking-wider text-pink-900 uppercase">
                  SUPI&apos;S CORNER
                </h3>
                <p className="text-xs font-medium text-pink-600">
                  Supi 🌸 • {supiMessages.length} notes
                </p>
              </div>
            </div>
            <span className="rounded-full bg-pink-100/90 px-2.5 py-1 text-xs font-semibold text-pink-700">
              Her Side 🌸
            </span>
          </header>

          {/* Supi's sent messages */}
          <div
            ref={supiScrollRef}
            className="soft-scroll my-4 flex-1 space-y-2.5 overflow-y-auto pr-1"
          >
            {supiMessages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-xs text-pink-700/60">
                <span className="mb-1 text-2xl">🌸</span>
                No messages from Supi yet. Leave a sweet note below!
              </div>
            ) : (
              supiMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="group animate-fade-in relative rounded-2xl rounded-tr-md border border-pink-100 bg-gradient-to-br from-pink-50/95 to-rose-50/85 px-3.5 py-2.5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm leading-relaxed whitespace-pre-wrap text-[#4a2239]">
                      {msg.content}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleDelete(msg.id)}
                      disabled={deletingId === msg.id}
                      aria-label="Delete Supi message"
                      className="cursor-pointer rounded-lg p-1 text-pink-400 opacity-0 transition group-hover:opacity-100 hover:bg-pink-100 hover:text-rose-600 focus:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-pink-600/80">
                    <span>{msg.mood} Supi</span>
                    <span>
                      {formatDayLabel(msg.created_at)} · {formatTime(msg.created_at)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Supi compose form */}
          <form onSubmit={submitSupi} className="space-y-2.5 border-t border-pink-100/80 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-pink-700/80">
                Mood:
              </span>
              <div className="flex gap-1">
                {SUPI_MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSupiMood(m)}
                    className={`cursor-pointer rounded-full px-2 py-0.5 text-sm transition ${
                      supiMood === m
                        ? 'scale-110 bg-pink-100 ring-2 ring-pink-300'
                        : 'opacity-70 hover:bg-pink-50 hover:opacity-100'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={2}
              value={supiText}
              onChange={(e) => setSupiText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void submitSupi();
                }
              }}
              placeholder="Write something cute to Ommi..."
              aria-label="Supi message input"
              className="w-full resize-none rounded-2xl border border-pink-200/80 bg-white/90 px-3.5 py-2.5 text-sm text-[#4a2239] placeholder:text-pink-300 focus:border-pink-400 focus:ring-4 focus:ring-pink-100 focus:outline-none"
            />

            <button
              type="submit"
              disabled={supiSending || !supiText.trim()}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 via-rose-500 to-fuchsia-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-pink-200 transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {supiSending ? 'Sending...' : 'Send from Supi 🌸'}
            </button>
          </form>
        </article>
      </div>
    </section>
  );
}
