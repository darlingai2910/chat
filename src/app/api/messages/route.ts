import { NextRequest, NextResponse } from 'next/server';
import { requireRoomAuth } from '@/lib/auth';
import { createMessage, deleteMessage, getRoomData } from '@/lib/db';
import { publishRoomEvent } from '@/lib/realtime-bus';
import type { Sender } from '@/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const authError = await requireRoomAuth();
  if (authError) return authError;

  try {
    const data = await getRoomData();
    return NextResponse.json({ messages: data.messages });
  } catch (err) {
    console.error('Failed to fetch messages:', err);
    return NextResponse.json({ error: 'Failed to load messages.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authError = await requireRoomAuth();
  if (authError) return authError;

  try {
    const body = (await req.json()) as {
      sender?: unknown;
      content?: unknown;
      mood?: unknown;
    };

    const sender = body.sender;
    if (sender !== 'ommi' && sender !== 'supi') {
      return NextResponse.json({ error: 'Invalid sender.' }, { status: 400 });
    }

    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (!content) {
      return NextResponse.json(
        { error: 'Write a little message before sending! 💌' },
        { status: 400 }
      );
    }
    if (content.length > 2000) {
      return NextResponse.json(
        { error: 'Message is a bit too long (max 2000 characters).' },
        { status: 400 }
      );
    }

    const mood = typeof body.mood === 'string' ? body.mood.slice(0, 8) : undefined;
    const message = await createMessage({
      sender: sender as Sender,
      content,
      mood,
    });

    publishRoomEvent({ type: 'messages_changed', sender: sender as Sender });
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    console.error('Failed to create message:', err);
    return NextResponse.json({ error: 'Failed to save message.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authError = await requireRoomAuth();
  if (authError) return authError;

  try {
    const id = req.nextUrl.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'Missing message id.' }, { status: 400 });
    }

    const deleted = await deleteMessage(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Message not found.' }, { status: 404 });
    }

    publishRoomEvent({ type: 'messages_changed' });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Failed to delete message:', err);
    return NextResponse.json({ error: 'Failed to delete message.' }, { status: 500 });
  }
}
