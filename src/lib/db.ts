import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Memory, Message, Petition, RoomData, Sender } from '@/types';
import { getRoomId } from './auth';
import { getSupabaseServerClient, isSupabaseServerConfigured } from './supabase-server';

interface SqliteStatementLike {
  run: (...params: unknown[]) => { changes?: number | bigint };
  get: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown[];
}

interface SqliteDatabaseLike {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatementLike;
}

interface JsonStore {
  messages: Message[];
  petitions: Petition[];
  memories: Memory[];
  lovePings: Array<{ id: string; room_id: string; sender: string; created_at: string }>;
}

const globalForStore = globalThis as unknown as {
  __supiOmmiSqlite?: SqliteDatabaseLike | null;
  __supiOmmiJsonStore?: JsonStore;
};

function getWritableDataDir(): string {
  if (process.env.VERCEL === '1') {
    return path.join(os.tmpdir(), 'supi-ommi-data');
  }
  return path.join(process.cwd(), 'data');
}

function getSqliteDb(): SqliteDatabaseLike | null {
  if (globalForStore.__supiOmmiSqlite !== undefined) {
    return globalForStore.__supiOmmiSqlite;
  }

  try {
    const getBuiltin = (process as unknown as { getBuiltinModule?: (id: string) => unknown })
      .getBuiltinModule;
    const sqliteMod = getBuiltin?.('node:sqlite') as
      | { DatabaseSync?: new (file: string) => SqliteDatabaseLike }
      | undefined;

    if (!sqliteMod?.DatabaseSync) {
      globalForStore.__supiOmmiSqlite = null;
      return null;
    }

    const dataDir = getWritableDataDir();
    fs.mkdirSync(dataDir, { recursive: true });
    const dbPath = path.join(dataDir, 'supi-ommi.db');
    const db = new sqliteMod.DatabaseSync(dbPath);
    db.exec(`
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        sender TEXT NOT NULL,
        content TEXT NOT NULL,
        mood TEXT NOT NULL DEFAULT '💗',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS petitions (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        content TEXT NOT NULL,
        emoji TEXT NOT NULL DEFAULT '💌',
        sort_order INTEGER NOT NULL DEFAULT 1,
        created_by TEXT NOT NULL DEFAULT 'supi',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS memories (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        title TEXT NOT NULL,
        note TEXT NOT NULL,
        memory_date TEXT NOT NULL,
        emoji TEXT NOT NULL DEFAULT '🌷',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS love_pings (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        sender TEXT NOT NULL DEFAULT 'us',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS room_meta (
        room_id TEXT PRIMARY KEY,
        seeded INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );
    `);
    globalForStore.__supiOmmiSqlite = db;
    return db;
  } catch {
    globalForStore.__supiOmmiSqlite = null;
    return null;
  }
}

function getJsonStorePath(): string {
  return path.join(getWritableDataDir(), 'supi-ommi.json');
}

function getJsonStore(): JsonStore {
  if (!globalForStore.__supiOmmiJsonStore) {
    const filePath = getJsonStorePath();
    try {
      if (fs.existsSync(filePath)) {
        globalForStore.__supiOmmiJsonStore = JSON.parse(
          fs.readFileSync(filePath, 'utf8')
        ) as JsonStore;
      }
    } catch {
      // fall through to fresh store
    }
    if (!globalForStore.__supiOmmiJsonStore) {
      globalForStore.__supiOmmiJsonStore = {
        messages: [],
        petitions: [],
        memories: [],
        lovePings: [],
      };
    }
  }
  return globalForStore.__supiOmmiJsonStore;
}

function saveJsonStore(store: JsonStore): void {
  try {
    const dataDir = getWritableDataDir();
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(getJsonStorePath(), JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // ignore read-only errors; in-memory store stays updated
  }
}

async function ensureSeeded(_roomId: string): Promise<void> {
  // Start clean with zero pre-populated chats, petitions, or memories.
  return;
}

async function fetchAllSupabaseMessages(roomId: string): Promise<Message[]> {
  const supabase = getSupabaseServerClient();
  const pageSize = 1000;
  const allMessages: Message[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) throw error;
    const batch = (data ?? []) as Message[];
    allMessages.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }

  return allMessages;
}

