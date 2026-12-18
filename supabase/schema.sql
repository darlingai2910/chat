-- SUPI-OMMI Database Schema for Supabase PostgreSQL
-- Run this in your Supabase SQL Editor when connecting a Supabase project.

create extension if not exists "pgcrypto";

-- 1. Chat Messages (Ommi & Supi)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  room_id text not null default 'supi-ommi-main',
  sender text not null check (sender in ('ommi', 'supi')),
  content text not null check (char_length(trim(content)) > 0 and char_length(content) <= 2000),
  mood text not null default '💗',
  created_at timestamptz not null default now()
);

create index if not exists messages_room_created_idx
  on public.messages (room_id, created_at asc);

-- 2. Relationship Petitions
create table if not exists public.petitions (
  id uuid primary key default gen_random_uuid(),
  room_id text not null default 'supi-ommi-main',
  content text not null check (char_length(trim(content)) > 0 and char_length(content) <= 500),
  emoji text not null default '💌',
  sort_order integer not null default 1,
  created_by text not null default 'supi' check (created_by in ('ommi', 'supi')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists petitions_room_order_idx
  on public.petitions (room_id, sort_order asc, created_at asc);

-- 3. Our Little Memories
create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  room_id text not null default 'supi-ommi-main',
  title text not null check (char_length(trim(title)) > 0 and char_length(title) <= 160),
  note text not null check (char_length(trim(note)) > 0 and char_length(note) <= 800),
  memory_date text not null,
  emoji text not null default '🌷',
  created_at timestamptz not null default now()
);

create index if not exists memories_room_created_idx
  on public.memories (room_id, created_at desc);

-- 4. Little Love Pings / Counter
create table if not exists public.love_pings (
  id uuid primary key default gen_random_uuid(),
  room_id text not null default 'supi-ommi-main',
  sender text not null default 'us' check (sender in ('ommi', 'supi', 'us')),
  created_at timestamptz not null default now()
);

-- 5. Room Metadata (tracks one-time sample seeding)
create table if not exists public.room_meta (
  room_id text primary key,
  seeded boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Row Level Security:
-- All writes and authenticated reads go through Next.js server API routes
-- using SUPABASE_SERVICE_ROLE_KEY (never exposed to the client).
-- Enable RLS and allow public anon read ONLY if you want direct client Realtime
-- subscriptions, or keep strict and rely on room-gated API + Realtime broadcast.
alter table public.messages enable row level security;
alter table public.petitions enable row level security;
alter table public.memories enable row level security;
alter table public.love_pings enable row level security;
alter table public.room_meta enable row level security;

-- Read-only policies for Realtime change notifications (no direct public writes!)
do $$
begin
  if not exists (
    select 1 from pg_policies where tablename = 'messages' and policyname = 'Allow realtime read messages'
  ) then
    create policy "Allow realtime read messages" on public.messages for select using (true);
  end if;
  if not exists (
    select 1 from pg_policies where tablename = 'petitions' and policyname = 'Allow realtime read petitions'
  ) then
    create policy "Allow realtime read petitions" on public.petitions for select using (true);
  end if;
  if not exists (
    select 1 from pg_policies where tablename = 'memories' and policyname = 'Allow realtime read memories'
  ) then
    create policy "Allow realtime read memories" on public.memories for select using (true);
  end if;
  if not exists (
    select 1 from pg_policies where tablename = 'love_pings' and policyname = 'Allow realtime read love_pings'
  ) then
    create policy "Allow realtime read love_pings" on public.love_pings for select using (true);
  end if;
end $$;

-- Enable Supabase Realtime on tables
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.petitions;
alter publication supabase_realtime add table public.memories;
alter publication supabase_realtime add table public.love_pings;
