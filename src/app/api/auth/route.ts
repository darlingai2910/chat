import { NextRequest, NextResponse } from 'next/server';
import {
  attachSessionCookie,
  clearSessionCookie,
  isAuthenticated,
  isUsingDefaultPasscode,
  verifyPasscode,
} from '@/lib/auth';

export async function GET() {
  const authenticated = await isAuthenticated();
  return NextResponse.json({
    authenticated,
    demoHintAvailable: isUsingDefaultPasscode(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { passcode?: unknown; remember?: unknown };
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';
    const remember = body.remember !== false;

    if (!passcode.trim()) {
      return NextResponse.json(
        { error: 'Please enter our secret passcode. 💌' },
        { status: 400 }
      );
    }

    if (!verifyPasscode(passcode)) {
      return NextResponse.json(
        { error: 'That passcode did not match our secret room. Try again! 🌷' },
        { status: 401 }
      );
    }

    const res = NextResponse.json({ ok: true });
    attachSessionCookie(res, remember, req);
    return res;
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res, req);
  return res;
}