export async function getRoomData(): Promise<RoomData> {
  const roomId = getRoomId();
  await ensureSeeded(roomId);

  if (isSupabaseServerConfigured()) {
    const supabase = getSupabaseServerClient();
    const [allMessages, petRes, memRes, loveRes] = await Promise.all([
      fetchAllSupabaseMessages(roomId),
      supabase
        .from('petitions')
        .select('*')
        .eq('room_id', roomId)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('memories')
        .select('*')
        .eq('room_id', roomId)
        .order('created_at', { ascending: false }),
      supabase
        .from('love_pings')
        .select('id', { count: 'exact', head: true })
        .eq('room_id', roomId),
    ]);

    if (petRes.error) throw petRes.error;
    if (memRes.error) throw memRes.error;
    if (loveRes.error) throw loveRes.error;

    return {
      messages: allMessages,
      petitions: (petRes.data ?? []) as Petition[],
      memories: (memRes.data ?? []) as Memory[],
      loveCount: loveRes.count ?? 0,
      storageMode: 'supabase',
      realtimeMode: 'supabase',
      roomId,
    };
  }

  const localRealtimeMode = process.env.VERCEL === '1' ? 'poll' : 'sse';
  const db = getSqliteDb();
  if (!db) {
    const store = getJsonStore();
    return {
      messages: store.messages
        .filter((m) => m.room_id === roomId)
        .sort((a, b) => a.created_at.localeCompare(b.created_at)),
      petitions: store.petitions
        .filter((p) => p.room_id === roomId)
        .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)),
      memories: store.memories
        .filter((m) => m.room_id === roomId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      loveCount: store.lovePings.filter((l) => l.room_id === roomId).length,
      storageMode: 'sqlite',
      realtimeMode: localRealtimeMode,
      roomId,
    };
  }

  const messages = (
    db
      .prepare('SELECT * FROM messages WHERE room_id = ? ORDER BY created_at ASC')
      .all(roomId) as Array<Record<string, unknown>>
  ).map((row) => ({ ...row }) as unknown as Message);

  const petitions = (
    db
      .prepare(
        'SELECT * FROM petitions WHERE room_id = ? ORDER BY sort_order ASC, created_at ASC'
      )
      .all(roomId) as Array<Record<string, unknown>>
  ).map((row) => ({ ...row }) as unknown as Petition);

  const memories = (
    db
      .prepare('SELECT * FROM memories WHERE room_id = ? ORDER BY created_at DESC')
      .all(roomId) as Array<Record<string, unknown>>
  ).map((row) => ({ ...row }) as unknown as Memory);

  const loveRow = db
    .prepare('SELECT COUNT(*) as c FROM love_pings WHERE room_id = ?')
    .get(roomId) as { c: number };

  return {
    messages,
    petitions,
    memories,
    loveCount: loveRow.c,
    storageMode: 'sqlite',
    realtimeMode: localRealtimeMode,
    roomId,
  };
}

export async function createMessage(input: {
  sender: Sender;
  content: string;
  mood?: string;
}): Promise<Message> {
  const roomId = getRoomId();
  await ensureSeeded(roomId);
  const content = input.content.trim();
  const mood = input.mood?.trim() || (input.sender === 'ommi' ? '💙' : '🌸');

  if (isSupabaseServerConfigured()) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from('messages')
      .insert({
        room_id: roomId,
        sender: input.sender,
        content,
        mood,
      })
      .select()
      .single();
    if (error) throw error;
    return data as Message;
  }

  const item: Message = {
    id: crypto.randomUUID(),
    room_id: roomId,
    sender: input.sender,
    content,
    mood,
    created_at: new Date().toISOString(),
  };

  const db = getSqliteDb();
  if (!db) {
    const store = getJsonStore();
    store.messages.push(item);
    saveJsonStore(store);
    return item;
  }

  db.prepare(
    'INSERT INTO messages (id, room_id, sender, content, mood, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(item.id, item.room_id, item.sender, item.content, item.mood, item.created_at);
  return item;
}

export async function deleteMessage(id: string): Promise<boolean> {
  const roomId = getRoomId();
  if (isSupabaseServerConfigured()) {
    const supabase = getSupabaseServerClient();
    const { error, count } = await supabase
      .from('messages')
      .delete({ count: 'exact' })
      .eq('id', id)
      .eq('room_id', roomId);
    if (error) throw error;
    return (count ?? 0) > 0;
  }

  const db = getSqliteDb();
  if (!db) {
    const store = getJsonStore();
    const before = store.messages.length;
    store.messages = store.messages.filter((m) => !(m.id === id && m.room_id === roomId));
    if (store.messages.length !== before) {
      saveJsonStore(store);
      return true;
    }
    return false;
  }

  const res = db
    .prepare('DELETE FROM messages WHERE id = ? AND room_id = ?')
    .run(id, roomId);
  return Number(res.changes) > 0;
}

