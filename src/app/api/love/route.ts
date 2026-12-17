import { NextRequest, NextResponse } from 'next/server';
import { requireRoomAuth } from '@/lib/auth';
import { incrementLovePing } from '@/lib/db';
import { publishRoomEvent } from '@/lib/realtime-bus';
import type { Sender } from '@/types';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const authError = await requireRoomAuth();
  if (authError) return authError;

  try {
    let sender: Sender | 'us' = 'us';
    try {
      const body = (await req.json()) as { sender?: unknown };
      if (body.sender === 'ommi' || body.sender === 'supi') {
        sender = body.sender;
      }
    } catch {
      // empty body allowed
    }

    const loveCount = await incrementLovePing(sender);
    publishRoomEvent({ type: 'love_burst', sender });
    return NextResponse.json({ loveCount });
  } catch (err) {
    console.error('Failed to send love ping:', err);
    return NextResponse.json({ error: 'Failed to send love.' }, { status: 500 });
  }
}
