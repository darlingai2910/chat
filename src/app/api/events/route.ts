import { requireRoomAuth } from '@/lib/auth';
import { subscribeRoomEvents } from '@/lib/realtime-bus';

export const dynamic = 'force-dynamic';

export async function GET() {
  const authError = await requireRoomAuth();
  if (authError) return authError;

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;
  let keepAlive: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          // stream closed
        }
      };

      send(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

      const unsubscribe = subscribeRoomEvents((event) => {
        send(`event: room\ndata: ${JSON.stringify(event)}\n\n`);
      });

      keepAlive = setInterval(() => {
        send(`: ping\n\n`);
      }, 25000);

      cleanup = () => {
        unsubscribe();
        if (keepAlive) clearInterval(keepAlive);
      };
    },
    cancel() {
      if (cleanup) cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
