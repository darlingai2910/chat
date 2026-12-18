'use client';

import React, { useState } from 'react';
import {
  Check,
  FileDown,
  Pencil,
  Plus,
  ScrollText,
  Trash2,
  X,
} from 'lucide-react';
import { generateRelationshipPetitionPdf } from '@/lib/pdf-generator';
import type { Petition } from '@/types';

interface VacationPetitionsProps {
  petitions: Petition[];
  onAddPetition: (content: string, emoji: string) => Promise<boolean>;
  onUpdatePetition: (id: string, content: string, emoji: string) => Promise<boolean>;
  onDeletePetition: (id: string) => Promise<boolean>;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

const PETITION_EMOJIS = ['🌅', '📸', '🍓', '🥹', '💗', '🏖️', '✨', '🌷', '🍦', '🚗'];

export function VacationPetitions({
  petitions,
  onAddPetition,
  onUpdatePetition,
  onDeletePetition,
  onNotify,
}: VacationPetitionsProps) {
  const [newContent, setNewContent] = useState('');
  const [newEmoji, setNewEmoji] = useState('🌅');
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editEmoji, setEditEmoji] = useState('💌');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim() || adding) return;
    setAdding(true);
    const ok = await onAddPetition(newContent.trim(), newEmoji);
    if (ok) {
      setNewContent('');
    }
    setAdding(false);
  };

  const startEdit = (p: Petition) => {
    setEditingId(p.id);
    setEditContent(p.content);
    setEditEmoji(p.emoji || '💌');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditContent('');
  };

  const saveEdit = async (id: string) => {
    if (!editContent.trim() || savingId) return;
    setSavingId(id);
    const ok = await onUpdatePetition(id, editContent.trim(), editEmoji);
    if (ok) {
      setEditingId(null);
    }
    setSavingId(null);
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    await onDeletePetition(id);
    setDeletingId(null);
  };

  const handleDownloadPdf = () => {
    if (petitions.length === 0) {
      onNotify(
        'error',
        'Please add at least one relationship petition before generating the PDF! 💌'
      );
      return;
    }
    setGeneratingPdf(true);
    try {
      generateRelationshipPetitionPdf(petitions);
      onNotify('success', 'Official SUPI-OMMI Petition PDF downloaded! 📄💌');
    } catch (err) {
      console.error('PDF generation failed:', err);
      onNotify('error', 'Could not generate PDF. Please try again.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const todayDisplay = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <section id="petitions-section" className="scroll-mt-8">
      <div className="mb-8 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-1 text-xs font-semibold text-purple-700 shadow-sm">
          <ScrollText className="h-3.5 w-3.5 text-pink-500" />
          OUR RELATIONSHIP AGREEMENT
        </span>
        <h2 className="font-display mt-2 text-3xl font-bold text-[#3b2338] sm:text-4xl">
          OUR RELATIONSHIP PETITIONS 🌷💌
        </h2>
        <p className="mt-2 text-sm text-[#6f5067] sm:text-base">
          Every little wish deserves a place on our relationship list!
        </p>
      </div>

      <div className="mx-auto max-w-4xl space-y-6">
        {/* Add New Petition Bar */}
        <form
          onSubmit={handleAdd}
          className="glass-card rounded-3xl p-5 sm:p-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex-1">
              <label htmlFor="new-petition-input" className="sr-only">
                Enter a relationship petition or wish
              </label>
              <input
                id="new-petition-input"
                type="text"
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Write a relationship wish (e.g. We must always hug before saying goodnight.)"
                maxLength={500}
                className="w-full rounded-2xl border border-pink-200/80 bg-white/90 px-4 py-3 text-sm text-[#3b2338] placeholder:text-pink-300 focus:border-pink-400 focus:ring-4 focus:ring-pink-100 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={adding || !newContent.trim()}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 via-rose-500 to-purple-500 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-pink-200 transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {adding ? 'Adding...' : 'Add Petition'}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-[#7b5772]">
              Pick cute emoji:
            </span>
            {PETITION_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setNewEmoji(em)}
                className={`cursor-pointer rounded-full px-2.5 py-1 text-sm transition ${
                  newEmoji === em
                    ? 'scale-110 bg-pink-100 ring-2 ring-pink-300'
                    : 'bg-white/60 opacity-75 hover:bg-pink-50 hover:opacity-100'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
        </form>

        {/* Document-Like Official Petition Card */}
        <div className="parchment-card rounded-[28px] p-6 sm:p-10">
          {/* Document Header */}
          <div className="border-b border-pink-200/70 pb-6 text-center">
            <p className="text-[11px] font-bold tracking-[0.25em] text-pink-500 uppercase">
              Official Agreement
            </p>
            <h3 className="font-display mt-1 text-2xl font-bold tracking-wide text-[#3b2338] sm:text-3xl">
              SUPI-OMMI RELATIONSHIP PETITION
            </h3>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs font-medium text-[#7b5772]">
              <span className="rounded-full bg-pink-50 px-3 py-1 ring-1 ring-pink-200/60">
                Date: {todayDisplay}
              </span>
              <span
                data-testid="petition-count-badge"
                className="rounded-full bg-purple-50 px-3 py-1 font-semibold text-purple-700 ring-1 ring-purple-200/70"
              >
                Total Petitions: {petitions.length} 💌
              </span>
            </div>
          </div>

          {/* Numbered Petitions List */}
          <div className="my-6">
            {petitions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-pink-200 bg-white/60 py-12 text-center">
                <p className="text-2xl">💌</p>
                <p className="mt-2 text-sm font-medium text-[#6f5067]">
                  Our relationship petition list is clean and waiting for your first wish!
                </p>
              </div>
            ) : (
              <ol className="space-y-3">
                {petitions.map((petition, index) => {
                  const isEditing = editingId === petition.id;
                  return (
                    <li
                      key={petition.id}
                      className="group animate-fade-in rounded-2xl border border-pink-100/90 bg-white/80 px-4 py-3.5 shadow-sm transition hover:border-pink-200 hover:shadow-md"
                    >
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <input
                              type="text"
                              value={editContent}
                              onChange={(e) => setEditContent(e.target.value)}
                              aria-label="Edit petition text"
                              className="flex-1 rounded-xl border border-pink-300 bg-white px-3 py-2 text-sm text-[#3b2338] focus:ring-2 focus:ring-pink-200 focus:outline-none"
                            />
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => void saveEdit(petition.id)}
                                disabled={savingId === petition.id || !editContent.trim()}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={cancelEdit}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                              >
                                <X className="h-3.5 w-3.5" />
                                Cancel
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {PETITION_EMOJIS.map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => setEditEmoji(em)}
                                className={`cursor-pointer rounded-full px-2 py-0.5 text-sm ${
                                  editEmoji === em
                                    ? 'bg-pink-100 ring-2 ring-pink-300'
                                    : 'opacity-70 hover:bg-pink-50'
                                }`}
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pink-100 to-purple-100 text-xs font-bold text-pink-700">
                              {index + 1}
                            </span>
                            <p className="text-sm leading-relaxed font-medium text-[#3b2338] sm:text-base">
                              {petition.content}{' '}
                              <span className="ml-0.5 inline-block">
                                {petition.emoji}
                              </span>
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(petition)}
                              aria-label={`Edit petition ${index + 1}`}
                              className="cursor-pointer rounded-xl p-1.5 text-pink-400 transition hover:bg-pink-50 hover:text-pink-700"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(petition.id)}
                              disabled={deletingId === petition.id}
                              aria-label={`Delete petition ${index + 1}`}
                              className="cursor-pointer rounded-xl p-1.5 text-pink-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {/* Document Signature Preview + Prominent PDF Download CTA */}
          <div className="border-t border-pink-200/70 pt-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-pink-100 bg-white/70 px-4 py-3 text-center">
                <p className="text-xs font-bold tracking-wider text-[#5b2849] uppercase">
                  OMMI&apos;S SIGNATURE
                </p>
                <p className="mt-2 font-display text-lg italic text-sky-700">
                  Signed with love 💙
                </p>
              </div>
              <div className="rounded-2xl border border-pink-100 bg-white/70 px-4 py-3 text-center">
                <p className="text-xs font-bold tracking-wider text-[#5b2849] uppercase">
                  SUPI&apos;S SIGNATURE
                </p>
                <p className="mt-2 font-display text-lg italic text-pink-700">
                  Signed with wishes 🌸
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-col items-center">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={generatingPdf || petitions.length === 0}
                className="inline-flex cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-purple-500 px-8 py-4 text-sm font-bold tracking-wide text-white shadow-xl shadow-pink-300/45 transition-all hover:scale-[1.02] hover:shadow-pink-400/55 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:text-base"
              >
                <FileDown className="h-5 w-5" />
                {generatingPdf
                  ? 'Preparing Official PDF...'
                  : 'GENERATE OUR PETITION PDF 💌'}
              </button>
              <p className="mt-2.5 text-xs text-[#8a6880]">
                Downloads a formatted A4 PDF agreement with all {petitions.length}{' '}
                petitions &amp; signature boxes.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
