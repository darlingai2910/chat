# SUPI-OMMI 💗

A private, romantic couple website built with **Next.js (App Router)**, **Tailwind CSS**, **Supabase Realtime** (with built-in persistent local SQLite + SSE fallback), and **jsPDF**, framed with delicate white lily flowers.

> *"A little world made just for us."*

## Features

- **Private Love Gate**: Passcode-protected room with `HttpOnly` HMAC-signed session cookies so strangers cannot view or edit your space.
- **Three Side-by-Side Chat Boxes**:
  - **OMMI'S CORNER 💙** — Ommi's compose box & sent message bubbles.
  - **OUR LITTLE CONVERSATION 💗** — Shared chronological timeline (Ommi on the left, Supi on the right) with date dividers that grows continuously and updates automatically in real time, plus **Download Chat PDF** and **Download Chat Page** for exporting the complete middle conversation from start to end.
  - **SUPI'S CORNER 🌸** — Supi's compose box & sent message bubbles.
- **OUR RELATIONSHIP PETITIONS 🌷💌**:
  - Add, edit, and delete numbered relationship wishes with cute emojis inside a document-style agreement card.
  - Live petition counter and persistent storage.
- **GENERATE OUR PETITION PDF 💌**:
  - Generates and downloads a formatted **A4 PDF** titled **PETITION — SUPI-OMMI RELATIONSHIP PETITION** with generation date, total count, numbered list across automatic pages, side-by-side **OMMI'S SIGNATURE** & **SUPI'S SIGNATURE** boxes kept together at the end, and *"Agreed with love, sealed with memories. 💗"*.
- **Extra Romantic Touches**:
  - Live digital clock & date display, ambient floating hearts, **"Send a little love 💗"** heart-burst animation & counter, and **Our Little Memories 🌷**.

## Quick Start (Local)

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
Default local passcode (when `ROOM_PASSCODE` is unset): `supiommi`.

Without Supabase env vars, the app automatically persists messages, petitions, memories, and love pings in `data/supi-ommi.db` using Node's built-in SQLite and streams real-time updates via Server-Sent Events (`/api/events`).

## Connecting Permanent Cloud Storage on Vercel (for Cross-Device & WhatsApp-Style History)

Vercel serverless functions do not have a permanent local disk. To keep every message, relationship petition, and memory stored permanently across reloads, redeployments, and both devices, connect **any one** of these in **Vercel → Storage**:

### Option 1: Upstash Redis or Neon Postgres (Zero Manual SQL!)
1. Open your Vercel project → **Storage** → **Create Database** → choose **Upstash (Redis)** or **Neon (Postgres)** and connect it to the project.
2. Redeploy. The app automatically detects `UPSTASH_REDIS_REST_URL` / `KV_REST_API_URL` or `DATABASE_URL` / `POSTGRES_URL` and initializes storage automatically.

### Option 2: Supabase (Realtime WebSockets)
1. Create a Supabase project and run [supabase/schema.sql](supabase/schema.sql) in the SQL Editor.
2. Fill in `.env.local` or Vercel Environment Variables (never expose `SUPABASE_SERVICE_ROLE_KEY` to the browser):
   ```env
   ROOM_PASSCODE=supiommi1708
   SESSION_SECRET=a-long-random-32-char-secret
   ROOM_ID=supi-ommi-main
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   ```
3. Restart the server or redeploy on Vercel.
