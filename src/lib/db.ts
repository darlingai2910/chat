import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import { Redis } from '@upstash/redis';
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
  __supiOmmiPgReady?: boolean;
  __supiOmmiPgInitPromise?: Promise<void>;
  __supiOmmiRedis?: Redis;
};

/* ---------------- Neon / Postgres Support ---------------- */

function getPostgresUrl(): string | undefined {
  return (
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    undefined
  );
}

function isPostgresConfigured(): boolean {
  return Boolean(getPostgresUrl());
}

async function getPgSql() {
  const url = getPostgresUrl();
  if (!url) throw new Error('Postgres URL not configured.');
  const sql = neon(url);

  if (!globalForStore.__supiOmmiPgReady) {
    if (!globalForStore.__supiOmmiPgInitPromise) {
      globalForStore.__supiOmmiPgInitPromise = (async () => {
        await Promise.all([
          sql`
            CREATE TABLE IF NOT EXISTS messages (
              id TEXT PRIMARY KEY,
              room_id TEXT NOT NULL,
              sender TEXT NOT NULL,
              content TEXT NOT NULL,
              mood TEXT NOT NULL DEFAULT '💗',
              created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
          `,
          sql`
            CREATE TABLE IF NOT EXISTS petitions (
              id TEXT PRIMARY KEY,
              room_id TEXT NOT NULL,
              content TEXT NOT NULL,
              emoji TEXT NOT NULL DEFAULT '💌',
              sort_order INTEGER NOT NULL DEFAULT 1,
              created_by TEXT NOT NULL DEFAULT 'supi',
              created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
              updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
          `,
          sql`
            CREATE TABLE IF NOT EXISTS memories (
              id TEXT PRIMARY KEY,
              room_id TEXT NOT NULL,
              title TEXT NOT NULL,
              note TEXT NOT NULL,
              memory_date TEXT NOT NULL,
              emoji TEXT NOT NULL DEFAULT '🌷',
              created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
          `,
          sql`
            CREATE TABLE IF NOT EXISTS love_pings (
              id TEXT PRIMARY KEY,
              room_id TEXT NOT NULL,
              sender TEXT NOT NULL DEFAULT 'us',
              created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
          `,
        ]);
        await sql`
          CREATE INDEX IF NOT EXISTS messages_room_created_idx
          ON messages (room_id, created_at ASC)
        `;
        globalForStore.__supiOmmiPgReady = true;
      })().catch((err) => {
        globalForStore.__supiOmmiPgInitPromise = undefined;
        throw err;
      });
    }
    await globalForStore.__supiOmmiPgInitPromise;
  }

  return sql;
}

/* ---------------- Upstash Redis / Vercel KV Support ---------------- */

function getRedisCreds(): { url: string; token: string } | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim();
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

function isRedisConfigured(): boolean {
  return Boolean(getRedisCreds());
}

function getRedisClient(): Redis {
  if (!globalForStore.__supiOmmiRedis) {
    const creds = getRedisCreds();
    if (!creds) throw new Error('Redis credentials not configured.');
    globalForStore.__supiOmmiRedis = new Redis({
      url: creds.url,
      token: creds.token,
    });
  }
  return globalForStore.__supiOmmiRedis;
}

function redisKeys(roomId: string) {
  const prefix = `supi_ommi:${roomId}`;
  return {
    messages: `${prefix}:messages`,
    petitions: `${prefix}:petitions`,
    memories: `${prefix}:memories`,
    loveCount: `${prefix}:love_count`,
  };
}

async function redisReadArray<T>(key: string): Promise<T[]> {
  const redis = getRedisClient();
  const raw = await redis.get<unknown>(key);
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/* ---------------- Local SQLite / JSON Fallback ---------------- */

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
      // fall through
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
    // in-memory store stays updated
  }
}