export async function createPetition(input: {
  content: string;
  emoji?: string;
  createdBy?: Sender;
}): Promise<Petition> {
  const roomId = getRoomId();
  await ensureSeeded(roomId);
  const content = input.content.trim();
  const emoji = input.emoji?.trim() || '💌';
  const createdBy: Sender = input.createdBy === 'ommi' ? 'ommi' : 'supi';

  if (isSupabaseServerConfigured()) {
    const supabase = getSupabaseServerClient();
    const { data: maxRow } = await supabase
      .from('petitions')
      .select('sort_order')
      .eq('room_id', roomId)
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextOrder = (maxRow?.sort_order ?? 0) + 1;
    const { data, error } = await supabase
      .from('petitions')
      .insert({
        room_id: roomId,
        content,
        emoji,
        sort_order: nextOrder,
        created_by: createdBy,
      })
      .select()
      .single();
    if (error) throw error;
    return data as Petition;
  }

  const db = getSqliteDb();
  if (!db) {
    const store = getJsonStore();
    const maxOrder = store.petitions
      .filter((p) => p.room_id === roomId)
      .reduce((acc, p) => Math.max(acc, p.sort_order), 0);
    const now = new Date().toISOString();
    const item: Petition = {
      id: crypto.randomUUID(),
      room_id: roomId,
      content,
      emoji,
      sort_order: maxOrder + 1,
      created_by: createdBy,
      created_at: now,
      updated_at: now,
    };
    store.petitions.push(item);
    saveJsonStore(store);
    return item;
  }

  const maxRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) as maxOrder FROM petitions WHERE room_id = ?')
    .get(roomId) as { maxOrder: number };

  const now = new Date().toISOString();
  const item: Petition = {
    id: crypto.randomUUID(),
    room_id: roomId,
    content,
    emoji,
    sort_order: maxRow.maxOrder + 1,
    created_by: createdBy,
    created_at: now,
    updated_at: now,
  };
  db.prepare(
    'INSERT INTO petitions (id, room_id, content, emoji, sort_order, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    item.id,
    item.room_id,
    item.content,
    item.emoji,
    item.sort_order,
    item.created_by,
    item.created_at,
    item.updated_at
  );
  return item;
}

