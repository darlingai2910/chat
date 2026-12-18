import { NextRequest, NextResponse } from 'next/server';
import { requireRoomAuth } from '@/lib/auth';
import {
  createPetition,
  deletePetition,
  getRoomData,
  updatePetition,
} from '@/lib/db';
import { publishRoomEvent } from '@/lib/realtime-bus';
import type { Sender } from '@/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const authError = await requireRoomAuth();
  if (authError) return authError;

  try {
    const data = await getRoomData();
    return NextResponse.json({ petitions: data.petitions });
  } catch (err) {
    console.error('Failed to fetch petitions:', err);
    return NextResponse.json({ error: 'Failed to load petitions.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authError = await requireRoomAuth();
  if (authError) return authError;

  try {
    const body = (await req.json()) as {
      content?: unknown;
      emoji?: unknown;
      createdBy?: unknown;
    };

    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (!content) {
      return NextResponse.json(
        { error: 'Please write a relationship wish first! 💌' },
        { status: 400 }
      );
    }
    if (content.length > 500) {
      return NextResponse.json(
        { error: 'Petition is too long (max 500 characters).' },
        { status: 400 }
      );
    }

    const emoji = typeof body.emoji === 'string' ? body.emoji.slice(0, 8) : '💌';
    const createdBy: Sender = body.createdBy === 'ommi' ? 'ommi' : 'supi';

    const petition = await createPetition({ content, emoji, createdBy });
    publishRoomEvent({ type: 'petitions_changed', sender: createdBy });
    return NextResponse.json({ petition }, { status: 201 });
  } catch (err) {
    console.error('Failed to create petition:', err);
    return NextResponse.json({ error: 'Failed to add petition.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const authError = await requireRoomAuth();
  if (authError) return authError;

  try {
    const body = (await req.json()) as {
      id?: unknown;
      content?: unknown;
      emoji?: unknown;
    };

    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const content = typeof body.content === 'string' ? body.content.trim() : '';

    if (!id) {
      return NextResponse.json({ error: 'Missing petition id.' }, { status: 400 });
    }
    if (!content) {
      return NextResponse.json(
        { error: 'Petition text cannot be empty.' },
        { status: 400 }
      );
    }
    if (content.length > 500) {
      return NextResponse.json(
        { error: 'Petition is too long (max 500 characters).' },
        { status: 400 }
      );
    }

    const emoji = typeof body.emoji === 'string' ? body.emoji.slice(0, 8) : undefined;
    const petition = await updatePetition({ id, content, emoji });
    if (!petition) {
      return NextResponse.json({ error: 'Petition not found.' }, { status: 404 });
    }

    publishRoomEvent({ type: 'petitions_changed' });
    return NextResponse.json({ petition });
  } catch (err) {
    console.error('Failed to update petition:', err);
    return NextResponse.json({ error: 'Failed to update petition.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authError = await requireRoomAuth();
  if (authError) return authError;

  try {
    const id = req.nextUrl.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'Missing petition id.' }, { status: 400 });
    }

    const deleted = await deletePetition(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Petition not found.' }, { status: 404 });
    }

    publishRoomEvent({ type: 'petitions_changed' });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Failed to delete petition:', err);
    return NextResponse.json({ error: 'Failed to delete petition.' }, { status: 500 });
  }
}