/* ---------------- Public Room Operations ---------------- */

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

  if (isPostgresConfigured()) {
    const sql = await getPgSql();
    const [msgRows, petRows, memRows, loveRows] = await Promise.all([
      sql`SELECT id, room_id, sender, content, mood, created_at FROM messages WHERE room_id = ${roomId} ORDER BY created_at ASC`,
      sql`SELECT id, room_id, content, emoji, sort_order, created_by, created_at, updated_at FROM petitions WHERE room_id = ${roomId} ORDER BY sort_order ASC, created_at ASC`,
      sql`SELECT id, room_id, title, note, memory_date, emoji, created_at FROM memories WHERE room_id = ${roomId} ORDER BY created_at DESC`,
      sql`SELECT COUNT(*)::int AS c FROM love_pings WHERE room_id = ${roomId}`,
    ]);

    return {
      messages: msgRows.map((r) => ({
        ...(r as Record<string, unknown>),
        created_at: new Date(String(r.created_at)).toISOString(),
      })) as unknown as Message[],
      petitions: petRows.map((r) => ({
        ...(r as Record<string, unknown>),
        created_at: new Date(String(r.created_at)).toISOString(),
        updated_at: new Date(String(r.updated_at)).toISOString(),
      })) as unknown as Petition[],
      memories: memRows.map((r) => ({
        ...(r as Record<string, unknown>),
        created_at: new Date(String(r.created_at)).toISOString(),
      })) as unknown as Memory[],
      loveCount: Number((loveRows[0] as { c?: number } | undefined)?.c ?? 0),
      storageMode: 'postgres',
      realtimeMode: process.env.VERCEL === '1' ? 'poll' : 'sse',
      roomId,
    };
  }

  if (isRedisConfigured()) {
    const redis = getRedisClient();
    const keys = redisKeys(roomId);
    const [messages, petitions, memories, loveRaw] = await Promise.all([
      redisReadArray<Message>(keys.messages),
      redisReadArray<Petition>(keys.petitions),
      redisReadArray<Memory>(keys.memories),
      redis.get<number>(keys.loveCount),
    ]);

    return {
      messages: messages.sort((a, b) => a.created_at.localeCompare(b.created_at)),
      petitions: petitions.sort(
        (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
      ),
      memories: memories.sort((a, b) => b.created_at.localeCompare(a.created_at)),
      loveCount: Number(loveRaw ?? 0),
      storageMode: 'redis',
      realtimeMode: process.env.VERCEL === '1' ? 'poll' : 'sse',
      roomId,
    };
  }

  const isVercel = process.env.VERCEL === '1';
  const localRealtimeMode = isVercel ? 'poll' : 'sse';
  const localStorageMode = isVercel ? 'ephemeral' : 'sqlite';

  const db = isVercel ? null : getSqliteDb();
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
      storageMode: localStorageMode,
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
    storageMode: localStorageMode,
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

  if (isPostgresConfigured()) {
    const sql = await getPgSql();
    await sql`
      INSERT INTO messages (id, room_id, sender, content, mood, created_at)
      VALUES (${item.id}, ${item.room_id}, ${item.sender}, ${item.content}, ${item.mood}, ${item.created_at})
    `;
    return item;
  }

  if (isRedisConfigured()) {
    const redis = getRedisClient();
    const keys = redisKeys(roomId);
    const messages = await redisReadArray<Message>(keys.messages);
    messages.push(item);
    await redis.set(keys.messages, JSON.stringify(messages));
    return item;
  }

  const db = process.env.VERCEL === '1' ? null : getSqliteDb();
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

  if (isPostgresConfigured()) {
    const sql = await getPgSql();
    const rows = await sql`
      DELETE FROM messages WHERE id = ${id} AND room_id = ${roomId} RETURNING id
    `;
    return rows.length > 0;
  }

  if (isRedisConfigured()) {
    const redis = getRedisClient();
    const keys = redisKeys(roomId);
    const messages = await redisReadArray<Message>(keys.messages);
    const next = messages.filter((m) => m.id !== id);
    if (next.length === messages.length) return false;
    await redis.set(keys.messages, JSON.stringify(next));
    return true;
  }

  const db = process.env.VERCEL === '1' ? null : getSqliteDb();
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

  if (isPostgresConfigured()) {
    const sql = await getPgSql();
    const maxRows = await sql`
      SELECT COALESCE(MAX(sort_order), 0)::int AS max_order FROM petitions WHERE room_id = ${roomId}
    `;
    const nextOrder = Number((maxRows[0] as { max_order?: number } | undefined)?.max_order ?? 0) + 1;
    const now = new Date().toISOString();
    const item: Petition = {
      id: crypto.randomUUID(),
      room_id: roomId,
      content,
      emoji,
      sort_order: nextOrder,
      created_by: createdBy,
      created_at: now,
      updated_at: now,
    };
    await sql`
      INSERT INTO petitions (id, room_id, content, emoji, sort_order, created_by, created_at, updated_at)
      VALUES (${item.id}, ${item.room_id}, ${item.content}, ${item.emoji}, ${item.sort_order}, ${item.created_by}, ${item.created_at}, ${item.updated_at})
    `;
    return item;
  }

  if (isRedisConfigured()) {
    const redis = getRedisClient();
    const keys = redisKeys(roomId);
    const petitions = await redisReadArray<Petition>(keys.petitions);
    const maxOrder = petitions.reduce((acc, p) => Math.max(acc, p.sort_order), 0);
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
    petitions.push(item);
    await redis.set(keys.petitions, JSON.stringify(petitions));
    return item;
  }

  const db = process.env.VERCEL === '1' ? null : getSqliteDb();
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

  if (isPostgresConfigured()) {
    const sql = await getPgSql();
    const rows = input.emoji?.trim()
      ? await sql`
          UPDATE petitions
          SET content = ${content}, emoji = ${input.emoji.trim()}, updated_at = ${updatedAt}
          WHERE id = ${input.id} AND room_id = ${roomId}
          RETURNING id, room_id, content, emoji, sort_order, created_by, created_at, updated_at
        `
      : await sql`
          UPDATE petitions
          SET content = ${content}, updated_at = ${updatedAt}
          WHERE id = ${input.id} AND room_id = ${roomId}
          RETURNING id, room_id, content, emoji, sort_order, created_by, created_at, updated_at
        `;
    if (rows.length === 0) return null;
    const r = rows[0] as Record<string, unknown>;
    return {
      ...r,
      created_at: new Date(String(r.created_at)).toISOString(),
      updated_at: new Date(String(r.updated_at)).toISOString(),
    } as unknown as Petition;
  }

  if (isRedisConfigured()) {
    const redis = getRedisClient();
    const keys = redisKeys(roomId);
    const petitions = await redisReadArray<Petition>(keys.petitions);
    const idx = petitions.findIndex((p) => p.id === input.id);
    if (idx === -1) return null;
    const updated: Petition = {
      ...petitions[idx],
      content,
      emoji: input.emoji?.trim() || petitions[idx].emoji,
      updated_at: updatedAt,
    };
    petitions[idx] = updated;
    await redis.set(keys.petitions, JSON.stringify(petitions));
    return updated;
  }

  const db = process.env.VERCEL === '1' ? null : getSqliteDb();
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

  if (isPostgresConfigured()) {
    const sql = await getPgSql();
    const rows = await sql`
      DELETE FROM petitions WHERE id = ${id} AND room_id = ${roomId} RETURNING id
    `;
    return rows.length > 0;
  }

  if (isRedisConfigured()) {
    const redis = getRedisClient();
    const keys = redisKeys(roomId);
    const petitions = await redisReadArray<Petition>(keys.petitions);
    const next = petitions.filter((p) => p.id !== id);
    if (next.length === petitions.length) return false;
    await redis.set(keys.petitions, JSON.stringify(next));
    return true;
  }

  const db = process.env.VERCEL === '1' ? null : getSqliteDb();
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

  if (isPostgresConfigured()) {
    const sql = await getPgSql();
    await sql`
      INSERT INTO memories (id, room_id, title, note, memory_date, emoji, created_at)
      VALUES (${item.id}, ${item.room_id}, ${item.title}, ${item.note}, ${item.memory_date}, ${item.emoji}, ${item.created_at})
    `;
    return item;
  }

  if (isRedisConfigured()) {
    const redis = getRedisClient();
    const keys = redisKeys(roomId);
    const memories = await redisReadArray<Memory>(keys.memories);
    memories.push(item);
    await redis.set(keys.memories, JSON.stringify(memories));
    return item;
  }

  const db = process.env.VERCEL === '1' ? null : getSqliteDb();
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

  if (isPostgresConfigured()) {
    const sql = await getPgSql();
    const rows = await sql`
      DELETE FROM memories WHERE id = ${id} AND room_id = ${roomId} RETURNING id
    `;
    return rows.length > 0;
  }

  if (isRedisConfigured()) {
    const redis = getRedisClient();
    const keys = redisKeys(roomId);
    const memories = await redisReadArray<Memory>(keys.memories);
    const next = memories.filter((m) => m.id !== id);
    if (next.length === memories.length) return false;
    await redis.set(keys.memories, JSON.stringify(next));
    return true;
  }

  const db = process.env.VERCEL === '1' ? null : getSqliteDb();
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

  if (isPostgresConfigured()) {
    const sql = await getPgSql();
    await sql`
      INSERT INTO love_pings (id, room_id, sender, created_at)
      VALUES (${crypto.randomUUID()}, ${roomId}, ${sender}, ${new Date().toISOString()})
    `;
    const rows = await sql`
      SELECT COUNT(*)::int AS c FROM love_pings WHERE room_id = ${roomId}
    `;
    return Number((rows[0] as { c?: number } | undefined)?.c ?? 1);
  }

  if (isRedisConfigured()) {
    const redis = getRedisClient();
    const keys = redisKeys(roomId);
    return await redis.incr(keys.loveCount);
  }

  const db = process.env.VERCEL === '1' ? null : getSqliteDb();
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