export async function updatePetition(input: {
  id: string;
  content: string;
  emoji?: string;
}): Promise<Petition | null> {
  const roomId = getRoomId();
  const content = input.content.trim();
  const updatedAt = new Date().toISOString();

  if (isSupabaseServerConfigured()) {
    const supabase = getSupabaseServerClient();
    const updatePayload: { content: string; updated_at: string; emoji?: string } = {
      content,
      updated_at: updatedAt,
    };
    if (input.emoji?.trim()) updatePayload.emoji = input.emoji.trim();

    const { data, error } = await supabase
      .from('petitions')
      .update(updatePayload)
      .eq('id', input.id)
      .eq('room_id', roomId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return (data as Petition | null) ?? null;
  }

  const db = getSqliteDb();
  if (!db) {
    const store = getJsonStore();
    const idx = store.petitions.findIndex(
      (p) => p.id === input.id && p.room_id === roomId
    );
    if (idx === -1) return null;
    const updated: Petition = {
      ...store.petitions[idx],
      content,
      emoji: input.emoji?.trim() || store.petitions[idx].emoji,
      updated_at: updatedAt,
    };
    store.petitions[idx] = updated;
    saveJsonStore(store);
    return updated;
  }

  const existing = db
    .prepare('SELECT * FROM petitions WHERE id = ? AND room_id = ?')
    .get(input.id, roomId) as Record<string, unknown> | undefined;
  if (!existing) return null;

  const plainExisting = { ...existing } as unknown as Petition;
  const nextEmoji = input.emoji?.trim() || plainExisting.emoji;
  db.prepare(
    'UPDATE petitions SET content = ?, emoji = ?, updated_at = ? WHERE id = ? AND room_id = ?'
  ).run(content, nextEmoji, updatedAt, input.id, roomId);

  return {
    ...plainExisting,
    content,
    emoji: nextEmoji,
    updated_at: updatedAt,
  };
}

export async function deletePetition(id: string): Promise<boolean> {
  const roomId = getRoomId();
  if (isSupabaseServerConfigured()) {
    const supabase = getSupabaseServerClient();
    const { error, count } = await supabase
      .from('petitions')
      .delete({ count: 'exact' })
      .eq('id', id)
      .eq('room_id', roomId);
    if (error) throw error;
    return (count ?? 0) > 0;
  }

  const db = getSqliteDb();
  if (!db) {
    const store = getJsonStore();
    const before = store.petitions.length;
    store.petitions = store.petitions.filter((p) => !(p.id === id && p.room_id === roomId));
    if (store.petitions.length !== before) {
      saveJsonStore(store);
      return true;
    }
    return false;
  }

  const res = db
    .prepare('DELETE FROM petitions WHERE id = ? AND room_id = ?')
    .run(id, roomId);
  return Number(res.changes) > 0;
}

export async function createMemory(input: {
  title: string;
  note: string;
  memoryDate?: string;
  emoji?: string;
}): Promise<Memory> {
  const roomId = getRoomId();
  await ensureSeeded(roomId);
  const title = input.title.trim();
  const note = input.note.trim();
  const memoryDate =
    input.memoryDate?.trim() ||
    new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const emoji = input.emoji?.trim() || '🌷';

  if (isSupabaseServerConfigured()) {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from('memories')
      .insert({
        room_id: roomId,
        title,
        note,
        memory_date: memoryDate,
        emoji,
      })
      .select()
      .single();
    if (error) throw error;
    return data as Memory;
  }

  const item: Memory = {
    id: crypto.randomUUID(),
    room_id: roomId,
    title,
    note,
    memory_date: memoryDate,
    emoji,
    created_at: new Date().toISOString(),
  };

  const db = getSqliteDb();
  if (!db) {
    const store = getJsonStore();
    store.memories.push(item);
    saveJsonStore(store);
    return item;
  }

  db.prepare(
    'INSERT INTO memories (id, room_id, title, note, memory_date, emoji, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    item.id,
    item.room_id,
    item.title,
    item.note,
    item.memory_date,
    item.emoji,
    item.created_at
  );
  return item;
}

export async function deleteMemory(id: string): Promise<boolean> {
  const roomId = getRoomId();
  if (isSupabaseServerConfigured()) {
    const supabase = getSupabaseServerClient();
    const { error, count } = await supabase
      .from('memories')
      .delete({ count: 'exact' })
      .eq('id', id)
      .eq('room_id', roomId);
    if (error) throw error;
    return (count ?? 0) > 0;
  }

  const db = getSqliteDb();
  if (!db) {
    const store = getJsonStore();
    const before = store.memories.length;
    store.memories = store.memories.filter((m) => !(m.id === id && m.room_id === roomId));
    if (store.memories.length !== before) {
      saveJsonStore(store);
      return true;
    }
    return false;
  }

  const res = db
    .prepare('DELETE FROM memories WHERE id = ? AND room_id = ?')
    .run(id, roomId);
  return Number(res.changes) > 0;
}

export async function incrementLovePing(sender: Sender | 'us' = 'us'): Promise<number> {
  const roomId = getRoomId();
  await ensureSeeded(roomId);

  if (isSupabaseServerConfigured()) {
    const supabase = getSupabaseServerClient();
    const { error } = await supabase
      .from('love_pings')
      .insert({ room_id: roomId, sender });
    if (error) throw error;

    const { count } = await supabase
      .from('love_pings')
      .select('id', { count: 'exact', head: true })
      .eq('room_id', roomId);
    return count ?? 1;
  }

  const db = getSqliteDb();
  if (!db) {
    const store = getJsonStore();
    store.lovePings.push({
      id: crypto.randomUUID(),
      room_id: roomId,
      sender,
      created_at: new Date().toISOString(),
    });
    saveJsonStore(store);
    return store.lovePings.filter((l) => l.room_id === roomId).length;
  }

  db.prepare(
    'INSERT INTO love_pings (id, room_id, sender, created_at) VALUES (?, ?, ?, ?)'
  ).run(crypto.randomUUID(), roomId, sender, new Date().toISOString());

  const row = db
    .prepare('SELECT COUNT(*) as c FROM love_pings WHERE room_id = ?')
    .get(roomId) as { c: number };
  return row.c;
}
