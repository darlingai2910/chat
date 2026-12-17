import { NextResponse } from 'next/server';
import { requireRoomAuth } from '@/lib/auth';
import { getRoomData } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const authError = await requireRoomAuth();
  if (authError) return authError;

  try {
    const data = await getRoomData();
    return NextResponse.json(data);
  } catch (err) {
    console.error('Failed to load room data:', err);
    return NextResponse.json(
      { error: 'Could not load our little space right now. Please try again.' },
      { status: 500 }
    );
  }
}
