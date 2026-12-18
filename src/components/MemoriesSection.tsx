'use client';

import React, { useState } from 'react';
import { CalendarHeart, Plus, Trash2 } from 'lucide-react';
import type { Memory } from '@/types';

interface MemoriesSectionProps {
  memories: Memory[];
  onAddMemory: (input: {
    title: string;
    note: string;
    memoryDate: string;
    emoji: string;
  }) => Promise<boolean>;
  onDeleteMemory: (id: string) => Promise<boolean>;
}

const MEMORY_EMOJIS = ['🌷', '✨', '🧸', '💌', '🍓', '🌙', '❤️'];

export function MemoriesSection({
  memories,
  onAddMemory,
  onDeleteMemory,
}: MemoriesSectionProps) {
  const [openForm, setOpenForm] = useState(false);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [memoryDate, setMemoryDate] = useState('');
  const [emoji, setEmoji] = useState('🌷');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !note.trim() || saving) return;
    setSaving(true);
    const ok = await onAddMemory({
      title: title.trim(),
      note: note.trim(),
      memoryDate: memoryDate.trim() || 'Sweet Moment',
      emoji,
    });
    if (ok) {
      setTitle('');
      setNote('');
      setMemoryDate('');
      setOpenForm(false);
    }
    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    await onDeleteMemory(id);
    setDeletingId(null);
  };

  return (
    <section id="memories-section" className="scroll-mt-8">
      <div className="mb-7 flex flex-col items-center justify-between gap-4 sm:flex-row">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-pink-700 shadow-sm">
            <CalendarHeart className="h-3.5 w-3.5 text-pink-500" />
            KEEPSAKE JAR
          </span>
          <h2 className="font-display mt-1.5 text-3xl font-bold text-[#3b2338]">
            Our Little Memories 🌷
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setOpenForm((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border border-pink-200 bg-white/85 px-4 py-2.5 text-xs font-semibold text-pink-700 shadow-sm transition hover:bg-pink-50"
        >
          <Plus className="h-4 w-4" />
          {openForm ? 'Close' : 'Add a Sweet Memory ✨'}
        </button>
      </div>

      {openForm && (
        <form
          onSubmit={handleSubmit}
          className="glass-card animate-fade-in mb-6 rounded-3xl p-5 sm:p-6"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Memory title (e.g. Midnight ice cream walk)"
              maxLength={160}
              className="rounded-2xl border border-pink-200/80 bg-white/90 px-4 py-2.5 text-sm text-[#3b2338] placeholder:text-pink-300 focus:border-pink-400 focus:outline-none"
            />
            <input
              type="text"
              value={memoryDate}
              onChange={(e) => setMemoryDate(e.target.value)}
              placeholder="When? (e.g. Dec 2026 or Forever Favorite)"
              maxLength={40}
              className="rounded-2xl border border-pink-200/80 bg-white/90 px-4 py-2.5 text-sm text-[#3b2338] placeholder:text-pink-300 focus:border-pink-400 focus:outline-none"
            />
          </div>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Write a tiny note about why this moment was special..."
            maxLength={800}
            className="mt-3 w-full resize-none rounded-2xl border border-pink-200/80 bg-white/90 px-4 py-2.5 text-sm text-[#3b2338] placeholder:text-pink-300 focus:border-pink-400 focus:outline-none"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              {MEMORY_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setEmoji(em)}
                  className={`cursor-pointer rounded-full px-2 py-0.5 text-sm ${
                    emoji === em
                      ? 'bg-pink-100 ring-2 ring-pink-300'
                      : 'opacity-70 hover:bg-pink-50'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={saving || !title.trim() || !note.trim()}
              className="cursor-pointer rounded-2xl bg-gradient-to-r from-pink-500 to-purple-500 px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:brightness-105 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Memory 💗'}
            </button>
          </div>
        </form>
      )}

      {memories.length === 0 ? (
        <div className="glass-card rounded-3xl py-10 text-center text-sm text-[#6f5067]">
          <p className="text-2xl">🤍</p>
          <p className="mt-2 font-medium">
            No memories saved yet. Add your first sweet moment whenever you are ready!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {memories.map((mem) => (
            <article
              key={mem.id}
              className="glass-card group animate-fade-in flex flex-col justify-between rounded-3xl p-5 transition hover:-translate-y-1"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-100 to-purple-100 text-lg">
                    {mem.emoji}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-pink-50 px-2.5 py-0.5 text-[11px] font-semibold text-pink-700">
                      {mem.memory_date}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDelete(mem.id)}
                      disabled={deletingId === mem.id}
                      aria-label={`Delete memory ${mem.title}`}
                      className="cursor-pointer rounded-lg p-1 text-pink-300 opacity-0 transition group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-500 focus:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <h3 className="mt-3 text-base font-bold text-[#3b2338]">
                  {mem.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#6f5067]">
                  {mem.note}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
