import { NextRequest, NextResponse } from 'next/server';
import { requireRoomAuth } from '@/lib/auth';
import { createMemory, deleteMemory, getRoomData } from '@/lib/db';
import { publishRoomEvent } from '@/lib/realtime-bus';

export const dynamic = 'force-dynamic';

export async function GET() {
  const authError = await requireRoomAuth();
  if (authError) return authError;

  try {
    const data = await getRoomData();
    return NextResponse.json({ memories: data.memories });
  } catch (err) {
    console.error('Failed to fetch memories:', err);
    return NextResponse.json({ error: 'Failed to load memories.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authError = await requireRoomAuth();
  if (authError) return authError;

  try {
    const body = (await req.json()) as {
      title?: unknown;
      note?: unknown;
      memoryDate?: unknown;
      emoji?: unknown;
    };

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const note = typeof body.note === 'string' ? body.note.trim() : '';

    if (!title || !note) {
      return NextResponse.json(
        { error: 'Please include both a title and a sweet memory note! 🌷' },
        { status: 400 }
      );
    }
    if (title.length > 160 || note.length > 800) {
      return NextResponse.json(
        { error: 'Memory text exceeds character limit.' },
        { status: 400 }
      );
    }

    const memoryDate =
      typeof body.memoryDate === 'string' ? body.memoryDate.slice(0, 40) : undefined;
    const emoji = typeof body.emoji === 'string' ? body.emoji.slice(0, 8) : '🌷';

    const memory = await createMemory({ title, note, memoryDate, emoji });
    publishRoomEvent({ type: 'memories_changed' });
    return NextResponse.json({ memory }, { status: 201 });
  } catch (err) {
    console.error('Failed to create memory:', err);
    return NextResponse.json({ error: 'Failed to save memory.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authError = await requireRoomAuth();
  if (authError) return authError;

  try {
    const id = req.nextUrl.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'Missing memory id.' }, { status: 400 });
    }

    const deleted = await deleteMemory(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Memory not found.' }, { status: 404 });
    }

    publishRoomEvent({ type: 'memories_changed' });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Failed to delete memory:', err);
    return NextResponse.json({ error: 'Failed to delete memory.' }, { status: 500 });
  }
}
