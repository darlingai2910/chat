import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

const COOKIE_NAME = 'supi_ommi_session';
const DEFAULT_DEV_PASSCODE = 'supiommi1708';
const DEFAULT_DEV_SECRET = 'supi-ommi-local-dev-secret-change-in-production-2026';

export function getRoomId(): string {
  return process.env.ROOM_ID?.trim() || 'supi-ommi-main';
}

export function getRoomPasscode(): string {
  return process.env.ROOM_PASSCODE?.trim() || DEFAULT_DEV_PASSCODE;
}

export function isUsingDefaultPasscode(): boolean {
  return !process.env.ROOM_PASSCODE?.trim();
}

function getSessionSecret(): string {
  return process.env.SESSION_SECRET?.trim() || DEFAULT_DEV_SECRET;
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function verifyPasscode(candidate: string): boolean {
  const expected = getRoomPasscode();
  const a = Buffer.from(candidate.trim(), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createSessionToken(): string {
  const payload = {
    roomId: getRoomId(),
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 24 * 30, // 30 days
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return false;

  const expectedSig = signPayload(payloadB64);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      roomId?: string;
      exp?: number;
    };
    if (parsed.roomId !== getRoomId()) return false;
    if (!parsed.exp || parsed.exp < Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

export async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function requireRoomAuth(): Promise<NextResponse | null> {
  const authed = await isAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: 'Please unlock our private room first.' },
      { status: 401 }
    );
  }
  return null;
}

function isHttpsRequest(req?: NextRequest): boolean {
  if (!req) return process.env.NODE_ENV === 'production';
  const forwardedProto = req.headers.get('x-forwarded-proto');
  if (forwardedProto) {
    return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return req.nextUrl.protocol === 'https:';
}

export function attachSessionCookie(
  res: NextResponse,
  remember: boolean,
  req?: NextRequest
): void {
  const token = createSessionToken();
  res.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    path: '/',
    maxAge: remember ? 60 * 60 * 24 * 30 : undefined,
  });
}

export function clearSessionCookie(res: NextResponse, req?: NextRequest): void {
  res.cookies.set(COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    path: '/',
    maxAge: 0,
  });
}
